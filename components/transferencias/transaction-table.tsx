"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDownIcon,
  Download,
  PencilIcon,
  SearchIcon,
  Trash2Icon,
  X,
} from "lucide-react"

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
import { AmountDisplay } from "@/components/shared/amount-display"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { DateRangePicker } from "@/components/shared/date-range-picker"
import { useData } from "@/context/data-context"
import { useCurrency } from "@/context/currency-context"
import { exportTransactionsToExcel } from "@/lib/excel"
import { formatCurrency, formatDate } from "@/lib/format"
import { isSavingsOrInvestmentTransaction } from "@/lib/selectors"
import type { Category, Transaction, TransactionKind } from "@/lib/types"
import { afterNextPaint, cn } from "@/lib/utils"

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
  const {
    transactions,
    categories,
    checkingAccounts,
    savings,
    selectedAccountId,
    deleteTransaction,
    deleteTransactions,
  } = useData()
  const { currency, convert } = useCurrency()
  const [query, setQuery] = useState("")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [internalCategories] = useState<Set<number>>(new Set())
  const selectedCategories = controlledCategories ?? internalCategories
  const [sortKey, setSortKey] = useState<SortKey>("date")
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc")
  const [pendingDelete, setPendingDelete] = useState<Transaction | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false)
  const headerCheckboxRef = useRef<HTMLInputElement>(null)
  const mobileHeaderCheckboxRef = useRef<HTMLInputElement>(null)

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

  const totalBaseCount = useMemo(
    () =>
      transactions.filter(
        (t) => t.kind === kind && !isSavingsOrInvestmentTransaction(t, categories),
      ).length,
    [transactions, kind, categories],
  )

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

  const filteredTotal = useMemo(
    () => rows.reduce((sum, tx) => sum + convert(tx.amount, tx.currency), 0),
    [rows, convert],
  )

  const categoriesKey = useMemo(
    () => [...selectedCategories].sort((a, b) => a - b).join(","),
    [selectedCategories],
  )

  useEffect(() => {
    setSelectedIds(new Set())
  }, [query, categoriesKey, dateFrom, dateTo, selectedAccountId])

  const visibleIds = useMemo(() => rows.map((tx) => tx.id), [rows])
  const selectedVisibleIds = useMemo(
    () => visibleIds.filter((id) => selectedIds.has(id)),
    [visibleIds, selectedIds],
  )
  const allVisibleSelected =
    rows.length > 0 && selectedVisibleIds.length === rows.length
  const someVisibleSelected =
    selectedVisibleIds.length > 0 && selectedVisibleIds.length < rows.length

  useEffect(() => {
    if (headerCheckboxRef.current) {
      headerCheckboxRef.current.indeterminate = someVisibleSelected
    }
    if (mobileHeaderCheckboxRef.current) {
      mobileHeaderCheckboxRef.current.indeterminate = someVisibleSelected
    }
  }, [someVisibleSelected])

  function toggleAllVisible() {
    if (allVisibleSelected) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(visibleIds))
    }
  }

  function toggleRow(id: number) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function handleBulkDeleteConfirm() {
    const idsToDelete = [...selectedVisibleIds]
    if (idsToDelete.length === 0) return
    try {
      await deleteTransactions(idsToDelete)
      setSelectedIds(new Set())
      const label =
        idsToDelete.length === 1
          ? "1 movimiento eliminado"
          : `${idsToDelete.length} movimientos eliminados`
      afterNextPaint(() => toast.success(label))
    } catch {
      toast.error("No se pudieron eliminar los movimientos seleccionados")
    }
  }

  const hasActiveFilters = query.trim().length > 0 || dateFrom.length > 0 || dateTo.length > 0

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"))
    } else {
      setSortKey(key)
      setSortDir("desc")
    }
  }

  function renderSortIcon(key: SortKey) {
    if (sortKey !== key) {
      return <ArrowUpDown className="size-3.5 text-muted-foreground/60" aria-hidden />
    }
    return sortDir === "asc" ? (
      <ArrowUp className="size-3.5 text-foreground" aria-hidden />
    ) : (
      <ArrowDown className="size-3.5 text-foreground" aria-hidden />
    )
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
    <div className="overflow-hidden rounded-xl border border-border/80 bg-card">
      {/* Integrated toolbar */}
      <div className="flex flex-col gap-3 border-b border-border/70 px-4 py-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 min-w-0">
          <SearchIcon
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por descripción, categoría o fecha..."
            className="bg-muted/30 pl-9 pr-8"
            aria-label="Buscar por descripción, categoría o fecha"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Limpiar búsqueda"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-sm p-0.5 text-muted-foreground transition-colors hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          )}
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

          <Button
            variant="outline"
            size="sm"
            onClick={handleExport}
            disabled={rows.length === 0}
            className="shrink-0"
          >
            <Download className="size-4" />
            Exportar
          </Button>
        </div>
      </div>

      {selectedVisibleIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-muted/40 px-4 py-2.5">
          <span className="text-xs font-medium tabular-nums text-foreground">
            {selectedVisibleIds.length}{" "}
            {selectedVisibleIds.length === 1
              ? "movimiento seleccionado"
              : "movimientos seleccionados"}
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setSelectedIds(new Set())}
            >
              Limpiar
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => setBulkConfirmOpen(true)}
            >
              <Trash2Icon className="size-3.5" />
              Eliminar seleccionados ({selectedVisibleIds.length})
            </Button>
          </div>
        </div>
      )}

      {rows.length === 0 ? (
        <div className="p-8">
          <Empty className="border-0">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <SearchIcon />
              </EmptyMedia>
              <EmptyTitle>Sin movimientos</EmptyTitle>
              <EmptyDescription>
                No se encontraron {kind === "income" ? "ingresos" : "gastos"} con los filtros actuales.
              </EmptyDescription>
            </EmptyHeader>
            {hasActiveFilters && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setQuery("")
                  setDateFrom("")
                  setDateTo("")
                }}
              >
                Limpiar filtros
              </Button>
            )}
          </Empty>
        </div>
      ) : (
        <>
          {/* Mobile stacked list */}
          <div className="max-h-[60vh] divide-y divide-border/60 overflow-y-auto sm:hidden">
            <label className="flex cursor-pointer items-center gap-2.5 bg-muted/30 px-4 py-2.5 text-xs font-medium text-muted-foreground">
              <input
                ref={mobileHeaderCheckboxRef}
                type="checkbox"
                checked={allVisibleSelected}
                onChange={toggleAllVisible}
                aria-label="Seleccionar todos"
                className="size-4 cursor-pointer rounded border-border accent-primary"
              />
              <span>Seleccionar todos ({rows.length})</span>
            </label>
            {rows.map((tx) => {
              const cat = catMap.get(tx.categoryId)
              const acc = tx.checkingAccountId ? accMap.get(tx.checkingAccountId) : undefined
              const isSelected = selectedIds.has(tx.id)
              return (
                <div
                  key={tx.id}
                  className={cn(
                    "space-y-2 px-4 py-3 text-sm transition-colors",
                    isSelected && "bg-muted/30",
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleRow(tx.id)}
                      aria-label={`Seleccionar ${tx.description}`}
                      className="mt-0.5 size-4 shrink-0 cursor-pointer rounded border-border accent-primary"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-foreground">{tx.description}</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                        <span className="tabular-nums whitespace-nowrap">{formatDate(tx.date)}</span>
                        {acc && (
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            <span
                              aria-hidden
                              className="size-1.5 shrink-0 rounded-full"
                              style={{ backgroundColor: `var(${acc.color})` }}
                            />
                            <span className="truncate">{acc.name}</span>
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <AmountDisplay
                        value={tx.amount}
                        from={tx.currency}
                        kind={kind}
                        showSign
                        className="block justify-end font-semibold tabular-nums"
                      />
                      {tx.currency !== currency && (
                        <span className="block font-mono text-[10px] text-muted-foreground tabular-nums">
                          ({formatCurrency(tx.amount, tx.currency)})
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {cat ? (
                        <span className="inline-flex items-center gap-2 text-xs text-muted-foreground min-w-0">
                          <span
                            aria-hidden
                            className="size-2 shrink-0 rounded-full"
                            style={{ backgroundColor: `var(${cat.color})` }}
                          />
                          <span className="truncate">{cat.name}</span>
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground/70">Sin categoría</span>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => onEdit(tx)}
                        aria-label={`Editar ${tx.description}`}
                        className="text-muted-foreground transition-colors hover:text-foreground"
                      >
                        <PencilIcon className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => setPendingDelete(tx)}
                        aria-label={`Eliminar ${tx.description}`}
                        className="text-muted-foreground transition-colors hover:text-destructive"
                      >
                        <Trash2Icon className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          {/* Desktop / Tablet scrollable table */}
          <div className="hidden sm:block max-h-[60vh] overflow-y-auto">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-muted/50 backdrop-blur-sm">
                <TableRow className="border-border/70 hover:bg-transparent">
                  <TableHead className="h-10 w-10 px-4">
                    <input
                      ref={headerCheckboxRef}
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleAllVisible}
                      aria-label="Seleccionar todos"
                      className="size-4 cursor-pointer rounded border-border accent-primary align-middle"
                    />
                  </TableHead>
                  <TableHead className="h-10 w-32 px-4 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    <button
                      type="button"
                      onClick={() => toggleSort("date")}
                      className="inline-flex items-center gap-1.5 transition-colors hover:text-foreground"
                    >
                      Fecha
                      {renderSortIcon("date")}
                    </button>
                  </TableHead>
                  <TableHead className="h-10 px-4 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    Descripción
                  </TableHead>
                  <TableHead className="h-10 w-44 px-4 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    Categoría
                  </TableHead>
                  <TableHead className="h-10 w-40 px-4 text-right text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    <button
                      type="button"
                      onClick={() => toggleSort("amount")}
                      className="ml-auto inline-flex items-center gap-1.5 transition-colors hover:text-foreground"
                    >
                      Monto
                      {renderSortIcon("amount")}
                    </button>
                  </TableHead>
                  <TableHead className="h-10 w-24 px-4 text-right text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    Acciones
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((tx) => {
                  const cat = catMap.get(tx.categoryId)
                  const acc = tx.checkingAccountId ? accMap.get(tx.checkingAccountId) : undefined
                  const isSelected = selectedIds.has(tx.id)
                  return (
                    <TableRow
                      key={tx.id}
                      data-state={isSelected ? "selected" : undefined}
                      className={cn(
                        "border-border/60 transition-colors hover:bg-muted/40",
                        isSelected && "bg-muted/30",
                      )}
                    >
                      <TableCell className="w-10 px-4 py-3">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleRow(tx.id)}
                          aria-label={`Seleccionar ${tx.description}`}
                          className="size-4 cursor-pointer rounded border-border accent-primary align-middle"
                        />
                      </TableCell>
                      <TableCell className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-muted-foreground">
                        {formatDate(tx.date)}
                      </TableCell>
                      <TableCell className="min-w-0 px-4 py-3">
                        <p className="truncate font-medium text-foreground">{tx.description}</p>
                        {acc && (
                          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                            <span
                              aria-hidden
                              className="size-1.5 shrink-0 rounded-full"
                              style={{ backgroundColor: `var(${acc.color})` }}
                            />
                            <span className="truncate">{acc.name}</span>
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="px-4 py-3">
                        {cat ? (
                          <span className="inline-flex items-center gap-2 text-sm text-foreground min-w-0">
                            <span
                              aria-hidden
                              className="size-2 shrink-0 rounded-full ring-2 ring-background"
                              style={{ backgroundColor: `var(${cat.color})` }}
                            />
                            <span className="truncate">{cat.name}</span>
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground/70">—</span>
                        )}
                      </TableCell>
                      <TableCell className="px-4 py-3 text-right">
                        <AmountDisplay
                          value={tx.amount}
                          from={tx.currency}
                          kind={kind}
                          showSign
                          className="block justify-end font-medium tabular-nums"
                        />
                        {tx.currency !== currency && (
                          <span className="block font-mono text-[10px] text-muted-foreground tabular-nums">
                            ({formatCurrency(tx.amount, tx.currency)})
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-0.5">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => onEdit(tx)}
                            aria-label={`Editar ${tx.description}`}
                            className="text-muted-foreground transition-colors hover:text-foreground"
                          >
                            <PencilIcon className="size-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => setPendingDelete(tx)}
                            aria-label={`Eliminar ${tx.description}`}
                            className="text-muted-foreground transition-colors hover:text-destructive"
                          >
                            <Trash2Icon className="size-3.5" />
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

      {/* Footer summary */}
      {rows.length > 0 && (
        <div className="flex flex-wrap items-center justify-start gap-x-4 gap-y-1 border-t border-border/60 bg-muted/20 px-4 py-2.5 text-xs text-muted-foreground">
          <span className="tabular-nums">
            Total:{" "}
            <span className="font-medium text-foreground">
              {formatCurrency(filteredTotal, currency)}
            </span>
          </span>
          <span className="hidden sm:inline text-border" aria-hidden>
            |
          </span>
          <span className="tabular-nums">
            Mostrando {rows.length} de {totalBaseCount}{" "}
            {totalBaseCount === 1 ? "movimiento" : "movimientos"}
          </span>
        </div>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(o) => !o && setPendingDelete(null)}
        title="Eliminar movimiento"
        description={deleteDescription}
        confirmLabel="Eliminar"
        onConfirm={async () => {
          if (!pendingDelete) return
          const deletedId = pendingDelete.id
          await deleteTransaction(deletedId)
          setSelectedIds((prev) => {
            if (!prev.has(deletedId)) return prev
            const next = new Set(prev)
            next.delete(deletedId)
            return next
          })
          setPendingDelete(null)
        }}
      />

      <ConfirmDialog
        open={bulkConfirmOpen}
        onOpenChange={setBulkConfirmOpen}
        title="Eliminar movimientos seleccionados"
        description={`¿Seguro que querés eliminar ${selectedVisibleIds.length} ${selectedVisibleIds.length === 1 ? "movimiento seleccionado" : "movimientos seleccionados"}? Si alguno está vinculado a ahorros, inversiones o servicios, sus saldos también se ajustarán. Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar"
        onConfirm={handleBulkDeleteConfirm}
      />
    </div>
  )
}