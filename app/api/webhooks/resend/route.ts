import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/supabase/server";
import { z } from "zod";
import { HttpStatus } from "@/lib/api/helpers";
import { env } from "@/lib/env";
import { verifyResendWebhook } from "@/lib/email/verify-resend-webhook";

const PERMANENT_BOUNCE_TYPE = "Permanent";

const ResendWebhookSchema = z.object({
  type: z.string().max(64),
  created_at: z.string(),
  data: z.object({
    email_id: z.string().max(128).optional(),
    to: z
      .union([z.email(), z.array(z.email())])
      .optional()
      .transform((to) => (to === undefined ? [] : [to].flat())),
    bounce: z.object({ type: z.string().max(64) }).optional(),
  }),
});

type ResendRecipients = z.infer<typeof ResendWebhookSchema>["data"]["to"];

async function unsubscribe(recipients: ResendRecipients, reason: string) {
  if (recipients.length === 0) return;
  const supabase = await createClient();
  await supabase
    .from("abonnes_newsletter")
    .update({
      subscribed: false,
      unsubscribed_at: new Date().toISOString(),
      metadata: { unsubscribe_reason: reason },
    })
    .in("email", recipients);
}

export async function POST(req: NextRequest) {
  const secret = env.RESEND_WEBHOOK_SECRET;
  if (!secret) {
    console.error("[Resend Webhook] RESEND_WEBHOOK_SECRET is not configured");
    return NextResponse.json(
      { error: "Webhook not configured" },
      { status: HttpStatus.INTERNAL_SERVER_ERROR }
    );
  }

  const rawBody = await req.text();
  const isSignatureValid = verifyResendWebhook(
    rawBody,
    {
      id: req.headers.get("svix-id"),
      timestamp: req.headers.get("svix-timestamp"),
      signature: req.headers.get("svix-signature"),
    },
    secret
  );
  if (!isSignatureValid) {
    console.warn("[Resend Webhook] Invalid signature");
    return NextResponse.json(
      { error: "Invalid signature" },
      { status: HttpStatus.UNAUTHORIZED }
    );
  }

  let event;
  try {
    event = ResendWebhookSchema.parse(JSON.parse(rawBody));
  } catch (error) {
    console.error("[Resend Webhook] Parse error", error);
    return NextResponse.json(
      { error: "Invalid format" },
      { status: HttpStatus.BAD_REQUEST }
    );
  }

  switch (event.type) {
    case "email.complained":
      await unsubscribe(event.data.to, "spam_complaint");
      break;

    case "email.bounced":
      if (event.data.bounce?.type === PERMANENT_BOUNCE_TYPE) {
        await unsubscribe(event.data.to, "hard_bounce");
      }
      break;

    case "email.delivered":
    case "email.sent":
    case "email.opened":
    case "email.clicked":
      console.info("[Resend Webhook] %s: %s", event.type, event.data.email_id);
      break;

    default:
      console.debug("[Resend Webhook] Unhandled: %s", event.type);
  }

  return NextResponse.json({ ok: true });
}
