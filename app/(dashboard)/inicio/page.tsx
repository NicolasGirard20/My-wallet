"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import {
  ArrowDownLeft,
  ArrowUpRight,
  PiggyBank,
  TrendingUp,
  Wallet,
} from "lucide-react"

import { useCurrency } from "@/context/currency-context"
import { useData } from "@/context/data-context"
import {
  categoryBreakdownCrossCurrency,
  computeConsolidatedBalance,
  incomeExpenseSeriesCrossCurrency,
  isSavingsOrInvestmentTransaction,
  totalsCrossCurrency,
  type ChartGranularity,
} from "@/lib/selectors"
import { formatDate } from "@/lib/format"
import { navItems } from "@/lib/nav"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { PageHeader } from "@/components/layout/page-header"
import { StatCard } from "@/components/dashboard/stat-card"
import { PeriodFilter, type PeriodFilter as PeriodFilterValue } from "@/components/dashboard/period-filter"
import { BalanceChart } from "@/components/dashboard/balance-chart"
import { CategoryChart } from "@/components/dashboard/category-chart"
import { AmountDisplay } from "@/components/shared/amount-display"
import { CategoryBadge } from "@/components/shared/category-badge"
import { cn } from "@/lib/utils"

const GRANULARITY_OPTIONS: { value: ChartGranularity; label: string }[] = [
  { value: "day", label: "Día" },
  { value: "week", label: "Semana" },
  { value: "month", label: "Mes" },
]

export default function InicioPage() {
  const {
    transactions,
    allTransactions,
    categories,
    allSavings,
    allInvestments,
    checkingAccounts,
    accountTransfers,
    activeAccount,
    selectedAccountId,
    getCategory,
  } = useData()
  const { currency, convert, rate, dollarType } = useCurrency()
  const [period, setPeriod] = useState<PeriodFilterValue>({ mode: "total" })
  const [chartGranularity, setChartGranularity] = useState<ChartGranularity>("day")

  const currentTxs = selectedAccountId === "all" ? allTransactions : transactions

  const inRange = period.mode === "range"
  const rangedTransactions = useMemo(() => {
    const base = currentTxs.filter((t) => !isSavingsOrInvestmentTransaction(t, categories))
    if (period.mode !== "range") return base
    return base.filter((t) => {
      const d = t.date.slice(0, 10)
      return d >= period.from && d <= period.to
    })
  }, [currentTxs, categories, period])

  const { income, expense } = totalsCrossCurrency(rangedTransactions, convert, categories)
  const rangedTransfers = useMemo(() => {
    if (period.mode !== "range") return accountTransfers
    return accountTransfers.filter((tr) => {
      const d = tr.date.slice(0, 10)
      return d >= period.from && d <= period.to
    })
  }, [accountTransfers, period])

  const balance = useMemo(
    () =>
      computeConsolidatedBalance({
        accounts: checkingAccounts,
        selectedAccountId,
        transactions: rangedTransactions,
        transfers: rangedTransfers,
        categories,
        convert,
      }),
    [checkingAccounts, selectedAccountId, rangedTransactions, rangedTransfers, categories, convert],
  )
  const chartSeries = useMemo(
    () =>
      incomeExpenseSeriesCrossCurrency(
        rangedTransactions,
        convert,
        inRange
          ? { granularity: chartGranularity, from: period.from, to: period.to }
          : {
              granularity: chartGranularity,
              count: chartGranularity === "day" ? 30 : chartGranularity === "week" ? 8 : 6,
            },
        categories,
      ),
    [rangedTransactions, convert, inRange, chartGranularity, period, categories],
  )
  const expenseSlices = categoryBreakdownCrossCurrency(
    rangedTransactions, categories, "expense", convert,
  )

  const filteredSavings = useMemo(
    () =>
      selectedAccountId === "all"
        ? allSavings
        : allSavings.filter((s) => s.checkingAccountId === selectedAccountId),
    [allSavings, selectedAccountId],
  )

  const filteredInvestments = useMemo(
    () =>
      selectedAccountId === "all"
        ? allInvestments
        : allInvestments.filter((i) => i.checkingAccountId === selectedAccountId),
    [allInvestments, selectedAccountId],
  )

  const totalSaved = filteredSavings.reduce((acc, s) => acc + convert(s.saved, s.currency), 0)
  const invValue = filteredInvestments.reduce((acc, i) => acc + convert(i.currentValue, i.currency), 0)
  const periodSavingsAndInvestments = useMemo(() => {
    if (period.mode !== "range") return 0
    let sum = totalSaved
    for (const inv of filteredInvestments) {
      const createdDate = inv.createdAt.slice(0, 10)
      if (createdDate >= period.from && createdDate <= period.to) {
        sum += convert(inv.invested, inv.currency)
      }
      for (const c of inv.contributions) {
        const d = c.date.slice(0, 10)
        if (d >= period.from && d <= period.to) sum += convert(c.amount, c.currency)
      }
    }
    return sum
  }, [filteredInvestments, totalSaved, period, convert])

  const recent = [...rangedTransactions]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 6)

  const currencyLabel = currency === "USD" ? "dólares" : "pesos"
  const rateHint = rate
    ? `Dólar ${rate.nombre}: C $${rate.compra.toLocaleString("es-AR", { maximumFractionDigits: 0 })} / V $${rate.venta.toLocaleString("es-AR", { maximumFractionDigits: 0 })}`
    : `Tipo de dólar: ${dollarType}`

  const periodLabel = inRange
    ? `Período: ${formatDate(period.from, "long")} – ${formatDate(period.to, "long")}`
    : "Todo el historial"

  const headerDescription = activeAccount
    ? `Mostrando movimientos de ${activeAccount.name} (${activeAccount.currency}) expresados en ${currencyLabel}.`
    : `Resumen general consolidado de tus finanzas en ${currencyLabel} (USD + ARS convertidos).`

  return (
    <>
      <PageHeader
        title={activeAccount ? `Inicio — ${activeAccount.name}` : "Inicio"}
        description={headerDescription}
        actions={<PeriodFilter value={period} onChange={setPeriod} />}
      />

      {/* Stats — Mobile: single compact card (Propuesta 1) */}
      <Card className="gap-0 overflow-hidden py-0 sm:hidden">
        <div className="flex flex-col gap-1.5 border-b border-border/70 bg-primary/5 px-4 py-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">Balance total</span>
            <span className="flex size-7 items-center justify-center rounded-lg bg-background/80 text-foreground">
              <Wallet className="size-3.5" />
            </span>
          </div>
          <AmountDisplay value={balance} className="text-2xl font-semibold tracking-tight tabular-nums" />
        </div>

        <div className="grid grid-cols-2 divide-x divide-border/70 border-b border-border/70">
          <div className="flex min-w-0 flex-col gap-1 px-4 py-3">
            <div className="flex items-center gap-1.5">
              <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                <ArrowUpRight className="size-3" />
              </span>
              <span className="truncate text-xs font-medium text-muted-foreground">Ingresos</span>
            </div>
            <AmountDisplay
              value={income}
              kind="income"
              className="truncate text-base font-semibold tabular-nums"
            />
          </div>

          <div className="flex min-w-0 flex-col gap-1 px-4 py-3">
            <div className="flex items-center gap-1.5">
              <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-destructive/10 text-destructive">
                <ArrowDownLeft className="size-3" />
              </span>
              <span className="truncate text-xs font-medium text-muted-foreground">Gastos</span>
            </div>
            <AmountDisplay
              value={expense}
              kind="expense"
              className="truncate text-base font-semibold tabular-nums"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-foreground">
              <PiggyBank className="size-3.5" />
            </span>
            <span className="truncate text-xs font-medium text-muted-foreground">
              Ahorros + Inversiones
            </span>
          </div>
          <AmountDisplay
            value={inRange ? periodSavingsAndInvestments : totalSaved + invValue}
            className="shrink-0 text-base font-semibold tabular-nums"
          />
        </div>

        <div className="bg-muted/40 px-4 py-2 text-[11px] text-muted-foreground">
          {periodLabel} · USD + ARS convertidos
        </div>
      </Card>

      {/* Stats — Tablet & Desktop */}
      <div className="hidden sm:grid sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <StatCard
          title="Balance total"
          value={balance}
          icon={Wallet}
          accent
          hint={inRange ? `Balance en el período · ${periodLabel}` : "USD + ARS convertidos"}
        />
        <StatCard
          title="Ingresos"
          value={income}
          kind="income"
          icon={ArrowUpRight}
          hint={inRange ? `Ingresos en el período · ${periodLabel}` : "USD + ARS convertidos"}
        />
        <StatCard
          title="Gastos"
          value={expense}
          kind="expense"
          icon={ArrowDownLeft}
          hint={inRange ? `Gastos en el período · ${periodLabel}` : "USD + ARS convertidos"}
        />
        <StatCard
          title="Ahorros + Inversiones"
          value={inRange ? periodSavingsAndInvestments : totalSaved + invValue}
          icon={PiggyBank}
          hint={inRange ? `Ahorros + inversiones en el período · ${periodLabel}` : "USD + ARS convertidos"}
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex flex-col gap-1">
              <CardTitle>Ingresos vs Gastos</CardTitle>
              <CardDescription>
                {inRange
                  ? `Evolución ${chartGranularity === "day" ? "diaria" : chartGranularity === "week" ? "semanal" : "mensual"} del período · ${periodLabel}`
                  : chartGranularity === "day"
                    ? "Evolución de los últimos 30 días"
                    : chartGranularity === "week"
                      ? "Evolución de las últimas 8 semanas"
                      : "Evolución de los últimos 6 meses"}{" "}
                · USD + ARS convertidos a {currencyLabel}
              </CardDescription>
            </div>
            <div
              role="group"
              aria-label="Agrupación del gráfico"
              className="inline-flex w-fit shrink-0 items-center rounded-lg border border-border/70 bg-muted/50 p-0.5"
            >
              {GRANULARITY_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setChartGranularity(opt.value)}
                  aria-pressed={chartGranularity === opt.value}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                    chartGranularity === opt.value
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </CardHeader>
          <CardContent>
            <BalanceChart data={chartSeries} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Gastos por categoría</CardTitle>
            <CardDescription>
              {inRange ? `Distribución del período · ${periodLabel}` : "Distribución histórica"} · USD + ARS convertidos
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <CategoryChart data={expenseSlices} />
            <div className="flex flex-col gap-2">
              {expenseSlices.slice(0, 4).map((slice) => (
                <div key={slice.categoryId} className="flex items-center justify-between text-sm">
                  <CategoryBadge name={slice.name} color={slice.color} />
                  <AmountDisplay value={slice.value} className="text-muted-foreground" />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent + quick links */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Movimientos recientes</CardTitle>
            <CardDescription>
              {inRange
                ? `Últimas transacciones del período · ${periodLabel}`
                : "Últimas transacciones de todas las monedas"} · USD + ARS convertidos a {currencyLabel}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col">
            {recent.map((tx, i) => {
              const cat = getCategory(tx.categoryId)
              return (
                <div key={tx.id}>
                  {i > 0 ? <Separator /> : null}
                  <div className="flex items-center justify-between gap-3 py-3">
                    <div className="flex items-center gap-3">
                      <span
                        className={
                          tx.kind === "income"
                            ? "flex size-9 items-center justify-center rounded-full bg-primary/10 text-primary"
                            : "flex size-9 items-center justify-center rounded-full bg-destructive/10 text-destructive"
                        }
                      >
                        {tx.kind === "income" ? (
                          <ArrowUpRight className="size-4" />
                        ) : (
                          <ArrowDownLeft className="size-4" />
                        )}
                      </span>
                      <div className="flex flex-col">
                        <span className="text-sm font-medium">{tx.description}</span>
                        <span className="text-xs text-muted-foreground">
                          {cat?.name} · {formatDate(tx.date)}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <AmountDisplay
                        value={tx.kind === "income" ? tx.amount : -tx.amount}
                        kind={tx.kind}
                        showSign
                        from={tx.currency}
                        className="text-sm font-semibold"
                      />
                      <span className="text-[10px] text-muted-foreground">{tx.currency}</span>
                    </div>
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Accesos rápidos</CardTitle>
            <CardDescription>Ir a otras secciones</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3">
            {navItems
              .filter((item) => item.href !== "/inicio")
              .map((item) => {
                const Icon = item.icon
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="flex flex-col gap-2 rounded-lg border p-3 transition-colors hover:border-primary/40 hover:bg-primary/5"
                  >
                    <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Icon className="size-4" />
                    </span>
                    <span className="text-sm font-medium">{item.label}</span>
                  </Link>
                )
              })}
            <div className="col-span-2 flex items-center gap-2 rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
              <TrendingUp className="size-4 shrink-0" />
              Los totales del panel incluyen USD + ARS convertidos con la cotización activa.
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  )
}