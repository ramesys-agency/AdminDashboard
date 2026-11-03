import type { TransactionClient } from "@/lib/prisma";
import { financialYear, formatInvoiceNumber, getSellerProfile } from "./document";

/**
 * Reserves the next invoice number for a business in the financial year of
 * `issuedAt`. The counter row is incremented with a single
 * INSERT … ON CONFLICT DO UPDATE, so concurrent checkouts can never receive
 * the same number. Call inside the transaction that creates the invoice so a
 * rolled-back invoice also releases its number.
 */
export async function assignInvoiceNumber(
  db: TransactionClient,
  businessId: string,
  issuedAt: Date = new Date()
) {
  const business = await db.business.findUniqueOrThrow({
    where: { id: businessId },
    select: { name: true, type: true },
  });
  const { prefix } = getSellerProfile(business.type, business.name);
  const fy = financialYear(issuedAt).label;

  const [row] = await db.$queryRaw<{ lastNumber: number }[]>`
    INSERT INTO "InvoiceCounter" ("businessId", "financialYear", "lastNumber", "updatedAt")
    VALUES (${businessId}, ${fy}, 1, NOW())
    ON CONFLICT ("businessId", "financialYear")
    DO UPDATE SET "lastNumber" = "InvoiceCounter"."lastNumber" + 1, "updatedAt" = NOW()
    RETURNING "lastNumber"
  `;

  return formatInvoiceNumber(prefix, fy, row.lastNumber);
}
