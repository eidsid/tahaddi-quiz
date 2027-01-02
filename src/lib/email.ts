/**
 * Minimal email delivery through Resend's HTTP API (no extra package needed).
 * Configure RESEND_API_KEY and ADMIN_EMAIL_FROM to enable it.
 */

export type EmailSendResult = "sent" | "not_configured" | "failed";

export function isEmailDeliveryConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.ADMIN_EMAIL_FROM?.trim());
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Sends a one-time password reset link to the owner's own email address. */
export async function sendOwnerPasswordResetEmail(input: {
  to: string;
  resetUrl: string;
  expiresAt: string;
}): Promise<EmailSendResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.ADMIN_EMAIL_FROM?.trim();
  if (!apiKey || !from) return "not_configured";

  const safeUrl = escapeHtml(input.resetUrl);
  const expires = escapeHtml(input.expiresAt);
  const text = [
    "مرحباً،",
    "",
    "وصل طلب لإعادة تعيين كلمة سر حساب المالك في منصة «تحدي».",
    `افتح الرابط ده لإعادة التعيين: ${input.resetUrl}`,
    `الرابط صالح لمدة 30 دقيقة (ينتهي في ${input.expiresAt} بتوقيت UTC).`,
    "",
    "الرابط يعمل مرة واحدة وبعد الاستخدام تتقفل كل جلسات الحساب الحالية.",
    "لو أنت مش اللي طلبت الرابط، تجاهل الرسالة وما تشاركش الرابط مع حد.",
  ].join("\n");
  const html = `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;line-height:1.7;color:#111">
  <p>مرحباً،</p>
  <p>وصل طلب لإعادة تعيين كلمة سر حساب المالك في منصة «تحدي».</p>
  <p><a href="${safeUrl}" style="display:inline-block;background:#0f766e;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold">إعادة تعيين كلمة السر</a></p>
  <p>أو افتح الرابط ده: <span dir="ltr" style="word-break:break-all">${safeUrl}</span></p>
  <p>الرابط صالح لمدة 30 دقيقة (ينتهي في: <span dir="ltr">${expires}</span> بتوقيت UTC).</p>
  <p>الرابط يعمل مرة واحدة وبعد الاستخدام تتقفل كل جلسات الحساب الحالية.</p>
  <p style="color:#666;font-size:13px">لو أنت مش اللي طلبت الرابط، تجاهل الرسالة وما تشاركش الرابط مع حد.</p>
</div>`;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [input.to],
        subject: "رابط استرجاع كلمة السر — لوحة إدارة تحدي",
        text,
        html,
      }),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error(
        JSON.stringify({
          event: "owner_password_reset_email_failed",
          status: res.status,
          body: body.slice(0, 300),
        })
      );
      return "failed";
    }
    return "sent";
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "owner_password_reset_email_failed",
        message: error instanceof Error ? error.message : "unknown_error",
      })
    );
    return "failed";
  }
}
