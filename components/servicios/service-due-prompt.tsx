"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { CalendarClock, CheckCircle2 } from "lucide-react"

import { ServicePayDialog } from "@/components/servicios/service-pay-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useAuth } from "@/context/auth-context"
import { useData } from "@/context/data-context"
import { formatCurrency, formatDate } from "@/lib/format"
import { toArgentinaDateKey, toCalendarDateKey } from "@/lib/service-schedule"
import type { ServiceCycle } from "@/lib/types"

const PROMPT_STORAGE_KEY = "mywallet_service_prompt_shown"

function hasPromptBeenShown(): boolean {
  if (typeof window === "undefined") return true
  try {
    return window.sessionStorage.getItem(PROMPT_STORAGE_KEY) === "1"
  } catch {
    return false
  }
}

function markPromptAsShown(): void {
  if (typeof window === "undefined") return
  try {
    window.sessionStorage.setItem(PROMPT_STORAGE_KEY, "1")
  } catch {
    // ignore storage errors
  }
}

export function ServiceDuePrompt() {
  const { isAuthenticated, hydrated } = useAuth()
  const { dueServiceCycles, services, loading } = useData()

  const [open, setOpen] = useState(false)
  const [payingCycle, setPayingCycle] = useState<ServiceCycle | null>(null)
  const sawLoadingRef = useRef(false)

  const todayKey = useMemo(() => toArgentinaDateKey(new Date()), [])

  const servicesById = useMemo(() => {
    const map = new Map(services.map((s) => [s.id, s]))
    return map
  }, [services])

  useEffect(() => {
    if (!hydrated) return

    if (!isAuthenticated) {
      sawLoadingRef.current = false
      setOpen(false)
      setPayingCycle(null)
      return
    }

    if (loading) {
      sawLoadingRef.current = true
      return
    }

    if (hasPromptBeenShown()) return

    const evaluate = () => {
      if (hasPromptBeenShown()) return
      markPromptAsShown()
      if (dueServiceCycles.length > 0) {
        setOpen(true)
      }
    }

    // DataContext sets loading=false before its mount effect triggers loadAllData().
    // Wait until loading has transitioned true->false, or we already received due cycles.
    if (sawLoadingRef.current || dueServiceCycles.length > 0) {
      evaluate()
      return
    }

    const fallbackTimer = window.setTimeout(evaluate, 1200)
    return () => window.clearTimeout(fallbackTimer)
  }, [hydrated, isAuthenticated, loading, dueServiceCycles])

  // Close the prompt automatically if every due cycle was paid during this modal session
  useEffect(() => {
    if (open && !payingCycle && dueServiceCycles.length === 0) {
      setOpen(false)
    }
  }, [open, payingCycle, dueServiceCycles.length])

  const handleOpenPay = (cycle: ServiceCycle) => {
    setOpen(false)
    setPayingCycle(cycle)
  }

  const handlePayDialogChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setPayingCycle(null)
      if (dueServiceCycles.length > 0) {
        setOpen(true)
      }
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300">
                <CalendarClock className="size-4" />
              </div>
              <div>
                <DialogTitle>Servicios próximos a vencer</DialogTitle>
                <DialogDescription>
                  Tenés {dueServiceCycles.length}{" "}
                  {dueServiceCycles.length === 1
                    ? "servicio pendiente"
                    : "servicios pendientes"}{" "}
                  en los próximos 7 días. ¿Ya realizaste el pago?
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="divide-y divide-border/60 rounded-xl border border-border/70 bg-card overflow-hidden">
            {dueServiceCycles.map((cycle) => {
              const service = servicesById.get(cycle.serviceId)
              const cycleKey = toCalendarDateKey(cycle.cycleDate)
              const isToday = cycleKey === todayKey
              const isPartial = cycle.status === "partial" || cycle.paidAmount > 0

              return (
                <div
                  key={`${cycle.serviceId}-${cycleKey}`}
                  className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="truncate text-sm font-medium text-foreground">
                        {service?.name ?? `Servicio #${cycle.serviceId}`}
                      </span>
                      {isPartial ? (
                        <Badge
                          variant="outline"
                          className="border-sky-500/35 bg-sky-500/15 text-[11px] text-sky-800 dark:text-sky-300"
                        >
                          Pago parcial
                        </Badge>
                      ) : isToday ? (
                        <Badge
                          variant="outline"
                          className="border-amber-500/35 bg-amber-500/15 text-[11px] text-amber-800 dark:text-amber-300"
                        >
                          Vence hoy
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="text-[11px]">
                          Próximo a vencer
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      Vence: {formatDate(cycle.cycleDate, "short")}
                      {isPartial
                        ? ` · Pagado ${formatCurrency(cycle.paidAmount, cycle.currency)} de ${formatCurrency(cycle.expectedAmount, cycle.currency)}`
                        : ""}
                    </p>
                    <p className="text-xs font-medium text-foreground tabular-nums">
                      Restante: {formatCurrency(cycle.remainingAmount, cycle.currency)}
                    </p>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleOpenPay(cycle)}
                    className="shrink-0"
                  >
                    <CheckCircle2 className="size-3.5" />
                    Sí, pagué
                  </Button>
                </div>
              )
            })}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Todavía no
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ServicePayDialog
        open={Boolean(payingCycle)}
        onOpenChange={handlePayDialogChange}
        cycle={payingCycle}
      />
    </>
  )
}
