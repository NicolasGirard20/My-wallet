"use client"

import { useMemo, useState } from "react"
import { Pencil, Plus, Search, Tags, Trash2, X } from "lucide-react"
import { toast } from "sonner"

import { useData } from "@/context/data-context"
import type { Category, TransactionKind } from "@/lib/types"
import { PageHeader } from "@/components/layout/page-header"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { CategoryBadge } from "@/components/shared/category-badge"
import { ColorPicker, CHART_COLORS } from "@/components/shared/color-picker"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { cn } from "@/lib/utils"

type KindFilter = "all" | TransactionKind

export default function CategoriasPage() {
  const { categories, allTransactions, addCategory, updateCategory, deleteCategory } = useData()

  const [query, setQuery] = useState("")
  const [kindFilter, setKindFilter] = useState<KindFilter>("all")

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

  const usageCountMap = useMemo(() => {
    const map = new Map<number, number>()
    for (const t of allTransactions) {
      map.set(t.categoryId, (map.get(t.categoryId) ?? 0) + 1)
    }
    return map
  }, [allTransactions])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return categories
      .filter((c) => (kindFilter === "all" ? true : c.kind === kindFilter))
      .filter((c) => (q ? c.name.toLowerCase().includes(q) : true))
      .sort((a, b) => a.name.localeCompare(b.name, "es"))
  }, [categories, kindFilter, query])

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
    const used = (usageCountMap.get(toDelete.id) ?? 0) > 0
    if (used) {
      toast.error("No se puede eliminar: hay movimientos con esta categoría")
      setToDelete(null)
      return
    }
    try {
      await deleteCategory(toDelete.id)
      toast.success("Categoría eliminada")
    } catch {
      toast.error("No se pudo eliminar la categoría")
    } finally {
      setToDelete(null)
    }
  }

  const filterTabs: Array<{ value: KindFilter; label: string }> = [
    { value: "all", label: "Todas" },
    { value: "expense", label: "Gastos" },
    { value: "income", label: "Ingresos" },
  ]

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
        <Card>
          <CardContent className="pt-6">
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium">Nombre *</label>
                  <Input
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Ej: Supermercado, Sueldo, Transporte"
                    autoFocus
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">Tipo</label>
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
                <label className="text-xs font-medium block">Color</label>
                <ColorPicker value={newColor} onChange={setNewColor} />
              </div>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setShowCreate(false)}>
                  Cancelar
                </Button>
                <Button type="submit">Guardar categoría</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar categoría por nombre..."
            className="pl-9"
          />
        </div>

        <div className="grid grid-cols-3 sm:inline-flex rounded-lg border bg-muted/40 p-1">
          {filterTabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setKindFilter(tab.value)}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs sm:text-sm font-medium transition-colors",
                kindFilter === tab.value
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Tags />
            </EmptyMedia>
            <EmptyTitle>Sin categorías</EmptyTitle>
            <EmptyDescription>
              {query.trim()
                ? "No se encontraron categorías que coincidan con tu búsqueda."
                : "Todavía no tenés categorías cargadas."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="max-h-[50vh] overflow-y-auto divide-y rounded-xl border bg-card">
          {filtered.map((cat) => {
            const isEditing = editingId === cat.id
            const count = usageCountMap.get(cat.id) ?? 0

            if (isEditing) {
              return (
                <div key={cat.id} className="space-y-3 p-4 bg-muted/20">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <Input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="flex-1"
                      placeholder="Nombre de la categoría"
                    />
                    <div className="flex items-center gap-2 justify-end">
                      <Button size="sm" onClick={saveEdit}>
                        Guardar
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditingId(null)}
                      >
                        Cancelar
                      </Button>
                    </div>
                  </div>
                  <ColorPicker value={editColor} onChange={setEditColor} />
                </div>
              )
            }

            return (
              <div
                key={cat.id}
                className="flex items-center justify-between gap-3 p-3.5 transition-colors hover:bg-muted/30"
              >
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <CategoryBadge name={cat.name} color={cat.color} />
                  <Badge variant="outline" className="text-[10px]">
                    {cat.kind === "income" ? "Ingreso" : "Gasto"}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {count} {count === 1 ? "movimiento" : "movimientos"}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => startEdit(cat)}
                    aria-label="Editar categoría"
                  >
                    <Pencil className="size-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setToDelete(cat)}
                    aria-label="Eliminar categoría"
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Eliminar categoría"
        description={
          toDelete
            ? `¿Seguro que querés eliminar la categoría "${toDelete.name}"? Esta acción no se puede deshacer.`
            : ""
        }
        confirmLabel="Eliminar"
        onConfirm={confirmDelete}
      />
    </div>
  )
}
