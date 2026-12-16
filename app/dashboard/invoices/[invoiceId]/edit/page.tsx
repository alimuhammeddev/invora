"use client";

import { FileX2, Lock } from "lucide-react";
import { useParams } from "next/navigation";
import { ButtonLink, Card, EmptyState } from "../../../../components/ui/primitives";
import { PageSkeleton } from "../../../components/shared";
import { useWorkspace } from "../../../workspace";
import InvoiceEditor from "../../components/InvoiceEditor";

export default function EditInvoicePage() {
  const { invoiceId } = useParams<{ invoiceId: string }>();
  const { loading, user, allInvoices } = useWorkspace();
  if (loading || !user) return <PageSkeleton variant="detail" />;

  const invoice = allInvoices.find((record) => record.id === invoiceId);
  if (!invoice) {
    return (
      <Card>
        <EmptyState
          icon={FileX2}
          title="Invoice not found"
          description="It may have been deleted, or it belongs to another account."
          action={<ButtonLink href="/dashboard/invoices">Back to invoices</ButtonLink>}
        />
      </Card>
    );
  }
  if (invoice.status === "paid") {
    return (
      <Card>
        <EmptyState
          icon={Lock}
          title="Paid invoices can't be edited"
          description="This keeps your records accurate. Duplicate it to start a new invoice from the same details."
          action={
            <>
              <ButtonLink href={`/dashboard/invoices/${invoice.id}`}>View invoice</ButtonLink>
              <ButtonLink href={`/dashboard/invoices/new?from=${invoice.id}`} variant="primary">
                Duplicate
              </ButtonLink>
            </>
          }
        />
      </Card>
    );
  }

  return <InvoiceEditor key={invoice.id} mode="edit" source={invoice} />;
}
