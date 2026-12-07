import nodemailer from "nodemailer";

export const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT) || 587,
  secure: process.env.SMTP_SECURE === "true",
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

export interface EnrollmentEmailData {
  studentName: string;
  studentEmail: string;
  courseName: string;
  amount: number;
  currency: string;
  currencySymbol: string;
  razorpayPaymentId: string;
  paidAt: Date;
  whatsappGroupUrl?: string | null;
  batchName?: string | null;
  /** Workshop purchase: "seat confirmed" wording, batch shown as the session, and only the batch's own group link. */
  isWorkshop?: boolean;
  /** The student's own referral code — renders the Refer & Earn section when set */
  referralCode?: string | null;
  /** Human-readable discount the referred friend gets, e.g. "10%" or "$10" */
  referralDiscountText?: string | null;
  /** Human-readable commission the student earns per referral, e.g. "10% of the course fee" */
  referralCommissionText?: string | null;
}

function currencySymbolFor(currency: string): string {
  const map: Record<string, string> = { USD: "$", INR: "₹", EUR: "€", GBP: "£", AED: "د.إ" };
  return map[currency.toUpperCase()] ?? currency;
}

export async function sendEnrollmentConfirmationEmail(data: EnrollmentEmailData) {
  const symbol = data.currencySymbol || currencySymbolFor(data.currency);
  const paidDate = new Date(data.paidAt).toLocaleString("en-US", {
    dateStyle: "long",
    timeStyle: "short",
  });

  // A workshop must never fall back to the general course group: its batch carries its own group link.
  const resolvedWhatsappUrl = data.isWorkshop
    ? data.whatsappGroupUrl || null
    : data.whatsappGroupUrl || process.env.WHATSAPP_GROUP_URL || null;
  const whatsappSection = resolvedWhatsappUrl
    ? `
      <tr>
        <td style="padding: 24px 32px; background: #f0fdf4; border-top: 1px solid #dcfce7;">
          <table width="100%" cellpadding="0" cellspacing="0">
            <tr>
              <td>
                <p style="margin: 0 0 4px 0; font-size: 12px; font-weight: 700; color: #16a34a; text-transform: uppercase; letter-spacing: 0.08em;">${data.isWorkshop ? "Join the Workshop WhatsApp Group" : "Join Your Batch Community"}</p>
                <p style="margin: 0 0 16px 0; font-size: 14px; color: #374151;">${data.isWorkshop ? "The session joining details and any updates are shared in this group. Please join before the workshop." : "Connect with your batchmates and get course updates on WhatsApp."}</p>
                <a href="${resolvedWhatsappUrl}" style="display: inline-block; background: #25d366; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 14px; padding: 12px 24px; border-radius: 8px;">
                  Join WhatsApp Group →
                </a>
              </td>
            </tr>
          </table>
        </td>
      </tr>`
    : "";

  const referralSection = data.referralCode
    ? `
      <tr>
        <td style="padding: 24px 32px; background: #fff7ed; border-top: 1px solid #ffedd5;">
          <table width="100%" cellpadding="0" cellspacing="0">
            <tr>
              <td>
                <p style="margin: 0 0 4px 0; font-size: 12px; font-weight: 700; color: #ea580c; text-transform: uppercase; letter-spacing: 0.08em;">🎁 Refer & Earn</p>
                <p style="margin: 0 0 16px 0; font-size: 14px; color: #374151; line-height: 1.6;">
                  You're now part of the Vydhra referral program! Share your personal referral code with friends —
                  ${data.referralDiscountText ? `they get <strong style="color: #111827;">${data.referralDiscountText} off</strong> their course, and ` : ""}you earn${data.referralCommissionText ? ` <strong style="color: #111827;">${data.referralCommissionText}</strong>` : " a reward"} every time someone enrolls with your code.
                </p>
                <div style="background: #ffffff; border: 2px dashed #fdba74; border-radius: 10px; padding: 14px 20px; text-align: center; margin-bottom: 12px;">
                  <p style="margin: 0 0 2px 0; font-size: 11px; font-weight: 700; color: #9ca3af; text-transform: uppercase; letter-spacing: 0.1em;">Your Referral Code</p>
                  <p style="margin: 0; font-size: 22px; font-weight: 900; color: #ea580c; font-family: monospace; letter-spacing: 0.05em;">${data.referralCode}</p>
                </div>
                <p style="margin: 0; font-size: 13px; color: #6b7280; line-height: 1.6;">
                  <strong style="color: #374151;">How it works:</strong> your friend enters the code
                  <strong style="color: #ea580c; font-family: monospace;">${data.referralCode}</strong>
                  in the "coupon or referral code" field at checkout on vydhra.com. Once their payment completes,
                  your reward is credited automatically and we'll email you the details.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>`
    : "";

  const batchRow = data.batchName
    ? `<tr><td style="padding: 10px 0; border-bottom: 1px solid #f3f4f6;"><span style="font-size: 13px; color: #6b7280; font-weight: 500;">${data.isWorkshop ? "Session" : "Batch"}</span></td><td style="padding: 10px 0; border-bottom: 1px solid #f3f4f6; text-align: right;"><span style="font-size: 13px; color: #111827; font-weight: 600;">${data.batchName}</span></td></tr>`
    : "";

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>Enrollment Confirmed – Vydhra</title>
</head>
<body style="margin: 0; padding: 0; background: #f9fafb; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background: #f9fafb; padding: 40px 20px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="max-width: 600px; width: 100%;">

          <!-- Header -->
          <tr>
            <td style="background: linear-gradient(135deg, #ea580c 0%, #f97316 100%); border-radius: 16px 16px 0 0; padding: 40px 32px; text-align: center;">
              <p style="margin: 0 0 8px 0; font-size: 28px; font-weight: 900; color: #ffffff; letter-spacing: -0.5px;">VYDHRA</p>
              <div style="display: inline-block; background: rgba(255,255,255,0.2); border-radius: 100px; padding: 6px 20px; margin-top: 8px;">
                <p style="margin: 0; font-size: 12px; font-weight: 700; color: #ffffff; text-transform: uppercase; letter-spacing: 0.1em;">${data.isWorkshop ? "✓ Seat Confirmed" : "✓ Enrollment Confirmed"}</p>
              </div>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="background: #ffffff; padding: 40px 32px;">
              <h1 style="margin: 0 0 8px 0; font-size: 26px; font-weight: 800; color: #111827;">${data.isWorkshop ? `You're in, ${data.studentName}! 🎉` : `You're enrolled, ${data.studentName}! 🎉`}</h1>
              <p style="margin: 0 0 32px 0; font-size: 15px; color: #6b7280; line-height: 1.6;">
                Your payment was successful and your spot in <strong style="color: #111827;">${data.courseName}</strong> is confirmed. We're excited to have you on board!
              </p>

              <!-- Order Details -->
              <div style="background: #f9fafb; border-radius: 12px; padding: 24px; margin-bottom: 32px;">
                <p style="margin: 0 0 16px 0; font-size: 11px; font-weight: 700; color: #9ca3af; text-transform: uppercase; letter-spacing: 0.1em;">Order Details</p>
                <table width="100%" cellpadding="0" cellspacing="0">
                  <tr>
                    <td style="padding: 10px 0; border-bottom: 1px solid #f3f4f6;"><span style="font-size: 13px; color: #6b7280; font-weight: 500;">Course</span></td>
                    <td style="padding: 10px 0; border-bottom: 1px solid #f3f4f6; text-align: right;"><span style="font-size: 13px; color: #111827; font-weight: 600;">${data.courseName}</span></td>
                  </tr>
                  ${batchRow}
                  <tr>
                    <td style="padding: 10px 0; border-bottom: 1px solid #f3f4f6;"><span style="font-size: 13px; color: #6b7280; font-weight: 500;">Payment Date</span></td>
                    <td style="padding: 10px 0; border-bottom: 1px solid #f3f4f6; text-align: right;"><span style="font-size: 13px; color: #111827; font-weight: 600;">${paidDate}</span></td>
                  </tr>
                  <tr>
                    <td style="padding: 10px 0; border-bottom: 1px solid #f3f4f6;"><span style="font-size: 13px; color: #6b7280; font-weight: 500;">Payment ID</span></td>
                    <td style="padding: 10px 0; border-bottom: 1px solid #f3f4f6; text-align: right;"><span style="font-size: 12px; color: #6b7280; font-family: monospace;">${data.razorpayPaymentId}</span></td>
                  </tr>
                  <tr>
                    <td style="padding: 14px 0 0 0;"><span style="font-size: 14px; color: #111827; font-weight: 700;">Amount Paid</span></td>
                    <td style="padding: 14px 0 0 0; text-align: right;"><span style="font-size: 22px; color: #ea580c; font-weight: 900;">${symbol}${data.amount.toLocaleString("en-US")}</span></td>
                  </tr>
                </table>
              </div>

              <p style="margin: 0; font-size: 14px; color: #6b7280; line-height: 1.6;">
                If you have any questions, reply to this email or reach us at
                <a href="mailto:support@vydhra.com" style="color: #ea580c; font-weight: 600; text-decoration: none;">support@vydhra.com</a>.
              </p>
            </td>
          </tr>

          <!-- WhatsApp Section -->
          ${whatsappSection}

          <!-- Refer & Earn Section -->
          ${referralSection}

          <!-- Footer -->
          <tr>
            <td style="background: #f9fafb; border-radius: 0 0 16px 16px; padding: 24px 32px; text-align: center; border-top: 1px solid #f3f4f6;">
              <p style="margin: 0; font-size: 12px; color: #9ca3af;">© ${new Date().getFullYear()} Vydhra. All rights reserved.</p>
              <p style="margin: 4px 0 0 0; font-size: 12px; color: #9ca3af;">Keep this email as proof of your enrollment.</p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  await transporter.sendMail({
    from: `"Vydhra" <${process.env.SMTP_FROM || process.env.SMTP_USER}>`,
    to: data.studentEmail,
    subject: data.isWorkshop
      ? `Your seat is confirmed: ${data.courseName} – Vydhra`
      : `You're enrolled in ${data.courseName} – Vydhra`,
    html,
  });
}

export interface ReferralEarningEmailData {
  recipientName: string;
  recipientEmail: string;
  recipientType: "agent" | "student";
  referralCode: string;
  buyerName: string;
  courseName: string;
  saleAmount: number;
  saleCurrency: string;
  /** Credited earning in USD (earnings are tracked in USD) */
  earningAmount: number;
  /** Lifetime earnings in USD after this credit */
  totalEarned: number;
  paidAt: Date;
}

export async function sendReferralEarningEmail(data: ReferralEarningEmailData) {
  const saleSymbol = currencySymbolFor(data.saleCurrency);
  const earning = data.earningAmount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const totalEarned = data.totalEarned.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const paidDate = new Date(data.paidAt).toLocaleString("en-US", {
    dateStyle: "long",
    timeStyle: "short",
  });

  const payoutNote =
    data.recipientType === "agent"
      ? "Your earnings are settled by the Vydhra team as per your payout schedule."
      : "Your referral earnings are tracked by the Vydhra team and paid out periodically. Reply to this email for any payout questions.";

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>Referral Reward Earned – Vydhra</title>
</head>
<body style="margin: 0; padding: 0; background: #f9fafb; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background: #f9fafb; padding: 40px 20px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="max-width: 600px; width: 100%;">

          <!-- Header -->
          <tr>
            <td style="background: linear-gradient(135deg, #ea580c 0%, #f97316 100%); border-radius: 16px 16px 0 0; padding: 40px 32px; text-align: center;">
              <p style="margin: 0 0 8px 0; font-size: 28px; font-weight: 900; color: #ffffff; letter-spacing: -0.5px;">VYDHRA</p>
              <div style="display: inline-block; background: rgba(255,255,255,0.2); border-radius: 100px; padding: 6px 20px; margin-top: 8px;">
                <p style="margin: 0; font-size: 12px; font-weight: 700; color: #ffffff; text-transform: uppercase; letter-spacing: 0.1em;">🎁 Referral Reward Earned</p>
              </div>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="background: #ffffff; padding: 40px 32px;">
              <h1 style="margin: 0 0 8px 0; font-size: 26px; font-weight: 800; color: #111827;">You just earned $${earning}, ${data.recipientName}! 🎉</h1>
              <p style="margin: 0 0 32px 0; font-size: 15px; color: #6b7280; line-height: 1.6;">
                <strong style="color: #111827;">${data.buyerName}</strong> enrolled in
                <strong style="color: #111827;">${data.courseName}</strong> using your referral code
                <strong style="color: #ea580c; font-family: monospace;">${data.referralCode}</strong>.
              </p>

              <!-- Referral Details -->
              <div style="background: #f9fafb; border-radius: 12px; padding: 24px; margin-bottom: 32px;">
                <p style="margin: 0 0 16px 0; font-size: 11px; font-weight: 700; color: #9ca3af; text-transform: uppercase; letter-spacing: 0.1em;">Referral Details</p>
                <table width="100%" cellpadding="0" cellspacing="0">
                  <tr>
                    <td style="padding: 10px 0; border-bottom: 1px solid #f3f4f6;"><span style="font-size: 13px; color: #6b7280; font-weight: 500;">Enrolled By</span></td>
                    <td style="padding: 10px 0; border-bottom: 1px solid #f3f4f6; text-align: right;"><span style="font-size: 13px; color: #111827; font-weight: 600;">${data.buyerName}</span></td>
                  </tr>
                  <tr>
                    <td style="padding: 10px 0; border-bottom: 1px solid #f3f4f6;"><span style="font-size: 13px; color: #6b7280; font-weight: 500;">Course</span></td>
                    <td style="padding: 10px 0; border-bottom: 1px solid #f3f4f6; text-align: right;"><span style="font-size: 13px; color: #111827; font-weight: 600;">${data.courseName}</span></td>
                  </tr>
                  <tr>
                    <td style="padding: 10px 0; border-bottom: 1px solid #f3f4f6;"><span style="font-size: 13px; color: #6b7280; font-weight: 500;">Referral Code Used</span></td>
                    <td style="padding: 10px 0; border-bottom: 1px solid #f3f4f6; text-align: right;"><span style="font-size: 12px; color: #6b7280; font-family: monospace;">${data.referralCode}</span></td>
                  </tr>
                  <tr>
                    <td style="padding: 10px 0; border-bottom: 1px solid #f3f4f6;"><span style="font-size: 13px; color: #6b7280; font-weight: 500;">Purchase Amount</span></td>
                    <td style="padding: 10px 0; border-bottom: 1px solid #f3f4f6; text-align: right;"><span style="font-size: 13px; color: #111827; font-weight: 600;">${saleSymbol}${data.saleAmount.toLocaleString("en-US")}</span></td>
                  </tr>
                  <tr>
                    <td style="padding: 10px 0; border-bottom: 1px solid #f3f4f6;"><span style="font-size: 13px; color: #6b7280; font-weight: 500;">Purchase Date</span></td>
                    <td style="padding: 10px 0; border-bottom: 1px solid #f3f4f6; text-align: right;"><span style="font-size: 13px; color: #111827; font-weight: 600;">${paidDate}</span></td>
                  </tr>
                  <tr>
                    <td style="padding: 14px 0 0 0;"><span style="font-size: 14px; color: #111827; font-weight: 700;">Your Earning</span></td>
                    <td style="padding: 14px 0 0 0; text-align: right;"><span style="font-size: 22px; color: #ea580c; font-weight: 900;">+$${earning}</span></td>
                  </tr>
                </table>
              </div>

              <!-- Total earned banner -->
              <div style="background: #f0fdf4; border: 1px solid #dcfce7; border-radius: 12px; padding: 16px 24px; margin-bottom: 32px; text-align: center;">
                <p style="margin: 0; font-size: 13px; color: #374151;">
                  Total referral earnings to date:
                  <strong style="color: #16a34a; font-size: 16px;">$${totalEarned}</strong>
                </p>
              </div>

              <p style="margin: 0 0 16px 0; font-size: 14px; color: #6b7280; line-height: 1.6;">${payoutNote}</p>
              <p style="margin: 0; font-size: 14px; color: #6b7280; line-height: 1.6;">
                Keep sharing your code <strong style="color: #ea580c; font-family: monospace;">${data.referralCode}</strong> to earn more!
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background: #f9fafb; border-radius: 0 0 16px 16px; padding: 24px 32px; text-align: center; border-top: 1px solid #f3f4f6;">
              <p style="margin: 0; font-size: 12px; color: #9ca3af;">© ${new Date().getFullYear()} Vydhra. All rights reserved.</p>
              <p style="margin: 4px 0 0 0; font-size: 12px; color: #9ca3af;">Questions? Reach us at <a href="mailto:support@vydhra.com" style="color: #ea580c; text-decoration: none;">support@vydhra.com</a></p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  await transporter.sendMail({
    from: `"Vydhra" <${process.env.SMTP_FROM || process.env.SMTP_USER}>`,
    to: data.recipientEmail,
    subject: `You earned $${earning} – ${data.buyerName} enrolled with your referral code`,
    html,
  });
}

export interface ContactEmailData {
  name: string;
  email: string;
  phone?: string;
  message: string;
  submittedAt: Date;
}

export async function sendContactNotificationEmail(data: ContactEmailData) {
  const submittedAt = new Date(data.submittedAt).toLocaleString("en-US", {
    dateStyle: "long",
    timeStyle: "short",
  });

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>New Contact Enquiry – Vydhra</title>
</head>
<body style="margin: 0; padding: 0; background: #f9fafb; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background: #f9fafb; padding: 40px 20px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="max-width: 600px; width: 100%;">
          <tr>
            <td style="background: linear-gradient(135deg, #ea580c 0%, #f97316 100%); border-radius: 16px 16px 0 0; padding: 32px; text-align: center;">
              <p style="margin: 0 0 8px 0; font-size: 26px; font-weight: 900; color: #ffffff; letter-spacing: -0.5px;">VYDHRA</p>
              <p style="margin: 0; font-size: 13px; font-weight: 600; color: rgba(255,255,255,0.85); text-transform: uppercase; letter-spacing: 0.08em;">New Contact Enquiry</p>
            </td>
          </tr>
          <tr>
            <td style="background: #ffffff; padding: 40px 32px;">
              <p style="margin: 0 0 24px 0; font-size: 15px; color: #374151; line-height: 1.6;">
                Someone submitted the contact form on <strong>vydhra.com</strong>. Here are the details:
              </p>
              <div style="background: #f9fafb; border-radius: 12px; padding: 24px; margin-bottom: 24px;">
                <table width="100%" cellpadding="0" cellspacing="0">
                  <tr>
                    <td style="padding: 10px 0; border-bottom: 1px solid #f3f4f6; width: 35%;"><span style="font-size: 13px; color: #6b7280; font-weight: 500;">Name</span></td>
                    <td style="padding: 10px 0; border-bottom: 1px solid #f3f4f6;"><span style="font-size: 13px; color: #111827; font-weight: 600;">${data.name}</span></td>
                  </tr>
                  <tr>
                    <td style="padding: 10px 0; border-bottom: 1px solid #f3f4f6;"><span style="font-size: 13px; color: #6b7280; font-weight: 500;">Email</span></td>
                    <td style="padding: 10px 0; border-bottom: 1px solid #f3f4f6;"><a href="mailto:${data.email}" style="font-size: 13px; color: #ea580c; font-weight: 600; text-decoration: none;">${data.email}</a></td>
                  </tr>
                  ${data.phone ? `<tr>
                    <td style="padding: 10px 0; border-bottom: 1px solid #f3f4f6;"><span style="font-size: 13px; color: #6b7280; font-weight: 500;">Phone</span></td>
                    <td style="padding: 10px 0; border-bottom: 1px solid #f3f4f6;"><span style="font-size: 13px; color: #111827; font-weight: 600;">${data.phone}</span></td>
                  </tr>` : ""}
                  <tr>
                    <td style="padding: 10px 0;"><span style="font-size: 13px; color: #6b7280; font-weight: 500;">Submitted</span></td>
                    <td style="padding: 10px 0;"><span style="font-size: 13px; color: #111827; font-weight: 600;">${submittedAt}</span></td>
                  </tr>
                </table>
              </div>
              <div style="background: #fff7ed; border-left: 4px solid #ea580c; border-radius: 0 8px 8px 0; padding: 16px 20px;">
                <p style="margin: 0 0 8px 0; font-size: 11px; font-weight: 700; color: #9a3412; text-transform: uppercase; letter-spacing: 0.08em;">Message</p>
                <p style="margin: 0; font-size: 14px; color: #374151; line-height: 1.7;">${data.message.replace(/\n/g, "<br/>")}</p>
              </div>
            </td>
          </tr>
          <tr>
            <td style="background: #f9fafb; border-radius: 0 0 16px 16px; padding: 20px 32px; text-align: center; border-top: 1px solid #f3f4f6;">
              <p style="margin: 0; font-size: 12px; color: #9ca3af;">This is an automated notification from vydhra.com</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  await transporter.sendMail({
    from: `"Vydhra Contact Form" <${process.env.SMTP_FROM || process.env.SMTP_USER}>`,
    to: "info@vydhra.com",
    replyTo: data.email,
    subject: `New Enquiry from ${data.name} – Vydhra Contact Form`,
    html,
  });
}

export interface AgentApplicationEmailData {
  name: string;
  email: string;
  phone: string;
  background?: string;
  submittedAt: Date;
}

export async function sendAgentApplicationEmail(data: AgentApplicationEmailData) {
  const submittedAt = new Date(data.submittedAt).toLocaleString("en-US", {
    dateStyle: "long",
    timeStyle: "short",
  });

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>New Agent Referral Application – Vydhra</title>
</head>
<body style="margin: 0; padding: 0; background: #f9fafb; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background: #f9fafb; padding: 40px 20px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="max-width: 600px; width: 100%;">
          <tr>
            <td style="background: linear-gradient(135deg, #ea580c 0%, #f97316 100%); border-radius: 16px 16px 0 0; padding: 32px; text-align: center;">
              <p style="margin: 0 0 8px 0; font-size: 26px; font-weight: 900; color: #ffffff; letter-spacing: -0.5px;">VYDHRA</p>
              <p style="margin: 0; font-size: 13px; font-weight: 600; color: rgba(255,255,255,0.85); text-transform: uppercase; letter-spacing: 0.08em;">New Agent Referral Application</p>
            </td>
          </tr>
          <tr>
            <td style="background: #ffffff; padding: 40px 32px;">
              <p style="margin: 0 0 24px 0; font-size: 15px; color: #374151; line-height: 1.6;">
                Someone applied to become a <strong>referral agent</strong> via the Referrals page on <strong>vydhra.com</strong>. Review the details and reach out to onboard them (create their agent code from the admin dashboard).
              </p>
              <div style="background: #f9fafb; border-radius: 12px; padding: 24px; margin-bottom: 24px;">
                <table width="100%" cellpadding="0" cellspacing="0">
                  <tr>
                    <td style="padding: 10px 0; border-bottom: 1px solid #f3f4f6; width: 35%;"><span style="font-size: 13px; color: #6b7280; font-weight: 500;">Name</span></td>
                    <td style="padding: 10px 0; border-bottom: 1px solid #f3f4f6;"><span style="font-size: 13px; color: #111827; font-weight: 600;">${data.name}</span></td>
                  </tr>
                  <tr>
                    <td style="padding: 10px 0; border-bottom: 1px solid #f3f4f6;"><span style="font-size: 13px; color: #6b7280; font-weight: 500;">Email</span></td>
                    <td style="padding: 10px 0; border-bottom: 1px solid #f3f4f6;"><a href="mailto:${data.email}" style="font-size: 13px; color: #ea580c; font-weight: 600; text-decoration: none;">${data.email}</a></td>
                  </tr>
                  <tr>
                    <td style="padding: 10px 0; border-bottom: 1px solid #f3f4f6;"><span style="font-size: 13px; color: #6b7280; font-weight: 500;">Phone</span></td>
                    <td style="padding: 10px 0; border-bottom: 1px solid #f3f4f6;"><span style="font-size: 13px; color: #111827; font-weight: 600;">${data.phone}</span></td>
                  </tr>
                  <tr>
                    <td style="padding: 10px 0;"><span style="font-size: 13px; color: #6b7280; font-weight: 500;">Submitted</span></td>
                    <td style="padding: 10px 0;"><span style="font-size: 13px; color: #111827; font-weight: 600;">${submittedAt}</span></td>
                  </tr>
                </table>
              </div>
              ${data.background ? `<div style="background: #fff7ed; border-left: 4px solid #ea580c; border-radius: 0 8px 8px 0; padding: 16px 20px;">
                <p style="margin: 0 0 8px 0; font-size: 11px; font-weight: 700; color: #9a3412; text-transform: uppercase; letter-spacing: 0.08em;">Industry Background</p>
                <p style="margin: 0; font-size: 14px; color: #374151; line-height: 1.7;">${data.background.replace(/\n/g, "<br/>")}</p>
              </div>` : ""}
            </td>
          </tr>
          <tr>
            <td style="background: #f9fafb; border-radius: 0 0 16px 16px; padding: 20px 32px; text-align: center; border-top: 1px solid #f3f4f6;">
              <p style="margin: 0; font-size: 12px; color: #9ca3af;">This is an automated notification from vydhra.com</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  await transporter.sendMail({
    from: `"Vydhra Referrals" <${process.env.SMTP_FROM || process.env.SMTP_USER}>`,
    to: "info@vydhra.com",
    replyTo: data.email,
    subject: `New Agent Referral Application from ${data.name} – Vydhra`,
    html,
  });
}
