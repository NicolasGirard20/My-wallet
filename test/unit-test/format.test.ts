import { describe, expect, it } from "vitest"
import { resolveSignedAmount } from "@/components/shared/amount-display"
import { formatLiveCurrencyInput, parseCurrencyInput } from "@/lib/currency-input"
import { CURRENCY_META, formatCurrency, formatDate, formatMonth, validateDate } from "@/lib/format"

describe("lib/format", () => {
  describe("CURRENCY_META", () => {
    it("define metadatos para ARS y USD con locale es-AR", () => {
      expect(CURRENCY_META.ARS.code).toBe("ARS")
      expect(CURRENCY_META.ARS.symbol).toBe("$")
      expect(CURRENCY_META.ARS.locale).toBe("es-AR")
      expect(CURRENCY_META.USD.code).toBe("USD")
      expect(CURRENCY_META.USD.symbol).toBe("US$")
      expect(CURRENCY_META.USD.locale).toBe("es-AR")
    })
  })

  describe("formatCurrency", () => {
    it("formatea montos positivos y negativos en USD con 2 decimales y estilo es-AR", () => {
      expect(formatCurrency(1250, "USD")).toBe("US$ 1.250,00")
      expect(formatCurrency(-1250, "USD")).toBe("-US$ 1.250,00")
      expect(formatCurrency(1250.5, "USD")).toBe("US$ 1.250,50")
      expect(formatCurrency(0, "USD")).toBe("US$ 0,00")
    })

    it("formatea montos positivos y negativos en ARS con 2 decimales y estilo es-AR", () => {
      expect(formatCurrency(2500, "ARS")).toBe("$ 2.500,00")
      expect(formatCurrency(-2500, "ARS")).toBe("-$ 2.500,00")
      expect(formatCurrency(2500.75, "ARS")).toBe("$ 2.500,75")
      expect(formatCurrency(0, "ARS")).toBe("$ 0,00")
    })

    it("agrega signo explícito cuando showSign es true", () => {
      expect(formatCurrency(500, "USD", { showSign: true })).toBe("+US$ 500,00")
      expect(formatCurrency(0, "USD", { showSign: true })).toBe("+US$ 0,00")
      expect(formatCurrency(-500, "USD", { showSign: true })).toBe("-US$ 500,00")
      expect(formatCurrency(500, "ARS", { showSign: true })).toBe("+$ 500,00")
      expect(formatCurrency(-500, "ARS", { showSign: true })).toBe("-$ 500,00")
    })

    it("no genera doble signo ni signo negativo en -0", () => {
      expect(formatCurrency(-0, "ARS")).toBe("$ 0,00")
      expect(formatCurrency(-0, "USD", { showSign: true })).toBe("+US$ 0,00")
    })

    it("formatea en notación compacta cuando compact es true", () => {
      const compactUsd = formatCurrency(1500, "USD", { compact: true })
      const compactArs = formatCurrency(-1500, "ARS", { compact: true })
      expect(compactUsd.startsWith("US$ ")).toBe(true)
      expect(compactUsd).toMatch(/1,5/)
      expect(compactArs.startsWith("-$ ")).toBe(true)
      expect(compactArs).toMatch(/1,5/)
    })
  })

  describe("AmountDisplay resolveSignedAmount", () => {
    it("fuerza negativo para expense cuando showSign es true sin doble signo", () => {
      expect(formatCurrency(resolveSignedAmount(500, "expense", true), "ARS", { showSign: true })).toBe("-$ 500,00")
      expect(formatCurrency(resolveSignedAmount(-500, "expense", true), "ARS", { showSign: true })).toBe("-$ 500,00")
      expect(formatCurrency(resolveSignedAmount(1250, "expense", true), "USD", { showSign: true })).toBe("-US$ 1.250,00")
    })

    it("fuerza positivo para income cuando showSign es true", () => {
      expect(formatCurrency(resolveSignedAmount(500, "income", true), "ARS", { showSign: true })).toBe("+$ 500,00")
      expect(formatCurrency(resolveSignedAmount(-500, "income", true), "USD", { showSign: true })).toBe("+US$ 500,00")
    })

    it("mantiene el signo natural para neutral o cuando showSign es false", () => {
      expect(resolveSignedAmount(500, "expense", false)).toBe(500)
      expect(resolveSignedAmount(-500, "neutral", true)).toBe(-500)
      expect(resolveSignedAmount(500, "neutral", true)).toBe(500)
    })
  })

  describe("lib/currency-input", () => {
    describe("formatLiveCurrencyInput", () => {
      it("formatea enteros con separador de miles '.'", () => {
        expect(formatLiveCurrencyInput("")).toBe("")
        expect(formatLiveCurrencyInput("0")).toBe("0")
        expect(formatLiveCurrencyInput("007")).toBe("7")
        expect(formatLiveCurrencyInput("1234")).toBe("1.234")
        expect(formatLiveCurrencyInput("1234567")).toBe("1.234.567")
      })

      it("tolera coma final y limita decimales a 2 dígitos", () => {
        expect(formatLiveCurrencyInput("1234,")).toBe("1.234,")
        expect(formatLiveCurrencyInput("1.234,")).toBe("1.234,")
        expect(formatLiveCurrencyInput("1234,5")).toBe("1.234,5")
        expect(formatLiveCurrencyInput("1234,56")).toBe("1.234,56")
        expect(formatLiveCurrencyInput("1234,567")).toBe("1.234,56")
        expect(formatLiveCurrencyInput(",")).toBe("0,")
        expect(formatLiveCurrencyInput(",5")).toBe("0,5")
      })

      it("limpia caracteres inválidos y valores pegados", () => {
        expect(formatLiveCurrencyInput("abc")).toBe("")
        expect(formatLiveCurrencyInput("$ 1.250,50")).toBe("1.250,50")
        expect(formatLiveCurrencyInput("US$ 12.345,678")).toBe("12.345,67")
        expect(formatLiveCurrencyInput("1.234,5,6")).toBe("1.234,56")
      })

      it("permite borrar dígitos sin romper separadores de miles", () => {
        expect(formatLiveCurrencyInput("1.23")).toBe("123")
        expect(formatLiveCurrencyInput("1.234.56")).toBe("123.456")
      })
    })

    describe("parseCurrencyInput", () => {
      it("parsea strings es-AR a número", () => {
        expect(parseCurrencyInput("")).toBe(0)
        expect(parseCurrencyInput("abc")).toBe(0)
        expect(parseCurrencyInput("0")).toBe(0)
        expect(parseCurrencyInput("0,00")).toBe(0)
        expect(parseCurrencyInput("1.250,00")).toBe(1250)
        expect(parseCurrencyInput("1.250,5")).toBe(1250.5)
        expect(parseCurrencyInput("1.234,")).toBe(1234)
        expect(parseCurrencyInput("1.234.567,89")).toBe(1234567.89)
        expect(parseCurrencyInput("$ 1.250,75")).toBe(1250.75)
        expect(parseCurrencyInput("US$ 1.250,75")).toBe(1250.75)
        expect(parseCurrencyInput("-1.250,50")).toBe(-1250.5)
      })
    })
  })

  describe("formatDate y formatMonth", () => {
    it("formatea fecha en estilo short y long en UTC", () => {
      const iso = "2026-03-15T12:00:00.000Z"
      const short = formatDate(iso, "short")
      const long = formatDate(iso, "long")
      expect(short).toContain("15")
      expect(long).toContain("2026")
      expect(long.length).toBeGreaterThan(short.length)
    })

    it("formatea el mes sin punto final", () => {
      const month = formatMonth("2026-03-15T00:00:00.000Z")
      expect(month.endsWith(".")).toBe(false)
      expect(month.length).toBeGreaterThan(0)
    })
  })

  describe("validateDate", () => {
    it("devuelve Date para fechas válidas entre 1900 y 2100", () => {
      const d = validateDate("2026-08-12T00:00:00.000Z")
      expect(d).toBeInstanceOf(Date)
      expect(d?.getUTCFullYear()).toBe(2026)
    })

    it("devuelve null para strings inválidos o años fuera de rango", () => {
      expect(validateDate("not-a-date")).toBeNull()
      expect(validateDate("1850-01-01")).toBeNull()
      expect(validateDate("2150-01-01")).toBeNull()
    })
  })
})
