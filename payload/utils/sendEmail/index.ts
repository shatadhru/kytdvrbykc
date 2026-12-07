import nodemailer from "nodemailer"
import { SiteConfig } from "@/config/site"
import { sendEmail as sendPulseEmail } from "@/lib/sendpulse"
import { getResetPasswordEmailTemplate } from "./templates/reset-password"
import { getVerifyEmailTemplate } from "./templates/verify-email"
import { getPasswordChangedEmailTemplate } from "./templates/password-changed"
import { getBroadcastEmailTemplate } from "./templates/broadcast"
import { getOrderInvoiceEmailTemplate, type OrderInvoiceTemplateProps } from "./templates/order-invoice"

// Create or get nodemailer SMTP transporter dynamically with trimmed credentials
export function getTransporter() {
  const user = process.env.SMTP_USER?.trim()
  const rawHost = process.env.SMTP_HOST?.trim()
  const host = rawHost || (user?.toLowerCase().endsWith("@gmail.com") ? "smtp.gmail.com" : "smtp.example.com")
  const port = Number(process.env.SMTP_PORT) || 465
  const isSecure = process.env.SMTP_SECURE ? process.env.SMTP_SECURE === "true" : port === 465
  const rawPass = process.env.SMTP_PASS?.trim()
  const pass = host.includes("gmail.com") ? rawPass?.replace(/\s+/g, "") : rawPass

  return nodemailer.createTransport({
    host,
    port,
    secure: isSecure,
    auth: {
      user,
      pass,
    },
    tls: {
      rejectUnauthorized: false,
    },
  })
}

// Backward-compatible static transporter export
export const transporter = getTransporter()

export interface SendEmailOptions {
  to: string
  subject: string
  html?: string
  text?: string
  from?: string
}

/**
 * Generic email sending function
 * Uses configured SMTP (e.g. Gmail SMTP) first, then SendPulse fallback if configured.
 */
export async function sendEmail({
  to,
  subject,
  html,
  text,
  from,
}: SendEmailOptions) {
  const smtpUser = process.env.SMTP_USER?.trim()
  const smtpPass = process.env.SMTP_PASS?.trim()

  if (smtpUser && smtpPass) {
    const defaultFrom =
      process.env.SMTP_FROM ||
      `"${SiteConfig.site.name || "Unique Teaching Method"}" <${smtpUser}>`

    try {
      const activeTransporter = getTransporter()
      const info = await activeTransporter.sendMail({
        from: from || defaultFrom,
        to,
        subject,
        text,
        html,
      })

      console.log(`Email sent via SMTP to ${to}: ${info.messageId}`)
      return { success: true, messageId: info.messageId }
    } catch (error: any) {
      console.error("Failed to send email via SMTP:", error)
      return { success: false, error: error?.message || "Failed to send email via SMTP" }
    }
  }

  // Fallback: SendPulse REST API if SMTP is not configured
  if (process.env.SENDPULSE_API_KEY?.trim()) {
    try {
      const result = await sendPulseEmail({
        to,
        subject,
        html: html || `<p>${text || ""}</p>`,
        text: text || "",
        ...(from ? { fromEmail: from } : {}),
      })
      const messageId = (result.data as { id?: string } | null)?.id || "sendpulse"
      console.log(`Email sent via SendPulse to ${to}: ${messageId}`)
      return { success: true, messageId }
    } catch (error: any) {
      console.error("Failed to send email via SendPulse:", error)
      return { success: false, error: error?.message || "Failed to send email via SendPulse" }
    }
  }

  console.log("----------------------------------------")
  console.log("📨 [DEV EMAIL SIMULATION]")
  console.log(`To: ${to}`)
  console.log(`Subject: ${subject}`)
  if (text) console.log(`Text: ${text}`)
  console.log("----------------------------------------")
  return { success: true, messageId: "dev-simulation" }
}

/**
 * Helper: Send Password Reset Email with premium template
 */
export async function sendResetPasswordEmail({
  to,
  name,
  resetUrl,
  token,
  expiresIn = "1 hour",
}: {
  to: string
  name?: string | null
  resetUrl: string
  token?: string
  expiresIn?: string
}) {
  const { subject, html, text } = getResetPasswordEmailTemplate({
    name,
    resetUrl,
    token,
    expiresIn,
  })

  return sendEmail({
    to,
    subject,
    html,
    text,
  })
}

/**
 * Helper: Send Email Verification with premium template
 */
export async function sendVerificationEmail({
  to,
  name,
  verifyUrl,
  token,
  expiresIn = "24 hours",
}: {
  to: string
  name?: string | null
  verifyUrl: string
  token?: string
  expiresIn?: string
}) {
  const { subject, html, text } = getVerifyEmailTemplate({
    name,
    verifyUrl,
    token,
    expiresIn,
  })

  return sendEmail({
    to,
    subject,
    html,
    text,
  })
}

/**
 * Helper: Send Password Changed security notification
 */
export async function sendPasswordChangedEmail({
  to,
  name,
}: {
  to: string
  name?: string | null
}) {
  const { subject, html, text } = getPasswordChangedEmailTemplate({
    name,
  })

  return sendEmail({
    to,
    subject,
    html,
    text,
  })
}

/**
 * Helper: Send Broadcast Notification Email
 */
export async function sendBroadcastEmail({
  to,
  recipientName,
  title,
  message,
  priority = "info",
  actionUrl,
  actionText,
  imageUrl,
}: {
  to: string
  recipientName?: string | null
  title: string
  message: string
  priority?: "info" | "announcement" | "security" | "urgent"
  actionUrl?: string
  actionText?: string
  imageUrl?: string
}) {
  const { subject, html, text } = getBroadcastEmailTemplate({
    title,
    message,
    priority,
    actionUrl,
    actionText,
    recipientName,
    imageUrl,
  })

  return sendEmail({
    to,
    subject,
    html,
    text,
  })
}

/**
 * Helper: Send Purchase Invoice Email to Student
 */
export async function sendOrderInvoiceEmail(props: OrderInvoiceTemplateProps) {
  const { subject, html, text } = getOrderInvoiceEmailTemplate(props)

  return sendEmail({
    to: props.customerEmail,
    subject,
    html,
    text,
  })
}

export * from "./templates/base"
export * from "./templates/reset-password"
export * from "./templates/verify-email"
export * from "./templates/password-changed"
export * from "./templates/broadcast"
export * from "./templates/order-invoice"
export * from "./payloadAdapter"
