"use client"

import { useEffect, useMemo, useState } from "react"
import { AlertCircle, CheckCircle2, Plus, Search, Target, Trash2, X } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { AmountDisplay } from "@/components/shared/amount-display"
import { useData } from "@/context/data-context"
import { useCurrency } from "@/context/currency-context"
import { calculateBudgetConsumption } from "@/lib/selectors"
import { afterNextPaint } from "@/lib/utils"
import { BudgetCard } from "./budget-card"
import { BudgetFormDialog } from "./budget-form-dialog"
import type { Budget } from "@/lib/types"

interface BudgetListProps {
  onCreateNew: () => void
}

export function BudgetList({ onCreateNew }: BudgetListProps) {
  const {
    budgets,
    allTransactions,
    categories,
    checkingAccounts,
    updateBudget,
    deleteBudget,
    deleteBudgets,
    selectedAccountId,
  } = useData()
  const { convert } = useCurrency()

  const [editingBudget, setEditingBudget] = useState<Budget | null>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const [filter, setFilter] = useState<"all" | "alert" | "ok">("all")
  const [searchQuery, setSearchQuery] = useState("")
  const [selectionMode, setSelectionMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false)

  useEffect(() => {
    setSelectedIds(new Set())
    setSelectionMode(false)
  }, [selectedAccountId])

  // Presupuestos relevantes según la cuenta seleccionada en el sidebar
  const relevantBudgets = useMemo(() => {
    if (selectedAccountId === "all") return budgets
    return budgets.filter(
      (b) => b.checkingAccountId === selectedAccountId || b.checkingAccountId === null
    )
  }, [budgets, selectedAccountId])

  // Resumen de presupuestos con conversión adecuada de monedas
  const summary = useMemo(() => {
    let totalLimit = 0
    let totalSpent = 0
    let alertCount = 0

    for (const b of relevantBudgets) {
      const consumption = calculateBudgetConsumption(b, allTransactions, convert, categories)
      totalLimit += convert ? convert(b.amountLimit, b.currency || "ARS") : b.amountLimit
      totalSpent += consumption.spent
      if (consumption.status === "warning" || consumption.status === "danger") {
        alertCount++
      }
    }

    return {
      totalLimit,
      totalSpent,
      alertCount,
      count: relevantBudgets.length,
    }
  }, [relevantBudgets, allTransactions, convert, categories])

  const filteredBudgets = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()

    return relevantBudgets.filter((b) => {
      if (filter !== "all") {
        const consumption = calculateBudgetConsumption(b, allTransactions, convert, categories)
        if (filter === "alert") {
          if (consumption.status !== "warning" && consumption.status !== "danger") return false
        } else if (consumption.status !== "normal") {
          return false
        }
      }

      if (!query) return true

      if (b.name.toLowerCase().includes(query)) return true
      if ((b.currency || "").toLowerCase().includes(query)) return true

      const linkedAccount = b.checkingAccountId
        ? checkingAccounts.find((a) => a.id === b.checkingAccountId)
        : null
      if (linkedAccount && linkedAccount.name.toLowerCase().includes(query)) return true

      const matchesCategory = b.categoryIds.some((id) => {
        const cat = categories.find((c) => c.id === id)
        return cat ? cat.name.toLowerCase().includes(query) : false
      })
      return matchesCategory
    })
  }, [relevantBudgets, filter, searchQuery, allTransactions, convert, categories, checkingAccounts])

  const visibleIds = useMemo(() => new Set(filteredBudgets.map((b) => b.id)), [filteredBudgets])
  const effectiveSelectedIds = useMemo(
    () => Array.from(selectedIds).filter((id) => visibleIds.has(id)),
    [selectedIds, visibleIds],
  )
  const allSelected = filteredBudgets.length > 0 && effectiveSelectedIds.length === filteredBudgets.length

  const selectionButtonLabel = !selectionMode
    ? "Seleccionar"
    : allSelected
      ? "Quitar selección"
      : "Seleccionar todos"

  function handleSelectionAction() {
    if (!selectionMode) {
      setSelectionMode(true)
      return
    }
    if (allSelected) {
      setSelectedIds(new Set())
      setSelectionMode(false)
    } else {
      setSelectedIds(new Set(filteredBudgets.map((b) => b.id)))
    }
  }

  function handleCancelSelection() {
    setSelectedIds(new Set())
    setSelectionMode(false)
  }

  function toggleSelectOne(id: number) {
    if (!selectionMode) return
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function handleBulkDelete() {
    const ids = effectiveSelectedIds
    if (ids.length === 0) return
    try {
      await deleteBudgets(ids)
      setSelectedIds(new Set())
      setSelectionMode(false)
      const label =
        ids.length === 1 ? "1 presupuesto eliminado" : `${ids.length} presupuestos eliminados`
      afterNextPaint(() => toast.success(label))
    } catch {
      toast.error("No se pudieron eliminar los presupuestos seleccionados")
    }
  }

  async function handleSaveEdit(data: Omit<Budget, "id">) {
    if (!editingBudget) return
    try {
      await updateBudget(editingBudget.id, data)
      setEditingBudget(null)
      afterNextPaint(() => toast.success("Presupuesto actualizado exitosamente"))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al actualizar presupuesto")
    }
  }

  async function handleConfirmDelete() {
    if (deletingId === null) return
    try {
      await deleteBudget(deletingId)
      setDeletingId(null)
      afterNextPaint(() => toast.success("Presupuesto eliminado"))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al eliminar presupuesto")
    }
  }

  if (budgets.length === 0) {
    return (
      <Empty className="border rounded-xl bg-card p-12 text-center">
        <EmptyMedia variant="icon">
          <Target className="size-6 text-primary" />
        </EmptyMedia>
        <EmptyHeader>
          <EmptyTitle>No tenés presupuestos definidos</EmptyTitle>
          <EmptyDescription>
            Creá presupuestos para controlar tus gastos mensuales, semanales o por categoría.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button onClick={onCreateNew} className="gap-2">
            <Plus className="size-4" />
            Crear primer presupuesto
          </Button>
        </EmptyContent>
      </Empty>
    )
  }

  return (
    <div className="space-y-6">
      {/* Tarjetas de Resumen */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="shadow-2xs">
          <CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground font-medium">Límite Total Presupuestado</p>
            <p className="text-xl font-bold">
              <AmountDisplay value={summary.totalLimit} />
            </p>
            <p className="text-xs text-muted-foreground">En {summary.count} presupuestos</p>
          </CardContent>
        </Card>

        <Card className="shadow-2xs">
          <CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground font-medium">Gasto Consumido</p>
            <p className="text-xl font-bold">
              <AmountDisplay value={summary.totalSpent} />
            </p>
            <p className="text-xs text-muted-foreground">
              {summary.totalLimit > 0
                ? `${Math.round((summary.totalSpent / summary.totalLimit) * 100)}% del total`
                : "Sin límite"}
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-2xs">
          <CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground font-medium">Estado y Alertas</p>
            <div className="flex items-center gap-2">
              {summary.alertCount > 0 ? (
                <>
                  <AlertCircle className="size-5 text-destructive" />
                  <p className="text-xl font-bold text-destructive">
                    {summary.alertCount} en alerta
                  </p>
                </>
              ) : (
                <>
                  <CheckCircle2 className="size-5 text-emerald-500" />
                  <p className="text-xl font-bold text-foreground">Bajo control</p>
                </>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {summary.alertCount > 0
                ? "Presupuestos al 80% o sobregirados"
                : "Todos dentro de los límites"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filtros y Búsqueda */}
      <div className="flex flex-col gap-3 rounded-xl border border-border/70 bg-card px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">Filtrar:</span>
            <div className="flex flex-wrap gap-1">
              <Button
                size="sm"
                variant={filter === "all" ? "default" : "outline"}
                onClick={() => setFilter("all")}
                className="text-xs h-8"
              >
                Todos ({relevantBudgets.length})
              </Button>
              <Button
                size="sm"
                variant={filter === "alert" ? "default" : "outline"}
                onClick={() => setFilter("alert")}
                className="text-xs h-8"
              >
                En Alerta / Peligro ({summary.alertCount})
              </Button>
              <Button
                size="sm"
                variant={filter === "ok" ? "default" : "outline"}
                onClick={() => setFilter("ok")}
                className="text-xs h-8"
              >
                Normales ({relevantBudgets.length - summary.alertCount})
              </Button>
            </div>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar presupuesto..."
              aria-label="Buscar presupuesto"
              className="h-8 pl-8 pr-8 text-xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Limpiar búsqueda"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        </div>

        {relevantBudgets.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5">
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant={selectionMode ? "secondary" : "outline"}
                onClick={handleSelectionAction}
                disabled={!selectionMode && filteredBudgets.length === 0}
                className="h-8 text-xs"
              >
                {selectionButtonLabel}
              </Button>
              {selectionMode && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={handleCancelSelection}
                  className="h-8 text-xs"
                >
                  Cancelar
                </Button>
              )}
              {selectionMode && effectiveSelectedIds.length > 0 && (
                <span className="text-xs font-medium text-muted-foreground tabular-nums">
                  {effectiveSelectedIds.length}{" "}
                  {effectiveSelectedIds.length === 1 ? "seleccionado" : "seleccionados"}
                </span>
              )}
            </div>

            {selectionMode && effectiveSelectedIds.length > 0 && (
              <Button
                variant="destructive"
                size="sm"
                onClick={() => setConfirmBulkDelete(true)}
                className="h-8 text-xs"
              >
                <Trash2 className="size-3.5" data-icon="inline-start" />
                Eliminar seleccionados ({effectiveSelectedIds.length})
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Grilla de Presupuestos */}
      {filteredBudgets.length === 0 ? (
        <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          No hay presupuestos que coincidan con el filtro o búsqueda seleccionados.
        </div>
      ) : (
        <div className="max-h-[60dvh] min-h-[260px] overflow-y-auto px-1 pt-1 pb-2">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredBudgets.map((b) => (
              <BudgetCard
                key={b.id}
                budget={b}
                selectable={selectionMode}
                selected={selectedIds.has(b.id)}
                onToggleSelect={toggleSelectOne}
                onEdit={(budget) => setEditingBudget(budget)}
                onDelete={(id) => setDeletingId(id)}
              />
            ))}
          </div>
        </div>
      )}

      {/* Modal Editar */}
      <BudgetFormDialog
        open={editingBudget !== null}
        onOpenChange={(open) => {
          if (!open) setEditingBudget(null)
        }}
        budget={editingBudget}
        onSubmit={handleSaveEdit}
      />

      {/* Confirmar Eliminación */}
      <ConfirmDialog
        open={deletingId !== null}
        onOpenChange={(open) => {
          if (!open) setDeletingId(null)
        }}
        title="Eliminar Presupuesto"
        description="¿Estás seguro de que deseas eliminar este presupuesto? Esta acción no se puede deshacer."
        confirmLabel="Eliminar"
        confirmVariant="destructive"
        onConfirm={handleConfirmDelete}
      />

      {/* Confirmar Eliminación Masiva */}
      <ConfirmDialog
        open={confirmBulkDelete}
        onOpenChange={setConfirmBulkDelete}
        title="Eliminar presupuestos seleccionados"
        description={`¿Estás seguro de eliminar ${effectiveSelectedIds.length} ${effectiveSelectedIds.length === 1 ? "presupuesto" : "presupuestos"}? Esta acción no se puede deshacer.`}
        confirmLabel={`Eliminar (${effectiveSelectedIds.length})`}
        confirmVariant="destructive"
        onConfirm={handleBulkDelete}
      />
    </div>
  )
}
