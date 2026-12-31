import { prisma } from "@/app/service/db"
import { sendServiceReminderEmail } from "@/app/service/email.service"
import {
  getActiveDueCyclesForReminder,
  round2,
  toCalendarDateKey,
  utcMidnightFromKey,
} from "@/lib/service-schedule"
import type {
  Currency,
  Service,
  ServiceCycle,
  ServiceFrequency,
  ServicePaymentSummary,
} from "@/lib/types"

const AMOUNT_EPSILON = 0.0001

export interface ServiceWithPayments extends Service {
  payments: ServicePaymentSummary[]
}

export interface DueServiceCycle extends ServiceCycle {
  serviceName: string
  categoryId: number | null
  checkingAccountId: number | null
}

export interface CreateServiceInput {
  name: string
  description?: string | null
  amount: number
  currency: Currency
  dueDate: Date | string
  isRecurring: boolean
  frequency?: ServiceFrequency | null
  isActive?: boolean
  categoryId?: number | null
  checkingAccountId?: number | null
}

export type UpdateServiceInput = Partial<CreateServiceInput>

export interface PayServiceCycleInput {
  userId: number
  serviceId: number
  cycleDate: Date | string
  amount: number
  date: Date | string
  categoryId?: number | null
  checkingAccountId?: number | null
}

export interface PayServiceCycleResult {
  payment: ServicePaymentSummary
  transactionId: number
  paidAmount: number
  remainingAmount: number
}

export type SendReminderResult =
  | { status: "sent" }
  | {
      status: "skipped"
      reason: "already_sent" | "not_found" | "inactive" | "already_paid"
    }

export interface ReminderRunSummary {
  checked: number
  sent: number
  skipped: number
  failed: number
}

const serviceInclude = {
  payments: {
    include: {
      transaction: {
        select: {
          id: true,
          amount: true,
          currency: true,
          date: true,
          checkingAccountId: true,
          description: true,
        },
      },
    },
    orderBy: { createdAt: "asc" as const },
  },
}

function isCurrency(value: unknown): value is Currency {
  return value === "USD" || value === "ARS"
}

function isServiceFrequency(value: unknown): value is ServiceFrequency {
  return (
    value === "once" ||
    value === "weekly" ||
    value === "monthly" ||
    value === "bimonthly" ||
    value === "yearly"
  )
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  )
}

function normalizeDateToUtcMidnight(date: Date | string): Date {
  return utcMidnightFromKey(toCalendarDateKey(date))
}

function parseTransactionDate(date: Date | string): Date {
  if (typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return utcMidnightFromKey(date)
  }
  const parsed = date instanceof Date ? date : new Date(date)
  if (Number.isNaN(parsed.getTime())) {
    throw new Error("Fecha de pago inválida")
  }
  return parsed
}

interface PrismaServicePaymentRecord {
  id: number
  serviceId: number
  cycleDate: Date
  transactionId: number
  transaction: {
    id: number
    amount: number
    currency: string
    date: Date
    checkingAccountId: number | null
    description: string
  } | null
}

interface PrismaServiceRecord {
  id: number
  name: string
  description: string | null
  amount: number
  currency: string
  dueDate: Date
  isRecurring: boolean
  frequency: string | null
  isActive: boolean
  categoryId: number | null
  checkingAccountId: number | null
  createdAt: Date
  updatedAt: Date
  payments: PrismaServicePaymentRecord[]
}

function mapPrismaPayment(
  payment: PrismaServicePaymentRecord,
): ServicePaymentSummary | null {
  if (!payment.transaction) return null
  return {
    id: payment.id,
    serviceId: payment.serviceId,
    cycleDate: payment.cycleDate.toISOString(),
    transactionId: payment.transactionId,
    amount: payment.transaction.amount,
    currency: (isCurrency(payment.transaction.currency)
      ? payment.transaction.currency
      : "ARS") as Currency,
    date: payment.transaction.date.toISOString(),
    checkingAccountId: payment.transaction.checkingAccountId ?? null,
    description: payment.transaction.description,
  }
}

function mapPrismaService(record: PrismaServiceRecord): ServiceWithPayments {
  const payments: ServicePaymentSummary[] = []
  for (const p of record.payments ?? []) {
    const mapped = mapPrismaPayment(p)
    if (mapped) payments.push(mapped)
  }

  return {
    id: record.id,
    name: record.name,
    description: record.description ?? null,
    amount: record.amount,
    currency: (isCurrency(record.currency) ? record.currency : "ARS") as Currency,
    dueDate: record.dueDate.toISOString(),
    isRecurring: record.isRecurring,
    frequency: isServiceFrequency(record.frequency) ? record.frequency : null,
    isActive: record.isActive,
    categoryId: record.categoryId ?? null,
    checkingAccountId: record.checkingAccountId ?? null,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    payments,
  }
}

interface DbLookupClient {
  category: {
    findFirst: typeof prisma.category.findFirst
  }
  checkingAccount: {
    findFirst: typeof prisma.checkingAccount.findFirst
  }
}

async function validateExpenseCategory(
  db: DbLookupClient,
  userId: number,
  categoryId: number,
) {
  const category = await db.category.findFirst({
    where: { id: categoryId, userId },
    select: { id: true, kind: true },
  })
  if (!category) {
    throw new Error("Categoría no encontrada")
  }
  if (category.kind !== "expense") {
    throw new Error("La categoría debe ser de tipo gasto")
  }
  return category
}

async function validateCheckingAccount(
  db: DbLookupClient,
  userId: number,
  checkingAccountId: number,
) {
  const account = await db.checkingAccount.findFirst({
    where: { id: checkingAccountId, userId },
    select: { id: true, currency: true },
  })
  if (!account) {
    throw new Error("Cuenta bancaria no encontrada")
  }
  return account
}

function normalizeFrequency(
  isRecurring: boolean,
  frequency?: ServiceFrequency | null,
): ServiceFrequency | null {
  if (!isRecurring) {
    return frequency === "once" ? "once" : null
  }
  if (!frequency || !isServiceFrequency(frequency) || frequency === "once") {
    throw new Error("Frecuencia de recurrencia inválida")
  }
  return frequency
}

export async function getServices(userId: number): Promise<ServiceWithPayments[]> {
  const records = await prisma.service.findMany({
    where: { userId },
    include: serviceInclude,
    orderBy: [{ isActive: "desc" }, { dueDate: "asc" }, { id: "asc" }],
  })
  return records.map(mapPrismaService)
}

export async function createService(
  userId: number,
  input: CreateServiceInput,
): Promise<ServiceWithPayments> {
  const name = input.name?.trim()
  if (!name) {
    throw new Error("El nombre del servicio es obligatorio")
  }
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error("El monto debe ser mayor a 0")
  }

  const dueDate = normalizeDateToUtcMidnight(input.dueDate)
  const isRecurring = Boolean(input.isRecurring)
  const frequency = normalizeFrequency(isRecurring, input.frequency)

  let categoryId: number | null = null
  if (input.categoryId !== undefined && input.categoryId !== null) {
    await validateExpenseCategory(prisma, userId, input.categoryId)
    categoryId = input.categoryId
  }

  let checkingAccountId: number | null = null
  let currency: Currency = input.currency
  if (input.checkingAccountId !== undefined && input.checkingAccountId !== null) {
    const account = await validateCheckingAccount(
      prisma,
      userId,
      input.checkingAccountId,
    )
    checkingAccountId = account.id
    currency = account.currency as Currency
  } else if (!isCurrency(currency)) {
    throw new Error("Moneda inválida")
  }

  const created = await prisma.service.create({
    data: {
      name,
      description: input.description?.trim() || null,
      amount: round2(input.amount),
      currency,
      dueDate,
      isRecurring,
      frequency,
      isActive: input.isActive ?? true,
      categoryId,
      checkingAccountId,
      userId,
    },
    include: serviceInclude,
  })

  return mapPrismaService(created)
}

export async function updateService(
  userId: number,
  id: number,
  input: UpdateServiceInput,
): Promise<ServiceWithPayments> {
  const existing = await prisma.service.findFirst({
    where: { id, userId },
  })
  if (!existing) {
    throw new Error("Servicio no encontrado")
  }

  const data: {
    name?: string
    description?: string | null
    amount?: number
    currency?: string
    dueDate?: Date
    isRecurring?: boolean
    frequency?: string | null
    isActive?: boolean
    categoryId?: number | null
    checkingAccountId?: number | null
  } = {}

  if (input.name !== undefined) {
    const trimmed = input.name.trim()
    if (!trimmed) {
      throw new Error("El nombre del servicio no puede estar vacío")
    }
    data.name = trimmed
  }

  if (input.description !== undefined) {
    data.description = input.description?.trim() || null
  }

  if (input.amount !== undefined) {
    if (!Number.isFinite(input.amount) || input.amount <= 0) {
      throw new Error("El monto debe ser mayor a 0")
    }
    data.amount = round2(input.amount)
  }

  if (input.dueDate !== undefined) {
    data.dueDate = normalizeDateToUtcMidnight(input.dueDate)
  }

  if (input.isActive !== undefined) {
    data.isActive = Boolean(input.isActive)
  }

  if (input.isRecurring !== undefined || input.frequency !== undefined) {
    const nextIsRecurring =
      input.isRecurring !== undefined
        ? Boolean(input.isRecurring)
        : existing.isRecurring
    const rawFreq =
      input.frequency !== undefined
        ? input.frequency
        : (existing.frequency as ServiceFrequency | null)
    data.isRecurring = nextIsRecurring
    data.frequency = normalizeFrequency(nextIsRecurring, rawFreq)
  }

  if (input.categoryId !== undefined) {
    if (input.categoryId === null) {
      data.categoryId = null
    } else {
      await validateExpenseCategory(prisma, userId, input.categoryId)
      data.categoryId = input.categoryId
    }
  }

  const effectiveCheckingAccountId =
    input.checkingAccountId !== undefined
      ? input.checkingAccountId
      : existing.checkingAccountId

  if (input.checkingAccountId !== undefined) {
    if (input.checkingAccountId === null) {
      data.checkingAccountId = null
    } else {
      const account = await validateCheckingAccount(
        prisma,
        userId,
        input.checkingAccountId,
      )
      data.checkingAccountId = account.id
      data.currency = account.currency
    }
  }

  if (effectiveCheckingAccountId !== null) {
    if (data.currency === undefined) {
      const account = await validateCheckingAccount(
        prisma,
        userId,
        effectiveCheckingAccountId,
      )
      data.currency = account.currency
    }
  } else if (input.currency !== undefined) {
    if (!isCurrency(input.currency)) {
      throw new Error("Moneda inválida")
    }
    data.currency = input.currency
  }

  const updated = await prisma.service.update({
    where: { id: existing.id },
    data,
    include: serviceInclude,
  })

  return mapPrismaService(updated)
}

export async function toggleServiceActive(
  userId: number,
  id: number,
  isActive: boolean,
): Promise<ServiceWithPayments> {
  const existing = await prisma.service.findFirst({
    where: { id, userId },
    select: { id: true },
  })
  if (!existing) {
    throw new Error("Servicio no encontrado")
  }

  const updated = await prisma.service.update({
    where: { id: existing.id },
    data: { isActive: Boolean(isActive) },
    include: serviceInclude,
  })
  return mapPrismaService(updated)
}

export async function deleteService(userId: number, id: number): Promise<void> {
  const existing = await prisma.service.findFirst({
    where: { id, userId },
    select: { id: true },
  })
  if (!existing) {
    throw new Error("Servicio no encontrado")
  }
  await prisma.service.delete({
    where: { id: existing.id },
  })
}

export async function getDueServiceCycles(
  userId: number,
  now: Date = new Date(),
): Promise<DueServiceCycle[]> {
  const records = await prisma.service.findMany({
    where: { userId, isActive: true },
    include: serviceInclude,
  })
  const services = records.map(mapPrismaService)
  const byId = new Map(services.map((s) => [s.id, s]))

  const dueCycles = getActiveDueCyclesForReminder(services, now)

  return dueCycles.map((cycle) => {
    const svc = byId.get(cycle.serviceId)
    return {
      ...cycle,
      serviceName: svc?.name ?? "",
      categoryId: svc?.categoryId ?? null,
      checkingAccountId: svc?.checkingAccountId ?? null,
    }
  })
}

export async function payServiceCycle(
  input: PayServiceCycleInput,
): Promise<PayServiceCycleResult> {
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error("El monto debe ser mayor a 0")
  }

  const cycleDateUtc = normalizeDateToUtcMidnight(input.cycleDate)
  const paymentDate = parseTransactionDate(input.date)
  const paymentAmount = round2(input.amount)

  return prisma.$transaction(async (tx) => {
    const service = await tx.service.findFirst({
      where: { id: input.serviceId, userId: input.userId },
    })
    if (!service) {
      throw new Error("Servicio no encontrado")
    }

    const existingPayments = await tx.servicePayment.findMany({
      where: {
        serviceId: service.id,
        userId: input.userId,
        cycleDate: cycleDateUtc,
      },
      include: {
        transaction: {
          select: {
            amount: true,
          },
        },
      },
    })

    const paid = round2(
      existingPayments.reduce(
        (sum, item) => sum + (item.transaction?.amount ?? 0),
        0,
      ),
    )
    const remaining = round2(service.amount - paid)

    if (input.amount > remaining + AMOUNT_EPSILON) {
      throw new Error("El monto supera el saldo restante del ciclo")
    }

    const categoryId =
      input.categoryId !== undefined ? input.categoryId : service.categoryId
    if (!categoryId) {
      throw new Error(
        "Debes seleccionar una categoría de gasto para registrar el pago",
      )
    }
    await validateExpenseCategory(tx, input.userId, categoryId)

    const checkingAccountId =
      input.checkingAccountId !== undefined
        ? input.checkingAccountId
        : service.checkingAccountId

    let currency: Currency = (
      isCurrency(service.currency) ? service.currency : "ARS"
    ) as Currency

    if (checkingAccountId !== null && checkingAccountId !== undefined) {
      const account = await validateCheckingAccount(
        tx,
        input.userId,
        checkingAccountId,
      )
      if (account.currency !== currency) {
        throw new Error(
          "La moneda de la cuenta bancaria no coincide con la moneda del servicio",
        )
      }
      currency = account.currency as Currency
    }

    const description = `Pago de servicio: ${service.name}`

    const transaction = await tx.transaction.create({
      data: {
        kind: "expense",
        description,
        date: paymentDate,
        amount: paymentAmount,
        currency,
        categoryId,
        checkingAccountId: checkingAccountId ?? null,
        userId: input.userId,
      },
    })

    const createdPayment = await tx.servicePayment.create({
      data: {
        serviceId: service.id,
        cycleDate: cycleDateUtc,
        transactionId: transaction.id,
        userId: input.userId,
      },
    })

    const paidAmount = round2(paid + paymentAmount)
    const remainingAmount = Math.max(0, round2(service.amount - paidAmount))

    return {
      payment: {
        id: createdPayment.id,
        serviceId: createdPayment.serviceId,
        cycleDate: createdPayment.cycleDate.toISOString(),
        transactionId: transaction.id,
        amount: transaction.amount,
        currency: transaction.currency as Currency,
        date: transaction.date.toISOString(),
        checkingAccountId: transaction.checkingAccountId ?? null,
        description: transaction.description,
      },
      transactionId: transaction.id,
      paidAmount,
      remainingAmount,
    }
  })
}

export async function sendReminderIfNeeded(
  serviceId: number,
  cycleDate: Date | string,
): Promise<SendReminderResult> {
  const cycleDateUtc = normalizeDateToUtcMidnight(cycleDate)

  const existingLog = await prisma.serviceReminderLog.findUnique({
    where: {
      serviceId_cycleDate: {
        serviceId,
        cycleDate: cycleDateUtc,
      },
    },
  })
  if (existingLog) {
    return { status: "skipped", reason: "already_sent" }
  }

  const service = await prisma.service.findUnique({
    where: { id: serviceId },
    include: {
      user: { select: { email: true, name: true } },
      payments: {
        where: { cycleDate: cycleDateUtc },
        include: {
          transaction: { select: { amount: true } },
        },
      },
    },
  })

  if (!service) {
    return { status: "skipped", reason: "not_found" }
  }
  if (!service.isActive) {
    return { status: "skipped", reason: "inactive" }
  }

  const paid = round2(
    service.payments.reduce(
      (sum, item) => sum + (item.transaction?.amount ?? 0),
      0,
    ),
  )
  const remaining = Math.max(0, round2(service.amount - paid))
  if (remaining <= AMOUNT_EPSILON) {
    return { status: "skipped", reason: "already_paid" }
  }

  // Send email BEFORE inserting the log so SMTP failures remain retryable.
  await sendServiceReminderEmail({
    to: service.user.email,
    userName: service.user.name,
    serviceName: service.name,
    amount: remaining,
    currency: (isCurrency(service.currency) ? service.currency : "ARS") as Currency,
    dueDateIso: cycleDateUtc.toISOString(),
  })

  try {
    await prisma.serviceReminderLog.create({
      data: {
        serviceId: service.id,
        cycleDate: cycleDateUtc,
      },
    })
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return { status: "skipped", reason: "already_sent" }
    }
    throw error
  }

  return { status: "sent" }
}

export async function sendAllDueServiceReminders(
  now: Date = new Date(),
): Promise<ReminderRunSummary> {
  const records = await prisma.service.findMany({
    where: { isActive: true },
    include: serviceInclude,
  })

  const services = records.map(mapPrismaService)
  const dueCycles = getActiveDueCyclesForReminder(services, now)

  const summary: ReminderRunSummary = {
    checked: 0,
    sent: 0,
    skipped: 0,
    failed: 0,
  }

  for (const cycle of dueCycles) {
    summary.checked += 1
    try {
      const result = await sendReminderIfNeeded(cycle.serviceId, cycle.cycleDate)
      if (result.status === "sent") {
        summary.sent += 1
      } else {
        summary.skipped += 1
      }
    } catch (error) {
      summary.failed += 1
      const message = error instanceof Error ? error.message : "Error desconocido"
      console.error(
        `Error enviando recordatorio de servicio id=${cycle.serviceId} ciclo=${cycle.cycleDate}: ${message}`,
      )
    }
  }

  return summary
}
