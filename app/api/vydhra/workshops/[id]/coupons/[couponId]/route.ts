import { NextResponse } from "next/server";
import { withAuth } from "@/lib/api/handler";
import { removeWorkshopCoupon } from "@/lib/workshop";

export const DELETE = withAuth(async (_req, { params }) => {
  const { id, couponId } = (await params) as { id: string; couponId: string };
  try {
    return NextResponse.json(await removeWorkshopCoupon(id, couponId));
  } catch (err) {
    if (err instanceof Error && err.message === "Coupon not found") {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    throw err;
  }
});
