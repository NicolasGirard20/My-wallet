"use client"

import { useMemo, useState } from "react"
import { ArrowRight, ArrowLeftRight, SearchIcon, Trash2Icon } from "lucide-react"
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

export default function EntreCuentasPage() {
  const { accountTransfers, checkingAccounts, selectedAccountId, deleteTransfer } = useData()

  const [query, setQuery] = useState("")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [managerOpen, setManagerOpen] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<AccountTransfer | null>(null)

  const accMap = useMemo(() => {
    const m = new Map<number, (typeof checkingAccounts)[0]>()
    checkingAccounts.forEach((a) => m.set(a.id, a))
    return m
  }, [checkingAccounts])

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

    return [...list].sort((a, b) => b.date.localeCompare(a.date))
  }, [accountTransfers, selectedAccountId, dateFrom, dateTo, query, accMap])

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

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 min-w-0">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por cuenta, descripción o fecha"
            className="pl-9"
          />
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
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ArrowLeftRight />
            </EmptyMedia>
            <EmptyTitle>Sin transferencias entre cuentas</EmptyTitle>
            <EmptyDescription>
              No se encontraron traspasos internos con los filtros actuales.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          {/* Mobile card list */}
          <div className="flex flex-col gap-2.5 max-h-[50vh] overflow-y-auto sm:hidden">
            {rows.map((tr) => {
              const src = accMap.get(tr.sourceAccountId)
              const tgt = accMap.get(tr.targetAccountId)
              const sameCurrency = src && tgt && src.currency === tgt.currency

              return (
                <div
                  key={tr.id}
                  className="flex flex-col gap-2 rounded-lg border bg-card p-3 text-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium">
                        <span className="truncate">{src?.name ?? `Cuenta #${tr.sourceAccountId}`}</span>
                        <ArrowRight className="size-3 text-muted-foreground shrink-0" />
                        <span className="truncate">{tgt?.name ?? `Cuenta #${tr.targetAccountId}`}</span>
                      </div>
                      {tr.description && (
                        <div className="text-xs text-muted-foreground truncate">
                          {tr.description}
                        </div>
                      )}
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono text-xs font-semibold tabular-nums">
                        {formatCurrency(tr.sourceAmount, src?.currency ?? "ARS")}
                      </div>
                      {!sameCurrency && (
                        <div className="font-mono text-[10px] text-muted-foreground tabular-nums">
                          → {formatCurrency(tr.targetAmount, tgt?.currency ?? "ARS")}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/50">
                    <span className="text-xs text-muted-foreground">
                      {formatDate(tr.date)}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setPendingDelete(tr)}
                      aria-label="Eliminar transferencia"
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2Icon className="size-3.5" />
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>

          {/* Desktop table */}
          <div className="hidden sm:block overflow-hidden rounded-lg border [&_[data-slot=table-container]]:max-h-[50vh] [&_[data-slot=table-container]]:overflow-y-auto">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-background shadow-[0_1px_0_0_var(--border)]">
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Origen → Destino</TableHead>
                  <TableHead>Descripción</TableHead>
                  <TableHead className="text-right">Monto</TableHead>
                  <TableHead className="w-16 text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((tr) => {
                  const src = accMap.get(tr.sourceAccountId)
                  const tgt = accMap.get(tr.targetAccountId)
                  const sameCurrency = src && tgt && src.currency === tgt.currency

                  return (
                    <TableRow key={tr.id}>
                      <TableCell className="whitespace-nowrap text-muted-foreground">
                        {formatDate(tr.date)}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1.5 font-medium">
                            {src && (
                              <span
                                className="size-2 rounded-full shrink-0"
                                style={{ backgroundColor: `var(${src.color})` }}
                              />
                            )}
                            <span>{src?.name ?? `Cuenta #${tr.sourceAccountId}`}</span>
                            {src && (
                              <Badge variant="outline" className="text-[10px] px-1 py-0">
                                {src.currency}
                              </Badge>
                            )}
                          </span>
                          <ArrowRight className="size-3.5 text-muted-foreground shrink-0" />
                          <span className="inline-flex items-center gap-1.5 font-medium">
                            {tgt && (
                              <span
                                className="size-2 rounded-full shrink-0"
                                style={{ backgroundColor: `var(${tgt.color})` }}
                              />
                            )}
                            <span>{tgt?.name ?? `Cuenta #${tr.targetAccountId}`}</span>
                            {tgt && (
                              <Badge variant="outline" className="text-[10px] px-1 py-0">
                                {tgt.currency}
                              </Badge>
                            )}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {tr.description || "—"}
                      </TableCell>
                      <TableCell className="text-right font-mono tabular-nums">
                        <div className="font-semibold">
                          {formatCurrency(tr.sourceAmount, src?.currency ?? "ARS")}
                        </div>
                        {!sameCurrency && (
                          <div className="text-[11px] text-muted-foreground">
                            → {formatCurrency(tr.targetAmount, tgt?.currency ?? "ARS")}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setPendingDelete(tr)}
                          aria-label="Eliminar transferencia"
                          className="text-muted-foreground hover:text-destructive"
                        >
                          <Trash2Icon />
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
