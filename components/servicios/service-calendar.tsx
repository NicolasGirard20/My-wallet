"use client"

import { useMemo, useState } from "react"
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Pause,
  Pencil,
  Play,
  Trash2,
} from "lucide-react"

import { ConfirmDialog } from "@/components/shared/confirm-dialog"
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
import { useData } from "@/context/data-context"
import { formatCurrency, formatDate } from "@/lib/format"
import {
  daysInMonth,
  getCyclesInMonth,
  toArgentinaDateKey,
  toCalendarDateKey,
} from "@/lib/service-schedule"
import type {
  Service,
  ServiceCycle,
  ServiceCycleStatus,
  ServiceFrequency,
} from "@/lib/types"
import { cn } from "@/lib/utils"

export const SERVICE_FREQUENCY_LABELS: Record<ServiceFrequency, string> = {
  once: "Única vez",
  weekly: "Semanal",
  monthly: "Mensual",
  bimonthly: "Bimestral",
  yearly: "Anual",
}

export const SERVICE_STATUS_META: Record<
  ServiceCycleStatus,
  { label: string; cellClass: string; badgeClass: string; dotClass: string }
> = {
  upcoming: {
    label: "Próximo",
    cellClass: "border-border/70 bg-muted/40 text-foreground hover:bg-muted/70",
    badgeClass: "border-border/70 bg-muted/50 text-muted-foreground",
    dotClass: "bg-muted-foreground/70",
  },
  due_soon: {
    label: "Por vencer",
    cellClass:
      "border-amber-500/35 bg-amber-500/10 text-amber-800 hover:bg-amber-500/20 dark:text-amber-300",
    badgeClass:
      "border-amber-500/35 bg-amber-500/15 text-amber-800 dark:text-amber-300",
    dotClass: "bg-amber-500",
  },
  partial: {
    label: "Parcial",
    cellClass:
      "border-sky-500/35 bg-sky-500/10 text-sky-800 hover:bg-sky-500/20 dark:text-sky-300",
    badgeClass:
      "border-sky-500/35 bg-sky-500/15 text-sky-800 dark:text-sky-300",
    dotClass: "bg-sky-500",
  },
  paid: {
    label: "Pagado",
    cellClass:
      "border-emerald-500/35 bg-emerald-500/10 text-emerald-800 hover:bg-emerald-500/20 dark:text-emerald-300",
    badgeClass:
      "border-emerald-500/35 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
    dotClass: "bg-emerald-500",
  },
  overdue: {
    label: "Vencido",
    cellClass:
      "border-destructive/35 bg-destructive/10 text-destructive hover:bg-destructive/20",
    badgeClass: "border-destructive/35 bg-destructive/15 text-destructive",
    dotClass: "bg-destructive",
  },
  paused: {
    label: "Pausado",
    cellClass:
      "border-dashed border-border/70 bg-muted/20 text-muted-foreground hover:bg-muted/40",
    badgeClass: "border-dashed border-border/70 bg-muted/30 text-muted-foreground",
    dotClass: "bg-muted-foreground/40",
  },
}

const WEEKDAY_LABELS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"]

const MONTH_NAMES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
]

function pad2(n: number): string {
  return String(n).padStart(2, "0")
}

function getCurrentArgentinaYearMonth(): { year: number; month: number; todayKey: string } {
  const todayKey = toArgentinaDateKey(new Date())
  const [y, m] = todayKey.split("-").map(Number)
  return { year: y, month: m, todayKey }
}

export interface ServiceCalendarProps {
  services: Service[]
  onEdit?: (service: Service) => void
  onPay?: (cycle: ServiceCycle) => void
  onToggleActive?: (service: Service) => void | Promise<void>
  onDelete?: (service: Service) => void | Promise<void>
  className?: string
}

export function ServiceCalendar({
  services,
  onEdit,
  onPay,
  onToggleActive,
  onDelete,
  className,
}: ServiceCalendarProps) {
  const { getCategory, checkingAccounts } = useData()

  const initial = useMemo(() => getCurrentArgentinaYearMonth(), [])
  const [viewYear, setViewYear] = useState(initial.year)
  const [viewMonth, setViewMonth] = useState(initial.month)
  const [selectedCycle, setSelectedCycle] = useState<ServiceCycle | null>(null)
  const [confirmDeleteService, setConfirmDeleteService] = useState<Service | null>(null)

  const todayKey = initial.todayKey

  const servicesById = useMemo(() => {
    const map = new Map<number, Service>()
    for (const s of services) {
      map.set(s.id, s)
    }
    return map
  }, [services])

  const cycles = useMemo(
    () => getCyclesInMonth(services, viewYear, viewMonth),
    [services, viewYear, viewMonth],
  )

  const cyclesByDay = useMemo(() => {
    const map = new Map<string, ServiceCycle[]>()
    for (const c of cycles) {
      const key = toCalendarDateKey(c.cycleDate)
      const list = map.get(key)
      if (list) {
        list.push(c)
      } else {
        map.set(key, [c])
      }
    }
    return map
  }, [cycles])

  // Refresh selected cycle snapshot when services change
  const activeSelectedCycle = useMemo(() => {
    if (!selectedCycle) return null
    const key = toCalendarDateKey(selectedCycle.cycleDate)
    return (
      cycles.find(
        (c) => c.serviceId === selectedCycle.serviceId && toCalendarDateKey(c.cycleDate) === key,
      ) ?? selectedCycle
    )
  }, [cycles, selectedCycle])

  const activeSelectedService = activeSelectedCycle
    ? servicesById.get(activeSelectedCycle.serviceId) ?? null
    : null

  const calendarCells = useMemo(() => {
    const firstWeekdayUtc = new Date(Date.UTC(viewYear, viewMonth - 1, 1)).getUTCDay()
    const leadingBlanks = (firstWeekdayUtc + 6) % 7 // Monday = 0
    const totalDays = daysInMonth(viewYear, viewMonth)
    const totalSlots = Math.ceil((leadingBlanks + totalDays) / 7) * 7

    const cells: Array<{ key: string; day: number | null; dateKey: string | null }> = []
    for (let i = 0; i < totalSlots; i++) {
      const dayNumber = i - leadingBlanks + 1
      if (dayNumber < 1 || dayNumber > totalDays) {
        cells.push({ key: `blank-${i}`, day: null, dateKey: null })
      } else {
        const dateKey = `${viewYear}-${pad2(viewMonth)}-${pad2(dayNumber)}`
        cells.push({ key: dateKey, day: dayNumber, dateKey })
      }
    }
    return cells
  }, [viewYear, viewMonth])

  const goPrevMonth = () => {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1)
      setViewMonth(12)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  const goNextMonth = () => {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1)
      setViewMonth(1)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  const goToday = () => {
    const now = getCurrentArgentinaYearMonth()
    setViewYear(now.year)
    setViewMonth(now.month)
  }

  const monthLabel = `${MONTH_NAMES[viewMonth - 1]} ${viewYear}`

  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-border/80 bg-card",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-foreground">{monthLabel}</h2>
          <p className="text-xs text-muted-foreground tabular-nums">
            {cycles.length} {cycles.length === 1 ? "vencimiento" : "vencimientos"} en el mes
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <Button type="button" variant="outline" size="sm" onClick={goToday}>
            Hoy
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            onClick={goPrevMonth}
            aria-label="Mes anterior"
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            onClick={goNextMonth}
            aria-label="Mes siguiente"
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[640px]">
          <div className="grid grid-cols-7 border-b border-border/70 bg-muted/40">
            {WEEKDAY_LABELS.map((label) => (
              <div
                key={label}
                className="px-2 py-2 text-center text-[11px] font-medium uppercase tracking-wider text-muted-foreground"
              >
                {label}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-border/60">
            {calendarCells.map((cell) => {
              if (!cell.day || !cell.dateKey) {
                return (
                  <div
                    key={cell.key}
                    className="min-h-24 bg-muted/15 p-1.5"
                    aria-hidden="true"
                  />
                )
              }

              const dayCycles = cyclesByDay.get(cell.dateKey) ?? []
              const isToday = cell.dateKey === todayKey

              return (
                <div
                  key={cell.key}
                  className={cn(
                    "min-h-24 p-1.5 transition-colors",
                    isToday ? "bg-primary/5 ring-1 ring-inset ring-primary/35" : "bg-card",
                  )}
                >
                  <div className="mb-1 flex items-center justify-between">
                    <span
                      className={cn(
                        "inline-flex size-5 items-center justify-center rounded-full text-[11px] font-medium tabular-nums",
                        isToday
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground",
                      )}
                    >
                      {cell.day}
                    </span>
                    {dayCycles.length > 0 ? (
                      <span className="text-[10px] text-muted-foreground tabular-nums">
                        {dayCycles.length}
                      </span>
                    ) : null}
                  </div>

                  <div className="space-y-1 max-h-28 overflow-y-auto pr-0.5">
                    {dayCycles.map((cycle) => {
                      const service = servicesById.get(cycle.serviceId)
                      const meta = SERVICE_STATUS_META[cycle.status]
                      const displayName = service?.name ?? `Servicio #${cycle.serviceId}`
                      return (
                        <button
                          key={`${cycle.serviceId}-${cell.dateKey}`}
                          type="button"
                          onClick={() => setSelectedCycle(cycle)}
                          className={cn(
                            "w-full rounded-md border px-1.5 py-1 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            meta.cellClass,
                          )}
                          title={`${displayName} — ${meta.label} — ${formatCurrency(cycle.expectedAmount, cycle.currency)}`}
                        >
                          <div className="flex items-center gap-1 min-w-0">
                            <span
                              className={cn("size-1.5 shrink-0 rounded-full", meta.dotClass)}
                              aria-hidden="true"
                            />
                            <span className="truncate text-[11px] font-medium leading-tight">
                              {displayName}
                            </span>
                          </div>
                          <div className="mt-0.5 flex items-center justify-between gap-1 text-[10px] opacity-90 tabular-nums">
                            <span className="truncate">{formatCurrency(cycle.expectedAmount, cycle.currency)}</span>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border/60 bg-muted/20 px-4 py-2.5 text-[11px] text-muted-foreground">
        {(
          ["upcoming", "due_soon", "partial", "paid", "overdue", "paused"] as ServiceCycleStatus[]
        ).map((status) => {
          const meta = SERVICE_STATUS_META[status]
          return (
            <span key={status} className="inline-flex items-center gap-1.5">
              <span className={cn("size-2 rounded-full", meta.dotClass)} aria-hidden="true" />
              {meta.label}
            </span>
          )
        })}
      </div>

      <Dialog
        open={Boolean(activeSelectedCycle)}
        onOpenChange={(open) => {
          if (!open) setSelectedCycle(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          {activeSelectedCycle ? (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2 flex-wrap pr-6">
                  <DialogTitle>
                    {activeSelectedService?.name ?? `Servicio #${activeSelectedCycle.serviceId}`}
                  </DialogTitle>
                  <Badge
                    variant="outline"
                    className={cn(
                      "text-[11px]",
                      SERVICE_STATUS_META[activeSelectedCycle.status].badgeClass,
                    )}
                  >
                    {SERVICE_STATUS_META[activeSelectedCycle.status].label}
                  </Badge>
                </div>
                <DialogDescription>
                  Vence el {formatDate(activeSelectedCycle.cycleDate, "long")}
                  {activeSelectedService?.description
                    ? ` · ${activeSelectedService.description}`
                    : ""}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2 rounded-xl border border-border/70 bg-muted/30 p-3">
                  <div>
                    <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      Total
                    </p>
                    <p className="text-sm font-semibold text-foreground tabular-nums">
                      {formatCurrency(activeSelectedCycle.expectedAmount, activeSelectedCycle.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      Pagado
                    </p>
                    <p className="text-sm font-semibold text-foreground tabular-nums">
                      {formatCurrency(activeSelectedCycle.paidAmount, activeSelectedCycle.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      Restante
                    </p>
                    <p className="text-sm font-semibold text-foreground tabular-nums">
                      {formatCurrency(activeSelectedCycle.remainingAmount, activeSelectedCycle.currency)}
                    </p>
                  </div>
                </div>

                {activeSelectedService ? (
                  <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                    <div>
                      <span className="block text-[11px] uppercase tracking-wider">Frecuencia</span>
                      <span className="text-foreground">
                        {SERVICE_FREQUENCY_LABELS[
                          activeSelectedService.isRecurring && activeSelectedService.frequency
                            ? activeSelectedService.frequency
                            : "once"
                        ]}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] uppercase tracking-wider">Categoría</span>
                      <span className="text-foreground">
                        {activeSelectedService.categoryId
                          ? getCategory(activeSelectedService.categoryId)?.name ?? "Sin categoría"
                          : "Sin categoría"}
                      </span>
                    </div>
                    <div className="col-span-2">
                      <span className="block text-[11px] uppercase tracking-wider">Cuenta</span>
                      <span className="text-foreground">
                        {activeSelectedService.checkingAccountId
                          ? checkingAccounts.find(
                              (a) => a.id === activeSelectedService.checkingAccountId,
                            )?.name ?? "Sin cuenta"
                          : "Sin cuenta asociada"}
                      </span>
                    </div>
                  </div>
                ) : null}

                {activeSelectedCycle.payments.length > 0 ? (
                  <div className="space-y-1.5 border-t border-border/60 pt-3">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      Pagos registrados en este ciclo
                    </p>
                    <div className="space-y-1">
                      {activeSelectedCycle.payments.map((payment) => (
                        <div
                          key={payment.id}
                          className="flex items-center justify-between rounded-lg border border-border/60 bg-muted/20 px-2.5 py-1.5 text-xs"
                        >
                          <span className="text-muted-foreground tabular-nums">
                            {formatDate(payment.date, "short")}
                          </span>
                          <span className="font-medium text-foreground tabular-nums">
                            {formatCurrency(payment.amount, payment.currency)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>

              <DialogFooter className="flex-wrap sm:justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {activeSelectedService && onEdit ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const svc = activeSelectedService
                        setSelectedCycle(null)
                        onEdit(svc)
                      }}
                    >
                      <Pencil className="size-3.5" />
                      Editar
                    </Button>
                  ) : null}
                  {activeSelectedService && onToggleActive ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const svc = activeSelectedService
                        setSelectedCycle(null)
                        void onToggleActive(svc)
                      }}
                    >
                      {activeSelectedService.isActive ? (
                        <>
                          <Pause className="size-3.5" />
                          Pausar
                        </>
                      ) : (
                        <>
                          <Play className="size-3.5" />
                          Reanudar
                        </>
                      )}
                    </Button>
                  ) : null}
                  {activeSelectedService && onDelete ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="text-muted-foreground hover:text-destructive"
                      aria-label="Eliminar servicio"
                      onClick={() => {
                        const svc = activeSelectedService
                        setSelectedCycle(null)
                        setConfirmDeleteService(svc)
                      }}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  ) : null}
                </div>

                <div className="flex items-center gap-2">
                  {activeSelectedCycle.remainingAmount > 0 &&
                  activeSelectedService?.isActive &&
                  onPay ? (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        const cycleToPay = activeSelectedCycle
                        setSelectedCycle(null)
                        onPay(cycleToPay)
                      }}
                    >
                      <CheckCircle2 className="size-3.5" />
                      Marcar pagado
                    </Button>
                  ) : (
                    <DialogClose render={<Button type="button" variant="outline" size="sm" />}>
                      Cerrar
                    </DialogClose>
                  )}
                </div>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(confirmDeleteService)}
        onOpenChange={(open) => {
          if (!open) setConfirmDeleteService(null)
        }}
        title="Eliminar servicio"
        description={
          confirmDeleteService
            ? `¿Seguro que querés eliminar "${confirmDeleteService.name}"? Esta acción no se puede deshacer.`
            : undefined
        }
        confirmLabel="Eliminar"
        onConfirm={async () => {
          if (confirmDeleteService && onDelete) {
            await onDelete(confirmDeleteService)
          }
        }}
      />
    </div>
  )
}
