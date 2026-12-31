"use client"

import { useEffect, useMemo, useState } from "react"
import { AlertTriangle } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useData } from "@/context/data-context"
import { formatLiveCurrencyInput, parseCurrencyInput } from "@/lib/currency-input"
import { formatCurrency, formatDate } from "@/lib/format"
import {
  round2,
  toArgentinaDateKey,
  toCalendarDateKey,
} from "@/lib/service-schedule"
import type { ServiceCycle } from "@/lib/types"

const AMOUNT_EPSILON = 0.0001

export interface ServicePayDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  cycle: ServiceCycle | null
  onPaid?: () => void
}

export function ServicePayDialog({
  open,
  onOpenChange,
  cycle,
  onPaid,
}: ServicePayDialogProps) {
  const {
    services,
    categoriesByKind,
    checkingAccounts,
    payServiceCycle,
    updateService,
  } = useData()

  const expenseCategories = useMemo(() => categoriesByKind("expense"), [categoriesByKind])
  const activeAccounts = useMemo(
    () => checkingAccounts.filter((acc) => acc.isActive),
    [checkingAccounts],
  )

  const service = useMemo(
    () => (cycle ? services.find((s) => s.id === cycle.serviceId) ?? null : null),
    [cycle, services],
  )

  const [amount, setAmount] = useState("")
  const [date, setDate] = useState("")
  const [checkingAccountId, setCheckingAccountId] = useState<string>("none")
  const [categoryId, setCategoryId] = useState<string>("none")
  const [newTotalAmount, setNewTotalAmount] = useState("")
  const [customNewTotalEdited, setCustomNewTotalEdited] = useState(false)
  const [updatedExpectedAmount, setUpdatedExpectedAmount] = useState<number | null>(null)
  const [updatingAmount, setUpdatingAmount] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    if (!open || !cycle) return
    setFormError(null)
    setAmount(formatLiveCurrencyInput(String(cycle.remainingAmount).replace(".", ",")))
    setDate(toArgentinaDateKey(new Date()))
    const defaultAccountId = service?.checkingAccountId ?? null
    const defaultCategoryId = service?.categoryId ?? null
    setCheckingAccountId(defaultAccountId != null ? String(defaultAccountId) : "none")
    setCategoryId(defaultCategoryId != null ? String(defaultCategoryId) : "none")
    setUpdatedExpectedAmount(null)
    setCustomNewTotalEdited(false)
    setNewTotalAmount(formatLiveCurrencyInput(String(cycle.expectedAmount).replace(".", ",")))
  }, [open, cycle, service?.id, service?.checkingAccountId, service?.categoryId])

  const effectiveExpected = useMemo(() => {
    if (!cycle) return 0
    if (updatedExpectedAmount !== null) return updatedExpectedAmount
    return round2(cycle.expectedAmount)
  }, [cycle, updatedExpectedAmount])

  const effectivePaid = cycle ? round2(cycle.paidAmount) : 0
  const effectiveRemaining = useMemo(
    () => Math.max(0, round2(effectiveExpected - effectivePaid)),
    [effectiveExpected, effectivePaid],
  )

  const parsedAmount = parseCurrencyInput(amount)
  const validPositiveAmount = Number.isFinite(parsedAmount) && parsedAmount > 0
  const exceedsRemaining =
    Boolean(cycle) &&
    validPositiveAmount &&
    parsedAmount > effectiveRemaining + AMOUNT_EPSILON

  const suggestedTotal = useMemo(
    () => round2(effectivePaid + (validPositiveAmount ? parsedAmount : 0)),
    [effectivePaid, validPositiveAmount, parsedAmount],
  )

  useEffect(() => {
    if (exceedsRemaining && !customNewTotalEdited) {
      setNewTotalAmount(formatLiveCurrencyInput(String(suggestedTotal).replace(".", ",")))
    }
  }, [exceedsRemaining, suggestedTotal, customNewTotalEdited])

  const selectedAccountLabel = useMemo(() => {
    if (checkingAccountId === "none") return "Sin cuenta asociada"
    const acc = checkingAccounts.find((a) => String(a.id) === checkingAccountId)
    return acc ? `${acc.name} (${acc.currency})` : "Sin cuenta asociada"
  }, [checkingAccountId, checkingAccounts])

  const selectedCategoryLabel = useMemo(() => {
    if (categoryId === "none") return "Seleccionar categoría"
    return expenseCategories.find((c) => String(c.id) === categoryId)?.name ?? "Seleccionar categoría"
  }, [categoryId, expenseCategories])

  const requiresCategory = !service?.categoryId

  const handleUpdateServiceAmount = async () => {
    if (!service || !cycle) return
    setFormError(null)
    const parsedTotal = parseCurrencyInput(newTotalAmount)
    if (!Number.isFinite(parsedTotal) || parsedTotal <= 0) {
      setFormError("El nuevo monto del servicio debe ser mayor a 0.")
      return
    }
    if (parsedTotal + AMOUNT_EPSILON < effectivePaid) {
      setFormError("El nuevo monto no puede ser menor a lo ya pagado en este ciclo.")
      return
    }

    setUpdatingAmount(true)
    try {
      const updated = await updateService(service.id, { amount: round2(parsedTotal) })
      setUpdatedExpectedAmount(round2(updated.amount))
      setCustomNewTotalEdited(false)
      toast.success("Monto del servicio actualizado")
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "No se pudo actualizar el monto del servicio."
      setFormError(message)
      toast.error(message)
    } finally {
      setUpdatingAmount(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!cycle) return
    setFormError(null)

    if (!validPositiveAmount) {
      setFormError("Ingresá un monto de pago mayor a 0.")
      return
    }

    if (exceedsRemaining) {
      setFormError(
        "El monto supera el saldo pendiente. Actualizá primero el monto del servicio para continuar.",
      )
      return
    }

    if (!date) {
      setFormError("Seleccioná la fecha del pago.")
      return
    }

    if (requiresCategory && categoryId === "none") {
      setFormError("Seleccioná una categoría de gasto para registrar el pago.")
      return
    }

    setSubmitting(true)
    try {
      const result = await payServiceCycle({
        serviceId: cycle.serviceId,
        cycleDate: toCalendarDateKey(cycle.cycleDate),
        amount: round2(parsedAmount),
        date,
        categoryId: categoryId !== "none" ? Number(categoryId) : service?.categoryId ?? null,
        checkingAccountId:
          checkingAccountId !== "none" ? Number(checkingAccountId) : null,
      })

      if (result.remainingAmount > 0) {
        toast.success(
          `Pago parcial registrado. Quedan ${formatCurrency(result.remainingAmount, cycle.currency)} pendientes.`,
        )
      } else {
        toast.success("Servicio marcado como pagado")
      }
      onPaid?.()
      onOpenChange(false)
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "No se pudo registrar el pago."
      setFormError(message)
      toast.error(message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Registrar pago</DialogTitle>
          <DialogDescription>
            {service ? service.name : cycle ? `Servicio #${cycle.serviceId}` : ""}
          </DialogDescription>
        </DialogHeader>

        {cycle ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="rounded-xl border border-border/70 bg-muted/30 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">Vencimiento del ciclo</span>
                <span className="text-xs font-medium text-foreground tabular-nums">
                  {formatDate(cycle.cycleDate, "long")}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 border-t border-border/60 pt-2.5">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    Total
                  </p>
                  <p className="text-sm font-semibold text-foreground tabular-nums">
                    {formatCurrency(effectiveExpected, cycle.currency)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    Pagado
                  </p>
                  <p className="text-sm font-semibold text-foreground tabular-nums">
                    {formatCurrency(effectivePaid, cycle.currency)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    Restante
                  </p>
                  <p className="text-sm font-semibold text-foreground tabular-nums">
                    {formatCurrency(effectiveRemaining, cycle.currency)}
                  </p>
                </div>
              </div>
              {effectivePaid > 0 && effectiveRemaining > 0 ? (
                <Badge variant="secondary" className="text-[11px]">
                  Ciclo con pago parcial previo
                </Badge>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="pay-amount">
                  Monto a pagar ({cycle.currency})
                </FieldLabel>
                <Input
                  id="pay-amount"
                  type="text"
                  inputMode="decimal"
                  placeholder="0,00"
                  className="tabular-nums"
                  value={amount}
                  onChange={(e) => setAmount(formatLiveCurrencyInput(e.target.value))}
                  disabled={submitting || updatingAmount}
                  required
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="pay-date">Fecha del pago</FieldLabel>
                <Input
                  id="pay-date"
                  type="date"
                  className="tabular-nums"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  disabled={submitting || updatingAmount}
                  required
                />
              </Field>
            </div>

            <p className="text-xs text-muted-foreground">
              Si pagás un monto menor al pendiente, el ciclo quedará como pago parcial y seguirá
              notificando con el importe restante.
            </p>

            {exceedsRemaining ? (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 space-y-3">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <div className="space-y-1 text-xs">
                    <p className="font-medium text-foreground">
                      El monto supera el saldo pendiente ({formatCurrency(effectiveRemaining, cycle.currency)}).
                    </p>
                    <p className="text-muted-foreground">
                      Para registrar este pago, actualizá primero el monto total del servicio.
                    </p>
                  </div>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                  <div className="flex-1 space-y-1">
                    <label
                      htmlFor="pay-new-total"
                      className="text-xs font-medium text-foreground"
                    >
                      Nuevo monto del servicio ({cycle.currency})
                    </label>
                    <Input
                      id="pay-new-total"
                      type="text"
                      inputMode="decimal"
                      placeholder="0,00"
                      className="bg-background tabular-nums"
                      value={newTotalAmount}
                      onChange={(e) => {
                        setCustomNewTotalEdited(true)
                        setNewTotalAmount(formatLiveCurrencyInput(e.target.value))
                      }}
                      disabled={updatingAmount || !service}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={handleUpdateServiceAmount}
                    disabled={updatingAmount || !service}
                  >
                    {updatingAmount ? "Actualizando..." : "Actualizar monto del servicio"}
                  </Button>
                </div>
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="pay-account">
                  Cuenta corriente{" "}
                  <span className="font-normal text-muted-foreground">(opcional)</span>
                </FieldLabel>
                <Select
                  value={checkingAccountId}
                  onValueChange={(val) => setCheckingAccountId(val ?? "none")}
                  disabled={submitting || updatingAmount}
                >
                  <SelectTrigger id="pay-account" className="w-full">
                    <SelectValue>{selectedAccountLabel}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sin cuenta asociada</SelectItem>
                    {activeAccounts.map((acc) => (
                      <SelectItem key={acc.id} value={String(acc.id)}>
                        {acc.name} ({acc.currency})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field>
                <FieldLabel htmlFor="pay-category">
                  Categoría{requiresCategory ? " *" : ""}
                </FieldLabel>
                <Select
                  value={categoryId}
                  onValueChange={(val) => setCategoryId(val ?? "none")}
                  disabled={submitting || updatingAmount}
                >
                  <SelectTrigger id="pay-category" className="w-full">
                    <SelectValue>{selectedCategoryLabel}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sin categoría</SelectItem>
                    {expenseCategories.map((cat) => (
                      <SelectItem key={cat.id} value={String(cat.id)}>
                        {cat.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {requiresCategory ? (
                  <FieldDescription className="text-xs">
                    Requerida porque el servicio no tiene categoría asignada.
                  </FieldDescription>
                ) : null}
              </Field>
            </div>

            {formError ? <FieldError>{formError}</FieldError> : null}

            <DialogFooter>
              <DialogClose
                render={<Button type="button" variant="outline" disabled={submitting || updatingAmount} />}
              >
                Cancelar
              </DialogClose>
              <Button
                type="submit"
                disabled={submitting || updatingAmount || exceedsRemaining}
              >
                {submitting ? "Registrando..." : "Confirmar pago"}
              </Button>
            </DialogFooter>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
