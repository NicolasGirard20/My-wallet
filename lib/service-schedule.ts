import type {
  Currency,
  ServiceCycle,
  ServiceCycleStatus,
  ServiceFrequency,
  ServicePaymentSummary,
} from "@/lib/types"

export const ARGENTINA_TIMEZONE = "America/Argentina/Buenos_Aires"
export const REMINDER_WINDOW_DAYS = 7

const MS_PER_DAY = 24 * 60 * 60 * 1000
const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

const argentinaDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: ARGENTINA_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})

export interface ServicePaymentLike {
  id: number
  serviceId: number
  cycleDate: Date | string
  transactionId: number
  amount?: number
  currency?: Currency
  date?: Date | string
  checkingAccountId?: number | null
  description?: string
  transaction?: {
    amount: number
    currency?: Currency
    date?: Date | string
    checkingAccountId?: number | null
    description?: string
  } | null
}

export interface ServiceScheduleInput {
  id: number
  amount: number
  currency: Currency
  dueDate: Date | string
  isRecurring: boolean
  frequency?: ServiceFrequency | null
  isActive: boolean
  payments?: ServicePaymentLike[]
}

export interface CycleWindow {
  start: Date
  end: Date
  startKey: string
  endKey: string
}

export function round2(value: number): number {
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100
  return Object.is(rounded, -0) ? 0 : rounded
}

function pad2(value: number): string {
  return String(value).padStart(2, "0")
}

function formatDateKey(year: number, month1Based: number, day: number): string {
  return `${year}-${pad2(month1Based)}-${pad2(day)}`
}

function parseDateParts(key: string): { year: number; month: number; day: number } {
  const match = DATE_KEY_PATTERN.exec(key)
  if (!match) {
    throw new Error(`Fecha inválida (esperado YYYY-MM-DD): ${key}`)
  }
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    throw new Error(`Fecha de calendario inválida: ${key}`)
  }
  return { year, month, day }
}

export function daysInMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate()
}

export function toArgentinaDateKey(date: Date | string = new Date()): string {
  const parsed = date instanceof Date ? date : new Date(date)
  if (Number.isNaN(parsed.getTime())) {
    throw new Error("Fecha inválida para zona horaria de Argentina")
  }
  const parts = argentinaDateFormatter.formatToParts(parsed)
  const year = parts.find((p) => p.type === "year")?.value
  const month = parts.find((p) => p.type === "month")?.value
  const day = parts.find((p) => p.type === "day")?.value
  if (!year || !month || !day) {
    throw new Error("No se pudo formatear la fecha en zona horaria de Argentina")
  }
  return `${year}-${month}-${day}`
}

/**
 * Extracts the canonical calendar date key (YYYY-MM-DD) from a date-only string
 * or UTC-midnight timestamp without shifting it to the previous day in UTC-3.
 */
export function toCalendarDateKey(date: Date | string): string {
  if (typeof date === "string" && DATE_KEY_PATTERN.test(date)) {
    parseDateParts(date)
    return date
  }
  const parsed = date instanceof Date ? date : new Date(date)
  if (Number.isNaN(parsed.getTime())) {
    throw new Error("Fecha de calendario inválida")
  }
  return formatDateKey(
    parsed.getUTCFullYear(),
    parsed.getUTCMonth() + 1,
    parsed.getUTCDate(),
  )
}

export function utcMidnightFromKey(key: string): Date {
  const { year, month, day } = parseDateParts(key)
  return new Date(Date.UTC(year, month - 1, day))
}

export function addDaysToKey(key: string, days: number): string {
  const date = utcMidnightFromKey(key)
  date.setUTCDate(date.getUTCDate() + days)
  return formatDateKey(
    date.getUTCFullYear(),
    date.getUTCMonth() + 1,
    date.getUTCDate(),
  )
}

function addMonthsClamped(
  anchorYear: number,
  anchorMonth1Based: number,
  anchorDay: number,
  monthsToAdd: number,
): string {
  const totalMonths = anchorYear * 12 + (anchorMonth1Based - 1) + monthsToAdd
  const year = Math.floor(totalMonths / 12)
  const month1Based = (((totalMonths % 12) + 12) % 12) + 1
  const day = Math.min(anchorDay, daysInMonth(year, month1Based))
  return formatDateKey(year, month1Based, day)
}

export function getEffectiveFrequency(
  service: Pick<ServiceScheduleInput, "isRecurring" | "frequency">,
): ServiceFrequency {
  if (!service.isRecurring || !service.frequency) {
    return "once"
  }
  return service.frequency
}

export function getCycleWindow(
  cycleDate: Date | string,
  windowDays: number = REMINDER_WINDOW_DAYS,
): CycleWindow {
  const endKey = toCalendarDateKey(cycleDate)
  const startKey = addDaysToKey(endKey, -windowDays)
  return {
    start: utcMidnightFromKey(startKey),
    end: utcMidnightFromKey(endKey),
    startKey,
    endKey,
  }
}

export function isDateInCycleWindow(
  referenceDate: Date | string,
  cycleDate: Date | string,
  windowDays: number = REMINDER_WINDOW_DAYS,
): boolean {
  const todayKey = toArgentinaDateKey(referenceDate)
  const { startKey, endKey } = getCycleWindow(cycleDate, windowDays)
  return todayKey >= startKey && todayKey <= endKey
}

export function getDueOccurrenceKeysInRange(
  service: Pick<ServiceScheduleInput, "dueDate" | "isRecurring" | "frequency">,
  rangeStart: Date | string,
  rangeEnd: Date | string,
): string[] {
  const startKey = toCalendarDateKey(rangeStart)
  const endKey = toCalendarDateKey(rangeEnd)
  if (startKey > endKey) {
    return []
  }

  const anchorKey = toCalendarDateKey(service.dueDate)
  const frequency = getEffectiveFrequency(service)

  if (frequency === "once") {
    return anchorKey >= startKey && anchorKey <= endKey ? [anchorKey] : []
  }

  const occurrences: string[] = []

  if (frequency === "weekly") {
    const anchorMs = utcMidnightFromKey(anchorKey).getTime()
    const startMs = utcMidnightFromKey(startKey).getTime()
    let step = Math.max(0, Math.floor((startMs - anchorMs) / (7 * MS_PER_DAY)))

    while (true) {
      const occKey = addDaysToKey(anchorKey, step * 7)
      if (occKey > endKey) break
      if (occKey >= startKey) {
        occurrences.push(occKey)
      }
      step += 1
    }
    return occurrences
  }

  const stepMonths =
    frequency === "monthly" ? 1 : frequency === "bimonthly" ? 2 : 12

  const anchor = parseDateParts(anchorKey)
  const rangeStartParts = parseDateParts(startKey)
  const approxMonthDiff =
    (rangeStartParts.year - anchor.year) * 12 +
    (rangeStartParts.month - anchor.month)
  let step = Math.max(0, Math.floor(approxMonthDiff / stepMonths) - 1)

  while (true) {
    const occKey = addMonthsClamped(
      anchor.year,
      anchor.month,
      anchor.day,
      step * stepMonths,
    )
    if (occKey > endKey) break
    if (occKey >= startKey) {
      occurrences.push(occKey)
    }
    step += 1
  }

  return occurrences
}

export function getDueOccurrencesInRange(
  service: Pick<ServiceScheduleInput, "dueDate" | "isRecurring" | "frequency">,
  rangeStart: Date | string,
  rangeEnd: Date | string,
): Date[] {
  return getDueOccurrenceKeysInRange(service, rangeStart, rangeEnd).map(
    utcMidnightFromKey,
  )
}

function resolvePaymentSummary(
  payment: ServicePaymentLike,
  fallbackCurrency: Currency,
): ServicePaymentSummary | null {
  const hasTransactionObj = payment.transaction !== undefined
  if (hasTransactionObj && payment.transaction === null) {
    return null
  }

  const amount = payment.transaction?.amount ?? payment.amount
  if (amount === undefined || !Number.isFinite(amount)) {
    return null
  }

  const cycleDateIso = utcMidnightFromKey(
    toCalendarDateKey(payment.cycleDate),
  ).toISOString()

  const rawDate = payment.transaction?.date ?? payment.date ?? payment.cycleDate
  const dateObj = rawDate instanceof Date ? rawDate : new Date(rawDate)

  return {
    id: payment.id,
    serviceId: payment.serviceId,
    cycleDate: cycleDateIso,
    transactionId: payment.transactionId,
    amount,
    currency: payment.transaction?.currency ?? payment.currency ?? fallbackCurrency,
    date: dateObj.toISOString(),
    checkingAccountId:
      payment.transaction?.checkingAccountId ?? payment.checkingAccountId ?? null,
    description: payment.transaction?.description ?? payment.description,
  }
}

export function resolveCycleStatus(params: {
  isActive: boolean
  paidAmount: number
  remainingAmount: number
  cycleDateKey: string
  todayKey: string
  windowDays?: number
}): ServiceCycleStatus {
  const {
    isActive,
    paidAmount,
    remainingAmount,
    cycleDateKey,
    todayKey,
    windowDays = REMINDER_WINDOW_DAYS,
  } = params

  if (!isActive) return "paused"
  if (remainingAmount <= 0) return "paid"
  if (paidAmount > 0) return "partial"
  if (todayKey > cycleDateKey) return "overdue"

  const windowStartKey = addDaysToKey(cycleDateKey, -windowDays)
  if (todayKey >= windowStartKey && todayKey <= cycleDateKey) {
    return "due_soon"
  }
  return "upcoming"
}

export function buildServiceCycles(
  service: ServiceScheduleInput,
  rangeStart: Date | string,
  rangeEnd: Date | string,
  referenceDate: Date | string = new Date(),
): ServiceCycle[] {
  const todayKey = toArgentinaDateKey(referenceDate)
  const occurrenceKeys = getDueOccurrenceKeysInRange(service, rangeStart, rangeEnd)
  if (occurrenceKeys.length === 0) {
    return []
  }

  const paymentsByCycle = new Map<string, ServicePaymentSummary[]>()
  for (const payment of service.payments ?? []) {
    const summary = resolvePaymentSummary(payment, service.currency)
    if (!summary) continue
    const key = toCalendarDateKey(summary.cycleDate)
    const bucket = paymentsByCycle.get(key)
    if (bucket) {
      bucket.push(summary)
    } else {
      paymentsByCycle.set(key, [summary])
    }
  }

  const expectedAmount = round2(service.amount)

  return occurrenceKeys.map((cycleKey) => {
    const cyclePayments = paymentsByCycle.get(cycleKey) ?? []
    const paidAmount = round2(
      cyclePayments.reduce((sum, p) => sum + p.amount, 0),
    )
    const remainingAmount = Math.max(0, round2(expectedAmount - paidAmount))
    const status = resolveCycleStatus({
      isActive: service.isActive,
      paidAmount,
      remainingAmount,
      cycleDateKey: cycleKey,
      todayKey,
    })

    return {
      serviceId: service.id,
      cycleDate: utcMidnightFromKey(cycleKey).toISOString(),
      expectedAmount,
      paidAmount,
      remainingAmount,
      currency: service.currency,
      status,
      payments: cyclePayments,
    }
  })
}

export function getCyclesInMonth(
  services: ServiceScheduleInput[],
  year: number,
  month: number,
  referenceDate: Date | string = new Date(),
): ServiceCycle[] {
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error(`Mes inválido (esperado 1..12): ${month}`)
  }
  const monthStart = formatDateKey(year, month, 1)
  const monthEnd = formatDateKey(year, month, daysInMonth(year, month))

  const cycles: ServiceCycle[] = []
  for (const service of services) {
    cycles.push(...buildServiceCycles(service, monthStart, monthEnd, referenceDate))
  }

  cycles.sort((a, b) => {
    if (a.cycleDate !== b.cycleDate) {
      return a.cycleDate.localeCompare(b.cycleDate)
    }
    return a.serviceId - b.serviceId
  })

  return cycles
}

/**
 * Finds all active cycles whose due date falls within [today, today + windowDays]
 * in Argentina timezone (equivalently: today is within [dueDate - windowDays, dueDate])
 * and that still have a remaining unpaid balance.
 */
export function getActiveDueCyclesForReminder(
  services: ServiceScheduleInput[],
  referenceDate: Date | string = new Date(),
  windowDays: number = REMINDER_WINDOW_DAYS,
): ServiceCycle[] {
  const todayKey = toArgentinaDateKey(referenceDate)
  const windowEndKey = addDaysToKey(todayKey, windowDays)

  const dueCycles: ServiceCycle[] = []
  for (const service of services) {
    if (!service.isActive) continue
    const cycles = buildServiceCycles(service, todayKey, windowEndKey, referenceDate)
    for (const cycle of cycles) {
      if (cycle.remainingAmount > 0) {
        dueCycles.push(cycle)
      }
    }
  }

  dueCycles.sort((a, b) => {
    if (a.cycleDate !== b.cycleDate) {
      return a.cycleDate.localeCompare(b.cycleDate)
    }
    return a.serviceId - b.serviceId
  })

  return dueCycles
}

/**
 * Returns the earliest active unpaid cycle due within [today, today + windowDays]
 * for a single service, or null when none applies.
 */
export function getNextDueCycleForReminder(
  service: ServiceScheduleInput,
  referenceDate: Date | string = new Date(),
  windowDays: number = REMINDER_WINDOW_DAYS,
): ServiceCycle | null {
  const cycles = getActiveDueCyclesForReminder([service], referenceDate, windowDays)
  return cycles[0] ?? null
}
