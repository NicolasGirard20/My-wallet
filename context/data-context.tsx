"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"
import { useAuth } from "@/context/auth-context"
import { useCurrency } from "@/context/currency-context"
import { getCategoriesAction, createCategoryAction, updateCategoryAction, deleteCategoryAction, deleteCategoriesAction } from "@/app/actions/categories"
import {
  getTransactionsAction,
  createTransactionAction,
  importTransactionsAction,
  updateTransactionAction,
  deleteTransactionAction,
  deleteTransactionsAction,
} from "@/app/actions/transactions"
import {
  getSavingGoalsAction,
  createSavingGoalAction,
  updateSavingGoalAction,
  deleteSavingGoalAction,
  deleteSavingGoalsAction,
} from "@/app/actions/savings"
import {
  getInvestmentsAction,
  createInvestmentAction,
  updateInvestmentAction,
  deleteInvestmentAction,
  addContributionAction,
  deleteContributionAction,
  updateContributionAction,
} from "@/app/actions/investments"
import {
  getCheckingAccountsAction,
  createCheckingAccountAction,
  updateCheckingAccountAction,
  deleteCheckingAccountAction,
  createAccountTransferAction,
  getAccountTransfersAction,
  deleteAccountTransferAction,
  deleteAccountTransfersAction,
} from "@/app/actions/checking-accounts"
import {
  getBudgetsAction,
  createBudgetAction,
  updateBudgetAction,
  deleteBudgetAction,
  deleteBudgetsAction,
} from "@/app/actions/budgets"
import {
  getServicesAction,
  getDueServicesAction,
  createServiceAction,
  updateServiceAction,
  toggleServiceActiveAction,
  deleteServiceAction,
  payServiceCycleAction,
  type CreateServiceActionResult,
} from "@/app/actions/services"
import type {
  CreateServiceInput,
  PayServiceCycleInput,
  PayServiceCycleResult,
  ServiceWithPayments,
  UpdateServiceInput,
} from "@/app/service/service.service"
import type {
  Budget,
  BulkDeleteResult,
  Category,
  CheckingAccount,
  AccountTransfer,
  Investment,
  InvestmentContribution,
  SavingGoal,
  Service,
  ServiceCycle,
  Transaction,
  TransactionKind,
  Currency,
} from "@/lib/types"
import { logger } from "@/app/imports/dev"
import { computeCheckingAccountBalances } from "@/lib/selectors"

interface DataContextValue {
  loading: boolean
  dataLoaded: boolean
  transactions: Transaction[]
  allTransactions: Transaction[]
  categories: Category[]
  savings: SavingGoal[]
  allSavings: SavingGoal[]
  investments: Investment[]
  allInvestments: Investment[]
  checkingAccounts: CheckingAccount[]
  accountTransfers: AccountTransfer[]
  selectedAccountId: number | "all"
  setSelectedAccountId: (id: number | "all") => void
  activeAccount: CheckingAccount | null

  addTransaction: (tx: Omit<Transaction, "id" | "currency"> & { currency?: Currency; checkingAccountId?: number | null }) => Promise<void>
  importTransactions: (txs: Array<Omit<Transaction, "id" | "currency"> & { currency?: Currency; checkingAccountId?: number | null }>) => Promise<void>
  updateTransaction: (id: number, tx: Partial<Omit<Transaction, "id" | "currency"> & { currency?: Currency; checkingAccountId?: number | null }>) => Promise<void>
  deleteTransaction: (id: number) => Promise<void>
  deleteTransactions: (ids: number[]) => Promise<void>

  addCheckingAccount: (data: {
    name: string
    bankName?: string
    accountNumber?: string
    cbuOrAlias?: string
    currency: Currency
    initialBalance?: number
    overdraftLimit?: number
    color?: string
    isDefault?: boolean
  }) => Promise<CheckingAccount>
  updateCheckingAccount: (
    id: number,
    data: Partial<{
      name: string
      bankName?: string
      accountNumber?: string
      cbuOrAlias?: string
      currency?: Currency
      initialBalance?: number
      overdraftLimit?: number
      color?: string
      isDefault?: boolean
      isActive?: boolean
    }>,
  ) => Promise<CheckingAccount>
  deleteCheckingAccount: (id: number) => Promise<void>
  createTransfer: (data: {
    sourceAccountId: number
    targetAccountId: number
    sourceAmount: number
    targetAmount: number
    exchangeRate?: number
    date?: string
    description?: string
  }) => Promise<AccountTransfer>
  deleteTransfer: (id: number) => Promise<void>
  deleteAccountTransfers: (ids: number[]) => Promise<void>
  refreshCheckingAccounts: () => Promise<void>

  addCategory: (name: string, kind: TransactionKind, color: string) => Promise<Category>
  updateCategory: (id: number, name: string, color: string) => Promise<void>
  deleteCategory: (id: number) => Promise<void>
  deleteCategories: (ids: number[]) => Promise<BulkDeleteResult>
  categoriesByKind: (kind: TransactionKind) => Category[]
  getCategory: (id: number) => Category | undefined

  addSaving: (goal: Omit<SavingGoal, "id" | "currency"> & { currency?: Currency; checkingAccountId?: number | null }) => Promise<void>
  updateSaving: (
    id: number,
    goal: Partial<Omit<SavingGoal, "id" | "currency" | "deadline">> & { currency?: Currency; deadline?: string | null; checkingAccountId?: number | null },
    explicitCheckingAccountId?: number | null,
  ) => Promise<void>
  deleteSaving: (id: number) => Promise<void>
  deleteSavings: (ids: number[]) => Promise<void>

  addInvestment: (inv: Omit<Investment, "id" | "invested" | "contributions" | "createdAt" | "currency"> & { currency?: Currency; checkingAccountId?: number | null }) => Promise<void>
  updateInvestment: (id: number, inv: Partial<Pick<Investment, "name" | "description" | "currentValue" | "checkingAccountId">>) => Promise<void>
  deleteInvestment: (id: number) => Promise<void>
  addContribution: (investmentId: number, c: Omit<InvestmentContribution, "id" | "currency"> & { currency?: Currency; checkingAccountId?: number | null }) => Promise<void>
  deleteContribution: (contributionId: number) => Promise<void>
  updateContribution: (contributionId: number, data: { amount: number; date: string; note?: string }) => Promise<void>
  getInvestment: (id: number) => Investment | undefined

  budgets: Budget[]
  addBudget: (data: Omit<Budget, "id">) => Promise<Budget>
  updateBudget: (id: number, data: Partial<Omit<Budget, "id">>) => Promise<Budget>
  deleteBudget: (id: number) => Promise<void>
  deleteBudgets: (ids: number[]) => Promise<void>

  services: Service[]
  dueServiceCycles: ServiceCycle[]
  addService: (data: CreateServiceInput) => Promise<CreateServiceActionResult>
  updateService: (id: number, data: UpdateServiceInput) => Promise<ServiceWithPayments>
  toggleServiceActive: (id: number, isActive: boolean) => Promise<ServiceWithPayments>
  deleteService: (id: number) => Promise<void>
  payServiceCycle: (input: Omit<PayServiceCycleInput, "userId">) => Promise<PayServiceCycleResult>
  refreshServices: () => Promise<void>
}

const DataContext = createContext<DataContextValue | null>(null)

export function DataProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, hydrated: authHydrated, username } = useAuth()
  const { currency, rate } = useCurrency()
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [savings, setSavings] = useState<SavingGoal[]>([])
  const [investments, setInvestments] = useState<Investment[]>([])
  const [rawCheckingAccounts, setRawCheckingAccounts] = useState<CheckingAccount[]>([])
  const [accountTransfers, setAccountTransfers] = useState<AccountTransfer[]>([])
  const [budgets, setBudgets] = useState<Budget[]>([])
  const [services, setServices] = useState<Service[]>([])
  const [dueServiceCycles, setDueServiceCycles] = useState<ServiceCycle[]>([])
  const [selectedAccountId, setSelectedAccountId] = useState<number | "all">("all")
  const [loading, setLoading] = useState(false)
  const [dataLoaded, setDataLoaded] = useState(false)
  const loadedRef = useRef(false)
  const previousUsername = useRef<string | null>(null)

  // Transactions are filtered by checking account (if one is selected), NOT by currency.
  // Currency toggle now serves as a global display / conversion lens.
  const visibleTransactions = useMemo(() => {
    if (selectedAccountId === "all") return transactions
    return transactions.filter((t) => t.checkingAccountId === selectedAccountId)
  }, [transactions, selectedAccountId])

  const checkingAccounts = useMemo(() => {
    const tasa = rate ? (rate.compra + rate.venta) / 2 : 0
    const convertBetween = (amount: number, from: Currency, to: Currency): number => {
      if (from === to || !Number.isFinite(tasa) || tasa <= 0) return amount
      if (from === "USD" && to === "ARS") return amount * tasa
      if (from === "ARS" && to === "USD") return amount / tasa
      return amount
    }
    const balances = computeCheckingAccountBalances(
      rawCheckingAccounts,
      transactions,
      accountTransfers,
      categories,
      convertBetween,
    )
    return rawCheckingAccounts.map((acc) => ({
      ...acc,
      currentBalance: balances.get(acc.id) ?? acc.initialBalance,
    }))
  }, [rawCheckingAccounts, transactions, accountTransfers, categories, rate])

  const activeAccount = useMemo(() => {
    if (selectedAccountId === "all") return null
    return checkingAccounts.find((a) => a.id === selectedAccountId) ?? null
  }, [checkingAccounts, selectedAccountId])

  const loadAllData = useCallback(async () => {
    setLoading(true)
    try {
      const [cats, txs, sav, invs, accs, trs, bdgs, svcs, due] = await Promise.all([
        getCategoriesAction(),
        getTransactionsAction(),
        getSavingGoalsAction(),
        getInvestmentsAction(),
        getCheckingAccountsAction(),
        getAccountTransfersAction(),
        getBudgetsAction(),
        getServicesAction(),
        getDueServicesAction(),
      ])
      setCategories(cats)
      setTransactions(txs)
      setSavings(sav)
      setInvestments(invs)
      setRawCheckingAccounts(accs)
      setAccountTransfers(trs)
      setBudgets(bdgs)
      setServices(svcs)
      setDueServiceCycles(due)
    } catch (error) {
      logger.error("loadAllData failed:", error)
    } finally {
      setLoading(false)
      setDataLoaded(true)
    }
  }, [])

  useEffect(() => {
    if (!authHydrated) return

    if (!isAuthenticated) {
      setTransactions([])
      setCategories([])
      setSavings([])
      setInvestments([])
      setRawCheckingAccounts([])
      setAccountTransfers([])
      setBudgets([])
      setServices([])
      setDueServiceCycles([])
      loadedRef.current = false
      setDataLoaded(false)
      return
    }

    if (username && username !== previousUsername.current) {
      previousUsername.current = username
      loadedRef.current = false
      setDataLoaded(false)
    }

    if (!loadedRef.current) {
      loadedRef.current = true
      loadAllData()
    }
  }, [authHydrated, isAuthenticated, loadAllData, username])

  const refreshCheckingAccounts = useCallback(async () => {
    const [accs, trs] = await Promise.all([
      getCheckingAccountsAction(),
      getAccountTransfersAction(),
    ])
    setRawCheckingAccounts(accs)
    setAccountTransfers(trs)
  }, [])

  const addTransaction = useCallback(
    async (tx: Omit<Transaction, "id" | "currency"> & { currency?: Currency; checkingAccountId?: number | null }) => {
      const targetAccountId =
        tx.checkingAccountId !== undefined
          ? tx.checkingAccountId
          : selectedAccountId !== "all"
            ? selectedAccountId
            : checkingAccounts.find((a) => a.isDefault)?.id ?? null

      const acc = checkingAccounts.find((a) => a.id === targetAccountId)
      const txCurrency = tx.currency ?? acc?.currency ?? currency

      await createTransactionAction({
        ...tx,
        currency: txCurrency,
        checkingAccountId: targetAccountId,
      })

      const [txs, accs] = await Promise.all([
        getTransactionsAction(),
        getCheckingAccountsAction(),
      ])
      setTransactions(txs)
      setRawCheckingAccounts(accs)
    },
    [checkingAccounts, currency, selectedAccountId],
  )

  const importTransactions = useCallback(
    async (txs: Array<Omit<Transaction, "id" | "currency"> & { currency?: Currency; checkingAccountId?: number | null }>) => {
      await importTransactionsAction(
        txs.map((tx) => ({
          ...tx,
          currency: tx.currency ?? currency,
          checkingAccountId:
            tx.checkingAccountId !== undefined
              ? tx.checkingAccountId
              : selectedAccountId !== "all"
                ? selectedAccountId
                : null,
        })),
      )
      const [freshTxs, freshAccs] = await Promise.all([
        getTransactionsAction(),
        getCheckingAccountsAction(),
      ])
      setTransactions(freshTxs)
      setRawCheckingAccounts(freshAccs)
    },
    [currency, selectedAccountId],
  )

  const updateTransaction = useCallback(
    async (
      id: number,
      tx: Partial<Omit<Transaction, "id" | "currency"> & { currency?: Currency; checkingAccountId?: number | null }>,
    ) => {
      const payload: Record<string, unknown> = {}
      if (tx.kind !== undefined) payload.kind = tx.kind
      if (tx.amount !== undefined) payload.amount = tx.amount
      if (tx.description !== undefined) payload.description = tx.description
      if (tx.categoryId !== undefined) payload.categoryId = tx.categoryId
      if (tx.currency !== undefined) payload.currency = tx.currency
      if (tx.date !== undefined) payload.date = tx.date
      if (tx.checkingAccountId !== undefined) payload.checkingAccountId = tx.checkingAccountId

      await updateTransactionAction(id, payload)
      const [txs, freshAccs, sav, invs] = await Promise.all([
        getTransactionsAction(),
        getCheckingAccountsAction(),
        getSavingGoalsAction(),
        getInvestmentsAction(),
      ])
      setTransactions(txs)
      setRawCheckingAccounts(freshAccs)
      setSavings(sav)
      setInvestments(invs)
    },
    [],
  )

  const deleteTransaction = useCallback(async (id: number) => {
    await deleteTransactionAction(id)
    const [txs, freshAccs, sav, invs, svcs, due] = await Promise.all([
      getTransactionsAction(),
      getCheckingAccountsAction(),
      getSavingGoalsAction(),
      getInvestmentsAction(),
      getServicesAction(),
      getDueServicesAction(),
    ])
    setTransactions(txs)
    setRawCheckingAccounts(freshAccs)
    setSavings(sav)
    setInvestments(invs)
    setServices(svcs)
    setDueServiceCycles(due)
  }, [])

  const deleteTransactions = useCallback(async (ids: number[]) => {
    await deleteTransactionsAction(ids)
    const [txs, freshAccs, sav, invs, svcs, due] = await Promise.all([
      getTransactionsAction(),
      getCheckingAccountsAction(),
      getSavingGoalsAction(),
      getInvestmentsAction(),
      getServicesAction(),
      getDueServicesAction(),
    ])
    setTransactions(txs)
    setRawCheckingAccounts(freshAccs)
    setSavings(sav)
    setInvestments(invs)
    setServices(svcs)
    setDueServiceCycles(due)
  }, [])

  const addCheckingAccount = useCallback(
    async (data: Parameters<typeof createCheckingAccountAction>[0]) => {
      const created = await createCheckingAccountAction(data)
      await refreshCheckingAccounts()
      return created
    },
    [refreshCheckingAccounts],
  )

  const updateCheckingAccount = useCallback(
    async (id: number, data: Parameters<typeof updateCheckingAccountAction>[1]) => {
      const updated = await updateCheckingAccountAction(id, data)
      await refreshCheckingAccounts()
      return updated
    },
    [refreshCheckingAccounts],
  )

  const deleteCheckingAccount = useCallback(
    async (id: number) => {
      await deleteCheckingAccountAction(id)
      if (selectedAccountId === id) {
        setSelectedAccountId("all")
      }
      await refreshCheckingAccounts()
    },
    [refreshCheckingAccounts, selectedAccountId],
  )

  const createTransfer = useCallback(
    async (data: Parameters<typeof createAccountTransferAction>[0]) => {
      const transfer = await createAccountTransferAction(data)
      await refreshCheckingAccounts()
      return transfer
    },
    [refreshCheckingAccounts],
  )

  const deleteTransfer = useCallback(
    async (id: number) => {
      await deleteAccountTransferAction(id)
      await refreshCheckingAccounts()
    },
    [refreshCheckingAccounts],
  )

  const deleteAccountTransfers = useCallback(
    async (ids: number[]) => {
      await deleteAccountTransfersAction(ids)
      await refreshCheckingAccounts()
    },
    [refreshCheckingAccounts],
  )

  const addCategory = useCallback(async (name: string, kind: TransactionKind, color: string) => {
    const created = await createCategoryAction({ name, kind, color })
    const cats = await getCategoriesAction()
    setCategories(cats)
    return created
  }, [])

  const updateCategory = useCallback(async (id: number, name: string, color: string) => {
    await updateCategoryAction(id, { name, color })
    const cats = await getCategoriesAction()
    setCategories(cats)
  }, [])

  const deleteCategory = useCallback(async (id: number) => {
    await deleteCategoryAction(id)
    const [cats, txs, bdgs] = await Promise.all([
      getCategoriesAction(),
      getTransactionsAction(),
      getBudgetsAction(),
    ])
    setCategories(cats)
    setTransactions(txs)
    setBudgets(bdgs)
  }, [])

  const deleteCategories = useCallback(async (ids: number[]): Promise<BulkDeleteResult> => {
    const result = await deleteCategoriesAction(ids)
    const [cats, txs, bdgs] = await Promise.all([
      getCategoriesAction(),
      getTransactionsAction(),
      getBudgetsAction(),
    ])
    setCategories(cats)
    setTransactions(txs)
    setBudgets(bdgs)
    return result
  }, [])

  const categoriesByKind = useCallback(
    (kind: TransactionKind) => categories.filter((c) => c.kind === kind),
    [categories],
  )

  const getCategory = useCallback((id: number) => categories.find((c) => c.id === id), [categories])

  const addSaving = useCallback(
    async (goal: Omit<SavingGoal, "id" | "currency"> & { currency?: Currency; checkingAccountId?: number | null }) => {
      await createSavingGoalAction({
        name: goal.name,
        target: goal.target,
        saved: goal.saved,
        color: goal.color,
        currency: goal.currency ?? currency,
        deadline: goal.deadline ?? undefined,
        checkingAccountId: goal.checkingAccountId ?? null,
      })
      const [sav, txs, accs] = await Promise.all([
        getSavingGoalsAction(),
        getTransactionsAction(),
        getCheckingAccountsAction(),
      ])
      setSavings(sav)
      setTransactions(txs)
      setRawCheckingAccounts(accs)
    },
    [currency],
  )

  const updateSaving = useCallback(
    async (
      id: number,
      goal: Partial<Omit<SavingGoal, "id" | "currency" | "deadline">> & { currency?: Currency; deadline?: string | null; checkingAccountId?: number | null },
      explicitCheckingAccountId?: number | null,
    ) => {
      const payload: Record<string, unknown> = {}
      if (goal.name !== undefined) payload.name = goal.name
      if (goal.target !== undefined) payload.target = goal.target
      if (goal.saved !== undefined) payload.saved = goal.saved
      if (goal.color !== undefined) payload.color = goal.color
      if (goal.currency !== undefined) payload.currency = goal.currency
      if (goal.checkingAccountId !== undefined) payload.checkingAccountId = goal.checkingAccountId
      if (goal.deadline !== undefined) payload.deadline = goal.deadline ?? null
      await updateSavingGoalAction(id, payload, explicitCheckingAccountId)
      const [sav, txs, accs] = await Promise.all([
        getSavingGoalsAction(),
        getTransactionsAction(),
        getCheckingAccountsAction(),
      ])
      setSavings(sav)
      setTransactions(txs)
      setRawCheckingAccounts(accs)
    },
    [],
  )

  const deleteSaving = useCallback(async (id: number) => {
    await deleteSavingGoalAction(id)
    const [sav, txs, accs] = await Promise.all([
      getSavingGoalsAction(),
      getTransactionsAction(),
      getCheckingAccountsAction(),
    ])
    setSavings(sav)
    setTransactions(txs)
    setRawCheckingAccounts(accs)
  }, [])

  const deleteSavings = useCallback(async (ids: number[]) => {
    await deleteSavingGoalsAction(ids)
    const [sav, txs, accs] = await Promise.all([
      getSavingGoalsAction(),
      getTransactionsAction(),
      getCheckingAccountsAction(),
    ])
    setSavings(sav)
    setTransactions(txs)
    setRawCheckingAccounts(accs)
  }, [])

  const addInvestment = useCallback(
    async (inv: Omit<Investment, "id" | "invested" | "contributions" | "createdAt" | "currency"> & { currency?: Currency; checkingAccountId?: number | null }) => {
      await createInvestmentAction({
        name: inv.name,
        description: inv.description,
        currentValue: inv.currentValue,
        currency: inv.currency ?? currency,
        checkingAccountId: inv.checkingAccountId ?? null,
      })
      const [invs, txs, accs] = await Promise.all([
        getInvestmentsAction(),
        getTransactionsAction(),
        getCheckingAccountsAction(),
      ])
      setInvestments(invs)
      setTransactions(txs)
      setRawCheckingAccounts(accs)
    },
    [currency],
  )

  const updateInvestment = useCallback(
    async (id: number, inv: Partial<Pick<Investment, "name" | "description" | "currentValue" | "checkingAccountId">>) => {
      await updateInvestmentAction(id, inv)
      const [invs, txs, accs] = await Promise.all([
        getInvestmentsAction(),
        getTransactionsAction(),
        getCheckingAccountsAction(),
      ])
      setInvestments(invs)
      setTransactions(txs)
      setRawCheckingAccounts(accs)
    },
    [],
  )

  const deleteInvestment = useCallback(async (id: number) => {
    await deleteInvestmentAction(id)
    const [invs, txs, accs] = await Promise.all([
      getInvestmentsAction(),
      getTransactionsAction(),
      getCheckingAccountsAction(),
    ])
    setInvestments(invs)
    setTransactions(txs)
    setRawCheckingAccounts(accs)
  }, [])

  const addContribution = useCallback(
    async (investmentId: number, c: Omit<InvestmentContribution, "id" | "currency"> & { currency?: Currency; checkingAccountId?: number | null }) => {
      await addContributionAction(investmentId, {
        date: c.date,
        amount: c.amount,
        currency: c.currency ?? currency,
        note: c.note,
        checkingAccountId: c.checkingAccountId ?? undefined,
      })
      const [invs, txs, accs] = await Promise.all([
        getInvestmentsAction(),
        getTransactionsAction(),
        getCheckingAccountsAction(),
      ])
      setInvestments(invs)
      setTransactions(txs)
      setRawCheckingAccounts(accs)
    },
    [currency],
  )

  const deleteContribution = useCallback(async (contributionId: number) => {
    await deleteContributionAction(contributionId)
    const [invs, txs] = await Promise.all([getInvestmentsAction(), getTransactionsAction()])
    setInvestments(invs)
    setTransactions(txs)
  }, [])

  const updateContribution = useCallback(
    async (contributionId: number, data: { amount: number; date: string; note?: string }) => {
      await updateContributionAction(contributionId, data)
      const [invs, txs] = await Promise.all([getInvestmentsAction(), getTransactionsAction()])
      setInvestments(invs)
      setTransactions(txs)
    },
    [],
  )

  const getInvestment = useCallback(
    (id: number) => investments.find((i) => i.id === id),
    [investments],
  )

  const addBudget = useCallback(async (data: Omit<Budget, "id">) => {
    const created = await createBudgetAction(data)
    const bdgs = await getBudgetsAction()
    setBudgets(bdgs)
    return created
  }, [])

  const updateBudget = useCallback(
    async (id: number, data: Partial<Omit<Budget, "id">>) => {
      const updated = await updateBudgetAction(id, data)
      const bdgs = await getBudgetsAction()
      setBudgets(bdgs)
      return updated
    },
    [],
  )

  const deleteBudget = useCallback(async (id: number) => {
    await deleteBudgetAction(id)
    const bdgs = await getBudgetsAction()
    setBudgets(bdgs)
  }, [])

  const deleteBudgets = useCallback(async (ids: number[]) => {
    await deleteBudgetsAction(ids)
    const bdgs = await getBudgetsAction()
    setBudgets(bdgs)
  }, [])

  const refreshServices = useCallback(async () => {
    const [svcs, due] = await Promise.all([
      getServicesAction(),
      getDueServicesAction(),
    ])
    setServices(svcs)
    setDueServiceCycles(due)
  }, [])

  const addService = useCallback(
    async (data: CreateServiceInput): Promise<CreateServiceActionResult> => {
      const created = await createServiceAction(data)
      await refreshServices()
      return created
    },
    [refreshServices],
  )

  const updateService = useCallback(
    async (id: number, data: UpdateServiceInput): Promise<ServiceWithPayments> => {
      const updated = await updateServiceAction(id, data)
      await refreshServices()
      return updated
    },
    [refreshServices],
  )

  const toggleServiceActive = useCallback(
    async (id: number, isActive: boolean): Promise<ServiceWithPayments> => {
      const updated = await toggleServiceActiveAction(id, isActive)
      await refreshServices()
      return updated
    },
    [refreshServices],
  )

  const deleteService = useCallback(
    async (id: number) => {
      await deleteServiceAction(id)
      await refreshServices()
    },
    [refreshServices],
  )

  const payServiceCycle = useCallback(
    async (input: Omit<PayServiceCycleInput, "userId">): Promise<PayServiceCycleResult> => {
      const result = await payServiceCycleAction(input)
      const [svcs, due, txs, accs] = await Promise.all([
        getServicesAction(),
        getDueServicesAction(),
        getTransactionsAction(),
        getCheckingAccountsAction(),
      ])
      setServices(svcs)
      setDueServiceCycles(due)
      setTransactions(txs)
      setRawCheckingAccounts(accs)
      return result
    },
    [],
  )

  const value = useMemo<DataContextValue>(
    () => ({
      loading,
      dataLoaded,
      transactions: visibleTransactions,
      allTransactions: transactions,
      categories,
      savings,
      allSavings: savings,
      investments,
      allInvestments: investments,
      checkingAccounts,
      accountTransfers,
      selectedAccountId,
      setSelectedAccountId,
      activeAccount,
      budgets,
      addBudget,
      updateBudget,
      deleteBudget,
      deleteBudgets,
      services,
      dueServiceCycles,
      addService,
      updateService,
      toggleServiceActive,
      deleteService,
      payServiceCycle,
      refreshServices,
      addTransaction,
      importTransactions,
      updateTransaction,
      deleteTransaction,
      deleteTransactions,
      addCheckingAccount,
      updateCheckingAccount,
      deleteCheckingAccount,
      createTransfer,
      deleteTransfer,
      deleteAccountTransfers,
      refreshCheckingAccounts,
      addCategory,
      updateCategory,
      deleteCategory,
      deleteCategories,
      categoriesByKind,
      getCategory,
      addSaving,
      updateSaving,
      deleteSaving,
      deleteSavings,
      addInvestment,
      updateInvestment,
      deleteInvestment,
      addContribution,
      deleteContribution,
      updateContribution,
      getInvestment,
    }),
    [
      loading,
      dataLoaded,
      visibleTransactions,
      transactions,
      categories,
      savings,
      investments,
      checkingAccounts,
      accountTransfers,
      selectedAccountId,
      activeAccount,
      budgets,
      addBudget,
      updateBudget,
      deleteBudget,
      deleteBudgets,
      services,
      dueServiceCycles,
      addService,
      updateService,
      toggleServiceActive,
      deleteService,
      payServiceCycle,
      refreshServices,
      addTransaction,
      importTransactions,
      updateTransaction,
      deleteTransaction,
      deleteTransactions,
      addCheckingAccount,
      updateCheckingAccount,
      deleteCheckingAccount,
      createTransfer,
      deleteTransfer,
      deleteAccountTransfers,
      refreshCheckingAccounts,
      addCategory,
      updateCategory,
      deleteCategory,
      deleteCategories,
      categoriesByKind,
      getCategory,
      addSaving,
      updateSaving,
      deleteSaving,
      deleteSavings,
      addInvestment,
      updateInvestment,
      deleteInvestment,
      addContribution,
      deleteContribution,
      updateContribution,
      getInvestment,
    ],
  )

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData() {
  const ctx = useContext(DataContext)
  if (!ctx) throw new Error("useData must be used within DataProvider")
  return ctx
}