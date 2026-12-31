import { beforeEach, describe, expect, it, vi } from "vitest"

const { mockPrisma, mockBcrypt } = vi.hoisted(() => {
  const prismaObj = {
    user: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    category: {
      findMany: vi.fn(),
    },
    budgetCategory: {
      deleteMany: vi.fn(),
      createMany: vi.fn(),
    },
    budget: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    $transaction: vi.fn(),
  }
  prismaObj.$transaction.mockImplementation(async (cb: (tx: typeof prismaObj) => unknown) => cb(prismaObj))
  return {
    mockPrisma: prismaObj,
    mockBcrypt: {
      hash: vi.fn(),
      compare: vi.fn(),
    },
  }
})

vi.mock("@/app/service/db", () => ({ prisma: mockPrisma }))
vi.mock("bcryptjs", () => ({ default: mockBcrypt }))
vi.mock("@/app/imports/dev", () => ({
  DEV: false,
  logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

import { changeUserPassword, validateUserLogin } from "@/app/service/auth.service"
import { createBudget, deleteBudget, getBudgets, updateBudget } from "@/app/service/budget.service"

describe("Services — auth.service y budget.service", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe("auth.service", () => {
    it("validateUserLogin devuelve null si el usuario no existe o la contraseña no coincide", async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null)
      expect(await validateUserLogin("ghost", "1234")).toBeNull()

      mockPrisma.user.findUnique.mockResolvedValue({
        id: 1,
        username: "nico",
        passwordHash: "hash",
        name: "Nico",
        email: "n@e.com",
        role: "user",
      })
      mockBcrypt.compare.mockResolvedValue(false)
      expect(await validateUserLogin("nico", "bad")).toBeNull()
    })

    it("validateUserLogin omite passwordHash al autenticar correctamente", async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 1,
        username: "nico",
        passwordHash: "secret-hash",
        name: "Nico",
        email: "n@e.com",
        role: "user",
      })
      mockBcrypt.compare.mockResolvedValue(true)

      const user = await validateUserLogin("nico", "good")
      expect(user).toEqual({
        id: 1,
        username: "nico",
        name: "Nico",
        email: "n@e.com",
        role: "user",
      })
      expect(user).not.toHaveProperty("passwordHash")
    })

    it("changeUserPassword valida contraseña actual y guarda nuevo hash", async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 1,
        username: "nico",
        passwordHash: "old-hash",
      })
      mockBcrypt.compare.mockResolvedValue(false)
      await expect(changeUserPassword("nico", "wrong", "new123")).rejects.toThrow("Contraseña actual incorrecta")

      mockBcrypt.compare.mockResolvedValue(true)
      mockBcrypt.hash.mockResolvedValue("new-hash")
      mockPrisma.user.update.mockResolvedValue({})

      await changeUserPassword("nico", "correct", "new123")
      expect(mockPrisma.user.update).toHaveBeenCalledWith({
        where: { username: "nico" },
        data: { passwordHash: "new-hash" },
      })
    })
  })

  describe("budget.service", () => {
    it("getBudgets incluye budgetCategories con categoryId", async () => {
      mockPrisma.budget.findMany.mockResolvedValue([])
      await getBudgets(5)

      expect(mockPrisma.budget.findMany).toHaveBeenCalledWith({
        where: { userId: 5 },
        orderBy: { startDate: "desc" },
        include: { budgetCategories: { select: { categoryId: true } } },
      })
    })

    it("createBudget limpia recurringFrequency, deduplica categoryIds y persiste BudgetCategory", async () => {
      mockPrisma.category.findMany.mockResolvedValue([{ id: 2 }, { id: 4 }])
      mockPrisma.budget.create.mockResolvedValue({
        id: 1,
        budgetCategories: [{ categoryId: 2 }, { categoryId: 4 }],
      })
      const start = new Date("2026-05-01")
      const end = new Date("2026-05-31")

      await createBudget({
        name: "Comida",
        startDate: start,
        endDate: end,
        amountLimit: 10000,
        categoryIds: [2, 4, 2],
        isRecurring: false,
        recurringFrequency: "monthly",
        userId: 5,
      })

      expect(mockPrisma.category.findMany).toHaveBeenCalledWith({
        where: { id: { in: [2, 4] }, userId: 5, kind: "expense" },
        select: { id: true },
      })
      expect(mockPrisma.budget.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          isRecurring: false,
          recurringFrequency: null,
          currency: "ARS",
          budgetCategories: { create: [{ categoryId: 2 }, { categoryId: 4 }] },
        }),
        include: { budgetCategories: { select: { categoryId: true } } },
      })
    })

    it("createBudget permite categoryIds vacío (Global) sin consultar categorías", async () => {
      mockPrisma.budget.create.mockResolvedValue({ id: 2, budgetCategories: [] })
      await createBudget({
        name: "Global",
        startDate: new Date("2026-05-01"),
        endDate: new Date("2026-05-31"),
        amountLimit: 50000,
        categoryIds: [],
        userId: 5,
      })

      expect(mockPrisma.category.findMany).not.toHaveBeenCalled()
      expect(mockPrisma.budget.create).toHaveBeenCalledWith({
        data: expect.not.objectContaining({ budgetCategories: expect.anything() }),
        include: { budgetCategories: { select: { categoryId: true } } },
      })
    })

    it("createBudget y updateBudget rechazan categorías de ingreso, inexistentes o ajenas", async () => {
      mockPrisma.category.findMany.mockResolvedValue([{ id: 2 }])

      await expect(
        createBudget({
          name: "Mixto",
          startDate: new Date("2026-05-01"),
          endDate: new Date("2026-05-31"),
          amountLimit: 10000,
          categoryIds: [2, 99],
          userId: 5,
        }),
      ).rejects.toThrow("Una o más categorías no existen, no te pertenecen o no son de tipo gasto")
      expect(mockPrisma.budget.create).not.toHaveBeenCalled()

      mockPrisma.budget.findFirst.mockResolvedValue({ id: 10, userId: 5 })
      await expect(updateBudget(10, 5, { categoryIds: [2, 99] })).rejects.toThrow(
        "Una o más categorías no existen, no te pertenecen o no son de tipo gasto",
      )
      expect(mockPrisma.budgetCategory.deleteMany).not.toHaveBeenCalled()
      expect(mockPrisma.budget.update).not.toHaveBeenCalled()
    })

    it("updateBudget reemplaza filas en BudgetCategory cuando categoryIds está definido", async () => {
      mockPrisma.budget.findFirst.mockResolvedValue({ id: 10, userId: 5 })
      mockPrisma.category.findMany.mockResolvedValue([{ id: 3 }])
      mockPrisma.budgetCategory.deleteMany.mockResolvedValue({ count: 1 })
      mockPrisma.budgetCategory.createMany.mockResolvedValue({ count: 1 })
      mockPrisma.budget.update.mockResolvedValue({
        id: 10,
        budgetCategories: [{ categoryId: 3 }],
      })

      await updateBudget(10, 5, { name: "Actualizado", categoryIds: [3, 3] })

      expect(mockPrisma.budgetCategory.deleteMany).toHaveBeenCalledWith({ where: { budgetId: 10 } })
      expect(mockPrisma.budgetCategory.createMany).toHaveBeenCalledWith({
        data: [{ budgetId: 10, categoryId: 3 }],
      })
      expect(mockPrisma.budget.update).toHaveBeenCalledWith({
        where: { id: 10 },
        data: { name: "Actualizado" },
        include: { budgetCategories: { select: { categoryId: true } } },
      })
    })

    it("updateBudget y deleteBudget verifican pertenencia al usuario", async () => {
      mockPrisma.budget.findFirst.mockResolvedValue(null)
      await expect(updateBudget(99, 5, { name: "X" })).rejects.toThrow("Error al actualizar el presupuesto")
      await expect(deleteBudget(99, 5)).rejects.toThrow("Error al eliminar el presupuesto")

      mockPrisma.budget.findFirst.mockResolvedValue({ id: 99, userId: 5 })
      mockPrisma.budget.delete.mockResolvedValue({ id: 99 })
      await deleteBudget(99, 5)
      expect(mockPrisma.budget.delete).toHaveBeenCalledWith({ where: { id: 99 } })
    })
  })
})
