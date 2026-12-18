"use client"

import { useMemo, useState } from "react"
import { PencilIcon, Trash2Icon, SearchIcon, ArrowUpDownIcon, Download, ChevronDownIcon } from "lucide-react"

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { CategoryBadge } from "@/components/shared/category-badge"
import { AmountDisplay } from "@/components/shared/amount-display"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { DateRangePicker } from "@/components/shared/date-range-picker"
import { useData } from "@/context/data-context"
import { useCurrency } from "@/context/currency-context"
import { exportTransactionsToExcel } from "@/lib/excel"
import { formatCurrency, formatDate } from "@/lib/format"
import { isSavingsOrInvestmentTransaction } from "@/lib/selectors"
import type { Category, Transaction, TransactionKind } from "@/lib/types"

type SortKey = "date" | "amount"

export function CategoryFilterDropdown({
  kind,
  selectedCategories,
  onChange,
  className,
}: {
  kind: TransactionKind
  selectedCategories: Set<number>
  onChange: (next: Set<number>) => void
  className?: string
}) {
  const { categories } = useData()
  const kindCategories = useMemo(() => categories.filter((c) => c.kind === kind), [categories, kind])

  const catMap = useMemo(() => {
    const m = new Map<number, Category>()
    categories.forEach((c) => m.set(c.id, c))
    return m
  }, [categories])

  const label = useMemo(() => {
    if (selectedCategories.size === 0) return "Todas las categorías"
    if (selectedCategories.size === 1) {
      const id = [...selectedCategories][0]
      return catMap.get(id)?.name ?? "1 categoría"
    }
    return `${selectedCategories.size} categorías`
  }, [selectedCategories, catMap])

  function toggleCategory(id: number) {
    const next = new Set(selectedCategories)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    onChange(next)
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="outline"
            className={className ?? "w-full sm:w-48 justify-between gap-2"}
          />
        }
      >
        <span className="truncate">{label}</span>
        <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Categorías</DropdownMenuLabel>
          <DropdownMenuCheckboxItem
            checked={selectedCategories.size === 0}
            closeOnClick={false}
            onCheckedChange={() => onChange(new Set())}
          >
            Todas las categorías
          </DropdownMenuCheckboxItem>
          <DropdownMenuSeparator />
          {kindCategories.map((c) => (
            <DropdownMenuCheckboxItem
              key={c.id}
              checked={selectedCategories.has(c.id)}
              closeOnClick={false}
              onCheckedChange={() => toggleCategory(c.id)}
            >
              {c.name}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function TransactionTable({
  kind,
  onEdit,
  selectedCategories: controlledCategories,
}: {
  kind: TransactionKind
  onEdit: (tx: Transaction) => void
  selectedCategories?: Set<number>
}) {
  const { transactions, categories, checkingAccounts, savings, deleteTransaction } = useData()
  const { currency } = useCurrency()
  const [query, setQuery] = useState("")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [internalCategories] = useState<Set<number>>(new Set())
  const selectedCategories = controlledCategories ?? internalCategories
  const [sortKey, setSortKey] = useState<SortKey>("date")
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc")
  const [pendingDelete, setPendingDelete] = useState<Transaction | null>(null)

  const catMap = useMemo(() => {
    const m = new Map<number, Category>()
    categories.forEach((c) => m.set(c.id, c))
    return m
  }, [categories])

  const accMap = useMemo(() => {
    const m = new Map<number, (typeof checkingAccounts)[0]>()
    checkingAccounts.forEach((a) => m.set(a.id, a))
    return m
  }, [checkingAccounts])

  const rows = useMemo(() => {
    let list = transactions.filter(
      (t) => t.kind === kind && !isSavingsOrInvestmentTransaction(t, categories),
    )

    if (selectedCategories.size > 0) {
      list = list.filter((t) => selectedCategories.has(t.categoryId))
    }

    if (dateFrom) {
      list = list.filter((t) => t.date.slice(0, 10) >= dateFrom)
    }
    if (dateTo) {
      list = list.filter((t) => t.date.slice(0, 10) <= dateTo)
    }

    if (query.trim()) {
      const q = query.toLowerCase()
      list = list.filter((t) => {
        const categoryName = catMap.get(t.categoryId)?.name.toLowerCase() ?? ""
        const formattedDate = formatDate(t.date).toLowerCase()

        return (
          t.description.toLowerCase().includes(q) ||
          categoryName.includes(q) ||
          t.date.includes(q) ||
          formattedDate.includes(q)
        )
      })
    }

    list = [...list].sort((a, b) => {
      let cmp = 0
      if (sortKey === "date") cmp = a.date.localeCompare(b.date)
      else cmp = a.amount - b.amount
      return sortDir === "asc" ? cmp : -cmp
    })

    return list
  }, [transactions, categories, kind, selectedCategories, dateFrom, dateTo, query, catMap, sortKey, sortDir])

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"))
    } else {
      setSortKey(key)
      setSortDir("desc")
    }
  }

  const deleteDescription = useMemo(() => {
    if (!pendingDelete) return ""
    if (pendingDelete.savingGoalId) {
      const goal = savings.find((s) => s.id === pendingDelete.savingGoalId)
      const goalName = goal?.name ?? "una meta de ahorro"
      const amount = formatCurrency(pendingDelete.amount, pendingDelete.currency)
      if (pendingDelete.kind === "expense") {
        return `Esta transferencia está vinculada a la meta "${goalName}". Al eliminarla, el ahorro se reducirá en ${amount}. ¿Continuar?`
      }
      return `Esta transferencia está vinculada a la meta "${goalName}". Al eliminarla, el ahorro se aumentará en ${amount}. ¿Continuar?`
    }
    if (pendingDelete.investmentContributionId) {
      const amount = formatCurrency(pendingDelete.amount, pendingDelete.currency)
      return `Esta transferencia está vinculada a una inversión. Al eliminarla, el valor invertido y actual se ajustarán en ${amount}. ¿Continuar?`
    }
    return `¿Seguro que querés eliminar "${pendingDelete.description}"? Esta acción no se puede deshacer.`
  }, [pendingDelete, savings])

  function handleExport() {
    exportTransactionsToExcel(rows, categories, currency, checkingAccounts)
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 min-w-0">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por descripción, categoría o fecha"
            className="pl-9"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <DateRangePicker
            dateFrom={dateFrom}
            dateTo={dateTo}
            onChange={(from, to) => {
              setDateFrom(from)
              setDateTo(to)
            }}
            onClear={() => {
              setDateFrom("")
              setDateTo("")
            }}
            placeholder="Filtrar por fecha"
            className="flex-1 sm:flex-initial"
          />

          <Button variant="outline" size="sm" onClick={handleExport} className="shrink-0">
            <Download className="size-4" />
            Exportar
          </Button>
        </div>
      </div>

      {rows.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SearchIcon />
            </EmptyMedia>
            <EmptyTitle>Sin movimientos</EmptyTitle>
            <EmptyDescription>
              No se encontraron {kind === "income" ? "ingresos" : "gastos"} con los filtros actuales.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          {/* Mobile card list */}
          <div className="flex flex-col gap-2.5 max-h-[50vh] overflow-y-auto sm:hidden">
            {rows.map((tx) => {
              const cat = catMap.get(tx.categoryId)
              const acc = tx.checkingAccountId ? accMap.get(tx.checkingAccountId) : undefined
              return (
                <div
                  key={tx.id}
                  className="flex flex-col gap-2 rounded-lg border bg-card p-3 text-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-foreground truncate">{tx.description}</div>
                      {acc && (
                        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground mt-0.5">
                          <span
                            className="size-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: `var(${acc.color})` }}
                          />
                          <span className="truncate">{acc.name}</span>
                        </div>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <AmountDisplay
                        value={tx.amount}
                        from={tx.currency}
                        kind={kind}
                        showSign
                        className="justify-end block font-semibold"
                      />
                      {tx.currency !== currency && (
                        <span className="font-mono text-[10px] text-muted-foreground tabular-nums block">
                          ({tx.currency === "ARS" ? "$" : "US$"}{" "}
                          {tx.amount.toLocaleString("es-AR", { maximumFractionDigits: 2 })})
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/50">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs text-muted-foreground whitespace-nowrap">
                        {formatDate(tx.date)}
                      </span>
                      {cat && <CategoryBadge name={cat.name} color={cat.color} />}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => onEdit(tx)}
                        aria-label="Editar movimiento"
                      >
                        <PencilIcon className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => setPendingDelete(tx)}
                        aria-label="Eliminar movimiento"
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <Trash2Icon className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          {/* Desktop / Tablet scrollable table (max 50vh) */}
          <div className="hidden sm:block overflow-hidden rounded-lg border [&_[data-slot=table-container]]:max-h-[50vh] [&_[data-slot=table-container]]:overflow-y-auto">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-background shadow-[0_1px_0_0_var(--border)]">
                <TableRow>
                <TableHead>
                  <button
                    type="button"
                    onClick={() => toggleSort("date")}
                    className="inline-flex items-center gap-1 font-medium hover:text-foreground"
                  >
                    Fecha
                    <ArrowUpDownIcon className="size-3" />
                  </button>
                </TableHead>
                <TableHead>Descripción</TableHead>
                <TableHead>Categoría</TableHead>
                <TableHead className="text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort("amount")}
                    className="ml-auto inline-flex items-center gap-1 font-medium hover:text-foreground"
                  >
                    Monto
                    <ArrowUpDownIcon className="size-3" />
                  </button>
                </TableHead>
                <TableHead className="w-20 text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((tx) => {
                const cat = catMap.get(tx.categoryId)
                return (
                  <TableRow key={tx.id}>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {formatDate(tx.date)}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium text-foreground">{tx.description}</div>
                      {tx.checkingAccountId && accMap.get(tx.checkingAccountId) && (
                        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground mt-0.5">
                          <span
                            className="size-1.5 rounded-full shrink-0"
                            style={{
                              backgroundColor: `var(${accMap.get(tx.checkingAccountId)!.color})`,
                            }}
                          />
                          <span className="truncate">{accMap.get(tx.checkingAccountId)!.name}</span>
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      {cat ? (
                        <CategoryBadge name={cat.name} color={cat.color} />
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <AmountDisplay
                        value={tx.amount}
                        from={tx.currency}
                        kind={kind}
                        showSign
                        className="justify-end block"
                      />
                      {tx.currency !== currency && (
                        <span className="font-mono text-[10px] text-muted-foreground tabular-nums block">
                          ({tx.currency === "ARS" ? "$" : "US$"}{" "}
                          {tx.amount.toLocaleString("es-AR", { maximumFractionDigits: 2 })})
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => onEdit(tx)}
                          aria-label="Editar movimiento"
                        >
                          <PencilIcon />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setPendingDelete(tx)}
                          aria-label="Eliminar movimiento"
                          className="text-muted-foreground hover:text-destructive"
                        >
                          <Trash2Icon />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
        </>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(o) => !o && setPendingDelete(null)}
        title="Eliminar movimiento"
        description={deleteDescription}
        confirmLabel="Eliminar"
        onConfirm={() => {
          if (pendingDelete) deleteTransaction(pendingDelete.id)
          setPendingDelete(null)
        }}
      />
    </div>
  )
}