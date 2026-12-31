"use client"

import { AlertTriangle, CreditCard, Pencil, Repeat, Trash2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress, ProgressTrack, ProgressIndicator } from "@/components/ui/progress"
import { AmountDisplay } from "@/components/shared/amount-display"
import { useCurrency } from "@/context/currency-context"
import { useData } from "@/context/data-context"
import { calculateBudgetConsumption, getEffectiveBudgetPeriod } from "@/lib/selectors"
import { formatDate } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Budget, BudgetFrequency } from "@/lib/types"

const RECURRING_LABELS: Record<BudgetFrequency, string> = {
  daily: "Se repite cada día",
  weekly: "Se repite cada semana",
  monthly: "Se repite cada mes",
  yearly: "Se repite cada año",
}

interface BudgetCardProps {
  budget: Budget
  onEdit: (budget: Budget) => void
  onDelete: (id: number) => void
  selectable?: boolean
  selected?: boolean
  onToggleSelect?: (id: number) => void
}

export function BudgetCard({
  budget,
  onEdit,
  onDelete,
  selectable = false,
  selected = false,
  onToggleSelect,
}: BudgetCardProps) {
  const { allTransactions, categories, checkingAccounts } = useData()
  const { convert } = useCurrency()

  const consumption = calculateBudgetConsumption(budget, allTransactions, convert, categories)
  const selectedCategories = budget.categoryIds
    .map((id) => categories.find((c) => c.id === id))
    .filter((c): c is NonNullable<typeof c> => Boolean(c))
  const linkedAccount = budget.checkingAccountId
    ? checkingAccounts.find((a) => a.id === budget.checkingAccountId)
    : null

  const effectivePeriod = getEffectiveBudgetPeriod(budget)
  const formattedStart = formatDate(effectivePeriod.start.toISOString(), "short")
  const formattedEnd = formatDate(effectivePeriod.end.toISOString(), "short")
  const isOverbudget = consumption.percentage >= 100

  return (
    <Card
      onClick={selectable ? () => onToggleSelect?.(budget.id) : undefined}
      className={cn(
        "flex flex-col justify-between overflow-hidden shadow-xs transition-all duration-200",
        selectable && "cursor-pointer hover:border-primary/50 hover:shadow-md active:scale-[0.99]",
        selectable && selected && "border-primary/60 ring-1 ring-primary/30",
      )}
    >
      <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-3">
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            {selectable && (
              <input
                type="checkbox"
                checked={selected}
                onClick={(e) => e.stopPropagation()}
                onChange={() => onToggleSelect?.(budget.id)}
                className="size-4 shrink-0 cursor-pointer rounded border-border accent-primary"
                aria-label={`Seleccionar ${budget.name}`}
              />
            )}
            <CardTitle className="text-base font-semibold">{budget.name}</CardTitle>
            {selectedCategories.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                {selectedCategories.map((category) => (
                  <Badge key={category.id} variant="outline" className="text-xs">
                    {category.name}
                  </Badge>
                ))}
              </div>
            ) : (
              <Badge variant="secondary" className="text-xs">
                Todas las categorías
              </Badge>
            )}
            {linkedAccount ? (
              <Badge variant="outline" className="text-xs flex items-center gap-1">
                <CreditCard className="size-3" />
                {linkedAccount.name} ({linkedAccount.currency})
              </Badge>
            ) : (
              <Badge variant="secondary" className="text-xs">
                Todas las cuentas
              </Badge>
            )}
            {budget.isRecurring && budget.recurringFrequency && (
              <Badge variant="outline" className="text-xs flex items-center gap-1">
                <Repeat className="size-3" />
                {RECURRING_LABELS[budget.recurringFrequency]}
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            {formattedStart} — {formattedEnd}
          </p>
        </div>

        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => onEdit(budget)}
            title="Editar presupuesto"
            aria-label={`Editar ${budget.name}`}
            className="text-muted-foreground hover:text-foreground"
          >
            <Pencil className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => onDelete(budget.id)}
            title="Eliminar presupuesto"
            aria-label={`Eliminar ${budget.name}`}
            className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Barra de progreso */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Consumo</span>
            <span
              className={cn(
                "font-semibold tabular-nums",
                consumption.status === "danger"
                  ? "text-destructive"
                  : consumption.status === "warning"
                    ? "text-amber-500 dark:text-amber-400"
                    : "text-foreground"
              )}
            >
              {Math.round(consumption.percentage)}%
            </span>
          </div>

          <Progress value={Math.min(consumption.percentage, 100)} className="w-full">
            <ProgressTrack className="h-2.5 w-full rounded-full bg-muted">
              <ProgressIndicator
                className={cn(
                  "h-full rounded-full transition-all duration-300",
                  consumption.status === "danger"
                    ? "bg-destructive"
                    : consumption.status === "warning"
                      ? "bg-amber-500"
                      : "bg-primary"
                )}
              />
            </ProgressTrack>
          </Progress>
        </div>

        {/* Montos */}
        <div className="flex items-center justify-between text-sm">
          <div>
            <span className="text-xs text-muted-foreground block">Gastado</span>
            <AmountDisplay
              value={consumption.spent}
              className={cn(
                "font-semibold",
                consumption.status === "danger" && "text-destructive"
              )}
            />
          </div>
          <div className="text-right">
            <span className="text-xs text-muted-foreground block">Límite</span>
            <AmountDisplay value={budget.amountLimit} from={budget.currency} className="font-semibold" />
          </div>
        </div>

        {/* Advertencia si sobregira */}
        {isOverbudget && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-md bg-destructive/10 p-2 text-xs text-destructive font-medium"
          >
            <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
            <span>Presupuesto superado por exceso de gastos</span>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
