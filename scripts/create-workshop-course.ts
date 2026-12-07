import { PrismaClient } from "@prisma/client";

// Creates (or updates) the "Beyond ChatGPT: Become an AI Power User" workshop as an unlisted Vydhra course,
// so it is sold through the same checkout as courses (/enroll → Razorpay → /payment/verify → invoice + email).
//
//   - Course slug `ai-power-user-workshop`, details.kind = "WORKSHOP" (workshop wording in the confirmation
//     email), details.listed = false (hidden from vydhra.com course lists), details.landingPage = the workshop
//     page (its /courses/<slug> URLs redirect there).
//   - INR price 83.90 → the backend adds 18% GST → ₹99.00 charged, i.e. ₹99 inclusive of taxes.
//   - One batch for the session; its WhatsApp group link is what the confirmation email sends.
//
// Idempotent: re-running updates the same rows. The WhatsApp link is only changed when the env var is set.
//
// Run with:
//   WORKSHOP_WHATSAPP_GROUP_URL="https://chat.whatsapp.com/..." npx tsx --env-file=.env scripts/create-workshop-course.ts

const prisma = new PrismaClient();

const SLUG = "ai-power-user-workshop";
const TITLE = "Beyond ChatGPT: Become an AI Power User";
const PRICE_INR_EXCL_GST = 83.9; // 83.90 + 15.10 GST = 99.00
const BATCH = {
  name: "14 Feb 2027 · 11:00 AM – 1:00 PM IST",
  startDate: new Date("2027-02-14T11:00:00+05:30"),
  endDate: new Date("2027-02-14T13:00:00+05:30"),
};

async function main() {
  const whatsappGroupUrl = process.env.WORKSHOP_WHATSAPP_GROUP_URL?.trim() || undefined;
  if (whatsappGroupUrl && !/^https:\/\/chat\.whatsapp\.com\/\S+$/.test(whatsappGroupUrl)) {
    throw new Error("WORKSHOP_WHATSAPP_GROUP_URL must be a https://chat.whatsapp.com/... invite link");
  }

  const business = await prisma.business.findFirst({ where: { type: "COURSE_SELLING" }, select: { id: true } });
  if (!business) throw new Error("Vydhra business not found");

  const details = {
    kind: "WORKSHOP",
    listed: false,
    landingPage: "/demo/ai-coding-workshop",
    title: TITLE,
    category: "Workshop",
    description: "A 2-hour live online workshop on practical AI: prompting, context, reusable assistants and AI agents.",
  };

  const course = await prisma.course.upsert({
    where: { slug: SLUG },
    create: { businessId: business.id, slug: SLUG, name: TITLE, description: details.description, details },
    update: { name: TITLE, description: details.description, details },
  });

  await prisma.coursePricing.upsert({
    where: { courseId_currency: { courseId: course.id, currency: "INR" } },
    create: { courseId: course.id, currency: "INR", amount: PRICE_INR_EXCL_GST },
    update: { amount: PRICE_INR_EXCL_GST },
  });

  const existing = await prisma.courseBatch.findFirst({ where: { courseId: course.id, name: BATCH.name } });
  const batch = existing
    ? await prisma.courseBatch.update({
        where: { id: existing.id },
        data: { ...BATCH, ...(whatsappGroupUrl && { whatsappGroupUrl }) },
      })
    : await prisma.courseBatch.create({
        data: { courseId: course.id, ...BATCH, status: "UPCOMING", whatsappGroupUrl: whatsappGroupUrl ?? null },
      });

  console.log(`Course ${course.id} (${SLUG}), batch ${batch.id} "${batch.name}"`);
  console.log(`WhatsApp group link: ${batch.whatsappGroupUrl ? "set" : "NOT SET - the confirmation email will have no group link"}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
