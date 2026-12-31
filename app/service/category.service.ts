import { prisma } from "@/app/service/db"
import { logger } from "@/app/imports/dev"

import type { Prisma } from "@prisma/client"
import type { BulkDeleteResult } from "@/lib/types"

function buildCategoryUsageReason(transactions: number, services: number): string {
  const parts: string[] = []
  if (transactions > 0) {
    parts.push(`${transactions} ${transactions === 1 ? "transacción" : "transacciones"}`)
  }
  if (services > 0) {
    parts.push(`${services} ${services === 1 ? "servicio" : "servicios"}`)
  }
  return `En uso por ${parts.join(" y ")}`
}

export async function getCategories(userId?: number) {
  try {
    return await prisma.category.findMany({
      where: userId ? { userId } : undefined,
      orderBy: { name: "asc" },
    })
  } catch (error) {
    logger.error("getCategories failed:", error)
    throw new Error("Error al obtener las categorías")
  }
}

export async function getCategoryById(id: number, userId: number) {
  try {
    return await prisma.category.findUnique({ where: { id, userId } })
  } catch (error) {
    logger.error("getCategoryById failed:", error)
    throw new Error("Error al obtener la categoría")
  }
}

export async function createCategory(data: { name: string; kind: string; color: string; userId: number }) {
  try {
    return await prisma.category.create({ data })
  } catch (error) {
    logger.error("createCategory failed:", error)
    throw new Error("Error al crear la categoría")
  }
}

export async function updateCategory(id: number, userId: number, data: { name?: string; color?: string }) {
  try {
    return await prisma.category.update({ where: { id, userId }, data })
  } catch (error) {
    logger.error("updateCategory failed:", error)
    throw new Error("Error al actualizar la categoría")
  }
}

export async function deleteCategory(id: number, userId: number) {
  try {
    await prisma.$transaction(async (tx) => {
      const category = await tx.category.findFirst({
        where: { id, userId },
        select: {
          id: true,
          name: true,
          _count: {
            select: {
              transactions: true,
              services: true,
            },
          },
        },
      })

      if (!category) {
        throw new Error("Categoría no encontrada")
      }

      if (category._count.transactions > 0 || category._count.services > 0) {
        throw new Error(
          `No se puede eliminar "${category.name}": ${buildCategoryUsageReason(category._count.transactions, category._count.services)}`,
        )
      }

      await tx.category.delete({ where: { id, userId } })
    })
  } catch (error) {
    logger.error("deleteCategory failed:", error)
    if (
      error instanceof Error &&
      (error.message === "Categoría no encontrada" || error.message.startsWith("No se puede eliminar"))
    ) {
      throw error
    }
    throw new Error("Error al eliminar la categoría")
  }
}

export async function deleteCategories(ids: number[], userId: number): Promise<BulkDeleteResult> {
  const uniqueIds = Array.from(new Set(ids.filter((id) => Number.isInteger(id) && id > 0)))
  if (uniqueIds.length === 0) {
    return { deletedIds: [], skipped: [] }
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const categories = await tx.category.findMany({
        where: { id: { in: uniqueIds }, userId },
        select: {
          id: true,
          name: true,
          _count: {
            select: {
              transactions: true,
              services: true,
            },
          },
        },
      })

      if (categories.length !== uniqueIds.length) {
        throw new Error("Una o más categorías no fueron encontradas")
      }

      const deletedIds: number[] = []
      const skipped: BulkDeleteResult["skipped"] = []

      for (const cat of categories) {
        if (cat._count.transactions > 0 || cat._count.services > 0) {
          skipped.push({
            id: cat.id,
            name: cat.name,
            reason: buildCategoryUsageReason(cat._count.transactions, cat._count.services),
          })
        } else {
          deletedIds.push(cat.id)
        }
      }

      if (deletedIds.length > 0) {
        await tx.category.deleteMany({
          where: { id: { in: deletedIds }, userId },
        })
      }

      return { deletedIds, skipped }
    })
  } catch (error) {
    logger.error("deleteCategories failed:", error)
    if (error instanceof Error && error.message === "Una o más categorías no fueron encontradas") {
      throw error
    }
    throw new Error("Error al eliminar las categorías")
  }
}

export async function getOrCreateSavingsCategory(userId: number, kind: string, tx?: Prisma.TransactionClient) {
  const client = tx ?? prisma
  try {
    const existing = await client.category.findFirst({
      where: { userId, name: "Ahorros", kind },
    })
    if (existing) return existing

    return await client.category.create({
      data: { userId, name: "Ahorros", kind, color: "--chart-5" },
    })
  } catch (error) {
    logger.error("getOrCreateSavingsCategory failed:", error)
    throw new Error("Error al obtener o crear la categoría de ahorros")
  }
}

export async function getOrCreateInvestmentCategory(userId: number, kind: string, tx?: Prisma.TransactionClient) {
  const client = tx ?? prisma
  try {
    const existing = await client.category.findFirst({
      where: { userId, name: "Inversiones", kind },
    })
    if (existing) return existing

    return await client.category.create({
      data: { userId, name: "Inversiones", kind, color: "--chart-3" },
    })
  } catch (error) {
    logger.error("getOrCreateInvestmentCategory failed:", error)
    throw new Error("Error al obtener o crear la categoría de inversiones")
  }
}