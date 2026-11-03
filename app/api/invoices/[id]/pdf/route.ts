import { createElement, type ReactElement } from "react";
import { NextResponse } from "next/server";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { withAuth } from "@/lib/api/handler";
import { getInvoiceDocument } from "@/lib/invoice";
import { InvoicePdf } from "@/lib/invoice/pdf";

export const runtime = "nodejs";

export const GET = withAuth(async (req, { params }) => {
  const { id } = await params;
  const result = await getInvoiceDocument(id as string);

  if (!result) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }

  const { document } = result;
  // InvoicePdf renders a <Document> root, which is what renderToBuffer expects.
  const element = createElement(InvoicePdf, { doc: document }) as unknown as ReactElement<DocumentProps>;
  const pdf = await renderToBuffer(element);
  const filename = `${document.number.replace(/\//g, "-")}.pdf`;

  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
});
