"use server"

import { requireSession } from "@/app/lib/session"
import * as service from "@/app/service/budget.service"
import { logger } from "@/app/imports/dev"
import type { Budget, BudgetFrequency, Currency } from "@/lib/types"

function isCurrency(value: unknown): value is Currency {
  return value === "USD" || value === "ARS"
}

function isBudgetFrequency(value: unknown): value is BudgetFrequency {
  return value === "daily" || value === "weekly" || value === "monthly" || value === "yearly"
}

function validateCategoryIds(value: unknown): number[] {
  if (!Array.isArray(value)) {
    throw new Error("Categorías inválidas")
  }
  const uniqueIds = new Set<number>()
  for (const id of value) {
    if (typeof id !== "number" || !Number.isInteger(id) || id <= 0) {
      throw new Error("ID de categoría inválido")
    }
    uniqueIds.add(id)
  }
  return Array.from(uniqueIds)
}

function mapBudget(b: {
  id: number
  name: string
  startDate: Date
  endDate: Date
  amountLimit: number
  budgetCategories?: Array<{ categoryId: number }>
  currency?: string
  checkingAccountId?: number | null
  isRecurring?: boolean
  recurringFrequency?: string | null
}): Budget {
  return {
    id: b.id,
    name: b.name,
    startDate: b.startDate.toISOString(),
    endDate: b.endDate.toISOString(),
    amountLimit: b.amountLimit,
    categoryIds: b.budgetCategories ? b.budgetCategories.map((bc) => bc.categoryId) : [],
    currency: (b.currency as Currency) ?? "ARS",
    checkingAccountId: b.checkingAccountId ?? null,
    isRecurring: b.isRecurring ?? false,
    recurringFrequency: isBudgetFrequency(b.recurringFrequency) ? b.recurringFrequency : null,
  }
}

export async function getBudgetsAction(): Promise<Budget[]> {
  try {
    const session = await requireSession()
    const budgets = await service.getBudgets(session.userId)
    return budgets.map(mapBudget)
  } catch (error) {
    logger.error("getBudgetsAction failed:", error)
    throw new Error("Error al obtener los presupuestos")
  }
}

export async function createBudgetAction(data: Omit<Budget, "id">): Promise<Budget> {
  try {
    const session = await requireSession()

    if (!data.name?.trim()) throw new Error("El nombre es obligatorio")
    if (!Number.isFinite(data.amountLimit) || data.amountLimit <= 0) {
      throw new Error("El monto límite debe ser mayor a 0")
    }
    if (!data.startDate) throw new Error("La fecha de inicio es requerida")
    if (!data.endDate) throw new Error("La fecha de fin es requerida")

    const startDate = new Date(data.startDate)
    const endDate = new Date(data.endDate)

    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      throw new Error("Fechas inválidas")
    }
    if (startDate > endDate) {
      throw new Error("La fecha de inicio no puede ser posterior a la fecha de fin")
    }

    let currency: Currency = "ARS"
    if (data.currency) {
      if (!isCurrency(data.currency)) throw new Error("Moneda inválida")
      currency = data.currency
    }

    let checkingAccountId: number | null = null
    if (data.checkingAccountId !== undefined && data.checkingAccountId !== null) {
      if (typeof data.checkingAccountId !== "number") throw new Error("ID de cuenta inválido")
      checkingAccountId = data.checkingAccountId
    }

    const isRecurring = Boolean(data.isRecurring)
    let recurringFrequency: BudgetFrequency | null = null
    if (isRecurring) {
      if (!isBudgetFrequency(data.recurringFrequency)) {
        throw new Error("Frecuencia de repetición inválida")
      }
      recurringFrequency = data.recurringFrequency
    }

    const categoryIds =
      data.categoryIds === undefined ? [] : validateCategoryIds(data.categoryIds)

    const created = await service.createBudget({
      name: data.name.trim(),
      startDate,
      endDate,
      amountLimit: data.amountLimit,
      categoryIds,
      currency,
      checkingAccountId,
      isRecurring,
      recurringFrequency,
      userId: session.userId,
    })

    return mapBudget(created)
  } catch (error) {
    logger.error("createBudgetAction failed:", error)
    if (error instanceof Error) {
      throw error
    }
    throw new Error("Error al crear el presupuesto")
  }
}

export async function updateBudgetAction(
  id: number,
  data: Partial<Omit<Budget, "id">>
): Promise<Budget> {
  try {
    const session = await requireSession()

    if (!id || typeof id !== "number") throw new Error("ID inválido")

    const payload: Partial<{
      name: string
      startDate: Date
      endDate: Date
      amountLimit: number
      categoryIds: number[]
      currency: string
      checkingAccountId: number | null
      isRecurring: boolean
      recurringFrequency: string | null
    }> = {}

    if (data.name !== undefined) {
      if (!data.name.trim()) throw new Error("El nombre no puede estar vacío")
      payload.name = data.name.trim()
    }

    if (data.amountLimit !== undefined) {
      if (!Number.isFinite(data.amountLimit) || data.amountLimit <= 0) {
        throw new Error("El monto límite debe ser mayor a 0")
      }
      payload.amountLimit = data.amountLimit
    }

    if (data.categoryIds !== undefined) {
      payload.categoryIds = validateCategoryIds(data.categoryIds)
    }

    if (data.currency !== undefined) {
      if (!isCurrency(data.currency)) throw new Error("Moneda inválida")
      payload.currency = data.currency
    }

    if (data.checkingAccountId !== undefined) {
      if (data.checkingAccountId !== null && typeof data.checkingAccountId !== "number") {
        throw new Error("ID de cuenta inválido")
      }
      payload.checkingAccountId = data.checkingAccountId
    }

    if (data.startDate !== undefined) {
      const s = new Date(data.startDate)
      if (Number.isNaN(s.getTime())) throw new Error("Fecha de inicio inválida")
      payload.startDate = s
    }

    if (data.endDate !== undefined) {
      const e = new Date(data.endDate)
      if (Number.isNaN(e.getTime())) throw new Error("Fecha de fin inválida")
      payload.endDate = e
    }

    if (payload.startDate !== undefined || payload.endDate !== undefined) {
      let effectiveStart = payload.startDate
      let effectiveEnd = payload.endDate
      if (effectiveStart === undefined || effectiveEnd === undefined) {
        const existing = (await service.getBudgets(session.userId)).find((b) => b.id === id)
        if (!existing) {
          throw new Error("Presupuesto no encontrado")
        }
        effectiveStart = effectiveStart ?? existing.startDate
        effectiveEnd = effectiveEnd ?? existing.endDate
      }
      if (effectiveStart > effectiveEnd) {
        throw new Error("La fecha de inicio no puede ser posterior a la fecha de fin")
      }
    }

    if (data.isRecurring !== undefined) {
      const isRecurring = Boolean(data.isRecurring)
      payload.isRecurring = isRecurring
      if (isRecurring) {
        if (!isBudgetFrequency(data.recurringFrequency)) {
          throw new Error("Frecuencia de repetición inválida")
        }
        payload.recurringFrequency = data.recurringFrequency
      } else {
        payload.recurringFrequency = null
      }
    } else if (data.recurringFrequency !== undefined) {
      if (data.recurringFrequency !== null && !isBudgetFrequency(data.recurringFrequency)) {
        throw new Error("Frecuencia de repetición inválida")
      }
      payload.recurringFrequency = data.recurringFrequency
    }

    const updated = await service.updateBudget(id, session.userId, payload)
    return mapBudget(updated)
  } catch (error) {
    logger.error("updateBudgetAction failed:", error)
    if (error instanceof Error) {
      throw error
    }
    throw new Error("Error al actualizar el presupuesto")
  }
}

export async function deleteBudgetAction(id: number): Promise<{ success: boolean }> {
  try {
    const session = await requireSession()
    if (!id || typeof id !== "number") throw new Error("ID inválido")

    await service.deleteBudget(id, session.userId)
    return { success: true }
  } catch (error) {
    logger.error("deleteBudgetAction failed:", error)
    if (error instanceof Error) {
      throw error
    }
    throw new Error("Error al eliminar el presupuesto")
  }
}

export async function deleteBudgetsAction(ids: number[]): Promise<{ success: boolean }> {
  try {
    const session = await requireSession()
    if (!Array.isArray(ids)) throw new Error("IDs inválidos")

    await service.deleteBudgets(ids, session.userId)
    return { success: true }
  } catch (error) {
    logger.error("deleteBudgetsAction failed:", error)
    if (error instanceof Error) {
      throw error
    }
    throw new Error("Error al eliminar los presupuestos")
  }
}
