"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "../../components/shared";
import { useWorkspace } from "../../workspace";
import InvoiceEditor from "../components/InvoiceEditor";

function NewInvoice() {
  const searchParams = useSearchParams();
  const { loading, user, allInvoices } = useWorkspace();
  if (loading || !user) return <PageSkeleton variant="detail" />;

  const fromId = searchParams.get("from");
  const duplicateOf = fromId
    ? allInvoices.find((invoice) => invoice.id === fromId)
    : undefined;

  return (
    <InvoiceEditor
      key={fromId ?? "new"}
      mode="create"
      source={duplicateOf}
      openAssistant={searchParams.get("assistant") === "1"}
      presetClientKey={searchParams.get("client") ?? undefined}
    />
  );
}

export default function NewInvoicePage() {
  return (
    <Suspense fallback={<PageSkeleton variant="detail" />}>
      <NewInvoice />
    </Suspense>
  );
}
