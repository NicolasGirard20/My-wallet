"use client"

import { useState } from "react"
import { Pencil, Plus, Trash2, X } from "lucide-react"
import { toast } from "sonner"

import { useData } from "@/context/data-context"
import type { Category, TransactionKind } from "@/lib/types"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ColorPicker, CHART_COLORS } from "@/components/shared/color-picker"
import { CategoryBadge } from "@/components/shared/category-badge"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"

interface CategoryManagerProps {
  kind: TransactionKind
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function CategoryManager({ kind, open, onOpenChange }: CategoryManagerProps) {
  const {
    categoriesByKind,
    allTransactions,
    services,
    budgets,
    addCategory,
    updateCategory,
    deleteCategory,
  } = useData()
  const categories = categoriesByKind(kind)

  const [newName, setNewName] = useState("")
  const [newColor, setNewColor] = useState(CHART_COLORS[0])
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editName, setEditName] = useState("")
  const [editColor, setEditColor] = useState(CHART_COLORS[0])
  const [toDelete, setToDelete] = useState<Category | null>(null)

  const noun = kind === "income" ? "ingreso" : "gasto"

  function getUsage(categoryId: number) {
    const txCount = allTransactions.filter((t) => t.categoryId === categoryId).length
    const serviceCount = services.filter((s) => s.categoryId === categoryId).length
    const budgetCount = budgets.filter((b) => b.categoryIds.includes(categoryId)).length
    return {
      txCount,
      serviceCount,
      budgetCount,
      isBlocked: txCount > 0 || serviceCount > 0,
    }
  }

  function getBlockedReason(txCount: number, serviceCount: number): string {
    if (txCount > 0 && serviceCount > 0) {
      return `No se puede eliminar: tiene ${txCount} ${txCount === 1 ? "movimiento" : "movimientos"} y ${serviceCount} ${serviceCount === 1 ? "servicio" : "servicios"} asociados`
    }
    if (txCount > 0) {
      return `No se puede eliminar: tiene ${txCount} ${txCount === 1 ? "movimiento asociado" : "movimientos asociados"}`
    }
    return `No se puede eliminar: tiene ${serviceCount} ${serviceCount === 1 ? "servicio asociado" : "servicios asociados"}`
  }

  function handleAdd() {
    if (!newName.trim()) {
      toast.error("Ingresá un nombre para la categoría")
      return
    }
    addCategory(newName.trim(), kind, newColor)
    setNewName("")
    setNewColor(CHART_COLORS[0])
    toast.success("Categoría creada")
  }

  function startEdit(cat: Category) {
    setEditingId(cat.id)
    setEditName(cat.name)
    setEditColor(cat.color)
  }

  function saveEdit() {
    if (!editName.trim()) {
      toast.error("El nombre no puede estar vacío")
      return
    }
    if (editingId) {
      updateCategory(editingId, editName.trim(), editColor)
      toast.success("Categoría actualizada")
      setEditingId(null)
    }
  }

  async function confirmDelete() {
    if (!toDelete) return
    const usage = getUsage(toDelete.id)
    if (usage.isBlocked) {
      toast.error(getBlockedReason(usage.txCount, usage.serviceCount))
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
    }
  }

  const toDeleteBudgetCount = toDelete ? getUsage(toDelete.id).budgetCount : 0

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Categorías de {noun}</DialogTitle>
            <DialogDescription>Creá, editá o eliminá tus categorías de {noun}.</DialogDescription>
          </DialogHeader>

          {/* Add new */}
          <div className="flex flex-col gap-3 rounded-lg border p-3">
            <Input
              value={newName}
              placeholder={`Nueva categoría de ${noun}`}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  handleAdd()
                }
              }}
            />
            <div className="flex items-center justify-between gap-2">
              <ColorPicker value={newColor} onChange={setNewColor} />
              <Button size="sm" onClick={handleAdd}>
                <Plus className="size-4" data-icon="inline-start" />
                Agregar
              </Button>
            </div>
          </div>

          {/* List */}
          <div className="flex max-h-64 flex-col gap-2 overflow-y-auto">
            {categories.map((cat) => {
              const usage = getUsage(cat.id)
              return editingId === cat.id ? (
                <div key={cat.id} className="flex flex-col gap-2 rounded-lg border border-primary/40 p-3">
                  <Input value={editName} onChange={(e) => setEditName(e.target.value)} autoFocus />
                  <div className="flex items-center justify-between gap-2">
                    <ColorPicker value={editColor} onChange={setEditColor} />
                    <div className="flex gap-1">
                      <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                        <X className="size-4" />
                      </Button>
                      <Button size="sm" onClick={saveEdit}>
                        Guardar
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  key={cat.id}
                  className="flex items-center justify-between gap-2 rounded-lg border p-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <CategoryBadge name={cat.name} color={cat.color} />
                    {!usage.isBlocked && usage.budgetCount > 0 && (
                      <span className="shrink-0 rounded-md border border-border/70 bg-muted/50 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground tabular-nums">
                        {usage.budgetCount} {usage.budgetCount === 1 ? "presupuesto" : "presupuestos"}
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 gap-0.5">
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      onClick={() => startEdit(cat)}
                      aria-label={`Editar ${cat.name}`}
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      disabled={usage.isBlocked}
                      onClick={() => setToDelete(cat)}
                      aria-label={`Eliminar ${cat.name}`}
                      title={
                        usage.isBlocked
                          ? getBlockedReason(usage.txCount, usage.serviceCount)
                          : `Eliminar ${cat.name}`
                      }
                      className={
                        usage.isBlocked
                          ? "opacity-40"
                          : "text-muted-foreground hover:text-destructive"
                      }
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={`Eliminar categoría "${toDelete?.name}"`}
        description={
          toDeleteBudgetCount > 0
            ? `Esta categoría está vinculada a ${toDeleteBudgetCount} ${toDeleteBudgetCount === 1 ? "presupuesto" : "presupuestos"}. Al eliminarla se quitará de ellos (si un presupuesto queda sin categorías, pasará a ser Global). Esta acción no se puede deshacer.`
            : "Esta acción no se puede deshacer."
        }
        onConfirm={confirmDelete}
      />
    </>
  )
}
