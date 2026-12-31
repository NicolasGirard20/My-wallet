import type { Currency } from "./types"

// Amounts are stored in their own currency (USD or ARS). The active currency
// selects which records are shown; conversion between currencies is handled
// centrally by CurrencyContext using the dollar rate from DolarAPI.
export const CURRENCY_META: Record<
  Currency,
  { label: string; symbol: string; code: string; locale: string; flag: string }
> = {
  USD: { label: "Dólares", symbol: "US$", code: "USD", locale: "es-AR", flag: "🇺🇸" },
  ARS: { label: "Pesos", symbol: "$", code: "ARS", locale: "es-AR", flag: "🇦🇷" },
}

export function formatCurrency(
  amount: number,
  currency: Currency,
  options: { compact?: boolean; showSign?: boolean } = {},
): string {
  const meta = CURRENCY_META[currency]
  const abs = Math.abs(amount)

  const formattedNumber = new Intl.NumberFormat("es-AR", {
    minimumFractionDigits: options.compact ? 0 : 2,
    maximumFractionDigits: options.compact ? 1 : 2,
    notation: options.compact ? "compact" : "standard",
  })
    .format(abs)
    .replace(/\u00a0|\u202f/g, " ")

  const formatted = `${meta.symbol} ${formattedNumber}`

  if (options.showSign) {
    return `${amount >= 0 ? "+" : "-"}${formatted}`
  }
  return amount < 0 ? `-${formatted}` : formatted
}

export function formatDate(iso: string, style: "short" | "long" = "short"): string {
  const date = new Date(iso)
  if (style === "long") {
    return date.toLocaleDateString("es-AR", { day: "2-digit", month: "long", year: "numeric", timeZone: "UTC" })
  }
  return date.toLocaleDateString("es-AR", { day: "2-digit", month: "short", timeZone: "UTC" })
}

export function formatMonth(iso: string): string {
  return new Date(iso).toLocaleDateString("es-AR", { month: "short", timeZone: "UTC" }).replace(".", "")
}

export function validateDate(iso: string): Date | null {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return null
  if (d.getFullYear() < 1900 || d.getFullYear() > 2100) return null
  return d
}
