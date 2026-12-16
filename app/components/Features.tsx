import type { ReactNode } from "react";
import { Building2, Link2, Palette, Users } from "lucide-react";

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-6 w-6"
    >
      {children}
    </svg>
  );
}

const DocumentIcon = () => (
  <Icon>
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" />
    <path d="M14 3v5h5M9 13h6M9 17h4" />
  </Icon>
);

const SparkleIcon = () => (
  <Icon>
    <path d="M11 3l1.9 5.1L18 10l-5.1 1.9L11 17l-1.9-5.1L4 10l5.1-1.9L11 3Z" />
    <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" />
  </Icon>
);

const ChartIcon = () => (
  <Icon>
    <path d="M5 20v-9M12 20V4M19 20v-6" />
  </Icon>
);

const features: { icon: ReactNode; title: string; description: string }[] = [
  {
    icon: <DocumentIcon />,
    title: "Professional invoices with a live preview",
    description:
      "Add line items, tax and discounts as a percentage or an amount, and watch the invoice update beside the form as you type.",
  },
  {
    icon: <SparkleIcon />,
    title: "Draft invoices with AI",
    description:
      "Describe the job in a sentence and Invora fills in the invoice for you. Nothing is saved until you review it.",
  },
  {
    icon: <Palette className="h-6 w-6" />,
    title: "Your brand on every invoice",
    description:
      "Save up to three logos per business, pick an accent colour and choose a Classic or Modern layout.",
  },
  {
    icon: <Link2 />,
    title: "Share, send or download",
    description:
      "Send clients a secure link they can open without signing in, email it from your dashboard, or download a PDF.",
  },
  {
    icon: <ChartIcon />,
    title: "Revenue dashboard and analytics",
    description:
      "See what is paid, open or overdue at a glance, with revenue charts, top clients and payment timing.",
  },
  {
    icon: <Users className="h-6 w-6" />,
    title: "A home for your clients",
    description:
      "Save client details once, reuse them on every invoice, and see each client's history and outstanding balance.",
  },
  {
    icon: <Building2 className="h-6 w-6" />,
    title: "Run more than one business",
    description:
      "Keep several businesses in one account, each with its own details, branding and invoices.",
  },
];

export default function Features() {
  return (
    <section
      id="features"
      aria-labelledby="features-heading"
      className="border-t border-slate-100 bg-white"
    >
      <div className="mx-auto max-w-7xl px-6 py-24 lg:px-8 lg:py-32">
        {/* Header: heading on the left, intro on the right */}
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-blue-100 bg-blue-50 px-4 py-1.5 text-sm font-semibold text-blue-600">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-600" />
              Features
            </span>

            <h2
              id="features-heading"
              className="mt-6 text-2xl font-semibold leading-[1.08] tracking-[-0.035em] text-slate-950 md:text-4xl"
            >
              Everything you need to {" "}
              <span className="text-blue-600">get paid</span>
            </h2>
          </div>

          <p className="max-w-md md:text-lg text-base leading-8 text-slate-600">
            From the first draft to the final payment, every step of invoicing
            is handled in one place.
          </p>
        </div>

        <div className="mt-16 border-t border-slate-200 lg:mt-20">
          {features.map((feature, i) => (
            <article
              key={feature.title}
              className="group relative overflow-hidden border-b border-slate-200"
            >
              <span
                aria-hidden="true"
                className="absolute inset-0 origin-bottom scale-y-0 bg-blue-600 transition-transform duration-500 ease-out lg:group-hover:scale-y-100 motion-reduce:transition-none"
              />

              <div className="relative grid grid-cols-2 items-center gap-x-10 gap-y-5 px-2 py-9 sm:px-8 lg:grid-cols-[7rem_1.1fr_1fr_auto] lg:py-12">
                <span
                  aria-hidden="true"
                  className="order-1 text-3xl font-semibold leading-none tracking-tighter tabular-nums text-slate-200 transition-colors duration-500 lg:group-hover:text-blue-300 motion-reduce:transition-none md:text-5xl"
                >
                  {String(i + 1).padStart(2, "0")}
                </span>

                <div
                  aria-hidden="true"
                  className="order-2 flex h-14 w-14 items-center justify-center justify-self-end rounded-full bg-blue-50 text-blue-600 ring-1 ring-inset ring-blue-100 transition-colors duration-500 lg:group-hover:bg-white/15 lg:group-hover:text-white lg:group-hover:ring-white/30 motion-reduce:transition-none lg:order-4"
                >
                  {feature.icon}
                </div>

                <h3 className="order-3 col-span-2 text-xl font-semibold leading-tight tracking-tight text-slate-950 transition-colors duration-500 lg:group-hover:text-white motion-reduce:transition-none lg:order-2 lg:col-span-1 lg:text-2xl">
                  {feature.title}
                </h3>

                <p className="order-4 col-span-2 max-w-md text-base leading-7 text-slate-600 transition-colors duration-500 lg:group-hover:text-blue-100 motion-reduce:transition-none lg:order-3 lg:col-span-1">
                  {feature.description}
                </p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
};