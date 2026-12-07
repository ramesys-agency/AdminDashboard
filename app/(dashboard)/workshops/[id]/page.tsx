"use client";

import Link from "next/link";
import { use, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Download, ExternalLink, Loader2, Plus, Save, Trash2, AlertTriangle } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { DataTable } from "@/components/common/DataTable";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { useApi } from "@/lib/use-api";
import { apiClient } from "@/lib/api-client";
import { GST_RATE, baseFromInclusive } from "@/lib/workshop/settings";

// Public site the workshop landing page lives on.
const SITE_URL = "https://www.vydhra.com";

type Coupon = {
  id: string;
  code: string;
  maxUses: number | null;
  currentUses: number;
  validUntil: string | null;
  discounts: { currency: string; discountType: "PERCENTAGE" | "FLAT"; discountValue: number }[];
};

type Registration = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  registeredAt: string;
  amount: number | null;
  currency: string | null;
  couponCode: string | null;
};

type Workshop = {
  id: string;
  slug: string;
  name: string;
  settings: {
    registrationOpen: boolean;
    acceptGeneralCoupons: boolean;
    acceptReferralCodes: boolean;
    meetingPlatform: string | null;
    priceInclTax: number | null;
    landingPage: string | null;
  };
  basePriceInr: number | null;
  session: { id: string; startDate: string; endDate: string; maxSeats: number | null; whatsappGroupUrl: string | null } | null;
  coupons: Coupon[];
  registrations: Registration[];
};

type Form = {
  name: string;
  date: string; // YYYY-MM-DD (IST)
  startTime: string; // HH:MM (IST)
  endTime: string;
  priceInclTax: string;
  maxSeats: string;
  whatsappGroupUrl: string;
  meetingPlatform: string;
  registrationOpen: boolean;
  acceptGeneralCoupons: boolean;
  acceptReferralCodes: boolean;
};

const round2 = (n: number) => Math.round(n * 100) / 100;
const inr = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

/** ISO → IST date and time parts for the inputs. */
function istParts(iso: string) {
  const d = new Date(new Date(iso).getTime() + 330 * 60 * 1000); // shift to IST, read as UTC
  return { date: d.toISOString().slice(0, 10), time: d.toISOString().slice(11, 16) };
}
const toIso = (date: string, time: string) => new Date(`${date}T${time}:00+05:30`).toISOString();

function formFrom(w: Workshop): Form {
  const start = w.session ? istParts(w.session.startDate) : { date: "", time: "11:00" };
  const end = w.session ? istParts(w.session.endDate) : { date: "", time: "13:00" };
  return {
    name: w.name,
    date: start.date,
    startTime: start.time,
    endTime: end.time,
    priceInclTax: String(w.settings.priceInclTax ?? (w.basePriceInr ? round2(w.basePriceInr * (1 + GST_RATE)) : "")),
    maxSeats: w.session?.maxSeats ? String(w.session.maxSeats) : "",
    whatsappGroupUrl: w.session?.whatsappGroupUrl ?? "",
    meetingPlatform: w.settings.meetingPlatform ?? "",
    registrationOpen: w.settings.registrationOpen,
    acceptGeneralCoupons: w.settings.acceptGeneralCoupons,
    acceptReferralCodes: w.settings.acceptReferralCodes,
  };
}

function couponStatus(c: Coupon) {
  if (c.validUntil && new Date(c.validUntil) < new Date()) return { label: "Expired", variant: "secondary" as const };
  if (c.maxUses !== null && c.currentUses >= c.maxUses) return { label: "Used up", variant: "secondary" as const };
  return { label: "Active", variant: "success" as const };
}

function ToggleRow({
  id,
  label,
  hint,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-lg border p-4">
      <div>
        <Label htmlFor={id} className="text-sm font-semibold">
          {label}
        </Label>
        <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

export default function WorkshopSettingsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, isLoading, mutate } = useApi<Workshop>(`/vydhra/workshops/${id}`);
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  const [coupon, setCoupon] = useState({ code: "", discountType: "PERCENTAGE", discountValue: "", maxUses: "", validUntil: "" });
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (data && !form) setForm(formFrom(data));
  }, [data, form]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));

  const priceBreakdown = useMemo(() => {
    const p = Number(form?.priceInclTax);
    if (!form || !Number.isFinite(p) || p <= 0) return null;
    const base = baseFromInclusive(p);
    const gst = round2(base * GST_RATE);
    return { base, gst, total: round2(base + gst) };
  }, [form]);

  if (isLoading || !data || !form) {
    return (
      <div className="flex items-center justify-center py-24 text-muted-foreground">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading workshop…
      </div>
    );
  }

  const landingUrl = data.settings.landingPage ? `${SITE_URL}${data.settings.landingPage}` : null;
  const paid = data.registrations.length;
  const revenue = data.registrations.reduce((s, r) => s + (r.amount ?? 0), 0);

  async function save() {
    if (!form) return;
    if (!form.date || !form.startTime || !form.endTime) return toast.error("Set the session date and times.");
    setSaving(true);
    try {
      const updated = await apiClient.patch<Workshop>(`/vydhra/workshops/${id}`, {
        name: form.name,
        startDate: toIso(form.date, form.startTime),
        endDate: toIso(form.date, form.endTime),
        priceInclTax: Number(form.priceInclTax),
        maxSeats: form.maxSeats ? Number(form.maxSeats) : null,
        whatsappGroupUrl: form.whatsappGroupUrl,
        meetingPlatform: form.meetingPlatform,
        registrationOpen: form.registrationOpen,
        acceptGeneralCoupons: form.acceptGeneralCoupons,
        acceptReferralCodes: form.acceptReferralCodes,
      });
      await mutate(updated, { revalidate: false });
      setForm(formFrom(updated));
      toast.success("Workshop saved. The website picks up the changes immediately.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save workshop");
    } finally {
      setSaving(false);
    }
  }

  async function createCoupon(e: React.FormEvent) {
    e.preventDefault();
    if (!coupon.code.trim() || !coupon.discountValue) return toast.error("Enter a code and a discount.");
    setCreating(true);
    try {
      await apiClient.post(`/vydhra/workshops/${id}/coupons`, coupon);
      setCoupon({ code: "", discountType: coupon.discountType, discountValue: "", maxUses: "", validUntil: "" });
      await mutate();
      toast.success("Coupon created");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create coupon");
    } finally {
      setCreating(false);
    }
  }

  async function removeCoupon(c: Coupon) {
    if (!confirm(`Remove coupon ${c.code}? Used coupons are expired instead of deleted.`)) return;
    try {
      const res = await apiClient.delete<{ expired?: boolean }>(`/vydhra/workshops/${id}/coupons/${c.id}`);
      await mutate();
      toast.success(res.expired ? `${c.code} expired (it has been used, so it's kept for records)` : `${c.code} deleted`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to remove coupon");
    }
  }

  function exportCsv() {
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [
      ["Name", "Email", "Phone", "Amount", "Coupon", "Registered at"].join(","),
      ...data!.registrations.map((r) =>
        [r.name, r.email, r.phone, r.amount, r.couponCode, new Date(r.registeredAt).toISOString()].map(esc).join(","),
      ),
    ];
    const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${data!.slug}-registrations.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const couponColumns = [
    { header: "Code", accessor: (c: Coupon) => <span className="font-mono font-semibold">{c.code}</span> },
    {
      header: "Discount",
      accessor: (c: Coupon) =>
        c.discounts
          .map((d) => (d.discountType === "PERCENTAGE" ? `${d.discountValue}%` : `${inr(d.discountValue)} off`))
          .join(", "),
    },
    { header: "Used", accessor: (c: Coupon) => `${c.currentUses} / ${c.maxUses ?? "∞"}` },
    {
      header: "Valid until",
      accessor: (c: Coupon) => (c.validUntil ? new Date(c.validUntil).toLocaleDateString("en-IN") : "No expiry"),
    },
    {
      header: "Status",
      accessor: (c: Coupon) => {
        const s = couponStatus(c);
        return <Badge variant={s.variant}>{s.label}</Badge>;
      },
    },
    {
      header: "",
      accessor: (c: Coupon) => (
        <Button
          variant="ghost"
          size="sm"
          className="h-8 w-8 p-0 text-muted-foreground hover:text-red-600"
          onClick={() => removeCoupon(c)}
          aria-label={`Remove ${c.code}`}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      ),
    },
  ];

  const regColumns = [
    { header: "Name", accessor: (r: Registration) => <span className="font-medium">{r.name}</span> },
    { header: "Email", accessor: "email" as const },
    { header: "Phone", accessor: (r: Registration) => r.phone ?? "—" },
    { header: "Paid", accessor: (r: Registration) => (r.amount != null ? inr(r.amount) : "—") },
    { header: "Coupon", accessor: (r: Registration) => r.couponCode ?? "—" },
    {
      header: "Registered",
      accessor: (r: Registration) =>
        new Date(r.registeredAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }),
    },
  ];

  const selectClass =
    "h-10 rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring";

  return (
    <div className="max-w-6xl mx-auto pb-16 space-y-6">
      <Link href="/workshops" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> All workshops
      </Link>
      <PageHeader
        title={data.name}
        description="Changes here update the website and checkout immediately. Page wording (FAQs, demos, etc.) stays in the website code."
        action={
          <div className="flex items-center gap-2">
            {landingUrl && (
              <a href={landingUrl} target="_blank" rel="noopener noreferrer">
                <Button variant="outline" size="sm" className="gap-1.5">
                  <ExternalLink className="h-4 w-4" /> View page
                </Button>
              </a>
            )}
            <Button size="sm" className="gap-1.5" onClick={save} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save changes
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {[
          { k: "Registration", v: data.settings.registrationOpen ? "Open" : "Closed" },
          { k: "Seats sold", v: `${paid} / ${data.session?.maxSeats ?? "∞"}` },
          { k: "Revenue", v: inr(round2(revenue)) },
          { k: "Active coupons", v: String(data.coupons.filter((c) => couponStatus(c).label === "Active").length) },
        ].map((s) => (
          <Card key={s.k} className="py-4">
            <CardContent className="px-4">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{s.k}</p>
              <p className="mt-1 text-2xl font-bold">{s.v}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {!form.whatsappGroupUrl && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          No WhatsApp group link yet. Confirmation emails sent now won&apos;t include the group invite.
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Session &amp; pricing</CardTitle>
            <CardDescription>Shown on the page and used by the checkout. Times are IST.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Title</Label>
              <Input id="name" value={form.name} onChange={(e) => set("name", e.target.value)} />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="date">Date</Label>
                <Input id="date" type="date" value={form.date} onChange={(e) => set("date", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="start">Starts (IST)</Label>
                <Input id="start" type="time" value={form.startTime} onChange={(e) => set("startTime", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="end">Ends (IST)</Label>
                <Input id="end" type="time" value={form.endTime} onChange={(e) => set("endTime", e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="price">Price incl. GST (₹)</Label>
                <Input
                  id="price"
                  type="number"
                  min="1"
                  step="1"
                  value={form.priceInclTax}
                  onChange={(e) => set("priceInclTax", e.target.value)}
                />
                {priceBreakdown && (
                  <p className="text-xs text-muted-foreground">
                    Charged {inr(priceBreakdown.total)} = {inr(priceBreakdown.base)} + {inr(priceBreakdown.gst)} GST
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="seats">
                  Seat limit <span className="font-normal text-muted-foreground">(optional)</span>
                </Label>
                <Input
                  id="seats"
                  type="number"
                  min="1"
                  placeholder="Unlimited"
                  value={form.maxSeats}
                  onChange={(e) => set("maxSeats", e.target.value)}
                />
                <p className="text-xs text-muted-foreground">Checkout stops when paid seats reach this number.</p>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="platform">
                Meeting platform <span className="font-normal text-muted-foreground">(optional)</span>
              </Label>
              <Input
                id="platform"
                placeholder="e.g. Zoom or Google Meet"
                value={form.meetingPlatform}
                onChange={(e) => set("meetingPlatform", e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Registration &amp; joining</CardTitle>
            <CardDescription>What buyers get, and which codes the checkout accepts.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="wa">WhatsApp group link</Label>
              <Input
                id="wa"
                placeholder="https://chat.whatsapp.com/…"
                value={form.whatsappGroupUrl}
                onChange={(e) => set("whatsappGroupUrl", e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Sent in the confirmation email after payment. Never shown on the public page.
              </p>
            </div>
            <ToggleRow
              id="open"
              label="Registration open"
              hint="Turn off to stop new payments. The page shows registration as closed."
              checked={form.registrationOpen}
              onChange={(v) => set("registrationOpen", v)}
            />
            <ToggleRow
              id="general"
              label="Accept general coupons"
              hint="Off: only this workshop's own coupons work. On: site-wide coupons from the Coupons tab also work."
              checked={form.acceptGeneralCoupons}
              onChange={(v) => set("acceptGeneralCoupons", v)}
            />
            <ToggleRow
              id="referral"
              label="Accept referral codes"
              hint="Student referral codes give their discount and earn the referrer commission."
              checked={form.acceptReferralCodes}
              onChange={(v) => set("acceptReferralCodes", v)}
            />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Workshop coupons</CardTitle>
          <CardDescription>
            These codes work only for this workshop. Discounts apply before GST
            {priceBreakdown &&
              `, so ${inr(priceBreakdown.total)} with 50% off charges ${inr(
                round2(round2(priceBreakdown.base / 2) * (1 + GST_RATE)),
              )}`}
            .
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <form onSubmit={createCoupon} className="grid grid-cols-2 gap-3 md:grid-cols-6 md:items-end">
            <div className="col-span-2 space-y-2">
              <Label htmlFor="ccode">Code</Label>
              <Input
                id="ccode"
                placeholder="e.g. EARLYBIRD"
                className="font-mono uppercase"
                value={coupon.code}
                onChange={(e) => setCoupon({ ...coupon, code: e.target.value.toUpperCase() })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ctype">Type</Label>
              <select
                id="ctype"
                className={`${selectClass} w-full`}
                value={coupon.discountType}
                onChange={(e) => setCoupon({ ...coupon, discountType: e.target.value })}
              >
                <option value="PERCENTAGE">% off</option>
                <option value="FLAT">₹ off</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="cval">{coupon.discountType === "PERCENTAGE" ? "Percent" : "Amount (₹)"}</Label>
              <Input
                id="cval"
                type="number"
                min="1"
                step="any"
                value={coupon.discountValue}
                onChange={(e) => setCoupon({ ...coupon, discountValue: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cmax">Max uses</Label>
              <Input
                id="cmax"
                type="number"
                min="1"
                placeholder="∞"
                value={coupon.maxUses}
                onChange={(e) => setCoupon({ ...coupon, maxUses: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cuntil">Valid until</Label>
              <Input
                id="cuntil"
                type="date"
                value={coupon.validUntil}
                onChange={(e) => setCoupon({ ...coupon, validUntil: e.target.value })}
              />
            </div>
            <Button type="submit" size="sm" className="col-span-2 h-10 gap-1.5 md:col-span-6 md:w-fit" disabled={creating}>
              {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Create coupon
            </Button>
          </form>
          <DataTable data={data.coupons} columns={couponColumns} keyExtractor={(c) => c.id} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div>
            <CardTitle>Paid registrations</CardTitle>
            <CardDescription>Only completed payments. Abandoned checkouts aren&apos;t listed.</CardDescription>
          </div>
          <Button variant="outline" size="sm" className="gap-1.5" onClick={exportCsv} disabled={paid === 0}>
            <Download className="h-4 w-4" /> Export CSV
          </Button>
        </CardHeader>
        <CardContent>
          <DataTable data={data.registrations} columns={regColumns} keyExtractor={(r) => r.id} />
        </CardContent>
      </Card>
    </div>
  );
}
