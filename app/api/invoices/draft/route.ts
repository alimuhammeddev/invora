import type { InvoiceDraftSuggestion } from "../../../../lib/invoices";

const maxPromptLength = 8_000;
const firebaseApiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
const geminiApiKey = process.env.GEMINI_API_KEY;

type ModelInvoiceSuggestion = InvoiceDraftSuggestion & {
  estimatedDurationDays: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function parseSuggestion(value: unknown): ModelInvoiceSuggestion | null {
  if (!isRecord(value) || !Array.isArray(value.items) || value.items.length > 50) {
    return null;
  }

  if (
    typeof value.client !== "string" ||
    typeof value.clientEmail !== "string" ||
    typeof value.clientAddress !== "string" ||
    typeof value.issuedOn !== "string" ||
    typeof value.dueOn !== "string" ||
    typeof value.paymentTerms !== "string" ||
    typeof value.estimatedDurationDays !== "number" ||
    !Number.isInteger(value.estimatedDurationDays) ||
    value.estimatedDurationDays < 1 ||
    value.estimatedDurationDays > 365 ||
    typeof value.currency !== "string" ||
    (value.issuedOn !== "" && !isValidDate(value.issuedOn)) ||
    (value.dueOn !== "" && !isValidDate(value.dueOn)) ||
    (value.currency !== "" && !/^[A-Z]{3}$/.test(value.currency))
  ) {
    return null;
  }

  if (
    value.clientEmail !== "" &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.clientEmail)
  ) {
    return null;
  }

  const items = value.items.map((item) => {
    if (!isRecord(item)) return null;
    const { description, quantity, price } = item;
    if (
      typeof description !== "string" ||
      description.trim().length === 0 ||
      description.length > 200 ||
      typeof quantity !== "number" ||
      !Number.isFinite(quantity) ||
      !Number.isInteger(quantity) ||
      quantity <= 0 ||
      quantity > 1_000_000 ||
      typeof price !== "number" ||
      !Number.isFinite(price) ||
      price < 0 ||
      price > 1_000_000_000_000
    ) {
      return null;
    }
    return { description: description.trim(), quantity, price };
  });

  const validItems = items.filter(
    (item): item is NonNullable<typeof item> => item !== null,
  );
  if (
    validItems.length !== items.length ||
    typeof value.tax !== "number" ||
    !Number.isFinite(value.tax) ||
    value.tax < 0 ||
    value.tax > 1_000_000_000_000 ||
    typeof value.discount !== "number" ||
    !Number.isFinite(value.discount) ||
    value.discount < 0 ||
    value.discount > 1_000_000_000_000
  ) {
    return null;
  }

  if (
    value.client.length > 200 ||
    value.clientEmail.length > 254 ||
    value.clientAddress.length > 500 ||
    value.paymentTerms.length > 200
  ) {
    return null;
  }

  return {
    client: value.client,
    clientEmail: value.clientEmail,
    clientAddress: value.clientAddress,
    issuedOn: value.issuedOn,
    dueOn: value.dueOn,
    items: validItems,
    tax: value.tax,
    discount: value.discount,
    currency: value.currency,
    paymentTerms: value.paymentTerms,
    estimatedDurationDays: value.estimatedDurationDays,
  };
}

function dateAfterDays(dateValue: string, days: number) {
  const date = new Date(`${dateValue}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function hasExplicitDueDate(prompt: string) {
  const month =
    "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
  return new RegExp(
    `\\b(?:due|deadline|payable\\s+by|pay\\s+by|net)\\b[\\s\\S]{0,60}(?:\\b\\d+\\s*(?:calendar\\s+)?(?:days?|weeks?|months?)\\b|\\bnet\\s+\\d+\\b|\\b(?:today|tomorrow)\\b|\\b${month}\\s+\\d{1,2}\\b|\\b\\d{1,2}\\s+${month}\\b|\\b20\\d{2}-\\d{2}-\\d{2}\\b|\\b\\d{1,2}[/-]\\d{1,2}[/-]20\\d{2}\\b)`,
    "i",
  ).test(prompt);
}

function hasExplicitAmountFor(prompt: string, labels: string) {
  const amount = "\\d[\\d,]*(?:\\.\\d+)?";
  return new RegExp(
    `(?:\\b(?:${labels})\\b[^\\n.!?]{0,24}${amount}|${amount}\\s*(?:%|percent)?\\s*\\b(?:${labels})\\b)`,
    "i",
  ).test(prompt);
}

export async function POST(request: Request) {
  const authorization = request.headers.get("authorization");
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token || token.length > 8_192) {
    return Response.json({ error: "Sign in to draft an invoice." }, { status: 401 });
  }

  if (!firebaseApiKey || !geminiApiKey) {
    return Response.json(
      { error: "AI invoice drafting is not configured on this server." },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > 40_000) {
    return Response.json({ error: "Invoice description is too large." }, { status: 413 });
  }

  if (
    !isRecord(body) ||
    typeof body.prompt !== "string" ||
    body.prompt.trim().length === 0 ||
    body.prompt.length > maxPromptLength ||
    typeof body.issuedOn !== "string" ||
    !isValidDate(body.issuedOn)
  ) {
    return Response.json(
      { error: `Enter an invoice description of up to ${maxPromptLength} characters.` },
      { status: 400 },
    );
  }

  let identityResponse: Response;
  try {
    identityResponse = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: token }),
        cache: "no-store",
      },
    );
  } catch {
    return Response.json(
      { error: "Could not verify your session. Check your connection and try again." },
      { status: 502 },
    );
  }
  if (!identityResponse.ok) {
    return Response.json(
      { error: "Could not verify your session. Sign in again." },
      { status: 401 },
    );
  }

  const generationRequest = {
    systemInstruction: {
      parts: [
        {
          text: "Create a useful, specific invoice draft, not a generic summary. For project or service work, break the work into 3-6 concrete billable milestones in the order they happen; descriptions should name tangible deliverables. For a vague website request, assume a modest business brochure website (not ecommerce or custom software unless asked) and use milestones such as discovery/site structure, visual design, responsive page build, content/contact setup, and testing/launch. If the user gives one total project budget, split that exact total across the milestones with quantity 1 per milestone; do not add fees or change the total. For ordinary products or clearly unit-priced work, preserve the described items instead of inventing project phases. Never invent client contact details, currency, prices, taxes, discounts, or payment terms. Use zero tax and discount unless the user explicitly states a tax or discount amount or rate. Normalize stated percentage tax and discounts to monetary amounts in the invoice currency. Prices are per-unit amounts and quantities must be positive integers. Echo the provided issue date exactly. Only return a due date when the user gave an explicit date or relative deadline; otherwise leave dueOn empty and suggest a practical estimatedDurationDays. Estimate calendar days realistically: at least 21 days for a standard website, around 30-45 days for a website with custom features, and at least 7 days for other projects. Capture stated payment terms separately. Return only the requested JSON.",
        },
      ],
    },
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `Invoice issue date: ${body.issuedOn}\n\nInvoice description:\n${body.prompt.trim()}`,
          },
        ],
      },
    ],
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: {
        type: "OBJECT",
        properties: {
          client: { type: "STRING" },
          clientEmail: { type: "STRING" },
          clientAddress: { type: "STRING" },
          issuedOn: { type: "STRING" },
          dueOn: { type: "STRING" },
          estimatedDurationDays: { type: "INTEGER" },
          items: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: {
                description: { type: "STRING" },
                quantity: { type: "NUMBER" },
                price: { type: "NUMBER" },
              },
              required: ["description", "quantity", "price"],
            },
          },
          tax: { type: "NUMBER" },
          discount: { type: "NUMBER" },
          currency: { type: "STRING" },
          paymentTerms: { type: "STRING" },
        },
        required: [
          "client",
          "clientEmail",
          "clientAddress",
          "issuedOn",
          "dueOn",
          "estimatedDurationDays",
          "items",
          "tax",
          "discount",
          "currency",
          "paymentTerms",
        ],
      },
    },
  };
  const geminiModels = ["gemini-3.5-flash-lite", "gemini-3.8-flash"];
  const retryableStatuses = new Set([408, 429, 500, 502, 503, 504]);
  let geminiResponse: Response | null = null;

  for (const [modelIndex, model] of geminiModels.entries()) {
    const attempts = modelIndex === 0 ? 2 : 1;
    for (let attempt = 0; attempt < attempts; attempt++) {
      try {
        geminiResponse = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": geminiApiKey,
            },
            cache: "no-store",
            body: JSON.stringify(generationRequest),
          },
        );
      } catch {
        geminiResponse = null;
      }

      const shouldRetry =
        geminiResponse === null ||
        retryableStatuses.has(geminiResponse.status);
      if (!shouldRetry || attempt === attempts - 1) break;
      await new Promise((resolve) =>
        setTimeout(resolve, 1_000 + Math.floor(Math.random() * 250)),
      );
    }

    if (
      geminiResponse?.ok ||
      (geminiResponse && !retryableStatuses.has(geminiResponse.status))
    ) {
      break;
    }
  }

  if (!geminiResponse) {
    return Response.json(
      {
        error:
          "Could not reach Gemini after retrying. Check your connection and try again.",
      },
      { status: 502 },
    );
  }

  if (!geminiResponse.ok) {
    let providerMessage: string | null = null;
    try {
      const errorBody: unknown = await geminiResponse.json();
      if (
        isRecord(errorBody) &&
        isRecord(errorBody.error) &&
        typeof errorBody.error.message === "string"
      ) {
        providerMessage = errorBody.error.message.slice(0, 400);
      }
    } catch {
      providerMessage = null;
    }

    const recovery = retryableStatuses.has(geminiResponse.status)
      ? "Gemini is temporarily unavailable. Please try again shortly."
      : "Check GEMINI_API_KEY and the configured model.";

    return Response.json(
      {
        error: `Gemini request failed (HTTP ${geminiResponse.status})${providerMessage ? `: ${providerMessage}` : ""}. ${recovery}`,
      },
      { status: 502 },
    );
  }

  let result: unknown;
  try {
    result = await geminiResponse.json();
  } catch {
    return Response.json(
      { error: "Gemini returned an unreadable response. Please try again." },
      { status: 502 },
    );
  }

  const responseText =
    isRecord(result) &&
    Array.isArray(result.candidates) &&
    isRecord(result.candidates[0]) &&
    isRecord(result.candidates[0].content) &&
    Array.isArray(result.candidates[0].content.parts) &&
    isRecord(result.candidates[0].content.parts[0]) &&
    typeof result.candidates[0].content.parts[0].text === "string"
      ? result.candidates[0].content.parts[0].text
      : null;

  if (!responseText) {
    return Response.json(
      { error: "Gemini did not return invoice details. Please revise the description." },
      { status: 502 },
    );
  }

  let suggestion: ModelInvoiceSuggestion | null = null;
  try {
    suggestion = parseSuggestion(JSON.parse(responseText));
  } catch {
    suggestion = null;
  }
  if (!suggestion) {
    return Response.json(
      { error: "Gemini returned incomplete invoice details. Please try again." },
      { status: 502 },
    );
  }

  const websiteProject =
    /\b(?:website|web\s+site|webpage|web\s+app|web\s+application)\b/i.test(
      body.prompt,
    );
  const estimatedDurationDays = Math.min(
    365,
    Math.max(websiteProject ? 21 : 7, suggestion.estimatedDurationDays),
  );
  const dueOn =
    hasExplicitDueDate(body.prompt) && suggestion.dueOn
      ? suggestion.dueOn
      : dateAfterDays(body.issuedOn, estimatedDurationDays);
  const taxWasSpecified = hasExplicitAmountFor(body.prompt, "tax|vat|gst");
  const discountWasSpecified = hasExplicitAmountFor(
    body.prompt,
    "discount|rebate|coupon",
  );

  return Response.json({
    suggestion: {
      ...suggestion,
      issuedOn: body.issuedOn,
      dueOn,
      tax: taxWasSpecified ? suggestion.tax : 0,
      discount: discountWasSpecified ? suggestion.discount : 0,
    },
  });
}
