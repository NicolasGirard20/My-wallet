import { beforeEach, describe, expect, it, vi } from "vitest"

const { mockTx, mockPrisma, mockRequireSession } = vi.hoisted(() => {
  const tx = {
    transaction: {
      findMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    savingGoal: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
      deleteMany: vi.fn(),
    },
    investmentContribution: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    investment: {
      update: vi.fn(),
    },
    accountTransfer: {
      findMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    category: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
  }

  return {
    mockTx: tx,
    mockPrisma: {
      $transaction: vi.fn(async (cb: (client: typeof tx) => unknown) => cb(tx)),
    },
    mockRequireSession: vi.fn(),
  }
})

vi.mock("@/app/service/db", () => ({
  prisma: mockPrisma,
}))

vi.mock("@/app/imports/dev", () => ({
  logger: {
    error: vi.fn(),
    warn: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
  },
}))

vi.mock("@/app/lib/session", () => ({
  requireSession: () => mockRequireSession(),
}))

import { deleteTransactions } from "@/app/service/transaction.service"
import { deleteAccountTransfers } from "@/app/service/checking-account.service"
import { deleteSavingGoals } from "@/app/service/saving-goal.service"
import { deleteCategories, deleteCategory } from "@/app/service/category.service"
import { deleteTransactionsAction } from "@/app/actions/transactions"
import { deleteAccountTransfersAction } from "@/app/actions/checking-accounts"
import { deleteSavingGoalsAction } from "@/app/actions/savings"
import { deleteCategoriesAction } from "@/app/actions/categories"

describe("bulk delete services", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRequireSession.mockResolvedValue({ userId: 7, username: "nico", role: "user" })
    mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx))
  })

  describe("deleteTransactions", () => {
    it("returns early without starting a transaction when no valid positive integer IDs are provided", async () => {
      await deleteTransactions([], 7)
      await deleteTransactions([0, -3, 1.5, Number.NaN], 7)

      expect(mockPrisma.$transaction).not.toHaveBeenCalled()
    })

    it("deduplicates IDs, reverts savingGoal and investmentContribution/investment, and deletes all transactions", async () => {
      let currentGoalSaved = 500
      let currentContribAmount = 300

      mockTx.transaction.findMany.mockResolvedValue([
        {
          id: 1,
          kind: "expense",
          amount: 100,
          savingGoalId: 10,
          investmentContributionId: null,
        },
        {
          id: 2,
          kind: "expense",
          amount: 200,
          savingGoalId: 10,
          investmentContributionId: 20,
        },
        {
          id: 3,
          kind: "income",
          amount: 50,
          savingGoalId: 10,
          investmentContributionId: null,
        },
      ])

      mockTx.savingGoal.findUnique.mockImplementation(async () => ({
        id: 10,
        saved: currentGoalSaved,
      }))
      mockTx.savingGoal.update.mockImplementation(async ({ data }: { data: { saved: number } }) => {
        currentGoalSaved = data.saved
        return { id: 10, saved: currentGoalSaved }
      })

      mockTx.investmentContribution.findUnique.mockImplementation(async () => ({
        id: 20,
        investmentId: 30,
        amount: currentContribAmount,
      }))
      mockTx.investmentContribution.update.mockImplementation(async ({ data }: { data: { amount: number } }) => {
        currentContribAmount = data.amount
        return { id: 20, amount: currentContribAmount }
      })
      mockTx.investment.update.mockResolvedValue({ id: 30 })
      mockTx.transaction.deleteMany.mockResolvedValue({ count: 3 })

      await deleteTransactions([1, 2, 1, 3, -4, 2.2], 7)

      expect(mockTx.transaction.findMany).toHaveBeenCalledWith({
        where: { id: { in: [1, 2, 3] }, userId: 7 },
      })
      // 500 - 100 - 200 + 50 = 250
      expect(currentGoalSaved).toBe(250)
      // 300 - 200 = 100
      expect(currentContribAmount).toBe(100)
      expect(mockTx.investment.update).toHaveBeenCalledWith({
        where: { id: 30, userId: 7 },
        data: {
          invested: { increment: -200 },
          currentValue: { increment: -200 },
        },
      })
      expect(mockTx.transaction.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: [1, 2, 3] }, userId: 7 },
      })
    })

    it("throws and deletes nothing when any requested ID is missing or belongs to another user (all-or-nothing)", async () => {
      mockTx.transaction.findMany.mockResolvedValue([
        {
          id: 1,
          kind: "expense",
          amount: 100,
          savingGoalId: 10,
          investmentContributionId: null,
        },
      ])

      await expect(deleteTransactions([1, 999], 7)).rejects.toThrow(
        "Una o más transacciones no fueron encontradas",
      )

      expect(mockTx.savingGoal.update).not.toHaveBeenCalled()
      expect(mockTx.investmentContribution.update).not.toHaveBeenCalled()
      expect(mockTx.investment.update).not.toHaveBeenCalled()
      expect(mockTx.transaction.deleteMany).not.toHaveBeenCalled()
    })
  })

  describe("deleteAccountTransfers", () => {
    it("returns early for empty or invalid ID lists", async () => {
      await deleteAccountTransfers([], 7)
      await deleteAccountTransfers([-1, 0, 3.14], 7)

      expect(mockPrisma.$transaction).not.toHaveBeenCalled()
    })

    it("deletes all transfers inside a transaction when all IDs exist and belong to user", async () => {
      mockTx.accountTransfer.findMany.mockResolvedValue([{ id: 4 }, { id: 5 }])
      mockTx.accountTransfer.deleteMany.mockResolvedValue({ count: 2 })

      await deleteAccountTransfers([4, 5, 4], 7)

      expect(mockTx.accountTransfer.findMany).toHaveBeenCalledWith({
        where: { id: { in: [4, 5] }, userId: 7 },
        select: { id: true },
      })
      expect(mockTx.accountTransfer.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: [4, 5] }, userId: 7 },
      })
    })

    it("throws and deletes nothing when any transfer ID is missing or foreign", async () => {
      mockTx.accountTransfer.findMany.mockResolvedValue([{ id: 4 }])

      await expect(deleteAccountTransfers([4, 88], 7)).rejects.toThrow(
        "Una o más transferencias no fueron encontradas",
      )

      expect(mockTx.accountTransfer.deleteMany).not.toHaveBeenCalled()
    })
  })

  describe("deleteSavingGoals", () => {
    it("returns early for empty or invalid ID lists", async () => {
      await deleteSavingGoals([], 7)
      await deleteSavingGoals([0, -2, 1.1], 7)

      expect(mockPrisma.$transaction).not.toHaveBeenCalled()
    })

    it("deletes all saving goals inside a transaction when all IDs exist and belong to user", async () => {
      mockTx.savingGoal.findMany.mockResolvedValue([{ id: 11 }, { id: 12 }])
      mockTx.savingGoal.deleteMany.mockResolvedValue({ count: 2 })

      await deleteSavingGoals([11, 12, 11], 7)

      expect(mockTx.savingGoal.findMany).toHaveBeenCalledWith({
        where: { id: { in: [11, 12] }, userId: 7 },
        select: { id: true },
      })
      expect(mockTx.savingGoal.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: [11, 12] }, userId: 7 },
      })
    })

    it("throws and deletes nothing when any saving goal ID is missing or foreign", async () => {
      mockTx.savingGoal.findMany.mockResolvedValue([{ id: 11 }])

      await expect(deleteSavingGoals([11, 99], 7)).rejects.toThrow(
        "Una o más metas de ahorro no fueron encontradas",
      )

      expect(mockTx.savingGoal.deleteMany).not.toHaveBeenCalled()
    })
  })

  describe("deleteCategory (hardened single delete)", () => {
    it("throws when category does not exist or belongs to another user", async () => {
      mockTx.category.findFirst.mockResolvedValue(null)

      await expect(deleteCategory(50, 7)).rejects.toThrow("Categoría no encontrada")
      expect(mockTx.category.delete).not.toHaveBeenCalled()
    })

    it("blocks deletion when category has transactions", async () => {
      mockTx.category.findFirst.mockResolvedValue({
        id: 1,
        name: "Comida",
        _count: { transactions: 3, services: 0 },
      })

      await expect(deleteCategory(1, 7)).rejects.toThrow(/3 transacciones/i)
      expect(mockTx.category.delete).not.toHaveBeenCalled()
    })

    it("blocks deletion when category has services", async () => {
      mockTx.category.findFirst.mockResolvedValue({
        id: 2,
        name: "Internet",
        _count: { transactions: 0, services: 1 },
      })

      await expect(deleteCategory(2, 7)).rejects.toThrow(/1 servicio/i)
      expect(mockTx.category.delete).not.toHaveBeenCalled()
    })

    it("blocks deletion when category has both transactions and services", async () => {
      mockTx.category.findFirst.mockResolvedValue({
        id: 3,
        name: "Hogar",
        _count: { transactions: 2, services: 2 },
      })

      await expect(deleteCategory(3, 7)).rejects.toThrow(/2 transacciones y 2 servicios/i)
      expect(mockTx.category.delete).not.toHaveBeenCalled()
    })

    it("allows deletion when category has no transactions and no services (even if linked only via BudgetCategory)", async () => {
      mockTx.category.findFirst.mockResolvedValue({
        id: 4,
        name: "Presupuestada",
        _count: { transactions: 0, services: 0 },
      })
      mockTx.category.delete.mockResolvedValue({ id: 4 })

      await deleteCategory(4, 7)

      expect(mockTx.category.delete).toHaveBeenCalledWith({
        where: { id: 4, userId: 7 },
      })
    })
  })

  describe("deleteCategories (bulk delete with skip)", () => {
    it("returns empty result without starting a transaction when no valid IDs are provided", async () => {
      const result = await deleteCategories([], 7)
      expect(result).toEqual({ deletedIds: [], skipped: [] })
      expect(mockPrisma.$transaction).not.toHaveBeenCalled()
    })

    it("throws when any requested category ID is missing or belongs to another user", async () => {
      mockTx.category.findMany.mockResolvedValue([
        { id: 1, name: "Libre", _count: { transactions: 0, services: 0 } },
      ])

      await expect(deleteCategories([1, 77], 7)).rejects.toThrow(
        "Una o más categorías no fueron encontradas",
      )
      expect(mockTx.category.deleteMany).not.toHaveBeenCalled()
    })

    it("skips categories used by transactions or services and deletes free/budget-only categories", async () => {
      mockTx.category.findMany.mockResolvedValue([
        { id: 1, name: "Libre", _count: { transactions: 0, services: 0 } },
        { id: 2, name: "ConTx", _count: { transactions: 1, services: 0 } },
        { id: 3, name: "ConServicio", _count: { transactions: 0, services: 2 } },
        { id: 4, name: "SoloBudget", _count: { transactions: 0, services: 0 } },
      ])
      mockTx.category.deleteMany.mockResolvedValue({ count: 2 })

      const result = await deleteCategories([1, 2, 3, 4, 1], 7)

      expect(mockTx.category.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: [1, 4] }, userId: 7 },
      })
      expect(result).toEqual({
        deletedIds: [1, 4],
        skipped: [
          { id: 2, name: "ConTx", reason: "En uso por 1 transacción" },
          { id: 3, name: "ConServicio", reason: "En uso por 2 servicios" },
        ],
      })
    })

    it("does not call deleteMany when every requested category is in use", async () => {
      mockTx.category.findMany.mockResolvedValue([
        { id: 2, name: "EnUso", _count: { transactions: 1, services: 1 } },
      ])

      const result = await deleteCategories([2], 7)

      expect(mockTx.category.deleteMany).not.toHaveBeenCalled()
      expect(result).toEqual({
        deletedIds: [],
        skipped: [{ id: 2, name: "EnUso", reason: "En uso por 1 transacción y 1 servicio" }],
      })
    })
  })

  describe("bulk delete server actions", () => {
    it("forwards authenticated userId for all bulk delete actions", async () => {
      mockTx.transaction.findMany.mockResolvedValue([
        { id: 1, kind: "expense", amount: 10, savingGoalId: null, investmentContributionId: null },
      ])
      mockTx.transaction.deleteMany.mockResolvedValue({ count: 1 })
      mockTx.accountTransfer.findMany.mockResolvedValue([{ id: 2 }])
      mockTx.accountTransfer.deleteMany.mockResolvedValue({ count: 1 })
      mockTx.savingGoal.findMany.mockResolvedValue([{ id: 3 }])
      mockTx.savingGoal.deleteMany.mockResolvedValue({ count: 1 })
      mockTx.category.findMany.mockResolvedValue([
        { id: 4, name: "Libre", _count: { transactions: 0, services: 0 } },
      ])
      mockTx.category.deleteMany.mockResolvedValue({ count: 1 })

      await deleteTransactionsAction([1])
      await deleteAccountTransfersAction([2])
      await deleteSavingGoalsAction([3])
      const catResult = await deleteCategoriesAction([4])

      expect(mockRequireSession).toHaveBeenCalledTimes(4)
      expect(catResult).toEqual({ deletedIds: [4], skipped: [] })
    })
  })
})
