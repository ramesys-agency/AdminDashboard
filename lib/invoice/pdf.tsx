import React from "react";
import { Document, Font, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { formatInvoiceDate, formatMoney, type InvoiceDocument } from "./document";

// Built-in Helvetica has no ₹ glyph, so amounts are printed without a symbol
// and the currency code is carried in the column headers instead.
// Never hyphenate words ("Unit-ed States") — wrap on spaces only.
Font.registerHyphenationCallback((word) => [word]);

const money = (n: number, currency: string) => formatMoney(n, currency, { symbol: false });

const INK = "#0f172a";
const MUTED = "#64748b";
const LINE = "#e2e8f0";
const SOFT = "#f8fafc";
const ACCENT = "#4f46e5";

const STATUS_COLORS: Record<InvoiceDocument["status"], string> = {
  PAID: "#059669",
  PENDING: "#d97706",
  OVERDUE: "#e11d48",
  CANCELLED: "#64748b",
};

const s = StyleSheet.create({
  page: { padding: 36, fontSize: 9, fontFamily: "Helvetica", color: INK, lineHeight: 1.4 },
  row: { flexDirection: "row" },
  between: { flexDirection: "row", justifyContent: "space-between" },
  accentBar: { height: 4, backgroundColor: ACCENT, marginBottom: 18 },
  sellerName: { fontSize: 16, fontFamily: "Helvetica-Bold", lineHeight: 1.2, marginBottom: 4 },
  muted: { color: MUTED },
  bold: { fontFamily: "Helvetica-Bold" },
  title: { fontSize: 20, fontFamily: "Helvetica-Bold", textAlign: "right", letterSpacing: 1, lineHeight: 1.2 },
  copyLabel: { fontSize: 8, color: MUTED, textAlign: "right", marginTop: 4 },
  status: {
    alignSelf: "flex-end",
    marginTop: 8,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 3,
    color: "#ffffff",
    fontSize: 8,
    fontFamily: "Helvetica-Bold",
    letterSpacing: 0.5,
  },
  meta: {
    flexDirection: "row",
    marginTop: 20,
    borderWidth: 1,
    borderColor: LINE,
    borderRadius: 4,
  },
  metaCell: { flex: 1, padding: 8, borderRightWidth: 1, borderRightColor: LINE },
  label: { fontSize: 7, color: MUTED, textTransform: "uppercase", letterSpacing: 0.6, marginBottom: 2 },
  parties: { flexDirection: "row", marginTop: 14, gap: 12 },
  partyBox: { flex: 1, padding: 10, backgroundColor: SOFT, borderRadius: 4 },
  partyName: { fontSize: 11, fontFamily: "Helvetica-Bold", marginBottom: 2 },
  table: { marginTop: 16, borderWidth: 1, borderColor: LINE, borderRadius: 4 },
  thead: { flexDirection: "row", backgroundColor: INK, color: "#ffffff" },
  th: { padding: 6, fontSize: 7.5, fontFamily: "Helvetica-Bold", textTransform: "uppercase", letterSpacing: 0.4 },
  td: { padding: 6 },
  colNo: { width: 24, textAlign: "center" },
  colDesc: { flex: 1 },
  colSac: { width: 52, textAlign: "center" },
  colQty: { width: 40, textAlign: "center" },
  colRate: { width: 74, textAlign: "right" },
  colAmt: { width: 84, textAlign: "right" },
  totalsWrap: { flexDirection: "row", marginTop: 12, gap: 16 },
  words: { flex: 1, padding: 10, backgroundColor: SOFT, borderRadius: 4, alignSelf: "flex-start" },
  totals: { width: 230 },
  totalRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3, paddingHorizontal: 4 },
  grand: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 4,
    paddingVertical: 6,
    paddingHorizontal: 4,
    borderTopWidth: 1.5,
    borderTopColor: INK,
    fontFamily: "Helvetica-Bold",
    fontSize: 11,
  },
  section: { marginTop: 16 },
  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    marginTop: 28,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: LINE,
  },
  signature: { width: 180, alignItems: "center" },
  signLine: { width: "100%", borderTopWidth: 1, borderTopColor: INK, marginTop: 32, paddingTop: 3, textAlign: "center" },
  pageFoot: { position: "absolute", bottom: 20, left: 36, right: 36, textAlign: "center", fontSize: 7, color: MUTED },
});

function MetaCell({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[s.metaCell, last ? { borderRightWidth: 0 } : {}]}>
      <Text style={s.label}>{label}</Text>
      <Text style={s.bold}>{value}</Text>
    </View>
  );
}

export function InvoicePdf({ doc }: { doc: InvoiceDocument }) {
  const { seller, buyer, currency } = doc;
  const contact = [seller.email, seller.phone, seller.website].filter(Boolean).join("  ·  ");
  const buyerContact = [buyer.email, buyer.phone].filter(Boolean);

  return (
    <Document title={`${doc.title} ${doc.number}`} author={seller.name} subject={`${doc.title} for ${buyer.name}`}>
      <Page size="A4" style={s.page}>
        <View style={s.accentBar} fixed />

        {/* Header: supplier + document title */}
        <View style={s.between}>
          <View style={{ maxWidth: 300 }}>
            <Text style={s.sellerName}>{seller.name}</Text>
            {seller.addressLines.map((l) => (
              <Text key={l} style={s.muted}>{l}</Text>
            ))}
            {seller.state && <Text style={s.muted}>{seller.state}, India</Text>}
            {seller.gstin && (
              <Text style={{ marginTop: 4 }}>
                <Text style={s.bold}>GSTIN: </Text>{seller.gstin}
              </Text>
            )}
            {seller.pan && (
              <Text>
                <Text style={s.bold}>PAN: </Text>{seller.pan}
              </Text>
            )}
            {contact && <Text style={[s.muted, { marginTop: 2 }]}>{contact}</Text>}
          </View>
          <View>
            <Text style={s.title}>{doc.title.toUpperCase()}</Text>
            <Text style={s.copyLabel}>{doc.copyLabel}</Text>
            <Text style={[s.status, { backgroundColor: STATUS_COLORS[doc.status] }]}>{doc.status}</Text>
          </View>
        </View>

        {/* Invoice particulars */}
        <View style={s.meta}>
          <MetaCell label="Invoice No." value={doc.number} />
          <MetaCell label="Invoice Date" value={formatInvoiceDate(doc.issueDate)} />
          <MetaCell label="Due Date" value={doc.dueDate ? formatInvoiceDate(doc.dueDate) : "On receipt"} />
          <MetaCell label="Place of Supply" value={doc.placeOfSupply} />
          <MetaCell label="Reverse Charge" value={doc.reverseCharge ? "Yes" : "No"} last />
        </View>

        {/* Parties */}
        <View style={s.parties}>
          <View style={s.partyBox}>
            <Text style={s.label}>Billed To</Text>
            <Text style={s.partyName}>{buyer.name}</Text>
            {buyer.company && <Text>{buyer.company}</Text>}
            {buyer.addressLines.map((l) => (
              <Text key={l}>{l}</Text>
            ))}
            {buyerContact.map((c) => (
              <Text key={c} style={s.muted}>{c}</Text>
            ))}
            {buyer.country && <Text style={s.muted}>{buyer.country}</Text>}
            <Text style={[s.muted, { marginTop: 4 }]}>GSTIN: {buyer.gstin ?? "Unregistered"}</Text>
          </View>
          <View style={s.partyBox}>
            <Text style={s.label}>Supply Details</Text>
            <Text>
              <Text style={s.bold}>Type: </Text>
              {doc.supplyType === "EXPORT"
                ? "Export of services (zero-rated)"
                : doc.supplyType === "INTER_STATE"
                  ? "Inter-state supply"
                  : "Intra-state supply"}
            </Text>
            <Text>
              <Text style={s.bold}>Currency: </Text>{currency}
            </Text>
            <Text>
              <Text style={s.bold}>Reference: </Text>{doc.id}
            </Text>
          </View>
        </View>

        {/* Line items */}
        <View style={s.table}>
          <View style={s.thead}>
            <Text style={[s.th, s.colNo]}>#</Text>
            <Text style={[s.th, s.colDesc]}>Description of Service</Text>
            <Text style={[s.th, s.colSac]}>SAC</Text>
            <Text style={[s.th, s.colQty]}>Qty</Text>
            <Text style={[s.th, s.colRate]}>Rate ({currency})</Text>
            <Text style={[s.th, s.colAmt]}>Taxable ({currency})</Text>
          </View>
          {doc.lines.map((line, i) => (
            <View key={i} style={[s.row, { borderTopWidth: i ? 1 : 0, borderTopColor: LINE }]} wrap={false}>
              <Text style={[s.td, s.colNo]}>{i + 1}</Text>
              <View style={[s.td, s.colDesc]}>
                <Text style={s.bold}>{line.description}</Text>
                {line.detail && <Text style={s.muted}>{line.detail}</Text>}
              </View>
              <Text style={[s.td, s.colSac]}>{line.sac}</Text>
              <Text style={[s.td, s.colQty]}>
                {line.quantity} {line.unit}
              </Text>
              <Text style={[s.td, s.colRate]}>{money(line.rate, currency)}</Text>
              <Text style={[s.td, s.colAmt, s.bold]}>{money(line.taxableValue, currency)}</Text>
            </View>
          ))}
        </View>

        {/* Amount in words + totals */}
        <View style={s.totalsWrap} wrap={false}>
          <View style={s.words}>
            <Text style={s.label}>Amount in Words</Text>
            <Text style={s.bold}>{doc.amountInWords}</Text>
          </View>
          <View style={s.totals}>
            <View style={s.totalRow}>
              <Text style={s.muted}>Taxable Value</Text>
              <Text>{money(doc.taxableValue, currency)}</Text>
            </View>
            {doc.tax.map((t) => (
              <View key={t.label} style={s.totalRow}>
                <Text style={s.muted}>
                  {t.label} @ {t.rate}%
                </Text>
                <Text>{money(t.amount, currency)}</Text>
              </View>
            ))}
            <View style={s.grand}>
              <Text>Total ({currency})</Text>
              <Text>{money(doc.total, currency)}</Text>
            </View>
            <View style={s.totalRow}>
              <Text style={s.muted}>Amount Paid</Text>
              <Text>{money(doc.amountPaid, currency)}</Text>
            </View>
            <View style={s.totalRow}>
              <Text style={s.bold}>Balance Due</Text>
              <Text style={s.bold}>{money(doc.balanceDue, currency)}</Text>
            </View>
          </View>
        </View>

        {doc.notes.length > 0 && (
          <View style={s.section} wrap={false}>
            <Text style={s.label}>Notes</Text>
            {doc.notes.map((n) => (
              <Text key={n}>• {n}</Text>
            ))}
          </View>
        )}

        <View style={s.footer} wrap={false}>
          <View style={{ maxWidth: 300 }}>
            <Text style={s.label}>Declaration</Text>
            <Text style={s.muted}>
              We declare that this invoice shows the actual price of the services described and that all
              particulars are true and correct.
            </Text>
          </View>
          <View style={s.signature}>
            <Text style={s.bold}>For {seller.name}</Text>
            <Text style={s.signLine}>Authorised Signatory</Text>
          </View>
        </View>

        <Text style={s.pageFoot} fixed>
          This is a computer-generated invoice. · {doc.number}
        </Text>
      </Page>
    </Document>
  );
}
