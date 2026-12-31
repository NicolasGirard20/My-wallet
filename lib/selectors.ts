import type {
  AccountTransfer,
  Budget,
  BudgetConsumption,
  BudgetStatus,
  Category,
  CheckingAccount,
  Currency,
  Transaction,
} from "./types"

export type ConvertFn = (amount: number, from: Currency) => number

const SAVINGS_OR_INVESTMENT_DESCRIPTION_RE =
  /^(Inversión inicial en |Aporte a |Retiro de |Depósito a |Extracción de )/

export function isSavingsOrInvestmentTransaction(t: Transaction, categories?: Category[]): boolean {
  if (t.savingGoalId != null || t.investmentContributionId != null) {
    return true
  }
  if (SAVINGS_OR_INVESTMENT_DESCRIPTION_RE.test(t.description)) {
    return true
  }
  if (categories) {
    const category = categories.find((c) => c.id === t.categoryId)
    if (category && (category.name === "Ahorros" || category.name === "Inversiones")) {
      return true
    }
  }
  return false
}

export function totals(transactions: Transaction[], categories?: Category[]) {
  let income = 0
  let expense = 0
  for (const t of transactions) {
    if (isSavingsOrInvestmentTransaction(t, categories)) continue
    if (t.kind === "income") income += t.amount
    else expense += t.amount
  }
  return { income, expense, balance: income - expense }
}

export interface MonthlyPoint {
  month: string
  key: string
  income: number
  expense: number
}

export function monthlySeries(
  transactions: Transaction[],
  count = 6,
  categories?: Category[],
): MonthlyPoint[] {
  const now = new Date()
  const points: MonthlyPoint[] = []
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1))
    const key = `${d.getUTCFullYear()}-${d.getUTCMonth()}`
    points.push({
      key,
      month: d.toLocaleDateString("es-AR", { month: "short", timeZone: "UTC" }).replace(".", ""),
      income: 0,
      expense: 0,
    })
  }
  const index = new Map(points.map((p) => [p.key, p]))
  for (const t of transactions) {
    if (isSavingsOrInvestmentTransaction(t, categories)) continue
    const d = new Date(t.date)
    const key = `${d.getUTCFullYear()}-${d.getUTCMonth()}`
    const point = index.get(key)
    if (!point) continue
    if (t.kind === "income") point.income += t.amount
    else point.expense += t.amount
  }
  return points
}

export interface CategorySlice {
  categoryId: number
  name: string
  color: string
  value: number
}

export function categoryBreakdown(
  transactions: Transaction[],
  categories: Category[],
  kind: "income" | "expense",
): CategorySlice[] {
  const byCat = new Map<number, number>()
  for (const t of transactions) {
    if (t.kind !== kind) continue
    if (isSavingsOrInvestmentTransaction(t, categories)) continue
    byCat.set(t.categoryId, (byCat.get(t.categoryId) ?? 0) + t.amount)
  }
  return categories
    .filter((c) => c.kind === kind)
    .map((c) => ({
      categoryId: c.id,
      name: c.name,
      color: c.color,
      value: byCat.get(c.id) ?? 0,
    }))
    .filter((s) => s.value > 0)
    .sort((a, b) => b.value - a.value)
}

export function totalsCrossCurrency(
  transactions: Transaction[],
  convert: ConvertFn,
  categories?: Category[],
) {
  let income = 0
  let expense = 0
  for (const t of transactions) {
    if (isSavingsOrInvestmentTransaction(t, categories)) continue
    const converted = convert(t.amount, t.currency)
    if (t.kind === "income") income += converted
    else expense += converted
  }
  return { income, expense, balance: income - expense }
}

export function monthlySeriesCrossCurrency(
  transactions: Transaction[],
  convert: ConvertFn,
  options: { count?: number; from?: string; to?: string } = {},
  categories?: Category[],
): MonthlyPoint[] {
  const now = new Date()
  const points: MonthlyPoint[] = []

  if (options.from && options.to) {
    const [fy, fm] = options.from.slice(0, 10).split("-").map(Number)
    const [ty, tm] = options.to.slice(0, 10).split("-").map(Number)
    let y = fy
    let m = fm
    while (y < ty || (y === ty && m <= tm)) {
      const d = new Date(Date.UTC(y, m - 1, 1))
      points.push({
        key: `${d.getUTCFullYear()}-${d.getUTCMonth()}`,
        month: d.toLocaleDateString("es-AR", { month: "short", timeZone: "UTC" }).replace(".", ""),
        income: 0,
        expense: 0,
      })
      m++
      if (m > 12) {
        m = 1
        y++
      }
    }
  } else {
    const count = options.count ?? 6
    for (let i = count - 1; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1))
      points.push({
        key: `${d.getUTCFullYear()}-${d.getUTCMonth()}`,
        month: d.toLocaleDateString("es-AR", { month: "short", timeZone: "UTC" }).replace(".", ""),
        income: 0,
        expense: 0,
      })
    }
  }

  const index = new Map(points.map((p) => [p.key, p]))
  for (const t of transactions) {
    if (isSavingsOrInvestmentTransaction(t, categories)) continue
    const d = new Date(t.date)
    const key = `${d.getUTCFullYear()}-${d.getUTCMonth()}`
    const point = index.get(key)
    if (!point) continue
    const converted = convert(t.amount, t.currency)
    if (t.kind === "income") point.income += converted
    else point.expense += converted
  }
  return points
}

export type ChartGranularity = "day" | "week" | "month"

export interface SeriesPoint {
  label: string
  key: string
  income: number
  expense: number
}

function parseIsoDateUTC(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

function toIsoDateKey(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

function getMondayUTC(d: Date): Date {
  const copy = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
  const dayOfWeek = copy.getUTCDay()
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek
  copy.setUTCDate(copy.getUTCDate() + diffToMonday)
  return copy
}

function formatDayLabel(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}`
}

export function incomeExpenseSeriesCrossCurrency(
  transactions: Transaction[],
  convert: ConvertFn,
  options: { granularity: ChartGranularity; count?: number; from?: string; to?: string },
  categories?: Category[],
): SeriesPoint[] {
  const { granularity, from, to, count } = options

  if (granularity === "month") {
    return monthlySeriesCrossCurrency(transactions, convert, { count, from, to }, categories).map(
      (p) => ({
        key: p.key,
        label: p.month,
        income: p.income,
        expense: p.expense,
      }),
    )
  }

  const points: SeriesPoint[] = []
  const now = new Date()
  const todayUTC = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))

  if (granularity === "day") {
    let start: Date
    let end: Date
    if (from && to) {
      start = parseIsoDateUTC(from)
      end = parseIsoDateUTC(to)
    } else {
      const days = count ?? 30
      end = todayUTC
      start = new Date(todayUTC)
      start.setUTCDate(start.getUTCDate() - (days - 1))
    }

    const cursor = new Date(start)
    while (cursor <= end) {
      points.push({
        key: toIsoDateKey(cursor),
        label: formatDayLabel(cursor),
        income: 0,
        expense: 0,
      })
      cursor.setUTCDate(cursor.getUTCDate() + 1)
    }

    const index = new Map(points.map((p) => [p.key, p]))
    for (const t of transactions) {
      if (isSavingsOrInvestmentTransaction(t, categories)) continue
      const key = t.date.slice(0, 10)
      const point = index.get(key)
      if (!point) continue
      const converted = convert(t.amount, t.currency)
      if (t.kind === "income") point.income += converted
      else point.expense += converted
    }
    return points
  }

  // granularity === "week"
  let startMonday: Date
  let endMonday: Date
  if (from && to) {
    startMonday = getMondayUTC(parseIsoDateUTC(from))
    endMonday = getMondayUTC(parseIsoDateUTC(to))
  } else {
    const weeks = count ?? 8
    endMonday = getMondayUTC(todayUTC)
    startMonday = new Date(endMonday)
    startMonday.setUTCDate(startMonday.getUTCDate() - (weeks - 1) * 7)
  }

  const cursor = new Date(startMonday)
  while (cursor <= endMonday) {
    points.push({
      key: toIsoDateKey(cursor),
      label: formatDayLabel(cursor),
      income: 0,
      expense: 0,
    })
    cursor.setUTCDate(cursor.getUTCDate() + 7)
  }

  const index = new Map(points.map((p) => [p.key, p]))
  for (const t of transactions) {
    if (isSavingsOrInvestmentTransaction(t, categories)) continue
    const key = toIsoDateKey(getMondayUTC(parseIsoDateUTC(t.date)))
    const point = index.get(key)
    if (!point) continue
    const converted = convert(t.amount, t.currency)
    if (t.kind === "income") point.income += converted
    else point.expense += converted
  }
  return points
}

export function categoryBreakdownCrossCurrency(
  transactions: Transaction[],
  categories: Category[],
  kind: "income" | "expense",
  convert: ConvertFn,
): CategorySlice[] {
  const byCat = new Map<number, number>()
  for (const t of transactions) {
    if (t.kind !== kind) continue
    if (isSavingsOrInvestmentTransaction(t, categories)) continue
    const converted = convert(t.amount, t.currency)
    byCat.set(t.categoryId, (byCat.get(t.categoryId) ?? 0) + converted)
  }
  return categories
    .filter((c) => c.kind === kind)
    .map((c) => ({
      categoryId: c.id,
      name: c.name,
      color: c.color,
      value: byCat.get(c.id) ?? 0,
    }))
    .filter((s) => s.value > 0)
    .sort((a, b) => b.value - a.value)
}

export function getEffectiveBudgetPeriod(
  budget: Budget,
  now = new Date(),
): { start: Date; end: Date } {
  if (!budget.isRecurring || !budget.recurringFrequency) {
    const start = new Date(budget.startDate)
    start.setUTCHours(0, 0, 0, 0)
    const end = new Date(budget.endDate)
    end.setUTCHours(23, 59, 59, 999)
    return { start, end }
  }

  const year = now.getUTCFullYear()
  const month = now.getUTCMonth()
  const day = now.getUTCDate()

  switch (budget.recurringFrequency) {
    case "daily":
      return {
        start: new Date(Date.UTC(year, month, day, 0, 0, 0, 0)),
        end: new Date(Date.UTC(year, month, day, 23, 59, 59, 999)),
      }
    case "weekly": {
      const dayOfWeek = now.getUTCDay()
      const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek
      return {
        start: new Date(Date.UTC(year, month, day + diffToMonday, 0, 0, 0, 0)),
        end: new Date(Date.UTC(year, month, day + diffToMonday + 6, 23, 59, 59, 999)),
      }
    }
    case "monthly":
      return {
        start: new Date(Date.UTC(year, month, 1, 0, 0, 0, 0)),
        end: new Date(Date.UTC(year, month + 1, 0, 23, 59, 59, 999)),
      }
    case "yearly":
      return {
        start: new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0)),
        end: new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999)),
      }
  }
}

export function calculateBudgetConsumption(
  budget: Budget,
  transactions: Transaction[],
  convert?: ConvertFn,
  categories?: Category[],
): BudgetConsumption {
  const { start, end } = getEffectiveBudgetPeriod(budget)

  let spent = 0

  for (const t of transactions) {
    if (t.kind !== "expense") continue
    if (isSavingsOrInvestmentTransaction(t, categories)) continue

    if (budget.categoryIds.length > 0 && !budget.categoryIds.includes(t.categoryId)) {
      continue
    }

    if (
      budget.checkingAccountId !== null &&
      budget.checkingAccountId !== undefined &&
      t.checkingAccountId !== budget.checkingAccountId
    ) {
      continue
    }

    const tDate = new Date(t.date)
    if (tDate < start || tDate > end) {
      continue
    }

    const amount = convert ? convert(t.amount, t.currency) : t.amount
    spent += amount
  }

  const budgetCurrency = budget.currency || "ARS"
  const limit = convert ? convert(budget.amountLimit, budgetCurrency) : budget.amountLimit
  const percentage = limit > 0 ? (spent / limit) * 100 : 0

  let status: BudgetStatus = "normal"
  if (percentage >= 100) {
    status = "danger"
  } else if (percentage >= 80) {
    status = "warning"
  }

  return {
    budgetId: budget.id,
    amountLimit: limit,
    spent,
    percentage,
    status,
  }
}

export type CurrencyConverter = (amount: number, from: Currency, to: Currency) => number

/**
 * Computes each checking account's current balance in its own native currency:
 * initialBalance + income - expense (excluding savings/investments) + incoming transfers - outgoing transfers.
 */
export function computeCheckingAccountBalances(
  accounts: CheckingAccount[],
  transactions: Transaction[],
  transfers: AccountTransfer[],
  categories: Category[],
  convertCurrency?: CurrencyConverter,
): Map<number, number> {
  const balanceMap = new Map<number, number>()
  const accCurrencyMap = new Map<number, Currency>()

  for (const acc of accounts) {
    balanceMap.set(acc.id, acc.initialBalance)
    accCurrencyMap.set(acc.id, acc.currency)
  }

  for (const t of transactions) {
    if (!t.checkingAccountId) continue
    const accCurrency = accCurrencyMap.get(t.checkingAccountId)
    if (!accCurrency) continue
    if (isSavingsOrInvestmentTransaction(t, categories)) continue

    const amount = convertCurrency ? convertCurrency(t.amount, t.currency, accCurrency) : t.amount
    const current = balanceMap.get(t.checkingAccountId) ?? 0
    balanceMap.set(
      t.checkingAccountId,
      t.kind === "income" ? current + amount : current - amount,
    )
  }

  for (const tr of transfers) {
    const srcBal = balanceMap.get(tr.sourceAccountId)
    if (srcBal !== undefined) {
      balanceMap.set(tr.sourceAccountId, srcBal - tr.sourceAmount)
    }
    const tgtBal = balanceMap.get(tr.targetAccountId)
    if (tgtBal !== undefined) {
      balanceMap.set(tr.targetAccountId, tgtBal + tr.targetAmount)
    }
  }

  return balanceMap
}

/**
 * Computes the consolidated balance in display currency for either a specific account or all accounts ("all").
 * Includes initialBalance, non-savings/investment transactions, and account transfers.
 */
export function computeConsolidatedBalance(params: {
  accounts: CheckingAccount[]
  selectedAccountId: number | "all"
  transactions: Transaction[]
  transfers: AccountTransfer[]
  categories: Category[]
  convert: ConvertFn
}): number {
  const { accounts, selectedAccountId, transactions, transfers, categories, convert } = params
  const accountMap = new Map(accounts.map((a) => [a.id, a]))

  let total = 0

  if (selectedAccountId === "all") {
    for (const acc of accounts) {
      total += convert(acc.initialBalance, acc.currency)
    }
    for (const t of transactions) {
      if (isSavingsOrInvestmentTransaction(t, categories)) continue
      const amt = convert(t.amount, t.currency)
      total += t.kind === "income" ? amt : -amt
    }
    for (const tr of transfers) {
      const src = accountMap.get(tr.sourceAccountId)
      const tgt = accountMap.get(tr.targetAccountId)
      if (src) total -= convert(tr.sourceAmount, src.currency)
      if (tgt) total += convert(tr.targetAmount, tgt.currency)
    }
    return total
  }

  const acc = accountMap.get(selectedAccountId)
  if (!acc) return 0

  total += convert(acc.initialBalance, acc.currency)
  for (const t of transactions) {
    if (t.checkingAccountId !== selectedAccountId) continue
    if (isSavingsOrInvestmentTransaction(t, categories)) continue
    const amt = convert(t.amount, t.currency)
    total += t.kind === "income" ? amt : -amt
  }
  for (const tr of transfers) {
    if (tr.sourceAccountId === selectedAccountId) {
      total -= convert(tr.sourceAmount, acc.currency)
    }
    if (tr.targetAccountId === selectedAccountId) {
      total += convert(tr.targetAmount, acc.currency)
    }
  }
  return total
}