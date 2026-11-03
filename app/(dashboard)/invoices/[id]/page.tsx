"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { apiClient } from "@/lib/api-client";
import { useBusiness } from "@/context/BusinessContext";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  formatInvoiceDate,
  formatMoney,
  type InvoiceDocument,
} from "@/lib/invoice/document";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  CreditCard,
  Download,
  Loader2,
  Printer,
  User,
} from "lucide-react";

type InvoiceResponse = {
  id: string;
  project?: { id: string; client?: { id: string } | null } | null;
  payments: Array<{ id: string; studentId: string | null }>;
  document: InvoiceDocument;
};

const STATUS_BADGE: Record<
  InvoiceDocument["status"],
  { variant: "success" | "warning" | "destructive" | "outline"; label: string }
> = {
  PAID: { variant: "success", label: "Paid" },
  PENDING: { variant: "warning", label: "Payment pending" },
  OVERDUE: { variant: "destructive", label: "Overdue" },
  CANCELLED: { variant: "outline", label: "Cancelled" },
};

const PAPER_STATUS: Record<InvoiceDocument["status"], string> = {
  PAID: "border-emerald-600 text-emerald-700",
  PENDING: "border-amber-600 text-amber-700",
  OVERDUE: "border-rose-600 text-rose-700",
  CANCELLED: "border-slate-500 text-slate-600",
};

const SUPPLY_LABEL: Record<InvoiceDocument["supplyType"], string> = {
  INTRA_STATE: "Intra-state supply",
  INTER_STATE: "Inter-state supply",
  EXPORT: "Export of services (zero-rated)",
};

function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
      {children}
    </p>
  );
}

export default function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { activeBusiness } = useBusiness();
  const [invoice, setInvoice] = useState<InvoiceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    apiClient
      .get<InvoiceResponse>(`/${activeBusiness}/invoices/${id}`)
      .then(setInvoice)
      .catch(() => toast.error("Failed to load invoice."))
      .finally(() => setLoading(false));
  }, [id, activeBusiness]);

  const handleDownload = async () => {
    if (!invoice) return;
    setDownloading(true);
    try {
      // Auth is a Bearer token, so the PDF is fetched as a blob rather than linked.
      const token = localStorage.getItem("accessToken");
      const res = await fetch(`/api/invoices/${invoice.id}/pdf`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `${invoice.document.number.replace(/\//g, "-")}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Invoice downloaded.");
    } catch {
      toast.error("Could not generate the PDF. Please try again.");
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className="text-center py-20 border rounded-xl border-dashed">
        <p className="text-muted-foreground">Invoice not found.</p>
        <Link href="/invoices" className="mt-4 inline-block">
          <Button variant="outline">Back to Invoices</Button>
        </Link>
      </div>
    );
  }

  const doc = invoice.document;
  const { seller, buyer, currency } = doc;
  const money = (n: number) => formatMoney(n, currency);
  const status = STATUS_BADGE[doc.status];
  const studentId = invoice.payments.find((p) => p.studentId)?.studentId;
  const customerHref =
    doc.businessType === "COURSE_SELLING"
      ? studentId && `/students/${studentId}`
      : invoice.project?.client?.id && `/clients/${invoice.project.client.id}`;
  const sellerContact = [seller.email, seller.phone, seller.website].filter(Boolean);

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-10 print:max-w-none print:p-0 print:m-0">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-3 min-w-0">
          <Link href="/invoices">
            <Button variant="outline" size="sm" className="h-8 w-8 p-0" aria-label="Back to invoices">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight truncate">{doc.number}</h1>
              <Badge variant={status.variant}>{status.label}</Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {doc.title} · Issued {formatInvoiceDate(doc.issueDate)} · {buyer.name}
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" className="gap-2" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            Print
          </Button>
          <Button size="sm" className="gap-2" onClick={handleDownload} disabled={downloading}>
            {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            Download PDF
          </Button>
        </div>
      </div>

      {doc.warnings.length > 0 && (
        <div className="flex gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm print:hidden">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
          <div className="space-y-1">
            <p className="font-semibold">Issuer details are incomplete</p>
            <ul className="list-disc pl-4 text-muted-foreground space-y-0.5">
              {doc.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
            <p className="text-muted-foreground">
              Set these environment variables on the server and redeploy (see <code>.env.example</code>).
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] print:block">
        {/* Invoice paper — always light, it is a document */}
        <div className="print-area overflow-x-auto rounded-xl border bg-white text-slate-900 shadow-sm print:border-none print:shadow-none print:overflow-visible">
          <div className="h-1.5 bg-indigo-600 rounded-t-xl print:rounded-none" />
          <div className="min-w-[640px] p-8 sm:p-10 space-y-8 print:min-w-0 print:p-0 print:pt-6">
            {/* Header */}
            <div className="flex justify-between gap-8">
              <div className="space-y-1 text-sm">
                <p className="text-xl font-bold">{seller.name}</p>
                {seller.addressLines.map((l) => (
                  <p key={l} className="text-slate-600">{l}</p>
                ))}
                {seller.state && <p className="text-slate-600">{seller.state}, India</p>}
                <div className="pt-2 space-y-0.5">
                  {seller.gstin && (
                    <p><span className="font-semibold">GSTIN:</span> {seller.gstin}</p>
                  )}
                  {seller.pan && (
                    <p><span className="font-semibold">PAN:</span> {seller.pan}</p>
                  )}
                </div>
                {sellerContact.length > 0 && (
                  <p className="text-slate-500 text-xs pt-1">{sellerContact.join(" · ")}</p>
                )}
              </div>
              <div className="text-right shrink-0">
                <p className="text-2xl font-black tracking-wide">{doc.title.toUpperCase()}</p>
                <p className="text-xs text-slate-500">{doc.copyLabel}</p>
                <span
                  className={`mt-3 inline-block rounded border-2 px-2.5 py-0.5 text-xs font-black uppercase tracking-widest ${PAPER_STATUS[doc.status]}`}
                >
                  {doc.status}
                </span>
              </div>
            </div>

            {/* Particulars */}
            <div className="grid grid-cols-5 divide-x rounded-lg border text-sm">
              {[
                ["Invoice No.", doc.number],
                ["Invoice Date", formatInvoiceDate(doc.issueDate)],
                ["Due Date", doc.dueDate ? formatInvoiceDate(doc.dueDate) : "On receipt"],
                ["Place of Supply", doc.placeOfSupply],
                ["Reverse Charge", doc.reverseCharge ? "Yes" : "No"],
              ].map(([label, value]) => (
                <div key={label} className="p-3 space-y-0.5">
                  <FieldLabel>{label}</FieldLabel>
                  <p className="font-semibold break-words">{value}</p>
                </div>
              ))}
            </div>

            {/* Parties */}
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div className="rounded-lg bg-slate-50 p-4 space-y-0.5">
                <FieldLabel>Billed To</FieldLabel>
                <p className="text-base font-bold">{buyer.name}</p>
                {buyer.company && <p>{buyer.company}</p>}
                {buyer.addressLines.map((l) => (
                  <p key={l}>{l}</p>
                ))}
                {buyer.email && <p className="text-slate-600">{buyer.email}</p>}
                {buyer.phone && <p className="text-slate-600">{buyer.phone}</p>}
                {buyer.country && <p className="text-slate-600">{buyer.country}</p>}
                <p className="pt-1 text-slate-500">GSTIN: {buyer.gstin ?? "Unregistered"}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-4 space-y-0.5">
                <FieldLabel>Supply Details</FieldLabel>
                <p><span className="font-semibold">Type:</span> {SUPPLY_LABEL[doc.supplyType]}</p>
                <p><span className="font-semibold">Currency:</span> {currency}</p>
                <p>
                  <span className="font-semibold">Reference:</span>{" "}
                  <span className="font-mono text-xs">{doc.id}</span>
                </p>
              </div>
            </div>

            {/* Line items */}
            <table className="w-full text-sm border rounded-lg overflow-hidden">
              <thead>
                <tr className="bg-slate-900 text-white text-[10px] uppercase tracking-wider">
                  <th className="p-3 text-center w-10">#</th>
                  <th className="p-3 text-left">Description of Service</th>
                  <th className="p-3 text-center">SAC</th>
                  <th className="p-3 text-center">Qty</th>
                  <th className="p-3 text-right">Rate</th>
                  <th className="p-3 text-right">Taxable Value</th>
                </tr>
              </thead>
              <tbody>
                {doc.lines.map((line, i) => (
                  <tr key={i} className="border-t align-top">
                    <td className="p-3 text-center text-slate-500">{i + 1}</td>
                    <td className="p-3">
                      <p className="font-semibold">{line.description}</p>
                      {line.detail && <p className="text-xs text-slate-500 mt-0.5">{line.detail}</p>}
                    </td>
                    <td className="p-3 text-center font-mono text-xs">{line.sac}</td>
                    <td className="p-3 text-center">{line.quantity} {line.unit}</td>
                    <td className="p-3 text-right tabular-nums">{money(line.rate)}</td>
                    <td className="p-3 text-right font-semibold tabular-nums">{money(line.taxableValue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Words + totals */}
            <div className="flex justify-between gap-8 text-sm">
              <div className="flex-1 self-start rounded-lg bg-slate-50 p-4 space-y-1">
                <FieldLabel>Amount in Words</FieldLabel>
                <p className="font-semibold">{doc.amountInWords}</p>
              </div>
              <div className="w-72 space-y-1.5 tabular-nums">
                <div className="flex justify-between text-slate-600">
                  <span>Taxable Value</span>
                  <span>{money(doc.taxableValue)}</span>
                </div>
                {doc.tax.map((t) => (
                  <div key={t.label} className="flex justify-between text-slate-600">
                    <span>{t.label} @ {t.rate}%</span>
                    <span>{money(t.amount)}</span>
                  </div>
                ))}
                <div className="flex justify-between border-t-2 border-slate-900 pt-2 text-lg font-black">
                  <span>Total</span>
                  <span>{money(doc.total)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Amount Paid</span>
                  <span>{money(doc.amountPaid)}</span>
                </div>
                <div className="flex justify-between font-bold">
                  <span>Balance Due</span>
                  <span>{money(doc.balanceDue)}</span>
                </div>
              </div>
            </div>

            {doc.notes.length > 0 && (
              <div className="space-y-1 text-sm">
                <FieldLabel>Notes</FieldLabel>
                <ul className="list-disc pl-5 text-slate-700 space-y-0.5">
                  {doc.notes.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Declaration + signatory */}
            <div className="flex items-end justify-between gap-8 border-t pt-6 text-sm">
              <div className="max-w-sm space-y-1">
                <FieldLabel>Declaration</FieldLabel>
                <p className="text-slate-600 text-xs">
                  We declare that this invoice shows the actual price of the services described and that all
                  particulars are true and correct.
                </p>
              </div>
              <div className="w-52 text-center">
                <p className="font-semibold">For {seller.name}</p>
                <p className="mt-10 border-t border-slate-900 pt-1 text-xs">Authorised Signatory</p>
              </div>
            </div>
            <p className="text-center text-[10px] text-slate-400">This is a computer-generated invoice.</p>
          </div>
        </div>

        {/* Sidebar */}
        <aside className="space-y-4 print:hidden">
          <Card className="p-5 space-y-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Balance due</p>
              <p className="text-3xl font-bold tabular-nums tracking-tight">{money(doc.balanceDue)}</p>
            </div>
            <div className="space-y-2 text-sm">
              {[
                ["Invoice total", money(doc.total)],
                ["Paid", money(doc.amountPaid)],
                ["GST", money(doc.taxTotal)],
                ["Due date", doc.dueDate ? formatInvoiceDate(doc.dueDate) : "On receipt"],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between">
                  <span className="text-muted-foreground">{label}</span>
                  <span className="font-medium tabular-nums">{value}</span>
                </div>
              ))}
            </div>
            {doc.total > 0 && (
              <div className="h-1.5 rounded-full bg-muted overflow-hidden" aria-hidden>
                <div
                  className="h-full bg-emerald-500"
                  style={{ width: `${Math.min(100, (doc.amountPaid / doc.total) * 100)}%` }}
                />
              </div>
            )}
          </Card>

          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold flex items-center gap-2">
                <User className="h-4 w-4 text-muted-foreground" />
                {doc.businessType === "COURSE_SELLING" ? "Student" : "Client"}
              </p>
              {customerHref && (
                <Link
                  href={customerHref}
                  className="text-xs text-primary inline-flex items-center gap-0.5 hover:underline"
                >
                  View <ArrowUpRight className="h-3 w-3" />
                </Link>
              )}
            </div>
            <div className="text-sm space-y-0.5">
              <p className="font-medium">{buyer.name}</p>
              {buyer.company && <p className="text-muted-foreground">{buyer.company}</p>}
              {buyer.email && <p className="text-muted-foreground break-all">{buyer.email}</p>}
              {buyer.phone && <p className="text-muted-foreground">{buyer.phone}</p>}
            </div>
          </Card>

          <Card className="p-5 space-y-3">
            <p className="text-sm font-semibold flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-muted-foreground" />
              Payments
            </p>
            {doc.payments.length === 0 ? (
              <p className="text-sm text-muted-foreground">No payments recorded yet.</p>
            ) : (
              <ul className="divide-y -mx-1">
                {doc.payments.map((p) => (
                  <li key={p.id}>
                    <Link
                      href={`/payments/${p.id}`}
                      className="flex items-center justify-between gap-3 rounded-md px-1 py-2.5 hover:bg-muted/50"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium tabular-nums">{formatMoney(p.amount, p.currency)}</p>
                        <p className="text-xs text-muted-foreground truncate">
                          {formatInvoiceDate(p.date)} · {p.method}
                        </p>
                      </div>
                      <Badge
                        variant={
                          p.status === "COMPLETED" ? "success" : p.status === "FAILED" ? "destructive" : "warning"
                        }
                      >
                        {p.status.toLowerCase()}
                      </Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </aside>
      </div>

      {/* Print only the invoice paper */}
      <style jsx global>{`
        @media print {
          @page {
            size: A4;
            margin: 14mm;
          }
          body * {
            visibility: hidden;
          }
          .print-area,
          .print-area * {
            visibility: visible;
          }
          .print-area {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
          }
        }
      `}</style>
    </div>
  );
}
