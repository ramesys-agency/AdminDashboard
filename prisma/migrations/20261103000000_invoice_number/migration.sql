-- Stored, consecutive invoice numbers (Rule 46, CGST Rules 2017):
-- <PREFIX>/<FY>/<NNNN>, e.g. VYD/26-27/0001, unique per business per
-- Indian financial year (April–March, IST).

-- CreateTable
CREATE TABLE "InvoiceCounter" (
    "businessId" TEXT NOT NULL,
    "financialYear" TEXT NOT NULL,
    "lastNumber" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InvoiceCounter_pkey" PRIMARY KEY ("businessId","financialYear")
);

-- AddForeignKey
ALTER TABLE "InvoiceCounter" ADD CONSTRAINT "InvoiceCounter_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AlterTable: nullable first so existing rows can be backfilled
ALTER TABLE "Invoice" ADD COLUMN "invoiceNumber" TEXT;

-- Backfill: number existing invoices in creation order within each business
-- and financial year. Prefix mirrors the app default (first three letters of
-- the business name) — the INVOICE_*_PREFIX env override only applies to new
-- invoices, since issued numbers must never change.
WITH numbered AS (
    SELECT
        i."id",
        COALESCE(NULLIF(UPPER(LEFT(REGEXP_REPLACE(b."name", '[^A-Za-z]', '', 'g'), 3)), ''), 'INV') AS prefix,
        fy.label AS fy_label,
        ROW_NUMBER() OVER (
            PARTITION BY i."businessId", fy.label
            ORDER BY i."createdAt", i."id"
        ) AS seq
    FROM "Invoice" i
    JOIN "Business" b ON b."id" = i."businessId"
    CROSS JOIN LATERAL (
        SELECT CASE
            WHEN EXTRACT(MONTH FROM i."createdAt" + INTERVAL '5 hours 30 minutes') >= 4
                THEN EXTRACT(YEAR FROM i."createdAt" + INTERVAL '5 hours 30 minutes')::INT
            ELSE EXTRACT(YEAR FROM i."createdAt" + INTERVAL '5 hours 30 minutes')::INT - 1
        END AS start_year
    ) sy
    CROSS JOIN LATERAL (
        SELECT LPAD((sy.start_year % 100)::TEXT, 2, '0') || '-' ||
               LPAD(((sy.start_year + 1) % 100)::TEXT, 2, '0') AS label
    ) fy
)
UPDATE "Invoice" i
SET "invoiceNumber" = n.prefix || '/' || n.fy_label || '/' ||
    CASE WHEN n.seq < 10000 THEN LPAD(n.seq::TEXT, 4, '0') ELSE n.seq::TEXT END
FROM numbered n
WHERE n."id" = i."id";

-- Seed counters so new invoices continue after the backfilled ones.
INSERT INTO "InvoiceCounter" ("businessId", "financialYear", "lastNumber", "updatedAt")
SELECT
    "businessId",
    SPLIT_PART("invoiceNumber", '/', 2),
    MAX(SPLIT_PART("invoiceNumber", '/', 3)::INT),
    CURRENT_TIMESTAMP
FROM "Invoice"
GROUP BY "businessId", SPLIT_PART("invoiceNumber", '/', 2);

-- AlterTable
ALTER TABLE "Invoice" ALTER COLUMN "invoiceNumber" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_invoiceNumber_key" ON "Invoice"("invoiceNumber");
