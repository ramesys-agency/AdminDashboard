import prisma from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { getVydhraBusinessId } from "@/lib/business";
import { isCodeTaken } from "@/lib/referral";
import { baseFromInclusive, getWorkshopSettings } from "@/lib/workshop/settings";
import { MIN_ORDER_TOTAL, quoteTotals } from "@/lib/pricing";

// A workshop is a Vydhra course with details.kind = "WORKSHOP" and one batch (its session).
// Settings are split across: Course (name), details JSON (switches, display price), CoursePricing (INR base
// price before GST, which is what /enroll charges from) and the CourseBatch (date, seats, WhatsApp link).

const WORKSHOP_WHERE = { details: { path: ["kind"], equals: "WORKSHOP" } } satisfies Prisma.CourseWhereInput;

const asRecord = (d: unknown): Record<string, unknown> =>
  d && typeof d === "object" && !Array.isArray(d) ? (d as Record<string, unknown>) : {};

/** Paid seats only: PENDING (checkout started) and EXPIRED (abandoned) don't hold a seat. */
const PAID = { status: { notIn: ["PENDING", "EXPIRED"] } } satisfies Prisma.CourseEnrollmentWhereInput;

function sessionOf<T extends { startDate: Date }>(batches: T[]): T | null {
  return [...batches].sort((a, b) => b.startDate.getTime() - a.startDate.getTime())[0] ?? null;
}

export async function listWorkshops() {
  const businessId = await getVydhraBusinessId();
  const courses = await prisma.course.findMany({
    where: { businessId, ...WORKSHOP_WHERE },
    include: { pricing: true, batches: true },
    orderBy: { createdAt: "desc" },
  });

  return Promise.all(
    courses.map(async (c) => {
      const batch = sessionOf(c.batches);
      const settings = getWorkshopSettings(c.details);
      const [paid, revenue] = await Promise.all([
        prisma.courseEnrollment.count({ where: { courseId: c.id, ...PAID } }),
        prisma.payment.aggregate({
          where: { courseEnrollment: { courseId: c.id }, status: "COMPLETED" },
          _sum: { amount: true },
        }),
      ]);
      return {
        id: c.id,
        slug: c.slug,
        name: c.name,
        startDate: batch?.startDate ?? null,
        endDate: batch?.endDate ?? null,
        maxSeats: batch?.maxSeats ?? null,
        priceInclTax: settings.priceInclTax,
        registrationOpen: settings.registrationOpen,
        whatsappGroupUrl: batch?.whatsappGroupUrl ?? null,
        paidRegistrations: paid,
        revenue: revenue._sum.amount ?? 0,
      };
    }),
  );
}

export async function getWorkshop(id: string) {
  const businessId = await getVydhraBusinessId();
  const course = await prisma.course.findFirst({
    where: { id, businessId, ...WORKSHOP_WHERE },
    include: {
      pricing: true,
      batches: true,
      coupons: { include: { discounts: true }, orderBy: { createdAt: "desc" } },
    },
  });
  if (!course) return null;

  const batch = sessionOf(course.batches);
  const registrations = await prisma.courseEnrollment.findMany({
    where: { courseId: course.id, ...PAID },
    include: {
      student: { select: { name: true, email: true, phone: true } },
      payments: {
        where: { status: "COMPLETED" },
        select: { amount: true, currency: true, createdAt: true, coupon: { select: { code: true } } },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return {
    id: course.id,
    slug: course.slug,
    name: course.name,
    settings: getWorkshopSettings(course.details),
    basePriceInr: course.pricing.find((p) => p.currency === "INR")?.amount ?? null,
    session: batch && {
      id: batch.id,
      startDate: batch.startDate,
      endDate: batch.endDate,
      maxSeats: batch.maxSeats,
      whatsappGroupUrl: batch.whatsappGroupUrl,
    },
    coupons: course.coupons,
    registrations: registrations.map((e) => ({
      id: e.id,
      name: e.student.name,
      email: e.student.email,
      phone: e.student.phone,
      registeredAt: e.createdAt,
      amount: e.payments[0]?.amount ?? null,
      currency: e.payments[0]?.currency ?? null,
      couponCode: e.payments[0]?.coupon?.code ?? null,
    })),
  };
}

export type WorkshopUpdate = {
  name: string;
  startDate: string; // ISO
  endDate: string; // ISO
  priceInclTax: number;
  maxSeats: number | null;
  whatsappGroupUrl: string | null;
  meetingPlatform: string | null;
  registrationOpen: boolean;
  acceptGeneralCoupons: boolean;
  acceptReferralCodes: boolean;
};

export function validateWorkshopUpdate(body: unknown): { ok: true; data: WorkshopUpdate } | { ok: false; error: string } {
  const b = asRecord(body);
  const name = String(b.name ?? "").trim();
  const start = new Date(String(b.startDate ?? ""));
  const end = new Date(String(b.endDate ?? ""));
  const price = Number(b.priceInclTax);
  const seats = b.maxSeats === null || b.maxSeats === "" || b.maxSeats === undefined ? null : Number(b.maxSeats);
  const wa = typeof b.whatsappGroupUrl === "string" && b.whatsappGroupUrl.trim() ? b.whatsappGroupUrl.trim() : null;
  const platform = typeof b.meetingPlatform === "string" && b.meetingPlatform.trim() ? b.meetingPlatform.trim() : null;

  if (name.length < 3) return { ok: false, error: "Title is too short" };
  if (isNaN(start.getTime()) || isNaN(end.getTime())) return { ok: false, error: "Enter a valid date and time" };
  if (end <= start) return { ok: false, error: "End time must be after the start time" };
  if (!Number.isFinite(price) || price < 1) return { ok: false, error: "Price must be at least ₹1" };
  if (seats !== null && (!Number.isInteger(seats) || seats < 1)) return { ok: false, error: "Seat limit must be a whole number" };
  if (wa && !/^https:\/\/chat\.whatsapp\.com\/\S+$/.test(wa)) {
    return { ok: false, error: "WhatsApp link must look like https://chat.whatsapp.com/…" };
  }

  return {
    ok: true,
    data: {
      name,
      startDate: start.toISOString(),
      endDate: end.toISOString(),
      priceInclTax: Math.round(price * 100) / 100,
      maxSeats: seats,
      whatsappGroupUrl: wa,
      meetingPlatform: platform,
      registrationOpen: b.registrationOpen !== false,
      acceptGeneralCoupons: b.acceptGeneralCoupons === true,
      acceptReferralCodes: b.acceptReferralCodes === true,
    },
  };
}

export async function updateWorkshop(id: string, data: WorkshopUpdate, userId?: string) {
  const businessId = await getVydhraBusinessId();
  return prisma.$transaction(async (tx) => {
    const course = await tx.course.findFirst({
      where: { id, businessId, ...WORKSHOP_WHERE },
      include: { batches: true },
    });
    if (!course) throw new Error("Workshop not found");

    const details = {
      ...asRecord(course.details),
      title: data.name,
      priceInclTax: data.priceInclTax,
      registrationOpen: data.registrationOpen,
      acceptGeneralCoupons: data.acceptGeneralCoupons,
      acceptReferralCodes: data.acceptReferralCodes,
      meetingPlatform: data.meetingPlatform,
    };
    await tx.course.update({ where: { id }, data: { name: data.name, details, updatedBy: userId } });

    // /enroll charges base + 18% GST, so store the base that totals exactly the inclusive price.
    const base = baseFromInclusive(data.priceInclTax);
    await tx.coursePricing.upsert({
      where: { courseId_currency: { courseId: id, currency: "INR" } },
      create: { courseId: id, currency: "INR", amount: base },
      update: { amount: base },
    });

    const batchData = {
      name: sessionName(new Date(data.startDate), new Date(data.endDate)),
      startDate: new Date(data.startDate),
      endDate: new Date(data.endDate),
      maxSeats: data.maxSeats,
      whatsappGroupUrl: data.whatsappGroupUrl,
      updatedBy: userId,
    };
    const batch = sessionOf(course.batches);
    const saved = batch
      ? await tx.courseBatch.update({ where: { id: batch.id }, data: batchData })
      : await tx.courseBatch.create({ data: { ...batchData, courseId: id, status: "UPCOMING", createdBy: userId } });
    // Batch pricing would override the course price at checkout; workshops are priced on the course only.
    await tx.batchPricing.deleteMany({ where: { batchId: saved.id } });

    return { id };
  });
}

/** e.g. "14 Feb 2027 · 11:00 AM – 1:00 PM IST" (shown in the confirmation email). */
export function sessionName(start: Date, end: Date) {
  const tz = { timeZone: "Asia/Kolkata" } as const;
  const day = start.toLocaleDateString("en-GB", { ...tz, day: "numeric", month: "short", year: "numeric" });
  const t = (d: Date) => d.toLocaleTimeString("en-US", { ...tz, hour: "numeric", minute: "2-digit" });
  return `${day} · ${t(start)} – ${t(end)} IST`;
}

export async function createWorkshopCoupon(
  workshopId: string,
  input: { code: string; discountType: "PERCENTAGE" | "FLAT"; discountValue: number; maxUses: number | null; validUntil: string | null },
) {
  const businessId = await getVydhraBusinessId();
  const course = await prisma.course.findFirst({ where: { id: workshopId, businessId, ...WORKSHOP_WHERE } });
  if (!course) throw new Error("Workshop not found");

  const code = input.code.toUpperCase().trim();
  if (!/^[A-Z0-9_-]{3,30}$/.test(code)) throw new Error("Code must be 3–30 letters, numbers, - or _");
  if (await isCodeTaken(code)) {
    throw new Error(`Code "${code}" is already in use by an agent, coupon, or student referral code`);
  }

  // The checkout can't take a ₹0 order, so a coupon must leave something to pay.
  const price = getWorkshopSettings(course.details).priceInclTax ?? 0;
  if (!(input.discountValue > 0)) throw new Error("Discount must be more than 0");
  if (input.discountType === "PERCENTAGE" && input.discountValue >= 100) {
    throw new Error("Percentage discount must be below 100%");
  }
  if (price) {
    // The gateway's minimum order is ₹1, so the discounted price incl. GST must stay at or above it.
    const base = baseFromInclusive(price);
    const discount = input.discountType === "PERCENTAGE" ? (base * input.discountValue) / 100 : input.discountValue;
    if (quoteTotals(base, Math.min(discount, base), "INR").total < MIN_ORDER_TOTAL) {
      throw new Error("This discount takes the price below ₹1, the minimum for online payment");
    }
  }

  return prisma.coupon.create({
    data: {
      code,
      businessId,
      courseId: course.id,
      maxUses: input.maxUses,
      // Date-only input: valid through the end of that day in IST.
      validUntil: input.validUntil ? new Date(`${input.validUntil}T23:59:59+05:30`) : null,
      discounts: {
        create: { currency: "INR", discountType: input.discountType, discountValue: input.discountValue },
      },
    },
    include: { discounts: true },
  });
}

/** Deletes an unused workshop coupon; one that has been used is expired instead so its payments keep their link. */
export async function removeWorkshopCoupon(workshopId: string, couponId: string) {
  const coupon = await prisma.coupon.findFirst({
    where: { id: couponId, courseId: workshopId },
    include: { _count: { select: { payments: true } } },
  });
  if (!coupon) throw new Error("Coupon not found");
  if (coupon._count.payments > 0) {
    await prisma.coupon.update({ where: { id: couponId }, data: { validUntil: new Date() } });
    return { expired: true };
  }
  await prisma.coupon.delete({ where: { id: couponId } });
  return { deleted: true };
}
