"use client"

import { useCurrency } from "@/context/currency-context"
import type { Currency } from "@/lib/types"
import { cn } from "@/lib/utils"

interface AmountDisplayProps {
  value: number
  kind?: "income" | "expense" | "neutral"
  showSign?: boolean
  compact?: boolean
  className?: string
  from?: Currency
}

export function resolveSignedAmount(
  amount: number,
  kind: "income" | "expense" | "neutral" = "neutral",
  showSign = false,
): number {
  if (!showSign) return amount
  if (kind === "expense") return -Math.abs(amount)
  if (kind === "income") return Math.abs(amount)
  return amount
}

export function AmountDisplay({
  value,
  kind = "neutral",
  showSign = false,
  compact = false,
  className,
  from,
}: AmountDisplayProps) {
  const { format, convert } = useCurrency()

  const amount = from ? convert(value, from) : value
  const displayAmount = resolveSignedAmount(amount, kind, showSign)

  return (
    <span
      className={cn(
        "font-mono tabular-nums",
        kind === "income" && "text-primary",
        kind === "expense" && "text-destructive",
        className,
      )}
    >
      {format(displayAmount, { compact, showSign })}
    </span>
  )
}
