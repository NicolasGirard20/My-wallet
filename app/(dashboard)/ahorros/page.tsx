"use client"

import { useEffect, useMemo, useState } from "react"
import { CreditCard, MinusCircle, Plus, PlusCircle, Search, Target, Trash2, TrendingUp, X } from "lucide-react"
import { toast } from "sonner"

import { PageHeader } from "@/components/layout/page-header"
import { AmountDisplay } from "@/components/shared/amount-display"
import { ColorPicker } from "@/components/shared/color-picker"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { useData } from "@/context/data-context"
import { useCurrency } from "@/context/currency-context"
import { formatLiveCurrencyInput, parseCurrencyInput } from "@/lib/currency-input"
import { formatDate } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { SavingGoal } from "@/lib/types"

export default function AhorrosPage() {
  const { savings, checkingAccounts, selectedAccountId, addSaving, updateSaving, deleteSaving, deleteSavings } = useData()
  const { currency: globalCurrency } = useCurrency()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")
  const [target, setTarget] = useState("1.000")
  const [saved, setSaved] = useState("0")
  const [color, setColor] = useState("--chart-1")
  const [deadline, setDeadline] = useState("")
  const [checkingAccountId, setCheckingAccountId] = useState<number | null>(null)

  const [editingGoal, setEditingGoal] = useState<SavingGoal | null>(null)
  const [editName, setEditName] = useState("")
  const [editTarget, setEditTarget] = useState("")
  const [editColor, setEditColor] = useState("")
  const [editDeadline, setEditDeadline] = useState("")
  const [editCheckingAccountId, setEditCheckingAccountId] = useState<number | null>(null)

  const [depositGoal, setDepositGoal] = useState<SavingGoal | null>(null)
  const [depositAmount, setDepositAmount] = useState("")
  const [depositAccountId, setDepositAccountId] = useState<number | null>(null)

  const [withdrawGoal, setWithdrawGoal] = useState<SavingGoal | null>(null)
  const [withdrawAmount, setWithdrawAmount] = useState("")
  const [withdrawAccountId, setWithdrawAccountId] = useState<number | null>(null)

  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [selectionMode, setSelectionMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false)

  useEffect(() => {
    setSelectedIds(new Set())
    setSelectionMode(false)
  }, [selectedAccountId])

  const filteredSavings = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    if (!query) return savings

    return savings.filter((goal) => {
      if (goal.name.toLowerCase().includes(query)) return true
      if ((goal.currency || "").toLowerCase().includes(query)) return true
      const linkedAccount = checkingAccounts.find((a) => a.id === goal.checkingAccountId)
      return linkedAccount ? linkedAccount.name.toLowerCase().includes(query) : false
    })
  }, [savings, searchQuery, checkingAccounts])

  const visibleIds = useMemo(() => new Set(filteredSavings.map((g) => g.id)), [filteredSavings])
  const effectiveSelectedIds = useMemo(
    () => Array.from(selectedIds).filter((id) => visibleIds.has(id)),
    [selectedIds, visibleIds],
  )
  const allSelected = filteredSavings.length > 0 && effectiveSelectedIds.length === filteredSavings.length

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
      setSelectedIds(new Set(filteredSavings.map((g) => g.id)))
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
      await deleteSavings(ids)
      setSelectedIds(new Set())
      setSelectionMode(false)
      toast.success(
        ids.length === 1
          ? "1 meta de ahorro eliminada"
          : `${ids.length} metas de ahorro eliminadas`,
      )
    } catch {
      toast.error("No se pudieron eliminar las metas seleccionadas")
    }
  }

  function handleOpenCreate() {
    const defaultAcc =
      selectedAccountId !== "all"
        ? checkingAccounts.find((a) => a.id === selectedAccountId)
        : checkingAccounts.find((a) => a.isDefault) ?? checkingAccounts[0]
    setCheckingAccountId(defaultAcc?.id ?? null)
    setOpen(true)
  }

  function handleSubmit() {
    const parsedTarget = parseCurrencyInput(target)
    const parsedSaved = parseCurrencyInput(saved)
    if (!name.trim() || !Number.isFinite(parsedTarget) || parsedTarget <= 0) return
    const acc = checkingAccounts.find((a) => a.id === checkingAccountId)
    addSaving({
      name: name.trim(),
      target: parsedTarget,
      saved: Math.max(0, Math.min(parsedSaved, parsedTarget)),
      color,
      deadline: deadline || undefined,
      checkingAccountId: checkingAccountId ?? null,
      currency: acc?.currency ?? globalCurrency,
    })
    setOpen(false)
    setName("")
    setTarget("1.000")
    setSaved("0")
    setColor("--chart-1")
    setDeadline("")
    setCheckingAccountId(null)
  }

  function handleEdit(goal: SavingGoal) {
    setEditingGoal(goal)
    setEditName(goal.name)
    setEditTarget(formatLiveCurrencyInput(String(goal.target).replace(".", ",")))
    setEditColor(goal.color)
    setEditDeadline(goal.deadline ? goal.deadline.slice(0, 10) : "")
    setEditCheckingAccountId(goal.checkingAccountId ?? null)
  }

  function handleSaveEdit() {
    if (!editingGoal) return
    const parsedTarget = parseCurrencyInput(editTarget)
    if (!editName.trim() || !Number.isFinite(parsedTarget) || parsedTarget <= 0) return
    updateSaving(editingGoal.id, {
      name: editName.trim(),
      target: parsedTarget,
      color: editColor,
      deadline: editDeadline || null,
      checkingAccountId: editCheckingAccountId,
    })
    setEditingGoal(null)
  }

  function openDeposit(goal: SavingGoal) {
    setDepositGoal(goal)
    setDepositAmount("")
    const defaultAcc =
      goal.checkingAccountId ??
      (selectedAccountId !== "all"
        ? selectedAccountId
        : checkingAccounts.find((a) => a.isDefault)?.id ?? checkingAccounts[0]?.id ?? null)
    setDepositAccountId(defaultAcc)
  }

  function handleConfirmDeposit() {
    if (!depositGoal) return
    const amount = parseCurrencyInput(depositAmount)
    if (!Number.isFinite(amount) || amount <= 0) return
    const newSaved = depositGoal.saved + amount
    updateSaving(
      depositGoal.id,
      { saved: newSaved },
      depositAccountId,
    )
    setDepositGoal(null)
    setDepositAmount("")
  }

  function openWithdraw(goal: SavingGoal) {
    setWithdrawGoal(goal)
    setWithdrawAmount("")
    const defaultAcc =
      goal.checkingAccountId ??
      (selectedAccountId !== "all"
        ? selectedAccountId
        : checkingAccounts.find((a) => a.isDefault)?.id ?? checkingAccounts[0]?.id ?? null)
    setWithdrawAccountId(defaultAcc)
  }

  function handleConfirmWithdraw() {
    if (!withdrawGoal) return
    const amount = parseCurrencyInput(withdrawAmount)
    if (!Number.isFinite(amount) || amount <= 0 || amount > withdrawGoal.saved) return
    const newSaved = Math.max(0, withdrawGoal.saved - amount)
    updateSaving(
      withdrawGoal.id,
      { saved: newSaved },
      withdrawAccountId,
    )
    setWithdrawGoal(null)
    setWithdrawAmount("")
  }

  return (
    <>
      <PageHeader
        title="Ahorros"
        description="Seguimiento de tus metas y fondos de reserva."
        actions={
          <Button onClick={handleOpenCreate}>
            <Plus className="size-4" data-icon="inline-start" />
            Nueva meta
          </Button>
        }
      />

      {open ? (
        <Card>
          <CardHeader>
            <CardTitle>Nueva meta</CardTitle>
            <CardDescription>Creá una nueva meta para tus ahorros.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2 md:col-span-2">
              <label className="text-sm font-medium">Nombre</label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej: Fondo de emergencia" />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Objetivo</label>
              <Input
                type="text"
                inputMode="decimal"
                placeholder="0,00"
                className="tabular-nums"
                value={target}
                onChange={(e) => setTarget(formatLiveCurrencyInput(e.target.value))}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Ahorrado inicial</label>
              <Input
                type="text"
                inputMode="decimal"
                placeholder="0,00"
                className="tabular-nums"
                value={saved}
                onChange={(e) => setSaved(formatLiveCurrencyInput(e.target.value))}
              />
            </div>
            <div className="space-y-2 md:col-span-2">
              <label className="text-sm font-medium">Cuenta Corriente asociada</label>
              <select
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                value={checkingAccountId ?? ""}
                onChange={(e) => setCheckingAccountId(Number(e.target.value) || null)}
              >
                <option value="">Sin cuenta asignada</option>
                {checkingAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.currency}) — Saldo: ${a.currentBalance?.toLocaleString("es-AR")}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2 md:col-span-2">
              <label className="text-sm font-medium">Color</label>
              <ColorPicker value={color} onChange={setColor} />
            </div>
            <div className="space-y-2 md:col-span-2">
              <label className="text-sm font-medium">Fecha límite (opcional)</label>
              <Input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
            </div>
            <div className="md:col-span-2 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button onClick={handleSubmit}>Guardar meta</Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {savings.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-card px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant={selectionMode ? "secondary" : "outline"}
              onClick={handleSelectionAction}
              disabled={!selectionMode && filteredSavings.length === 0}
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
                {effectiveSelectedIds.length === 1 ? "seleccionada" : "seleccionadas"}
              </span>
            )}
          </div>

          <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar meta de ahorro..."
                aria-label="Buscar meta de ahorro"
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
        </div>
      )}

      {savings.length > 0 && filteredSavings.length === 0 ? (
        <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          No hay metas de ahorro que coincidan con tu búsqueda.
        </div>
      ) : (
        <div className="max-h-[65dvh] min-h-[260px] overflow-y-auto px-1 pt-1 pb-2">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredSavings.map((goal) => {
            const progress = Math.min((goal.saved / goal.target) * 100, 100)
            const linkedAccount = checkingAccounts.find((a) => a.id === goal.checkingAccountId)
            const isSelected = selectedIds.has(goal.id)

            return (
              <Card
                key={goal.id}
                onClick={() => (selectionMode ? toggleSelectOne(goal.id) : handleEdit(goal))}
                className={cn(
                  "cursor-pointer overflow-hidden transition-all duration-200 hover:border-primary/50 hover:shadow-md active:scale-[0.99]",
                  selectionMode && isSelected && "border-primary/60 ring-1 ring-primary/30",
                )}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {selectionMode && (
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => toggleSelectOne(goal.id)}
                          className="size-4 shrink-0 cursor-pointer rounded border-border accent-primary"
                          aria-label={`Seleccionar ${goal.name}`}
                        />
                      )}
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-md" style={{ backgroundColor: `var(${goal.color})`, color: "white" }}>
                      <Target className="size-4" />
                    </span>
                    <div>
                      <CardTitle className="text-base">{goal.name}</CardTitle>
                      <CardDescription>
                        {goal.deadline ? `Meta: ${formatDate(goal.deadline)}` : "Sin fecha límite"}
                      </CardDescription>
                    </div>
                  </div>
                  <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => openDeposit(goal)}
                      title="Aportar a este ahorro"
                      aria-label={`Aportar a ${goal.name}`}
                      className="text-emerald-600 hover:bg-emerald-500/10 hover:text-emerald-700"
                    >
                      <PlusCircle className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => openWithdraw(goal)}
                      title="Extraer de este ahorro"
                      aria-label={`Extraer de ${goal.name}`}
                      className="text-amber-600 hover:bg-amber-500/10 hover:text-amber-700"
                    >
                      <MinusCircle className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setConfirmDeleteId(goal.id)}
                      title="Eliminar meta"
                      aria-label={`Eliminar ${goal.name}`}
                      className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                {linkedAccount && (
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <CreditCard className="size-3.5" />
                    <span>Cuenta: <strong className="text-foreground font-medium">{linkedAccount.name}</strong> ({linkedAccount.currency})</span>
                  </div>
                )}

                <div className="flex items-center justify-between text-sm text-muted-foreground">
                  <span>Progreso</span>
                  <span className="font-medium text-foreground">{Math.round(progress)}%</span>
                </div>

                <div className="h-2.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${progress}%`, backgroundColor: `var(${goal.color})` }}
                  />
                </div>

                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Ahorrado</span>
                  <AmountDisplay value={goal.saved} from={goal.currency} className="font-semibold" />
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Objetivo</span>
                  <AmountDisplay value={goal.target} from={goal.currency} className="font-semibold" />
                </div>

                <div className={cn(
                  "flex items-center gap-2 rounded-md px-2.5 py-2 text-xs",
                  progress >= 100 ? "bg-emerald-500/10 text-emerald-700 font-medium" : "bg-primary/5 text-primary",
                )}>
                  <TrendingUp className="size-3.5" />
                  {progress >= 100 ? "Meta completada" : "Sigue avanzando"}
                </div>
              </CardContent>
              </Card>
            )
          })}
          </div>
        </div>
      )}

      {/* Modal Editar Meta */}
      <ConfirmDialog
        open={editingGoal !== null}
        onOpenChange={(open) => { if (!open) setEditingGoal(null) }}
        title="Editar meta"
        description="Modificá los datos de esta meta de ahorro."
        confirmLabel="Guardar cambios"
        confirmVariant="default"
        onConfirm={handleSaveEdit}
      >
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <label className="text-sm font-medium">Nombre</label>
            <Input value={editName} onChange={(e) => setEditName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">Objetivo</label>
            <Input
              type="text"
              inputMode="decimal"
              placeholder="0,00"
              className="tabular-nums"
              value={editTarget}
              onChange={(e) => setEditTarget(formatLiveCurrencyInput(e.target.value))}
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">Cuenta Corriente asociada</label>
            <select
              className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              value={editCheckingAccountId ?? ""}
              onChange={(e) => setEditCheckingAccountId(Number(e.target.value) || null)}
            >
              <option value="">Sin cuenta asignada</option>
              {checkingAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.currency}) — Saldo: ${a.currentBalance?.toLocaleString("es-AR")}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">Color</label>
            <ColorPicker value={editColor} onChange={setEditColor} />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">Fecha límite (opcional)</label>
            <Input type="date" value={editDeadline} onChange={(e) => setEditDeadline(e.target.value)} />
          </div>
        </div>
      </ConfirmDialog>

      {/* Modal Aportar (Positivo) */}
      <ConfirmDialog
        open={depositGoal !== null}
        onOpenChange={(open) => { if (!open) { setDepositGoal(null); setDepositAmount("") } }}
        title={depositGoal ? `Aportar a "${depositGoal.name}"` : "Aportar a ahorro"}
        description={
          depositGoal
            ? `Ahorrado actual: ${depositGoal.saved.toLocaleString("es-AR")} ${depositGoal.currency}. Ingresá el monto a depositar.`
            : undefined
        }
        confirmLabel="Confirmar aporte"
        confirmVariant="default"
        onConfirm={handleConfirmDeposit}
      >
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <label className="text-sm font-medium">Monto a depositar</label>
            <Input
              type="text"
              inputMode="decimal"
              className="tabular-nums"
              value={depositAmount}
              onChange={(e) => setDepositAmount(formatLiveCurrencyInput(e.target.value))}
              placeholder="Ej: 500"
              autoFocus
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">Cuenta corriente de origen</label>
            <select
              className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              value={depositAccountId ?? ""}
              onChange={(e) => setDepositAccountId(Number(e.target.value) || null)}
            >
              <option value="">Sin cuenta asignada</option>
              {checkingAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.currency}) — Saldo: ${a.currentBalance?.toLocaleString("es-AR")}
                </option>
              ))}
            </select>
          </div>
        </div>
      </ConfirmDialog>

      {/* Modal Extraer (Positivo) */}
      <ConfirmDialog
        open={withdrawGoal !== null}
        onOpenChange={(open) => { if (!open) { setWithdrawGoal(null); setWithdrawAmount("") } }}
        title={withdrawGoal ? `Extraer de "${withdrawGoal.name}"` : "Extraer de ahorro"}
        description={
          withdrawGoal
            ? `Ahorrado actual disponible: ${withdrawGoal.saved.toLocaleString("es-AR")} ${withdrawGoal.currency}. Ingresá el monto a retirar.`
            : undefined
        }
        confirmLabel="Confirmar extracción"
        confirmVariant="default"
        onConfirm={handleConfirmWithdraw}
      >
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <label className="text-sm font-medium">Monto a retirar</label>
            <Input
              type="text"
              inputMode="decimal"
              className="tabular-nums"
              value={withdrawAmount}
              onChange={(e) => setWithdrawAmount(formatLiveCurrencyInput(e.target.value))}
              placeholder="Ej: 200"
              autoFocus
            />
            {withdrawGoal && parseCurrencyInput(withdrawAmount) > withdrawGoal.saved && (
              <p className="text-xs text-destructive">El monto no puede superar lo ahorrado ({withdrawGoal.saved.toLocaleString("es-AR")} {withdrawGoal.currency})</p>
            )}
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">Cuenta corriente de destino</label>
            <select
              className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              value={withdrawAccountId ?? ""}
              onChange={(e) => setWithdrawAccountId(Number(e.target.value) || null)}
            >
              <option value="">Sin cuenta asignada</option>
              {checkingAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.currency}) — Saldo: ${a.currentBalance?.toLocaleString("es-AR")}
                </option>
              ))}
            </select>
          </div>
        </div>
      </ConfirmDialog>

      {/* Modal Eliminar Meta */}
      <ConfirmDialog
        open={confirmDeleteId !== null}
        onOpenChange={(open) => { if (!open) setConfirmDeleteId(null) }}
        title="Eliminar meta"
        description="¿Estás seguro de eliminar esta meta de ahorro? Esta acción no se puede deshacer."
        onConfirm={async () => {
          if (confirmDeleteId === null) return
          try {
            await deleteSaving(confirmDeleteId)
            toast.success("Meta de ahorro eliminada")
          } catch {
            toast.error("No se pudo eliminar la meta de ahorro")
          }
        }}
      />

      {/* Modal Eliminar Metas Seleccionadas */}
      <ConfirmDialog
        open={confirmBulkDelete}
        onOpenChange={setConfirmBulkDelete}
        title="Eliminar metas seleccionadas"
        description={`¿Estás seguro de eliminar ${effectiveSelectedIds.length} ${effectiveSelectedIds.length === 1 ? "meta" : "metas"} de ahorro? Los movimientos vinculados se conservarán sin eliminarse.`}
        confirmLabel={`Eliminar (${effectiveSelectedIds.length})`}
        onConfirm={handleBulkDelete}
      />
    </>
  )
}

