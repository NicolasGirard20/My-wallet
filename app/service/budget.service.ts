import type { Prisma } from "@prisma/client"
import { prisma } from "@/app/service/db"
import { logger } from "@/app/imports/dev"

const BUDGET_CATEGORIES_INCLUDE = {
  budgetCategories: { select: { categoryId: true } },
} as const

class BudgetValidationError extends Error {}

async function validateExpenseCategories(
  tx: Prisma.TransactionClient,
  userId: number,
  categoryIds: number[],
) {
  if (categoryIds.length === 0) return

  const validCategories = await tx.category.findMany({
    where: {
      id: { in: categoryIds },
      userId,
      kind: "expense",
    },
    select: { id: true },
  })

  if (validCategories.length !== categoryIds.length) {
    throw new BudgetValidationError(
      "Una o más categorías no existen, no te pertenecen o no son de tipo gasto",
    )
  }
}

export async function getBudgets(userId: number) {
  try {
    return await prisma.budget.findMany({
      where: { userId },
      orderBy: { startDate: "desc" },
      include: BUDGET_CATEGORIES_INCLUDE,
    })
  } catch (error) {
    logger.error("getBudgets failed:", error)
    throw new Error("Error al obtener los presupuestos")
  }
}

export async function createBudget(data: {
  name: string
  startDate: Date
  endDate: Date
  amountLimit: number
  categoryIds?: number[]
  currency?: string
  checkingAccountId?: number | null
  isRecurring?: boolean
  recurringFrequency?: string | null
  userId: number
}) {
  try {
    const isRecurring = data.isRecurring ?? false
    const uniqueCategoryIds = Array.from(new Set(data.categoryIds ?? []))

    return await prisma.$transaction(async (tx) => {
      await validateExpenseCategories(tx, data.userId, uniqueCategoryIds)

      return tx.budget.create({
        data: {
          name: data.name,
          startDate: data.startDate,
          endDate: data.endDate,
          amountLimit: data.amountLimit,
          currency: data.currency ?? "ARS",
          checkingAccountId: data.checkingAccountId ?? null,
          isRecurring,
          recurringFrequency: isRecurring ? (data.recurringFrequency ?? null) : null,
          userId: data.userId,
          ...(uniqueCategoryIds.length > 0
            ? {
                budgetCategories: {
                  create: uniqueCategoryIds.map((categoryId) => ({ categoryId })),
                },
              }
            : {}),
        },
        include: BUDGET_CATEGORIES_INCLUDE,
      })
    })
  } catch (error) {
    logger.error("createBudget failed:", error)
    if (error instanceof BudgetValidationError) {
      throw error
    }
    throw new Error("Error al crear el presupuesto")
  }
}

export async function updateBudget(
  id: number,
  userId: number,
  data: Partial<{
    name: string
    startDate: Date
    endDate: Date
    amountLimit: number
    categoryIds: number[]
    currency: string
    checkingAccountId: number | null
    isRecurring: boolean
    recurringFrequency: string | null
  }>
) {
  try {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.budget.findFirst({ where: { id, userId } })
      if (!existing) {
        throw new Error("Presupuesto no encontrado")
      }

      const { categoryIds, ...budgetData } = data

      if (categoryIds !== undefined) {
        const uniqueCategoryIds = Array.from(new Set(categoryIds))
        await validateExpenseCategories(tx, userId, uniqueCategoryIds)

        await tx.budgetCategory.deleteMany({ where: { budgetId: id } })
        if (uniqueCategoryIds.length > 0) {
          await tx.budgetCategory.createMany({
            data: uniqueCategoryIds.map((categoryId) => ({ budgetId: id, categoryId })),
          })
        }
      }

      return tx.budget.update({
        where: { id },
        data: budgetData,
        include: BUDGET_CATEGORIES_INCLUDE,
      })
    })
  } catch (error) {
    logger.error("updateBudget failed:", error)
    if (error instanceof BudgetValidationError) {
      throw error
    }
    throw new Error("Error al actualizar el presupuesto")
  }
}

export async function deleteBudget(id: number, userId: number) {
  try {
    const existing = await prisma.budget.findFirst({ where: { id, userId } })
    if (!existing) {
      throw new Error("Presupuesto no encontrado")
    }

    await prisma.budget.delete({ where: { id } })
  } catch (error) {
    logger.error("deleteBudget failed:", error)
    throw new Error("Error al eliminar el presupuesto")
  }
}

export async function deleteBudgets(ids: number[], userId: number) {
  const uniqueIds = Array.from(new Set(ids.filter((id) => Number.isInteger(id) && id > 0)))
  if (uniqueIds.length === 0) return

  try {
    await prisma.$transaction(async (tx) => {
      const budgets = await tx.budget.findMany({
        where: { id: { in: uniqueIds }, userId },
        select: { id: true },
      })
      if (budgets.length !== uniqueIds.length) {
        throw new Error("Uno o más presupuestos no fueron encontrados")
      }
      await tx.budget.deleteMany({
        where: { id: { in: uniqueIds }, userId },
      })
    })
  } catch (error) {
    logger.error("deleteBudgets failed:", error)
    if (error instanceof Error && error.message === "Uno o más presupuestos no fueron encontrados") {
      throw error
    }
    throw new Error("Error al eliminar los presupuestos")
  }
}
