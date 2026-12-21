"use client"

import { useMemo, useState } from "react"
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  SearchIcon,
  Trash2Icon,
  X,
} from "lucide-react"
import { toast } from "sonner"

import { useData } from "@/context/data-context"
import { formatCurrency, formatDate } from "@/lib/format"
import type { AccountTransfer } from "@/lib/types"
import { CheckingAccountManager } from "@/components/layout/checking-account-manager"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { DateRangePicker } from "@/components/shared/date-range-picker"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

type SortKey = "date" | "amount"

export default function EntreCuentasPage() {
  const { accountTransfers, checkingAccounts, selectedAccountId, deleteTransfer } = useData()

  const [query, setQuery] = useState("")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [sortKey, setSortKey] = useState<SortKey>("date")
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc")
  const [managerOpen, setManagerOpen] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<AccountTransfer | null>(null)

  const accMap = useMemo(() => {
    const m = new Map<number, (typeof checkingAccounts)[0]>()
    checkingAccounts.forEach((a) => m.set(a.id, a))
    return m
  }, [checkingAccounts])

  const totalBaseCount = useMemo(() => {
    if (selectedAccountId === "all") return accountTransfers.length
    return accountTransfers.filter(
      (tr) => tr.sourceAccountId === selectedAccountId || tr.targetAccountId === selectedAccountId,
    ).length
  }, [accountTransfers, selectedAccountId])

  const rows = useMemo(() => {
    let list = accountTransfers

    if (selectedAccountId !== "all") {
      list = list.filter(
        (tr) => tr.sourceAccountId === selectedAccountId || tr.targetAccountId === selectedAccountId,
      )
    }

    if (dateFrom) {
      list = list.filter((tr) => tr.date.slice(0, 10) >= dateFrom)
    }
    if (dateTo) {
      list = list.filter((tr) => tr.date.slice(0, 10) <= dateTo)
    }

    if (query.trim()) {
      const q = query.trim().toLowerCase()
      list = list.filter((tr) => {
        const srcName = accMap.get(tr.sourceAccountId)?.name.toLowerCase() ?? ""
        const tgtName = accMap.get(tr.targetAccountId)?.name.toLowerCase() ?? ""
        const desc = (tr.description ?? "").toLowerCase()
        const dateStr = formatDate(tr.date).toLowerCase()
        return (
          srcName.includes(q) ||
          tgtName.includes(q) ||
          desc.includes(q) ||
          dateStr.includes(q)
        )
      })
    }

    return [...list].sort((a, b) => {
      const cmp =
        sortKey === "date"
          ? a.date.localeCompare(b.date)
          : a.sourceAmount - b.sourceAmount
      return sortDir === "asc" ? cmp : -cmp
    })
  }, [accountTransfers, selectedAccountId, dateFrom, dateTo, query, accMap, sortKey, sortDir])

  const hasActiveFilters = query.trim().length > 0 || dateFrom.length > 0 || dateTo.length > 0

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"))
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

  async function handleDeleteConfirm() {
    if (!pendingDelete) return
    try {
      await deleteTransfer(pendingDelete.id)
      toast.success("Transferencia eliminada y saldos actualizados")
    } catch {
      toast.error("No se pudo eliminar la transferencia")
    } finally {
      setPendingDelete(null)
    }
  }

  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-sm text-muted-foreground">
          Seguimiento de transferencias internas entre tus cuentas corrientes.
        </div>
        <Button
          className="w-full sm:w-auto"
          onClick={() => setManagerOpen(true)}
        >
          <ArrowLeftRight className="size-4" data-icon="inline-start" />
          Nueva transferencia
        </Button>
      </div>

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
              placeholder="Buscar por cuenta, descripción o fecha..."
              className="bg-muted/30 pl-9 pr-8"
              aria-label="Buscar por cuenta, descripción o fecha"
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
            className="w-full sm:w-auto"
          />
        </div>

        {rows.length === 0 ? (
          <div className="p-8">
            <Empty className="border-0">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ArrowLeftRight />
                </EmptyMedia>
                <EmptyTitle>Sin transferencias entre cuentas</EmptyTitle>
                <EmptyDescription>
                  No se encontraron traspasos internos con los filtros actuales.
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
              {rows.map((tr) => {
                const src = accMap.get(tr.sourceAccountId)
                const tgt = accMap.get(tr.targetAccountId)
                const sameCurrency = src && tgt && src.currency === tgt.currency

                return (
                  <div key={tr.id} className="space-y-2 px-4 py-3 text-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-foreground">
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            {src && (
                              <span
                                aria-hidden
                                className="size-2 shrink-0 rounded-full"
                                style={{ backgroundColor: `var(${src.color})` }}
                              />
                            )}
                            <span className="truncate">{src?.name ?? `Cuenta #${tr.sourceAccountId}`}</span>
                          </span>
                          <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            {tgt && (
                              <span
                                aria-hidden
                                className="size-2 shrink-0 rounded-full"
                                style={{ backgroundColor: `var(${tgt.color})` }}
                              />
                            )}
                            <span className="truncate">{tgt?.name ?? `Cuenta #${tr.targetAccountId}`}</span>
                          </span>
                        </div>
                        {tr.description && (
                          <p className="truncate text-xs text-muted-foreground">
                            {tr.description}
                          </p>
                        )}
                      </div>

                      <div className="shrink-0 text-right">
                        <div className="font-mono text-sm font-semibold tabular-nums text-foreground">
                          {formatCurrency(tr.sourceAmount, src?.currency ?? "ARS")}
                        </div>
                        {!sameCurrency && (
                          <div className="font-mono text-[10px] text-muted-foreground tabular-nums">
                            → {formatCurrency(tr.targetAmount, tgt?.currency ?? "ARS")}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs tabular-nums text-muted-foreground">
                        {formatDate(tr.date)}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => setPendingDelete(tr)}
                        aria-label="Eliminar transferencia"
                        className="text-muted-foreground transition-colors hover:text-destructive"
                      >
                        <Trash2Icon className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Desktop table */}
            <div className="hidden sm:block max-h-[60vh] overflow-y-auto">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-muted/50 backdrop-blur-sm">
                  <TableRow className="border-border/70 hover:bg-transparent">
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
                      Origen → Destino
                    </TableHead>
                    <TableHead className="h-10 px-4 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      Descripción
                    </TableHead>
                    <TableHead className="h-10 w-44 px-4 text-right text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      <button
                        type="button"
                        onClick={() => toggleSort("amount")}
                        className="ml-auto inline-flex items-center gap-1.5 transition-colors hover:text-foreground"
                      >
                        Monto
                        {renderSortIcon("amount")}
                      </button>
                    </TableHead>
                    <TableHead className="h-10 w-20 px-4 text-right text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      Acciones
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((tr) => {
                    const src = accMap.get(tr.sourceAccountId)
                    const tgt = accMap.get(tr.targetAccountId)
                    const sameCurrency = src && tgt && src.currency === tgt.currency

                    return (
                      <TableRow
                        key={tr.id}
                        className="border-border/60 transition-colors hover:bg-muted/40"
                      >
                        <TableCell className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-muted-foreground">
                          {formatDate(tr.date)}
                        </TableCell>
                        <TableCell className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                              {src && (
                                <span
                                  aria-hidden
                                  className="size-2 shrink-0 rounded-full ring-2 ring-background"
                                  style={{ backgroundColor: `var(${src.color})` }}
                                />
                              )}
                              <span>{src?.name ?? `Cuenta #${tr.sourceAccountId}`}</span>
                              {src && (
                                <Badge variant="outline" className="text-[10px] font-normal px-1.5 py-0 text-muted-foreground">
                                  {src.currency}
                                </Badge>
                              )}
                            </span>
                            <ArrowRight className="size-3.5 shrink-0 text-muted-foreground/70" aria-hidden />
                            <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                              {tgt && (
                                <span
                                  aria-hidden
                                  className="size-2 shrink-0 rounded-full ring-2 ring-background"
                                  style={{ backgroundColor: `var(${tgt.color})` }}
                                />
                              )}
                              <span>{tgt?.name ?? `Cuenta #${tr.targetAccountId}`}</span>
                              {tgt && (
                                <Badge variant="outline" className="text-[10px] font-normal px-1.5 py-0 text-muted-foreground">
                                  {tgt.currency}
                                </Badge>
                              )}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="px-4 py-3 text-sm text-muted-foreground">
                          {tr.description || "—"}
                        </TableCell>
                        <TableCell className="px-4 py-3 text-right font-mono tabular-nums">
                          <div className="font-medium text-foreground">
                            {formatCurrency(tr.sourceAmount, src?.currency ?? "ARS")}
                          </div>
                          {!sameCurrency && (
                            <div className="text-[11px] text-muted-foreground">
                              → {formatCurrency(tr.targetAmount, tgt?.currency ?? "ARS")}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="px-4 py-3 text-right">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => setPendingDelete(tr)}
                            aria-label="Eliminar transferencia"
                            className="text-muted-foreground transition-colors hover:text-destructive"
                          >
                            <Trash2Icon className="size-3.5" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          </>
        )}

        {rows.length > 0 && (
          <div className="flex items-center justify-between border-t border-border/60 bg-muted/20 px-4 py-2.5 text-xs text-muted-foreground">
            <span className="tabular-nums">
              Mostrando {rows.length} de {totalBaseCount}{" "}
              {totalBaseCount === 1 ? "transferencia" : "transferencias"}
            </span>
            <span className="hidden sm:inline">
              Hacé clic en el encabezado para ordenar
            </span>
          </div>
        )}
      </div>

      <CheckingAccountManager
        open={managerOpen}
        onOpenChange={setManagerOpen}
        initialTab="transfer"
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(o) => !o && setPendingDelete(null)}
        title="Eliminar transferencia entre cuentas"
        description="Al eliminar esta transferencia, se revertirá su impacto en los saldos de la cuenta de origen y destino. ¿Continuar?"
        confirmLabel="Eliminar"
        onConfirm={handleDeleteConfirm}
      />
    </>
  )
}
