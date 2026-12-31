"use client"

import { useMemo, useState } from "react"
import {
  CalendarDays,
  CheckCircle2,
  List,
  Pause,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react"
import { toast } from "sonner"

import { PageHeader } from "@/components/layout/page-header"
import {
  SERVICE_FREQUENCY_LABELS,
  SERVICE_STATUS_META,
  ServiceCalendar,
} from "@/components/servicios/service-calendar"
import { ServiceFormDialog } from "@/components/servicios/service-form-dialog"
import { ServicePayDialog } from "@/components/servicios/service-pay-dialog"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useCurrency } from "@/context/currency-context"
import { useData } from "@/context/data-context"
import { formatCurrency, formatDate } from "@/lib/format"
import {
  addDaysToKey,
  buildServiceCycles,
  getCyclesInMonth,
  toArgentinaDateKey,
  toCalendarDateKey,
} from "@/lib/service-schedule"
import type { Service, ServiceCycle } from "@/lib/types"
import { cn } from "@/lib/utils"

type StatusFilter = "all" | "active" | "paused"

export default function ServiciosPage() {
  const {
    services,
    dueServiceCycles,
    loading,
    getCategory,
    checkingAccounts,
    toggleServiceActive,
    deleteService,
  } = useData()
  const { convert, format } = useCurrency()

  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all")
  const [formOpen, setFormOpen] = useState(false)
  const [editingService, setEditingService] = useState<Service | null>(null)
  const [payingCycle, setPayingCycle] = useState<ServiceCycle | null>(null)
  const [deletingService, setDeletingService] = useState<Service | null>(null)

  const todayInfo = useMemo(() => {
    const todayKey = toArgentinaDateKey(new Date())
    const [year, month] = todayKey.split("-").map(Number)
    return { todayKey, year, month }
  }, [])

  const monthCycles = useMemo(
    () => getCyclesInMonth(services, todayInfo.year, todayInfo.month),
    [services, todayInfo.year, todayInfo.month],
  )

  const activeCycleByServiceId = useMemo(() => {
    const map = new Map<number, ServiceCycle>()
    const futureEndKey = addDaysToKey(todayInfo.todayKey, 370)
    const pastStartKey = addDaysToKey(todayInfo.todayKey, -90)

    for (const service of services) {
      if (!service.isActive) continue
      const dueHit = dueServiceCycles.find(
        (c) => c.serviceId === service.id && c.remainingAmount > 0,
      )
      if (dueHit) {
        map.set(service.id, dueHit)
        continue
      }

      const monthHits = monthCycles
        .filter((c) => c.serviceId === service.id)
        .sort((a, b) => a.cycleDate.localeCompare(b.cycleDate))
      const unpaidMonth = monthHits.find((c) => c.remainingAmount > 0)
      if (unpaidMonth) {
        map.set(service.id, unpaidMonth)
        continue
      }
      if (monthHits.length > 0) {
        map.set(service.id, monthHits[monthHits.length - 1])
        continue
      }

      const rangeStart =
        toCalendarDateKey(service.dueDate) < pastStartKey
          ? pastStartKey
          : toCalendarDateKey(service.dueDate)
      const candidates = buildServiceCycles(service, rangeStart, futureEndKey)
      const nextUnpaid = candidates.find((c) => c.remainingAmount > 0)
      if (nextUnpaid) {
        map.set(service.id, nextUnpaid)
      } else if (candidates.length > 0) {
        map.set(service.id, candidates[candidates.length - 1])
      }
    }
    return map
  }, [services, dueServiceCycles, monthCycles, todayInfo.todayKey])

  const kpis = useMemo(() => {
    const activeCount = services.filter((s) => s.isActive).length
    const pausedCount = services.length - activeCount
    const dueSoonCount = dueServiceCycles.length

    let pendingMonth = 0
    let paidMonth = 0
    for (const c of monthCycles) {
      if (c.status !== "paused" && c.remainingAmount > 0) {
        pendingMonth += convert(c.remainingAmount, c.currency)
      }
      if (c.paidAmount > 0) {
        paidMonth += convert(c.paidAmount, c.currency)
      }
    }

    return { activeCount, pausedCount, dueSoonCount, pendingMonth, paidMonth }
  }, [services, dueServiceCycles, monthCycles, convert])

  const filteredServices = useMemo(() => {
    const query = search.trim().toLowerCase()
    return services
      .filter((s) => {
        if (statusFilter === "active" && !s.isActive) return false
        if (statusFilter === "paused" && s.isActive) return false
        if (!query) return true
        return (
          s.name.toLowerCase().includes(query) ||
          (s.description?.toLowerCase().includes(query) ?? false)
        )
      })
      .sort((a, b) => {
        if (a.isActive !== b.isActive) return a.isActive ? -1 : 1
        return a.name.localeCompare(b.name, "es-AR")
      })
  }, [services, search, statusFilter])

  const hasFilters = Boolean(search.trim()) || statusFilter !== "all"

  const openCreate = () => {
    setEditingService(null)
    setFormOpen(true)
  }

  const openEdit = (service: Service) => {
    setEditingService(service)
    setFormOpen(true)
  }

  const handleToggleActive = async (service: Service) => {
    try {
      await toggleServiceActive(service.id, !service.isActive)
      toast.success(service.isActive ? "Servicio pausado" : "Servicio reanudado")
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo actualizar el estado del servicio.",
      )
    }
  }

  const handleDelete = async (service: Service) => {
    try {
      await deleteService(service.id)
      toast.success("Servicio eliminado")
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo eliminar el servicio.",
      )
    }
  }

  const listCard = (
    <div className="overflow-hidden rounded-xl border border-border/80 bg-card">
      <div className="space-y-3 border-b border-border/70 px-4 py-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            placeholder="Buscar servicio..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="bg-muted/30 pl-9 pr-8"
          />
          {search ? (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Limpiar búsqueda"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5">
          {(
            [
              { id: "all", label: "Todos" },
              { id: "active", label: "Activos" },
              { id: "paused", label: "Pausados" },
            ] as const
          ).map((item) => (
            <Button
              key={item.id}
              type="button"
              size="xs"
              variant={statusFilter === item.id ? "secondary" : "ghost"}
              onClick={() => setStatusFilter(item.id)}
            >
              {item.label}
            </Button>
          ))}
        </div>
      </div>

      {loading && services.length === 0 ? (
        <div className="p-8 text-center text-sm text-muted-foreground">
          Cargando servicios...
        </div>
      ) : filteredServices.length === 0 ? (
        <div className="p-8">
          <Empty className="border-0 p-0">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <CalendarDays />
              </EmptyMedia>
              <EmptyTitle>
                {hasFilters
                  ? "No hay servicios que coincidan con tu búsqueda"
                  : "Todavía no registraste servicios"}
              </EmptyTitle>
              <EmptyDescription>
                {hasFilters
                  ? "Probá ajustando el texto o el filtro de estado."
                  : "Agregá tus servicios fijos o eventuales para seguir sus vencimientos y pagos."}
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              {hasFilters ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSearch("")
                    setStatusFilter("all")
                  }}
                >
                  Limpiar filtros
                </Button>
              ) : (
                <Button type="button" size="sm" onClick={openCreate}>
                  <Plus className="size-4" />
                  Nuevo servicio
                </Button>
              )}
            </EmptyContent>
          </Empty>
        </div>
      ) : (
        <div className="divide-y divide-border/60">
          {filteredServices.map((service) => {
            const activeCycle = activeCycleByServiceId.get(service.id) ?? null
            const status = !service.isActive
              ? "paused"
              : activeCycle?.status ?? "upcoming"
            const statusMeta = SERVICE_STATUS_META[status]
            const category = service.categoryId
              ? getCategory(service.categoryId)
              : undefined
            const account = service.checkingAccountId
              ? checkingAccounts.find((a) => a.id === service.checkingAccountId)
              : undefined
            const frequencyLabel =
              SERVICE_FREQUENCY_LABELS[
                service.isRecurring && service.frequency ? service.frequency : "once"
              ]
            const canPay =
              service.isActive && Boolean(activeCycle && activeCycle.remainingAmount > 0)

            return (
              <div
                key={service.id}
                className="space-y-2.5 px-4 py-3 transition-colors hover:bg-muted/40"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={cn("size-2 shrink-0 rounded-full", statusMeta.dotClass)}
                        aria-hidden="true"
                      />
                      <span className="truncate text-sm font-medium text-foreground">
                        {service.name}
                      </span>
                      <Badge
                        variant="outline"
                        className={cn("text-[10px]", statusMeta.badgeClass)}
                      >
                        {statusMeta.label}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {frequencyLabel}
                      {category ? ` · ${category.name}` : ""}
                      {account ? ` · ${account.name}` : ""}
                    </p>
                  </div>

                  <div className="shrink-0 text-right">
                    <p className="text-sm font-semibold text-foreground tabular-nums">
                      {formatCurrency(service.amount, service.currency)}
                    </p>
                    {activeCycle ? (
                      <p className="text-[11px] text-muted-foreground tabular-nums">
                        Vence {formatDate(activeCycle.cycleDate, "short")}
                      </p>
                    ) : (
                      <p className="text-[11px] text-muted-foreground tabular-nums">
                        Base {formatDate(service.dueDate, "short")}
                      </p>
                    )}
                  </div>
                </div>

                {activeCycle && activeCycle.status === "partial" ? (
                  <p className="text-xs text-sky-700 dark:text-sky-300 tabular-nums">
                    Pago parcial: pagado{" "}
                    {formatCurrency(activeCycle.paidAmount, activeCycle.currency)} · resta{" "}
                    {formatCurrency(activeCycle.remainingAmount, activeCycle.currency)}
                  </p>
                ) : null}

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <div>
                    {canPay && activeCycle ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="xs"
                        onClick={() => setPayingCycle(activeCycle)}
                      >
                        <CheckCircle2 className="size-3.5" />
                        Marcar pagado
                      </Button>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => void handleToggleActive(service)}
                      aria-label={
                        service.isActive
                          ? `Pausar ${service.name}`
                          : `Reanudar ${service.name}`
                      }
                      title={service.isActive ? "Pausar servicio" : "Reanudar servicio"}
                    >
                      {service.isActive ? (
                        <Pause className="size-3.5" />
                      ) : (
                        <Play className="size-3.5" />
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => openEdit(service)}
                      aria-label={`Editar ${service.name}`}
                      title="Editar servicio"
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="text-muted-foreground hover:text-destructive"
                      onClick={() => setDeletingService(service)}
                      aria-label={`Eliminar ${service.name}`}
                      title="Eliminar servicio"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <div className="flex items-center justify-between border-t border-border/60 bg-muted/20 px-4 py-2.5 text-xs text-muted-foreground tabular-nums">
        <span>
          Mostrando {filteredServices.length} de {services.length}{" "}
          {services.length === 1 ? "servicio" : "servicios"}
        </span>
        <span>{kpis.activeCount} activos</span>
      </div>
    </div>
  )

  const calendarCard = (
    <ServiceCalendar
      services={services}
      onEdit={openEdit}
      onPay={(cycle) => setPayingCycle(cycle)}
      onToggleActive={handleToggleActive}
      onDelete={handleDelete}
    />
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title="Servicios"
        description="Controlá tus vencimientos recurrentes, pagos parciales y recordatorios mensuales."
        actions={
          <Button type="button" onClick={openCreate}>
            <Plus className="size-4" />
            Nuevo servicio
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-border/70 bg-card px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Servicios activos
          </p>
          <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
            {kpis.activeCount}
          </p>
          <p className="text-xs text-muted-foreground tabular-nums">
            {kpis.pausedCount} {kpis.pausedCount === 1 ? "pausado" : "pausados"}
          </p>
        </div>

        <div className="rounded-xl border border-border/70 bg-card px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Próximos 7 días
          </p>
          <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
            {kpis.dueSoonCount}
          </p>
          <p className="text-xs text-muted-foreground">
            {kpis.dueSoonCount === 1 ? "ciclo pendiente" : "ciclos pendientes"}
          </p>
        </div>

        <div className="rounded-xl border border-border/70 bg-card px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Pendiente del mes
          </p>
          <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
            {format(kpis.pendingMonth)}
          </p>
          <p className="text-xs text-muted-foreground">Servicios activos</p>
        </div>

        <div className="rounded-xl border border-border/70 bg-card px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Pagado del mes
          </p>
          <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
            {format(kpis.paidMonth)}
          </p>
          <p className="text-xs text-muted-foreground">Total registrado</p>
        </div>
      </div>

      {/* Desktop split layout */}
      <div className="hidden lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
        <div className="lg:col-span-5">{listCard}</div>
        <div className="lg:col-span-7">{calendarCard}</div>
      </div>

      {/* Mobile tabbed layout */}
      <div className="lg:hidden">
        <Tabs defaultValue="lista" className="w-full">
          <TabsList className="w-full">
            <TabsTrigger value="lista" className="flex-1">
              <List className="size-4" />
              Lista
            </TabsTrigger>
            <TabsTrigger value="calendario" className="flex-1">
              <CalendarDays className="size-4" />
              Calendario
            </TabsTrigger>
          </TabsList>
          <TabsContent value="lista" className="mt-3">
            {listCard}
          </TabsContent>
          <TabsContent value="calendario" className="mt-3">
            {calendarCard}
          </TabsContent>
        </Tabs>
      </div>

      <ServiceFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        service={editingService}
      />

      <ServicePayDialog
        open={Boolean(payingCycle)}
        onOpenChange={(open) => {
          if (!open) setPayingCycle(null)
        }}
        cycle={payingCycle}
      />

      <ConfirmDialog
        open={Boolean(deletingService)}
        onOpenChange={(open) => {
          if (!open) setDeletingService(null)
        }}
        title="Eliminar servicio"
        description={
          deletingService
            ? `¿Seguro que querés eliminar "${deletingService.name}"? Esta acción no se puede deshacer.`
            : undefined
        }
        confirmLabel="Eliminar"
        onConfirm={async () => {
          if (deletingService) {
            await handleDelete(deletingService)
          }
        }}
      />
    </div>
  )
}
