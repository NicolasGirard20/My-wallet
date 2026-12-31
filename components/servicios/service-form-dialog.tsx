"use client"

import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"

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
import { useCurrency } from "@/context/currency-context"
import { useData } from "@/context/data-context"
import { formatLiveCurrencyInput, parseCurrencyInput } from "@/lib/currency-input"
import { toArgentinaDateKey, toCalendarDateKey } from "@/lib/service-schedule"
import type { Currency, Service, ServiceFrequency } from "@/lib/types"
import { afterNextPaint, cn } from "@/lib/utils"
import { LoadingDots } from "@/components/shared/loading-dots"

export interface ServiceFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  service?: Service | null
  onSaved?: () => void
}

const FREQUENCY_LABELS: Record<ServiceFrequency, string> = {
  once: "Única vez",
  weekly: "Semanal",
  monthly: "Mensual",
  bimonthly: "Bimestral",
  yearly: "Anual",
}

const RECURRING_FREQUENCIES: ServiceFrequency[] = [
  "weekly",
  "monthly",
  "bimonthly",
  "yearly",
]

export function ServiceFormDialog({
  open,
  onOpenChange,
  service,
  onSaved,
}: ServiceFormDialogProps) {
  const { categoriesByKind, checkingAccounts, addService, updateService } = useData()
  const { currency: activeCurrency } = useCurrency()

  const expenseCategories = useMemo(() => categoriesByKind("expense"), [categoriesByKind])
  const activeAccounts = useMemo(
    () => checkingAccounts.filter((acc) => acc.isActive),
    [checkingAccounts],
  )

  const isEditing = Boolean(service)

  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [amount, setAmount] = useState("")
  const [currency, setCurrency] = useState<Currency>("ARS")
  const [checkingAccountId, setCheckingAccountId] = useState<string>("none")
  const [categoryId, setCategoryId] = useState<string>("none")
  const [dueDate, setDueDate] = useState("")
  const [isRecurring, setIsRecurring] = useState(true)
  const [frequency, setFrequency] = useState<ServiceFrequency>("monthly")
  const [isActive, setIsActive] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setFormError(null)
    if (service) {
      setName(service.name)
      setDescription(service.description ?? "")
      setAmount(formatLiveCurrencyInput(String(service.amount).replace(".", ",")))
      setCurrency(service.currency)
      setCheckingAccountId(
        service.checkingAccountId != null ? String(service.checkingAccountId) : "none",
      )
      setCategoryId(service.categoryId != null ? String(service.categoryId) : "none")
      setDueDate(toCalendarDateKey(service.dueDate))
      const recurring = service.isRecurring && service.frequency !== "once"
      setIsRecurring(recurring)
      setFrequency(recurring && service.frequency ? service.frequency : "once")
      setIsActive(service.isActive)
    } else {
      setName("")
      setDescription("")
      setAmount("")
      setCurrency(activeCurrency)
      setCheckingAccountId("none")
      setCategoryId("none")
      setDueDate(toArgentinaDateKey(new Date()))
      setIsRecurring(true)
      setFrequency("monthly")
      setIsActive(true)
    }
  }, [open, service, activeCurrency])

  const selectedAccount = useMemo(() => {
    if (checkingAccountId === "none") return null
    const id = Number(checkingAccountId)
    return checkingAccounts.find((acc) => acc.id === id) ?? null
  }, [checkingAccountId, checkingAccounts])

  const effectiveCurrency: Currency = selectedAccount ? selectedAccount.currency : currency

  const selectedCategoryLabel = useMemo(() => {
    if (categoryId === "none") return "Sin categoría"
    return expenseCategories.find((c) => String(c.id) === categoryId)?.name ?? "Sin categoría"
  }, [categoryId, expenseCategories])

  const selectedAccountLabel = useMemo(() => {
    if (!selectedAccount) return "Sin cuenta asociada"
    return `${selectedAccount.name} (${selectedAccount.currency})`
  }, [selectedAccount])

  const handleAccountChange = (value: string | null) => {
    const next = value ?? "none"
    setCheckingAccountId(next)
    if (next !== "none") {
      const account = checkingAccounts.find((acc) => String(acc.id) === next)
      if (account) {
        setCurrency(account.currency)
      }
    }
  }

  const handleToggleRecurring = () => {
    setIsRecurring((prev) => {
      const next = !prev
      if (next && frequency === "once") {
        setFrequency("monthly")
      } else if (!next) {
        setFrequency("once")
      }
      return next
    })
  }

  const handleFrequencyChange = (value: string | null) => {
    const next = (value ?? "once") as ServiceFrequency
    setFrequency(next)
    setIsRecurring(next !== "once")
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setFormError(null)

    const trimmedName = name.trim()
    if (!trimmedName) {
      setFormError("Ingresá un nombre para el servicio.")
      return
    }

    const parsedAmount = parseCurrencyInput(amount)
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError("El monto debe ser un número mayor a 0.")
      return
    }

    if (!dueDate) {
      setFormError("Seleccioná una fecha de vencimiento.")
      return
    }

    const payload = {
      name: trimmedName,
      description: description.trim() || null,
      amount: parsedAmount,
      currency: effectiveCurrency,
      dueDate,
      isRecurring,
      frequency: isRecurring ? frequency : ("once" as ServiceFrequency),
      isActive,
      categoryId: categoryId !== "none" ? Number(categoryId) : null,
      checkingAccountId: checkingAccountId !== "none" ? Number(checkingAccountId) : null,
    }

    setSubmitting(true)
    try {
      if (service) {
        await updateService(service.id, payload)
        onSaved?.()
        onOpenChange(false)
        afterNextPaint(() => toast.success("Servicio actualizado"))
      } else {
        const res = await addService(payload)
        onSaved?.()
        onOpenChange(false)
        afterNextPaint(() => {
          toast.success("Servicio creado")
          if (res.reminderWarning) {
            toast.warning(res.reminderWarning)
          }
        })
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "No se pudo guardar el servicio."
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
          <DialogTitle>{isEditing ? "Editar servicio" : "Nuevo servicio"}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Actualizá los datos, frecuencia o cuenta asociada del servicio."
              : "Registrá un servicio fijo o eventual para recibir recordatorios y seguir sus pagos."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Field>
            <FieldLabel htmlFor="service-name">Nombre</FieldLabel>
            <Input
              id="service-name"
              placeholder="Ej: Luz Edenor, Internet, Alquiler"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={submitting}
              required
            />
          </Field>

          <Field>
            <FieldLabel htmlFor="service-description">
              Descripción <span className="font-normal text-muted-foreground">(opcional)</span>
            </FieldLabel>
            <Input
              id="service-description"
              placeholder="Detalle o número de cliente"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={submitting}
            />
          </Field>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="service-amount">Monto</FieldLabel>
              <Input
                id="service-amount"
                type="text"
                inputMode="decimal"
                placeholder="0,00"
                className="tabular-nums"
                value={amount}
                onChange={(e) => setAmount(formatLiveCurrencyInput(e.target.value))}
                disabled={submitting}
                required
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="service-currency">Moneda</FieldLabel>
              <Select
                value={effectiveCurrency}
                onValueChange={(val) => {
                  if (val === "ARS" || val === "USD") setCurrency(val)
                }}
                disabled={submitting || Boolean(selectedAccount)}
              >
                <SelectTrigger id="service-currency" className="w-full">
                  <SelectValue>{effectiveCurrency === "ARS" ? "ARS — Pesos" : "USD — Dólares"}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ARS">ARS — Pesos</SelectItem>
                  <SelectItem value="USD">USD — Dólares</SelectItem>
                </SelectContent>
              </Select>
              {selectedAccount ? (
                <FieldDescription className="text-xs">
                  Bloqueada por la moneda de la cuenta seleccionada.
                </FieldDescription>
              ) : null}
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="service-account">
                Cuenta corriente{" "}
                <span className="font-normal text-muted-foreground">(opcional)</span>
              </FieldLabel>
              <Select
                value={checkingAccountId}
                onValueChange={handleAccountChange}
                disabled={submitting}
              >
                <SelectTrigger id="service-account" className="w-full">
                  <SelectValue>{selectedAccountLabel}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sin cuenta asociada</SelectItem>
                  {activeAccounts.map((acc) => (
                    <SelectItem key={acc.id} value={String(acc.id)}>
                      {acc.name} ({acc.currency})
                    </SelectItem>
                  ))}
                  {selectedAccount && !selectedAccount.isActive ? (
                    <SelectItem value={String(selectedAccount.id)}>
                      {selectedAccount.name} ({selectedAccount.currency}) — Inactiva
                    </SelectItem>
                  ) : null}
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel htmlFor="service-category">
                Categoría{" "}
                <span className="font-normal text-muted-foreground">(opcional)</span>
              </FieldLabel>
              <Select
                value={categoryId}
                onValueChange={(val) => setCategoryId(val ?? "none")}
                disabled={submitting}
              >
                <SelectTrigger id="service-category" className="w-full">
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
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="service-due-date">Fecha de vencimiento</FieldLabel>
              <Input
                id="service-due-date"
                type="date"
                className="tabular-nums"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                disabled={submitting}
                required
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="service-frequency">Frecuencia</FieldLabel>
              <Select
                value={isRecurring ? frequency : "once"}
                onValueChange={handleFrequencyChange}
                disabled={submitting}
              >
                <SelectTrigger id="service-frequency" className="w-full">
                  <SelectValue>
                    {FREQUENCY_LABELS[isRecurring ? frequency : "once"]}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="once">{FREQUENCY_LABELS.once}</SelectItem>
                  {RECURRING_FREQUENCIES.map((freq) => (
                    <SelectItem key={freq} value={freq}>
                      {FREQUENCY_LABELS[freq]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-muted/30 px-3 py-2.5">
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">Servicio recurrente</p>
                <p className="text-xs text-muted-foreground">
                  Se repite según la frecuencia
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isRecurring}
                aria-label="Servicio recurrente"
                onClick={handleToggleRecurring}
                disabled={submitting}
                className={cn(
                  "relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
                  isRecurring ? "bg-primary" : "bg-input",
                )}
              >
                <span
                  className={cn(
                    "pointer-events-none block size-4 rounded-full bg-background shadow-sm transition-transform",
                    isRecurring ? "translate-x-4" : "translate-x-0.5",
                  )}
                />
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-muted/30 px-3 py-2.5">
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">Servicio activo</p>
                <p className="text-xs text-muted-foreground">
                  {isActive ? "Genera alertas de pago" : "Pausado sin alertas"}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isActive}
                aria-label="Servicio activo"
                onClick={() => setIsActive((prev) => !prev)}
                disabled={submitting}
                className={cn(
                  "relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
                  isActive ? "bg-primary" : "bg-input",
                )}
              >
                <span
                  className={cn(
                    "pointer-events-none block size-4 rounded-full bg-background shadow-sm transition-transform",
                    isActive ? "translate-x-4" : "translate-x-0.5",
                  )}
                />
              </button>
            </div>
          </div>

          {formError ? <FieldError>{formError}</FieldError> : null}

          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" disabled={submitting} />}>
              Cancelar
            </DialogClose>
            <Button type="submit" disabled={submitting}>
              {submitting ? (
                <LoadingDots label="Guardando" />
              ) : isEditing ? (
                "Guardar cambios"
              ) : (
                "Crear servicio"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
