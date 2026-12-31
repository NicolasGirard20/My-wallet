import nodemailer from "nodemailer"
import { formatCurrency, formatDate } from "@/lib/format"
import type { Currency } from "@/lib/types"

export interface ServiceReminderEmailInput {
  to: string
  userName: string
  serviceName: string
  amount: number
  currency: Currency
  dueDateIso: string
}

interface SmtpConfig {
  host: string
  port: number
  secure: boolean
  user: string
  pass: string
  from: string
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
}

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim()
}

function readSmtpConfig(): SmtpConfig {
  const host = process.env.SMTP_HOST?.trim()
  const rawPort = process.env.SMTP_PORT?.trim()
  const rawSecure = process.env.SMTP_SECURE?.trim().toLowerCase()
  const user = process.env.SMTP_USER?.trim()
  const pass = process.env.SMTP_PASS
  const from = process.env.SMTP_FROM?.trim()

  const missing: string[] = []
  if (!host) missing.push("SMTP_HOST")
  if (!user) missing.push("SMTP_USER")
  if (!pass) missing.push("SMTP_PASS")
  if (!from) missing.push("SMTP_FROM")

  if (missing.length > 0) {
    throw new Error(
      `Configuración SMTP incompleta. Faltan variables de entorno: ${missing.join(", ")}`,
    )
  }

  let port = rawSecure === "true" ? 465 : 587
  if (rawPort) {
    const parsedPort = Number(rawPort)
    if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
      throw new Error("Configuración SMTP inválida: SMTP_PORT debe ser un puerto válido")
    }
    port = parsedPort
  }

  const secure =
    rawSecure !== undefined && rawSecure !== ""
      ? rawSecure === "true"
      : port === 465

  return {
    host: host!,
    port,
    secure,
    user: user!,
    pass: pass!,
    from: from!,
  }
}

export async function sendServiceReminderEmail(
  input: ServiceReminderEmailInput,
): Promise<void> {
  const config = readSmtpConfig()

  const formattedAmount = formatCurrency(input.amount, input.currency)
  const formattedDueDate = formatDate(input.dueDateIso, "long")
  const cleanServiceName = sanitizeHeaderValue(input.serviceName)
  const cleanUserName = input.userName.trim() || "Usuario"

  const escapedUserName = escapeHtml(cleanUserName)
  const escapedServiceName = escapeHtml(cleanServiceName)
  const escapedAmount = escapeHtml(formattedAmount)
  const escapedDueDate = escapeHtml(formattedDueDate)

  const subject = `Recordatorio de vencimiento: ${cleanServiceName}`

  const text = [
    `Hola ${cleanUserName},`,
    "",
    `Te recordamos que el servicio "${cleanServiceName}" vence el ${formattedDueDate}.`,
    `Monto pendiente: ${formattedAmount}`,
    "",
    "Podés registrar el pago total o parcial desde My Wallet.",
  ].join("\n")

  const html = `<!DOCTYPE html>
<html lang="es">
  <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #111827; background-color: #f9fafb; margin: 0; padding: 24px;">
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width: 560px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e5e7eb; border-radius: 12px; padding: 24px;">
      <tr>
        <td>
          <h2 style="margin: 0 0 12px; font-size: 20px; color: #111827;">Recordatorio de vencimiento</h2>
          <p style="margin: 0 0 16px; font-size: 15px; line-height: 1.5; color: #374151;">
            Hola ${escapedUserName},
          </p>
          <p style="margin: 0 0 16px; font-size: 15px; line-height: 1.5; color: #374151;">
            Te recordamos que el servicio <strong>${escapedServiceName}</strong> está próximo a vencer.
          </p>
          <div style="background-color: #f3f4f6; border-radius: 8px; padding: 16px; margin-bottom: 16px;">
            <p style="margin: 0 0 6px; font-size: 14px; color: #4b5563;"><strong>Fecha de vencimiento:</strong> ${escapedDueDate}</p>
            <p style="margin: 0; font-size: 14px; color: #4b5563;"><strong>Monto pendiente:</strong> ${escapedAmount}</p>
          </div>
          <p style="margin: 0; font-size: 14px; line-height: 1.5; color: #6b7280;">
            Podés registrar el pago total o parcial desde My Wallet.
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`

  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: {
      user: config.user,
      pass: config.pass,
    },
  })

  await transporter.sendMail({
    from: config.from,
    to: input.to,
    subject,
    text,
    html,
  })
}
