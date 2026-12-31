"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { ArrowDown, ArrowUp, ArrowUpDown, Pencil, Plus, Search, Tags, Trash2, X } from "lucide-react"
import { toast } from "sonner"

import { useData } from "@/context/data-context"
import type { Category, TransactionKind } from "@/lib/types"
import { PageHeader } from "@/components/layout/page-header"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { ColorPicker, CHART_COLORS } from "@/components/shared/color-picker"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { cn } from "@/lib/utils"

type KindFilter = "all" | TransactionKind
type SortKey = "name" | "count"
type SortDirection = "asc" | "desc"

export default function CategoriasPage() {
  const {
    categories,
    allTransactions,
    services,
    budgets,
    addCategory,
    updateCategory,
    deleteCategory,
    deleteCategories,
  } = useData()

  const [query, setQuery] = useState("")
  const [kindFilter, setKindFilter] = useState<KindFilter>("all")
  const [sortKey, setSortKey] = useState<SortKey>("name")
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc")

  // Create form
  const [showCreate, setShowCreate] = useState(false)
  const [newName, setNewName] = useState("")
  const [newKind, setNewKind] = useState<TransactionKind>("expense")
  const [newColor, setNewColor] = useState(CHART_COLORS[0])

  // Edit state
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editName, setEditName] = useState("")
  const [editColor, setEditColor] = useState(CHART_COLORS[0])

  // Delete state
  const [toDelete, setToDelete] = useState<Category | null>(null)

  // Bulk selection state
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false)
  const selectAllDesktopRef = useRef<HTMLInputElement>(null)
  const selectAllMobileRef = useRef<HTMLInputElement>(null)

  const usageCountMap = useMemo(() => {
    const map = new Map<number, number>()
    for (const t of allTransactions) {
      map.set(t.categoryId, (map.get(t.categoryId) ?? 0) + 1)
    }
    return map
  }, [allTransactions])

  const serviceCountMap = useMemo(() => {
    const map = new Map<number, number>()
    for (const s of services) {
      if (s.categoryId != null) {
        map.set(s.categoryId, (map.get(s.categoryId) ?? 0) + 1)
      }
    }
    return map
  }, [services])

  const budgetCountMap = useMemo(() => {
    const map = new Map<number, number>()
    for (const b of budgets) {
      for (const catId of b.categoryIds) {
        map.set(catId, (map.get(catId) ?? 0) + 1)
      }
    }
    return map
  }, [budgets])

  const isInUse = (id: number) =>
    (usageCountMap.get(id) ?? 0) > 0 || (serviceCountMap.get(id) ?? 0) > 0

  const getBlockedReason = (id: number) => {
    const txCount = usageCountMap.get(id) ?? 0
    const svcCount = serviceCountMap.get(id) ?? 0
    if (txCount > 0 && svcCount > 0) {
      return `No se puede eliminar: tiene ${txCount} ${txCount === 1 ? "movimiento" : "movimientos"} y ${svcCount} ${svcCount === 1 ? "servicio" : "servicios"} asociados`
    }
    if (txCount > 0) {
      return `No se puede eliminar: tiene ${txCount} ${txCount === 1 ? "movimiento asociado" : "movimientos asociados"}`
    }
    return `No se puede eliminar: tiene ${svcCount} ${svcCount === 1 ? "servicio asociado" : "servicios asociados"}`
  }

  const stats = useMemo(() => {
    let expense = 0
    let income = 0
    let unused = 0
    let maxCount = 0

    for (const c of categories) {
      if (c.kind === "expense") expense += 1
      else income += 1
      const txCount = usageCountMap.get(c.id) ?? 0
      const svcCount = serviceCountMap.get(c.id) ?? 0
      const total = txCount + svcCount
      if (total === 0) unused += 1
      if (total > maxCount) maxCount = total
    }

    return {
      total: categories.length,
      expense,
      income,
      unused,
      maxCount,
    }
  }, [categories, usageCountMap, serviceCountMap])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const direction = sortDirection === "asc" ? 1 : -1

    return categories
      .filter((c) => (kindFilter === "all" ? true : c.kind === kindFilter))
      .filter((c) => (q ? c.name.toLowerCase().includes(q) : true))
      .sort((a, b) => {
        if (sortKey === "count") {
          const totalA = (usageCountMap.get(a.id) ?? 0) + (serviceCountMap.get(a.id) ?? 0)
          const totalB = (usageCountMap.get(b.id) ?? 0) + (serviceCountMap.get(b.id) ?? 0)
          const diff = totalA - totalB
          if (diff !== 0) return diff * direction
        }
        return a.name.localeCompare(b.name, "es") * direction
      })
  }, [categories, kindFilter, query, sortDirection, sortKey, usageCountMap, serviceCountMap])

  useEffect(() => {
    setSelectedIds(new Set())
  }, [kindFilter, query])

  const filteredIdSet = useMemo(() => new Set(filtered.map((c) => c.id)), [filtered])
  const effectiveSelectedIds = useMemo(
    () => Array.from(selectedIds).filter((id) => filteredIdSet.has(id)),
    [selectedIds, filteredIdSet],
  )
  const allSelected = filtered.length > 0 && effectiveSelectedIds.length === filtered.length
  const someSelected = effectiveSelectedIds.length > 0 && !allSelected

  useEffect(() => {
    if (selectAllDesktopRef.current) {
      selectAllDesktopRef.current.indeterminate = someSelected
    }
    if (selectAllMobileRef.current) {
      selectAllMobileRef.current.indeterminate = someSelected
    }
  }, [someSelected])

  function toggleSelectAll() {
    if (allSelected) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(filtered.map((c) => c.id)))
    }
  }

  function toggleSelectOne(id: number) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const affectedBudgetsCount = useMemo(() => {
    if (effectiveSelectedIds.length === 0) return 0
    const selectedSet = new Set(effectiveSelectedIds)
    return budgets.filter((b) => b.categoryIds.some((id) => selectedSet.has(id))).length
  }, [budgets, effectiveSelectedIds])

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"))
      return
    }
    setSortKey(key)
    setSortDirection(key === "count" ? "desc" : "asc")
  }

  function renderSortIcon(key: SortKey) {
    if (sortKey !== key) {
      return <ArrowUpDown className="size-3.5 text-muted-foreground/60" aria-hidden />
    }
    return sortDirection === "asc" ? (
      <ArrowUp className="size-3.5 text-foreground" aria-hidden />
    ) : (
      <ArrowDown className="size-3.5 text-foreground" aria-hidden />
    )
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    if (!newName.trim()) {
      toast.error("Ingresá un nombre para la categoría")
      return
    }
    try {
      await addCategory(newName.trim(), newKind, newColor)
      setNewName("")
      setNewColor(CHART_COLORS[0])
      setShowCreate(false)
      toast.success("Categoría creada")
    } catch {
      toast.error("No se pudo crear la categoría")
    }
  }

  function startEdit(cat: Category) {
    setEditingId(cat.id)
    setEditName(cat.name)
    setEditColor(cat.color)
  }

  async function saveEdit() {
    if (!editName.trim()) {
      toast.error("El nombre no puede estar vacío")
      return
    }
    if (editingId === null) return
    try {
      await updateCategory(editingId, editName.trim(), editColor)
      setEditingId(null)
      toast.success("Categoría actualizada")
    } catch {
      toast.error("No se pudo actualizar la categoría")
    }
  }

  async function confirmDelete() {
    if (!toDelete) return
    if (isInUse(toDelete.id)) {
      toast.error(getBlockedReason(toDelete.id))
      setToDelete(null)
      return
    }
    try {
      await deleteCategory(toDelete.id)
      toast.success("Categoría eliminada")
    } catch (error) {
      toast.error(
        error instanceof Error && error.message
          ? error.message
          : "No se pudo eliminar la categoría",
      )
    } finally {
      setToDelete(null)
    }
  }

  async function handleBulkDelete() {
    const ids = effectiveSelectedIds
    if (ids.length === 0) return
    try {
      const result = await deleteCategories(ids)
      if (result.deletedIds.length > 0) {
        toast.success(
          result.deletedIds.length === 1
            ? "1 categoría eliminada"
            : `${result.deletedIds.length} categorías eliminadas`,
        )
      }
      if (result.skipped.length > 0) {
        const details = result.skipped.map((s) => `${s.name} (${s.reason})`).join(", ")
        toast.warning(
          `${result.skipped.length} ${result.skipped.length === 1 ? "categoría omitida" : "categorías omitidas"}: ${details}`,
        )
      }
      setSelectedIds(new Set())
    } catch (error) {
      toast.error(
        error instanceof Error && error.message
          ? error.message
          : "No se pudieron eliminar las categorías seleccionadas",
      )
    }
  }

  const filterTabs: Array<{ value: KindFilter; label: string; count: number }> = [
    { value: "all", label: "Todas", count: stats.total },
    { value: "expense", label: "Gastos", count: stats.expense },
    { value: "income", label: "Ingresos", count: stats.income },
  ]

  const hasActiveFilters = query.trim().length > 0 || kindFilter !== "all"

  return (
    <div className="space-y-6">
      <PageHeader
        title="Categorías"
        description="Administrá tus categorías de gastos e ingresos."
        actions={
          <Button
            onClick={() => {
              setShowCreate((prev) => !prev)
              setEditingId(null)
            }}
          >
            {showCreate ? (
              <>
                <X className="size-4" data-icon="inline-start" />
                Cerrar
              </>
            ) : (
              <>
                <Plus className="size-4" data-icon="inline-start" />
                Nueva categoría
              </>
            )}
          </Button>
        }
      />

      {showCreate && (
        <Card className="border-border/80 bg-card">
          <CardContent className="pt-6">
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">Nombre *</label>
                  <Input
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Ej: Supermercado, Sueldo, Transporte"
                    autoFocus
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">Tipo</label>
                  <div className="flex gap-2">
                    {(["expense", "income"] as TransactionKind[]).map((k) => (
                      <Button
                        key={k}
                        type="button"
                        size="sm"
                        variant={newKind === k ? "default" : "outline"}
                        className="flex-1"
                        onClick={() => setNewKind(k)}
                      >
                        {k === "expense" ? "Gasto" : "Ingreso"}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-muted-foreground">Color</label>
                <ColorPicker value={newColor} onChange={setNewColor} />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <Button type="button" variant="ghost" onClick={() => setShowCreate(false)}>
                  Cancelar
                </Button>
                <Button type="submit">Guardar categoría</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Compact summary strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Total", value: stats.total },
          { label: "Gastos", value: stats.expense },
          { label: "Ingresos", value: stats.income },
          { label: "Sin uso", value: stats.unused, muted: stats.unused === 0 },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-border/70 bg-card px-4 py-3"
          >
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              {item.label}
            </p>
            <p
              className={cn(
                "mt-1 text-2xl font-semibold tracking-tight tabular-nums",
                item.muted ? "text-muted-foreground" : "text-foreground",
              )}
            >
              {item.value}
            </p>
          </div>
        ))}
      </div>

      {/* Main table card */}
      <div className="overflow-hidden rounded-xl border border-border/80 bg-card">
        {/* Integrated toolbar */}
        <div className="flex flex-col gap-3 border-b border-border/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar categoría..."
              className="bg-muted/30 pl-9 pr-8"
              aria-label="Buscar categoría por nombre"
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

          <div
            role="tablist"
            aria-label="Filtrar categorías por tipo"
            className="grid grid-cols-3 rounded-lg border border-border/70 bg-muted/40 p-1 sm:inline-flex"
          >
            {filterTabs.map((tab) => {
              const active = kindFilter === tab.value
              return (
                <button
                  key={tab.value}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => setKindFilter(tab.value)}
                  className={cn(
                    "inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm",
                    active
                      ? "bg-background text-foreground shadow-sm ring-1 ring-border/50"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      "text-[11px] tabular-nums",
                      active ? "text-muted-foreground" : "text-muted-foreground/70",
                    )}
                  >
                    {tab.count}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Contextual bulk selection bar */}
        {effectiveSelectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-muted/40 px-4 py-2.5">
            <span className="text-xs font-medium text-foreground tabular-nums">
              {effectiveSelectedIds.length}{" "}
              {effectiveSelectedIds.length === 1 ? "categoría seleccionada" : "categorías seleccionadas"}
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
                onClick={() => setConfirmBulkDelete(true)}
              >
                <Trash2 className="size-3.5" data-icon="inline-start" />
                Eliminar seleccionados ({effectiveSelectedIds.length})
              </Button>
            </div>
          </div>
        )}

        {/* Table content */}
        {filtered.length === 0 ? (
          <div className="p-8">
            <Empty className="border-0">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Tags />
                </EmptyMedia>
                <EmptyTitle>Sin categorías</EmptyTitle>
                <EmptyDescription>
                  {hasActiveFilters
                    ? "No se encontraron categorías con los filtros actuales."
                    : "Todavía no tenés categorías cargadas."}
                </EmptyDescription>
              </EmptyHeader>
              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setQuery("")
                    setKindFilter("all")
                  }}
                >
                  Limpiar filtros
                </Button>
              )}
            </Empty>
          </div>
        ) : (
          <>
            {/* Mobile cards */}
            <div className="sm:hidden">
              <div className="flex items-center justify-between border-b border-border/60 bg-muted/30 px-4 py-2.5">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-foreground">
                  <input
                    ref={selectAllMobileRef}
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleSelectAll}
                    className="size-4 cursor-pointer rounded border-border accent-primary"
                    aria-label="Seleccionar todos"
                  />
                  <span>Seleccionar todos</span>
                </label>
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  {filtered.length} {filtered.length === 1 ? "categoría" : "categorías"}
                </span>
              </div>
              <div className="divide-y divide-border/60">
                {filtered.map((cat) => {
                  const isEditing = editingId === cat.id
                  const txCount = usageCountMap.get(cat.id) ?? 0
                  const svcCount = serviceCountMap.get(cat.id) ?? 0
                  const budgetCount = budgetCountMap.get(cat.id) ?? 0
                  const blocked = txCount > 0 || svcCount > 0
                  const isIncome = cat.kind === "income"
                  const isSelected = selectedIds.has(cat.id)

                  if (isEditing) {
                    return (
                      <div key={cat.id} className="bg-muted/30 p-4 space-y-3">
                        <Input
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                              e.preventDefault()
                              saveEdit()
                            } else if (e.key === "Escape") {
                              setEditingId(null)
                            }
                          }}
                          className="bg-background"
                          placeholder="Nombre de la categoría"
                          autoFocus
                        />
                        <ColorPicker value={editColor} onChange={setEditColor} />
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setEditingId(null)}
                          >
                            Cancelar
                          </Button>
                          <Button type="button" size="sm" onClick={saveEdit}>
                            Guardar
                          </Button>
                        </div>
                      </div>
                    )
                  }

                  return (
                    <div
                      key={cat.id}
                      className={cn(
                        "flex items-start justify-between gap-3 px-4 py-3 transition-colors",
                        isSelected && "bg-primary/5",
                      )}
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectOne(cat.id)}
                          className="mt-1 size-4 shrink-0 cursor-pointer rounded border-border accent-primary"
                          aria-label={`Seleccionar ${cat.name}`}
                        />
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              aria-hidden
                              className="size-2.5 shrink-0 rounded-full ring-2 ring-background"
                              style={{ backgroundColor: `var(${cat.color})` }}
                            />
                            <p className="truncate text-sm font-medium text-foreground">
                              {cat.name}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                            <span
                              className={cn(
                                "inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-medium",
                                isIncome
                                  ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                  : "border-border/80 bg-muted/60 text-muted-foreground",
                              )}
                            >
                              {isIncome ? "Ingreso" : "Gasto"}
                            </span>
                            {blocked ? (
                              <span className="tabular-nums">
                                {txCount > 0 && `${txCount} ${txCount === 1 ? "mov." : "movs."}`}
                                {txCount > 0 && svcCount > 0 && " · "}
                                {svcCount > 0 && `${svcCount} ${svcCount === 1 ? "serv." : "servs."}`}
                              </span>
                            ) : (
                              <span className="text-muted-foreground/70">Sin uso</span>
                            )}
                            {budgetCount > 0 && (
                              <span className="rounded-md border border-border/70 bg-muted/50 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground tabular-nums">
                                {budgetCount} {budgetCount === 1 ? "presupuesto" : "presupuestos"}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="inline-flex shrink-0 items-center gap-0.5">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => startEdit(cat)}
                          aria-label={`Editar ${cat.name}`}
                          className="text-muted-foreground hover:text-foreground"
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => setToDelete(cat)}
                          aria-label={`Eliminar ${cat.name}`}
                          title={blocked ? getBlockedReason(cat.id) : `Eliminar ${cat.name}`}
                          className={cn(
                            "text-muted-foreground transition-colors",
                            blocked
                              ? "opacity-40 hover:text-muted-foreground"
                              : "hover:text-destructive",
                          )}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Desktop table */}
            <div className="hidden max-h-[60vh] overflow-y-auto sm:block">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-muted/50 backdrop-blur-sm">
                  <TableRow className="border-border/70 hover:bg-transparent">
                    <TableHead className="h-10 w-10 px-4">
                      <input
                        ref={selectAllDesktopRef}
                        type="checkbox"
                        checked={allSelected}
                        onChange={toggleSelectAll}
                        className="size-4 cursor-pointer rounded border-border accent-primary"
                        aria-label="Seleccionar todos"
                      />
                    </TableHead>
                    <TableHead className="h-10 px-4 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      <button
                        type="button"
                        onClick={() => toggleSort("name")}
                        className="inline-flex items-center gap-1.5 transition-colors hover:text-foreground"
                      >
                        Categoría
                        {renderSortIcon("name")}
                      </button>
                    </TableHead>
                    <TableHead className="h-10 w-32 px-4 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      Tipo
                    </TableHead>
                    <TableHead className="h-10 w-52 px-4 text-right text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      <button
                        type="button"
                        onClick={() => toggleSort("count")}
                        className="ml-auto inline-flex items-center gap-1.5 transition-colors hover:text-foreground"
                      >
                        Uso
                        {renderSortIcon("count")}
                      </button>
                    </TableHead>
                    <TableHead className="h-10 w-24 px-4 text-right text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      Acciones
                    </TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {filtered.map((cat) => {
                    const isEditing = editingId === cat.id
                    const txCount = usageCountMap.get(cat.id) ?? 0
                    const svcCount = serviceCountMap.get(cat.id) ?? 0
                    const budgetCount = budgetCountMap.get(cat.id) ?? 0
                    const totalUsage = txCount + svcCount
                    const blocked = totalUsage > 0
                    const usageRatio = stats.maxCount > 0 ? Math.round((totalUsage / stats.maxCount) * 100) : 0
                    const isIncome = cat.kind === "income"
                    const isSelected = selectedIds.has(cat.id)

                    if (isEditing) {
                      return (
                        <TableRow
                          key={cat.id}
                          className="border-border/60 bg-muted/30 hover:bg-muted/30"
                        >
                          <TableCell colSpan={5} className="whitespace-normal p-4">
                            <div className="space-y-3">
                              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                                <Input
                                  value={editName}
                                  onChange={(e) => setEditName(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                                      e.preventDefault()
                                      saveEdit()
                                    } else if (e.key === "Escape") {
                                      setEditingId(null)
                                    }
                                  }}
                                  className="flex-1 bg-background"
                                  placeholder="Nombre de la categoría"
                                  autoFocus
                                />
                                <div className="flex items-center justify-end gap-2">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => setEditingId(null)}
                                  >
                                    Cancelar
                                  </Button>
                                  <Button type="button" size="sm" onClick={saveEdit}>
                                    Guardar
                                  </Button>
                                </div>
                              </div>
                              <ColorPicker value={editColor} onChange={setEditColor} />
                            </div>
                          </TableCell>
                        </TableRow>
                      )
                    }

                    return (
                      <TableRow
                        key={cat.id}
                        className={cn(
                          "group border-border/60 transition-colors hover:bg-muted/40",
                          isSelected && "bg-primary/5 hover:bg-primary/10",
                        )}
                      >
                        {/* Checkbox */}
                        <TableCell className="w-10 px-4 py-3">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectOne(cat.id)}
                            className="size-4 cursor-pointer rounded border-border accent-primary"
                            aria-label={`Seleccionar ${cat.name}`}
                          />
                        </TableCell>

                        {/* Category identity */}
                        <TableCell className="min-w-0 px-4 py-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              aria-hidden
                              className="size-2.5 shrink-0 rounded-full ring-2 ring-background"
                              style={{ backgroundColor: `var(${cat.color})` }}
                            />
                            <div className="flex min-w-0 items-center gap-2">
                              <p className="truncate text-sm font-medium text-foreground">
                                {cat.name}
                              </p>
                              {budgetCount > 0 && (
                                <span
                                  className="shrink-0 rounded-md border border-border/70 bg-muted/50 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground tabular-nums"
                                  title={`Referenciada por ${budgetCount} ${budgetCount === 1 ? "presupuesto" : "presupuestos"}`}
                                >
                                  {budgetCount} {budgetCount === 1 ? "presupuesto" : "presupuestos"}
                                </span>
                              )}
                            </div>
                          </div>
                        </TableCell>

                        {/* Type */}
                        <TableCell className="px-4 py-3">
                          <span
                            className={cn(
                              "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium",
                              isIncome
                                ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                : "border-border/80 bg-muted/60 text-muted-foreground",
                            )}
                          >
                            {isIncome ? "Ingreso" : "Gasto"}
                          </span>
                        </TableCell>

                        {/* Usage count + subtle bar */}
                        <TableCell className="px-4 py-3 text-right">
                          {!blocked ? (
                            <span className="text-xs text-muted-foreground/70">Sin uso</span>
                          ) : (
                            <div className="ml-auto flex flex-col items-end gap-1.5">
                              <span className="text-sm font-medium tabular-nums text-foreground">
                                {txCount > 0 && (
                                  <>
                                    {txCount}{" "}
                                    <span className="text-xs font-normal text-muted-foreground">
                                      {txCount === 1 ? "mov." : "movs."}
                                    </span>
                                  </>
                                )}
                                {txCount > 0 && svcCount > 0 && (
                                  <span className="mx-1 text-xs font-normal text-muted-foreground">·</span>
                                )}
                                {svcCount > 0 && (
                                  <>
                                    {svcCount}{" "}
                                    <span className="text-xs font-normal text-muted-foreground">
                                      {svcCount === 1 ? "serv." : "servs."}
                                    </span>
                                  </>
                                )}
                              </span>
                              <div
                                aria-hidden
                                className="h-1 w-20 overflow-hidden rounded-full bg-muted"
                              >
                                <div
                                  className="h-full rounded-full transition-all"
                                  style={{
                                    width: `${Math.max(usageRatio, 8)}%`,
                                    backgroundColor: `var(${cat.color})`,
                                  }}
                                />
                              </div>
                            </div>
                          )}
                        </TableCell>

                        {/* Actions */}
                        <TableCell className="px-4 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-0.5">
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => startEdit(cat)}
                              aria-label={`Editar ${cat.name}`}
                              className="text-muted-foreground transition-colors hover:text-foreground"
                            >
                              <Pencil className="size-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => setToDelete(cat)}
                              aria-label={`Eliminar ${cat.name}`}
                              title={
                                blocked
                                  ? getBlockedReason(cat.id)
                                  : `Eliminar ${cat.name}`
                              }
                              className={cn(
                                "text-muted-foreground transition-colors",
                                blocked
                                  ? "opacity-40 hover:text-muted-foreground"
                                  : "hover:text-destructive",
                              )}
                            >
                              <Trash2 className="size-3.5" />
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

        {/* Footer count */}
        {filtered.length > 0 && (
          <div className="flex items-center justify-between border-t border-border/60 bg-muted/20 px-4 py-2.5 text-xs text-muted-foreground">
            <span className="tabular-nums">
              Mostrando {filtered.length} de {stats.total}{" "}
              {stats.total === 1 ? "categoría" : "categorías"}
            </span>
            <span className="hidden sm:inline">
              Hacé clic en el encabezado para ordenar
            </span>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Eliminar categoría"
        description={
          toDelete
            ? (budgetCountMap.get(toDelete.id) ?? 0) > 0
              ? `¿Seguro que querés eliminar la categoría "${toDelete.name}"? Está referenciada por ${budgetCountMap.get(toDelete.id)} ${budgetCountMap.get(toDelete.id) === 1 ? "presupuesto" : "presupuestos"}: al eliminarla se quitará de ellos (si un presupuesto queda sin categorías, pasará a ser Global). Esta acción no se puede deshacer.`
              : `¿Seguro que querés eliminar la categoría "${toDelete.name}"? Esta acción no se puede deshacer.`
            : ""
        }
        confirmLabel="Eliminar"
        onConfirm={confirmDelete}
      />

      <ConfirmDialog
        open={confirmBulkDelete}
        onOpenChange={setConfirmBulkDelete}
        title="Eliminar categorías seleccionadas"
        description={
          affectedBudgetsCount > 0
            ? `¿Seguro que querés eliminar ${effectiveSelectedIds.length} ${effectiveSelectedIds.length === 1 ? "categoría seleccionada" : "categorías seleccionadas"}? Las categorías vinculadas a ${affectedBudgetsCount} ${affectedBudgetsCount === 1 ? "presupuesto" : "presupuestos"} se quitarán de ellos (los presupuestos que queden sin categorías pasarán a ser Globales). Las que estén en uso por movimientos o servicios serán omitidas.`
            : `¿Seguro que querés eliminar ${effectiveSelectedIds.length} ${effectiveSelectedIds.length === 1 ? "categoría seleccionada" : "categorías seleccionadas"}? Las que estén en uso por movimientos o servicios serán omitidas.`
        }
        confirmLabel={`Eliminar (${effectiveSelectedIds.length})`}
        onConfirm={handleBulkDelete}
      />
    </div>
  )
}
