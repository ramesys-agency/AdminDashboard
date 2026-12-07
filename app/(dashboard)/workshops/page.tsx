"use client";

import Link from "next/link";
import { PageHeader } from "@/components/common/PageHeader";
import { DataTable } from "@/components/common/DataTable";
import { useBusiness } from "@/context/BusinessContext";
import { useApi } from "@/lib/use-api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Settings2 } from "lucide-react";

type WorkshopRow = {
  id: string;
  name: string;
  startDate: string | null;
  endDate: string | null;
  maxSeats: number | null;
  priceInclTax: number | null;
  registrationOpen: boolean;
  whatsappGroupUrl: string | null;
  paidRegistrations: number;
  revenue: number;
};

const inr = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const when = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }) + " IST"
    : "—";

export default function WorkshopsPage() {
  const { activeBusiness } = useBusiness();
  const { data, isLoading } = useApi<{ data: WorkshopRow[] }>(activeBusiness === "vydhra" ? "/vydhra/workshops" : null);
  const rows = data?.data ?? [];

  const columns = [
    {
      header: "Workshop",
      accessor: (r: WorkshopRow) => (
        <Link href={`/workshops/${r.id}`} className="font-semibold text-foreground hover:text-primary">
          {r.name}
        </Link>
      ),
    },
    { header: "Session", accessor: (r: WorkshopRow) => when(r.startDate) },
    { header: "Price (incl. GST)", accessor: (r: WorkshopRow) => (r.priceInclTax != null ? inr(r.priceInclTax) : "—") },
    {
      header: "Seats sold",
      accessor: (r: WorkshopRow) => `${r.paidRegistrations} / ${r.maxSeats ?? "∞"}`,
    },
    { header: "Revenue", accessor: (r: WorkshopRow) => inr(r.revenue) },
    {
      header: "Status",
      accessor: (r: WorkshopRow) => (
        <div className="flex flex-wrap gap-1.5">
          <Badge variant={r.registrationOpen ? "success" : "secondary"}>{r.registrationOpen ? "Open" : "Closed"}</Badge>
          {!r.whatsappGroupUrl && (
            <Badge variant="warning" className="gap-1">
              <AlertTriangle className="h-3 w-3" /> No WhatsApp link
            </Badge>
          )}
        </div>
      ),
    },
    {
      header: "Actions",
      accessor: (r: WorkshopRow) => (
        <Link href={`/workshops/${r.id}`}>
          <Button variant="ghost" size="sm" className="h-8 gap-1.5 rounded-lg">
            <Settings2 className="h-4 w-4" /> Manage
          </Button>
        </Link>
      ),
    },
  ];

  return (
    <div className="max-w-6xl mx-auto pb-10">
      <PageHeader
        title="Workshops"
        description="Pricing, session, seats, WhatsApp group, coupons and registrations for each workshop."
      />
      {activeBusiness === "vydhra" ? (
        <DataTable data={rows} columns={columns} keyExtractor={(r) => r.id} loading={isLoading} />
      ) : (
        <div className="p-10 text-center text-muted-foreground border rounded-xl border-dashed bg-muted/20 text-sm">
          Switch to Vydhra to view Workshops.
        </div>
      )}
    </div>
  );
}
