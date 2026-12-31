import { prisma } from "@/app/service/db"
import { logger } from "@/app/imports/dev"

export async function getSavingGoals(userId: number, currency?: string) {
  try {
    return await prisma.savingGoal.findMany({
      where: { userId, ...(currency ? { currency } : {}) },
      orderBy: { createdAt: "desc" },
    })
  } catch (error) {
    logger.error("getSavingGoals failed:", error)
    throw new Error("Error al obtener las metas de ahorro")
  }
}

export async function getSavingGoalById(id: number, userId: number) {
  try {
    return await prisma.savingGoal.findUnique({ where: { id, userId } })
  } catch (error) {
    logger.error("getSavingGoalById failed:", error)
    throw new Error("Error al obtener la meta de ahorro")
  }
}

export async function createSavingGoal(data: {
  name: string
  target: number
  saved: number
  color: string
  currency: string
  deadline?: Date
  checkingAccountId?: number | null
  userId: number
}) {
  try {
    return await prisma.savingGoal.create({ data })
  } catch (error) {
    logger.error("createSavingGoal failed:", error)
    throw new Error("Error al crear la meta de ahorro")
  }
}

export async function updateSavingGoal(
  id: number,
  userId: number,
  data: Partial<{
    name: string
    target: number
    saved: number
    color: string
    currency: string
    deadline: Date | null
    checkingAccountId: number | null
  }>,
  _explicitCheckingAccountId?: number | null,
) {
  try {
    const previous = await prisma.savingGoal.findUnique({ where: { id, userId } })
    if (!previous) throw new Error("Meta de ahorro no encontrada")

    return await prisma.savingGoal.update({ where: { id, userId }, data })
  } catch (error) {
    logger.error("updateSavingGoal failed:", error)
    if (error instanceof Error) {
      logger.error("updateSavingGoal cause:", error.message, error.stack)
    }
    throw new Error("Error al actualizar la meta de ahorro")
  }
}

export async function deleteSavingGoal(id: number, userId: number) {
  try {
    await prisma.savingGoal.delete({ where: { id, userId } })
  } catch (error) {
    logger.error("deleteSavingGoal failed:", error)
    throw new Error("Error al eliminar la meta de ahorro")
  }
}

export async function deleteSavingGoals(ids: number[], userId: number) {
  const uniqueIds = Array.from(new Set(ids.filter((id) => Number.isInteger(id) && id > 0)))
  if (uniqueIds.length === 0) return

  try {
    await prisma.$transaction(async (tx) => {
      const goals = await tx.savingGoal.findMany({
        where: { id: { in: uniqueIds }, userId },
        select: { id: true },
      })
      if (goals.length !== uniqueIds.length) {
        throw new Error("Una o más metas de ahorro no fueron encontradas")
      }
      await tx.savingGoal.deleteMany({
        where: { id: { in: uniqueIds }, userId },
      })
    })
  } catch (error) {
    logger.error("deleteSavingGoals failed:", error)
    if (error instanceof Error && error.message === "Una o más metas de ahorro no fueron encontradas") {
      throw error
    }
    throw new Error("Error al eliminar las metas de ahorro")
  }
}