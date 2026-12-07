import { NextResponse } from "next/server";
import { getUsdToInrRate } from "@/lib/exchange";
import { resolveCodeAndQuote } from "@/lib/pricing";
import prisma from "@/lib/prisma";
import { getVydhraBusinessId } from "@/lib/business";
import { resolvePrice } from "@/lib/exchange";
import { isWorkshopDetails } from "@/lib/workshop/settings";

// Preview endpoint for the checkout UI. Uses the SAME quote function as
// /enroll (order creation), so the discount/GST/total shown here always
// matches the amount Razorpay will charge.
export async function POST(req: Request) {
  try {
    const { code, amount, currency = "USD", email, courseSlug } = await req.json();

    if (!code) {
      return NextResponse.json({ error: "Coupon code is required" }, { status: 400 });
    }

    const usdToInrRate = await getUsdToInrRate();

    // With a course slug, course-scoped / workshop code rules apply. Without one, course-scoped
    // coupons are rejected and the client amount is used (preview only).
    let basePrice = Number(amount) || 0;
    let course: { id: string; details: unknown } | null = null;
    if (courseSlug) {
      const found = await prisma.course.findFirst({
        where: { businessId: await getVydhraBusinessId(), slug: String(courseSlug) },
        include: { pricing: true },
      });
      if (!found) {
        return NextResponse.json({ valid: false, error: "Course not found" });
      }
      course = { id: found.id, details: found.details };
      // Workshops have one price on the course, so take it from the DB. Courses can be priced per batch,
      // so their preview keeps the client's amount (the real charge is still computed at /enroll).
      if (isWorkshopDetails(found.details)) {
        basePrice = resolvePrice(found.pricing, String(currency), usdToInrRate) ?? basePrice;
      }
    }

    const quote = await resolveCodeAndQuote({
      code: String(code),
      basePrice,
      currency: String(currency),
      email,
      usdToInrRate,
      course,
    });

    if (!quote.valid) {
      return NextResponse.json({ valid: false, error: quote.error });
    }

    return NextResponse.json({
      valid: true,
      ...(quote.kind === "referral"
        ? { referral: true, referrerStudentId: quote.referrerStudentId }
        : { couponId: quote.couponId }),
      code: quote.code,
      currency,
      discountType: quote.discountType,
      discountValue: quote.discountValue,
      discountAmount: quote.discountAmount,
      // Discounted subtotal before GST — kept for backward compatibility.
      finalAmount: quote.subtotal,
      // GST-inclusive numbers; matches the Razorpay order amount at /enroll.
      gstAmount: quote.gstAmount,
      totalAmount: quote.total,
    });
  } catch (error: unknown) {
    console.error("[PUBLIC /coupon/validate] Error:", error);
    const message = error instanceof Error ? error.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
