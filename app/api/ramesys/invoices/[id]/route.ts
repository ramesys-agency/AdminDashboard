import { NextResponse } from "next/server";
import { withAuth } from "@/lib/api/handler";
import { getInvoiceDocument } from "@/lib/invoice";

export const GET = withAuth(async (req, context) => {
  const { id } = await context.params;
  const result = await getInvoiceDocument(id as string);
  
  if (!result) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }
  
  return NextResponse.json({ ...result.invoice, document: result.document });
});
