const MAX_DECIMAL_DIGITS = 2

/**
 * Formats raw user input (typed or pasted) as an es-AR currency string:
 * - Strips invalid characters
 * - Uses "." as thousands separator
 * - Uses "," as decimal separator (max 2 decimal digits)
 * - Tolerates a trailing comma while typing (e.g. "1.234,")
 */
export function formatLiveCurrencyInput(raw: string): string {
  if (!raw) return ""

  const commaIndex = raw.indexOf(",")
  const hasComma = commaIndex !== -1

  const rawInteger = hasComma ? raw.slice(0, commaIndex) : raw
  const rawDecimal = hasComma ? raw.slice(commaIndex + 1) : ""

  const integerDigits = rawInteger.replace(/\D/g, "")
  const decimalDigits = rawDecimal.replace(/\D/g, "").slice(0, MAX_DECIMAL_DIGITS)

  if (!integerDigits && !hasComma) return ""

  const normalizedInteger = integerDigits.replace(/^0+(?=\d)/, "") || "0"
  const groupedInteger = normalizedInteger.replace(/\B(?=(\d{3})+(?!\d))/g, ".")

  if (hasComma) {
    return `${groupedInteger},${decimalDigits}`
  }

  return groupedInteger
}

/**
 * Parses an es-AR formatted currency string (e.g. "1.250,50", "1.234,", "$ 1.250,00")
 * into a finite number. Returns 0 for empty or invalid input.
 */
export function parseCurrencyInput(formatted: string): number {
  if (!formatted) return 0

  const cleaned = formatted.trim()
  const isNegative = cleaned.startsWith("-")

  const normalized = cleaned
    .replace(/[^\d.,]/g, "")
    .replace(/\./g, "")
    .replace(/,/g, ".")

  if (!normalized || normalized === ".") return 0

  const firstDot = normalized.indexOf(".")
  const safeNormalized =
    firstDot === -1
      ? normalized
      : `${normalized.slice(0, firstDot)}.${normalized.slice(firstDot + 1).replace(/\./g, "")}`

  const parsed = Number.parseFloat(safeNormalized)
  if (!Number.isFinite(parsed)) return 0

  return isNegative && parsed !== 0 ? -parsed : parsed
}
