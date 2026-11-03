/**
 * Builds a printable invoice document from an Invoice record.
 *
 * Follows the particulars Rule 46 of the CGST Rules, 2017 requires on a tax
 * invoice: supplier name/address/GSTIN, a consecutive invoice number unique
 * per financial year (≤16 chars), date, recipient details, SAC code,
 * description, quantity, taxable value, rate and amount of tax (CGST+SGST
 * for intra-state, IGST for inter-state, zero-rated for exports), place of
 * supply, reverse-charge flag and an authorised signatory.
 *
 * Seller details are not stored in the database — they are read from
 * INVOICE_<VYDHRA|RAMESYS>_* environment variables so the real legal
 * entity, address and GSTIN can be set per deployment (see .env.example).
 *
 * Amount convention: Invoice.amount is the GST-inclusive total actually
 * charged (lib/pricing adds 18% GST to INR orders only; USD orders are
 * export supplies with no GST), so tax is back-computed from the total.
 */

export const GST_RATE = 18;

const round2 = (n: number) => Math.round(n * 100) / 100;

// GST state codes (first two digits of a GSTIN) → state / UT name.
const GST_STATE_CODES: Record<string, string> = {
  "01": "Jammu and Kashmir", "02": "Himachal Pradesh", "03": "Punjab",
  "04": "Chandigarh", "05": "Uttarakhand", "06": "Haryana", "07": "Delhi",
  "08": "Rajasthan", "09": "Uttar Pradesh", "10": "Bihar", "11": "Sikkim",
  "12": "Arunachal Pradesh", "13": "Nagaland", "14": "Manipur", "15": "Mizoram",
  "16": "Tripura", "17": "Meghalaya", "18": "Assam", "19": "West Bengal",
  "20": "Jharkhand", "21": "Odisha", "22": "Chhattisgarh", "23": "Madhya Pradesh",
  "24": "Gujarat", "26": "Dadra and Nagar Haveli and Daman and Diu",
  "27": "Maharashtra", "29": "Karnataka", "30": "Goa", "31": "Lakshadweep",
  "32": "Kerala", "33": "Tamil Nadu", "34": "Puducherry",
  "35": "Andaman and Nicobar Islands", "36": "Telangana", "37": "Andhra Pradesh",
  "38": "Ladakh", "97": "Other Territory",
};

const GSTIN_PATTERN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

type BusinessType = "IT_SERVICES" | "COURSE_SELLING" | "OTHER";

export type InvoiceStatus = "PAID" | "PENDING" | "OVERDUE" | "CANCELLED";
export type SupplyType = "INTRA_STATE" | "INTER_STATE" | "EXPORT";

export type InvoiceParty = {
  name: string;
  company?: string | null;
  addressLines: string[];
  email?: string | null;
  phone?: string | null;
  country?: string | null;
  gstin?: string | null;
  pan?: string | null;
  website?: string | null;
  state?: string | null;
  stateCode?: string | null;
};

export type InvoiceLine = {
  description: string;
  detail: string | null;
  sac: string;
  quantity: number;
  unit: string;
  rate: number;
  taxableValue: number;
};

export type InvoicePaymentEntry = {
  id: string;
  reference: string;
  method: string;
  status: string;
  date: string;
  amount: number;
  currency: string;
};

export type InvoiceDocument = {
  id: string;
  number: string;
  title: "Tax Invoice" | "Invoice";
  copyLabel: string;
  issueDate: string;
  dueDate: string | null;
  status: InvoiceStatus;
  currency: string;
  businessType: BusinessType;
  seller: InvoiceParty;
  buyer: InvoiceParty;
  placeOfSupply: string;
  supplyType: SupplyType;
  reverseCharge: boolean;
  lines: InvoiceLine[];
  taxableValue: number;
  tax: { label: string; rate: number; amount: number }[];
  taxTotal: number;
  total: number;
  amountPaid: number;
  balanceDue: number;
  amountInWords: string;
  payments: InvoicePaymentEntry[];
  notes: string[];
  /** Admin-only configuration problems — never printed on the document. */
  warnings: string[];
};

/** Shape returned by getInvoiceById() in lib/invoice. */
export type InvoiceRecord = {
  id: string;
  invoiceNumber: string;
  amount: number;
  status: string;
  dueDate: Date | null;
  createdAt: Date;
  business: { name: string; type: BusinessType };
  project?: {
    name: string;
    description: string | null;
    client: { name: string; email: string; phone: string | null; company: string | null };
  } | null;
  payments: Array<{
    id: string;
    amount: number;
    currency: string;
    status: string;
    method: string | null;
    razorpayPaymentId: string | null;
    createdAt: Date;
    student?: { name: string; email: string; phone: string | null; country: string | null } | null;
    courseEnrollment?: {
      id: string;
      course: { name: string };
      batch?: { name: string; startDate: Date; endDate: Date } | null;
    } | null;
  }>;
};

// ---------------------------------------------------------------------------
// Seller configuration
// ---------------------------------------------------------------------------

function envKey(type: BusinessType) {
  return type === "COURSE_SELLING" ? "VYDHRA" : type === "IT_SERVICES" ? "RAMESYS" : "OTHER";
}

function readEnv(type: BusinessType, field: string) {
  const value = process.env[`INVOICE_${envKey(type)}_${field}`]?.trim();
  return value ? value : null;
}

export function getSellerProfile(type: BusinessType, businessName: string) {
  const key = envKey(type);
  const gstinRaw = readEnv(type, "GSTIN")?.toUpperCase() ?? null;
  const gstin = gstinRaw && GSTIN_PATTERN.test(gstinRaw) ? gstinRaw : null;
  const stateCode = gstin?.slice(0, 2) ?? readEnv(type, "STATE_CODE");
  const state = (stateCode && GST_STATE_CODES[stateCode]) || readEnv(type, "STATE");

  const warnings: string[] = [];
  const legalName = readEnv(type, "LEGAL_NAME");
  const address = readEnv(type, "ADDRESS");
  if (!legalName) warnings.push(`INVOICE_${key}_LEGAL_NAME is not set — the business name is used instead.`);
  if (!address) warnings.push(`INVOICE_${key}_ADDRESS is not set — the supplier address is blank.`);
  if (!gstinRaw) warnings.push(`INVOICE_${key}_GSTIN is not set — issued as a plain "Invoice" instead of a "Tax Invoice".`);
  else if (!gstin) warnings.push(`INVOICE_${key}_GSTIN "${gstinRaw}" is not a valid 15-character GSTIN.`);
  if (!state) warnings.push(`Supplier state is unknown — set INVOICE_${key}_GSTIN or INVOICE_${key}_STATE.`);

  const seller: InvoiceParty = {
    name: legalName ?? businessName,
    // `|` or a newline separates address lines in a single env var.
    addressLines: address ? address.split(/\s*\|\s*|\\n|\n/).filter(Boolean) : [],
    email: readEnv(type, "EMAIL"),
    phone: readEnv(type, "PHONE"),
    website: readEnv(type, "WEBSITE"),
    gstin,
    pan: readEnv(type, "PAN")?.toUpperCase() ?? gstin?.slice(2, 12) ?? null,
    state,
    stateCode,
    country: "India",
  };

  const derivedPrefix = businessName.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase();

  return {
    seller,
    warnings,
    // SAC 999293: commercial training & coaching; 998314: IT design & development.
    sac: readEnv(type, "SAC") ?? (type === "COURSE_SELLING" ? "999293" : "998314"),
    prefix: (readEnv(type, "PREFIX") ?? derivedPrefix) || "INV",
    lut: readEnv(type, "LUT_ARN"),
  };
}

// ---------------------------------------------------------------------------
// Numbering
// ---------------------------------------------------------------------------

const IST_OFFSET_MS = 330 * 60 * 1000;

/** Indian financial year (April–March, IST) containing `date`. */
export function financialYear(date: Date) {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  const startYear = ist.getUTCMonth() >= 3 ? ist.getUTCFullYear() : ist.getUTCFullYear() - 1;
  // April 1, 00:00 IST expressed in UTC.
  const start = new Date(Date.UTC(startYear, 3, 1) - IST_OFFSET_MS);
  const end = new Date(Date.UTC(startYear + 1, 3, 1) - IST_OFFSET_MS);
  const label = `${String(startYear).slice(2)}-${String(startYear + 1).slice(2)}`;
  return { start, end, label };
}

/** e.g. VYD/26-27/0042 — stays within Rule 46's 16-character limit. Assigned in lib/invoice/numbering. */
export function formatInvoiceNumber(prefix: string, fyLabel: string, sequence: number) {
  return `${prefix.slice(0, 4)}/${fyLabel}/${String(sequence).padStart(4, "0")}`;
}

// ---------------------------------------------------------------------------
// Amount in words
// ---------------------------------------------------------------------------

const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
  "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen",
  "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function belowThousand(n: number): string {
  const parts: string[] = [];
  if (n >= 100) {
    parts.push(`${ONES[Math.floor(n / 100)]} Hundred`);
    n %= 100;
  }
  if (n >= 20) {
    parts.push(TENS[Math.floor(n / 10)] + (n % 10 ? ` ${ONES[n % 10]}` : ""));
  } else if (n > 0) {
    parts.push(ONES[n]);
  }
  return parts.join(" ");
}

function indianWords(n: number): string {
  if (n === 0) return "Zero";
  const parts: string[] = [];
  const crore = Math.floor(n / 1e7);
  if (crore) parts.push(`${indianWords(crore)} Crore`);
  n %= 1e7;
  const lakh = Math.floor(n / 1e5);
  if (lakh) parts.push(`${belowThousand(lakh)} Lakh`);
  n %= 1e5;
  const thousand = Math.floor(n / 1000);
  if (thousand) parts.push(`${belowThousand(thousand)} Thousand`);
  n %= 1000;
  if (n) parts.push(belowThousand(n));
  return parts.join(" ");
}

function internationalWords(n: number): string {
  if (n === 0) return "Zero";
  const scales = ["", "Thousand", "Million", "Billion"];
  const parts: string[] = [];
  let i = 0;
  while (n > 0) {
    const chunk = n % 1000;
    if (chunk) parts.unshift(`${belowThousand(chunk)}${scales[i] ? ` ${scales[i]}` : ""}`);
    n = Math.floor(n / 1000);
    i++;
  }
  return parts.join(" ");
}

export function amountInWords(amount: number, currency: string) {
  const cents = Math.round(round2(amount) * 100);
  const whole = Math.floor(cents / 100);
  const fraction = cents % 100;
  if (currency === "INR") {
    const paise = fraction ? ` and ${belowThousand(fraction)} Paise` : "";
    return `Indian Rupees ${indianWords(whole)}${paise} Only`;
  }
  const name = currency === "USD" ? "US Dollars" : currency;
  const minor = fraction ? ` and ${belowThousand(fraction)} Cents` : "";
  return `${name} ${internationalWords(whole)}${minor} Only`;
}

// ---------------------------------------------------------------------------
// Builder
// ---------------------------------------------------------------------------

const istDay = (d: Date) => Math.floor((d.getTime() + IST_OFFSET_MS) / 86_400_000);

function deriveStatus(status: string, dueDate: Date | null): InvoiceStatus {
  if (status === "PAID" || status === "CANCELLED") return status;
  // Overdue from the day after the due date (IST), so same-day dues aren't flagged.
  if (dueDate && istDay(dueDate) < istDay(new Date())) return "OVERDUE";
  return "PENDING";
}

export function formatInvoiceDate(value: string | Date) {
  return new Date(value).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

export function buildInvoiceDocument(invoice: InvoiceRecord): InvoiceDocument {
  const type = invoice.business.type;
  const isCourse = type === "COURSE_SELLING";
  const profile = getSellerProfile(type, invoice.business.name);

  // Payments come newest-first; the oldest one is the original sale.
  const primary = invoice.payments[invoice.payments.length - 1] ?? null;
  const currency = (primary?.currency ?? "INR").toUpperCase();

  // ---- Buyer -------------------------------------------------------------
  const student = primary?.student ?? null;
  const client = invoice.project?.client ?? null;
  const buyer: InvoiceParty = isCourse
    ? {
        name: student?.name ?? "Unknown student",
        addressLines: [],
        email: student?.email ?? null,
        phone: student?.phone ?? null,
        country: student?.country ?? null,
      }
    : {
        name: client?.name ?? "Unknown client",
        company: client?.company ?? null,
        addressLines: [],
        email: client?.email ?? null,
        phone: client?.phone ?? null,
      };

  // ---- Place of supply & tax treatment -----------------------------------
  // GST is only charged on INR orders (lib/pricing). Non-INR orders are paid
  // by overseas buyers and treated as zero-rated export of services.
  // For unregistered recipients with no address on record, the place of
  // supply is the supplier's location (IGST Act s.12(2)) → intra-state.
  const isExport = currency !== "INR";
  const supplyType: SupplyType = isExport ? "EXPORT" : "INTRA_STATE";
  const { state: sellerState, stateCode } = profile.seller;
  const placeOfSupply = isExport
    ? `Outside India${buyer.country && buyer.country.toLowerCase() !== "india" ? ` (${buyer.country})` : ""}`
    : sellerState
      ? `${sellerState}${stateCode ? ` (${stateCode})` : ""}`
      : "—";

  const total = round2(invoice.amount);
  const taxableValue = isExport ? total : round2(total / (1 + GST_RATE / 100));
  const taxTotal = round2(total - taxableValue);
  const half = round2(taxTotal / 2);
  const tax: InvoiceDocument["tax"] = isExport
    ? [{ label: "IGST", rate: 0, amount: 0 }]
    : [
        { label: "CGST", rate: GST_RATE / 2, amount: half },
        { label: "SGST", rate: GST_RATE / 2, amount: round2(taxTotal - half) },
      ];

  // ---- Line item ---------------------------------------------------------
  const enrollment = primary?.courseEnrollment ?? null;
  const batch = enrollment?.batch ?? null;
  const line: InvoiceLine = {
    description: isCourse
      ? enrollment?.course.name ?? "Course enrollment"
      : invoice.project?.name ?? "Professional services",
    detail: isCourse
      ? batch
        ? `Batch: ${batch.name} (${formatInvoiceDate(batch.startDate)} – ${formatInvoiceDate(batch.endDate)})`
        : "Online course enrollment and platform access"
      : invoice.project?.description || "IT services as per agreement",
    sac: profile.sac,
    quantity: 1,
    unit: "Nos",
    rate: taxableValue,
    taxableValue,
  };

  // ---- Payments ----------------------------------------------------------
  const payments: InvoicePaymentEntry[] = invoice.payments.map((p) => ({
    id: p.id,
    reference: p.razorpayPaymentId ?? p.id,
    method: (p.method ?? "—").replace(/_/g, " "),
    status: p.status,
    date: p.createdAt.toISOString(),
    amount: p.amount,
    currency: p.currency.toUpperCase(),
  }));
  const status = deriveStatus(invoice.status, invoice.dueDate);
  const paidFromPayments = round2(
    payments
      .filter((p) => p.status === "COMPLETED" && p.currency === currency)
      .reduce((sum, p) => sum + p.amount, 0)
  );
  const amountPaid =
    status === "PAID" ? total : status === "CANCELLED" ? 0 : Math.min(paidFromPayments, total);
  const balanceDue = status === "CANCELLED" ? 0 : round2(total - amountPaid);

  // ---- Notes -------------------------------------------------------------
  const notes: string[] = [];
  if (isExport) {
    notes.push(
      profile.lut
        ? `Supply meant for export of services under LUT (ARN ${profile.lut}) without payment of integrated tax.`
        : "Export of services — zero-rated supply under Section 16 of the IGST Act, 2017."
    );
  }
  const settled = payments.find((p) => p.status === "COMPLETED");
  if (status === "PAID" && settled) {
    notes.push(`Payment received via ${settled.method} on ${formatInvoiceDate(settled.date)} — ref. ${settled.reference}.`);
  }
  if (status === "CANCELLED") notes.push("This invoice has been cancelled and is not payable.");

  return {
    id: invoice.id,
    number: invoice.invoiceNumber,
    title: profile.seller.gstin ? "Tax Invoice" : "Invoice",
    copyLabel: "Original for Recipient",
    issueDate: invoice.createdAt.toISOString(),
    dueDate: invoice.dueDate?.toISOString() ?? null,
    status,
    currency,
    businessType: type,
    seller: profile.seller,
    buyer,
    placeOfSupply,
    supplyType,
    reverseCharge: false,
    lines: [line],
    taxableValue,
    tax,
    taxTotal,
    total,
    amountPaid,
    balanceDue,
    amountInWords: amountInWords(total, currency),
    payments,
    notes,
    warnings: profile.warnings,
  };
}

/** Money with grouping per currency (en-IN lakh grouping for INR). */
export function formatMoney(amount: number, currency: string, { symbol = true } = {}) {
  const locale = currency === "INR" ? "en-IN" : "en-US";
  const formatted = amount.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (!symbol) return formatted;
  const symbols: Record<string, string> = { INR: "₹", USD: "$", EUR: "€", GBP: "£" };
  return `${symbols[currency] ?? `${currency} `}${formatted}`;
}
