import { NextResponse } from "next/server";
import { withAuth } from "@/lib/api/handler";
import { createWorkshopCoupon } from "@/lib/workshop";

export const POST = withAuth(async (req, { params }) => {
  const { id } = (await params) as { id: string };
  const b = await req.json();
  try {
    const coupon = await createWorkshopCoupon(id, {
      code: String(b.code ?? ""),
      discountType: b.discountType === "FLAT" ? "FLAT" : "PERCENTAGE",
      discountValue: Number(b.discountValue),
      maxUses: b.maxUses ? Math.max(1, parseInt(b.maxUses)) : null,
      validUntil: typeof b.validUntil === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.validUntil) ? b.validUntil : null,
    });
    return NextResponse.json(coupon);
  } catch (err) {
    // Validation / code-collision messages are safe to show to the admin.
    if (err instanceof Error) return NextResponse.json({ error: err.message }, { status: 400 });
    throw err;
  }
});
