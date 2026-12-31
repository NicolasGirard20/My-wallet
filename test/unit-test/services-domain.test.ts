import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  buildServiceCycles,
  getActiveDueCyclesForReminder,
  getCyclesInMonth,
  getCycleWindow,
  getDueOccurrenceKeysInRange,
  getNextDueCycleForReminder,
  isDateInCycleWindow,
  toArgentinaDateKey,
  utcMidnightFromKey,
  type ServiceScheduleInput,
} from "@/lib/service-schedule"

const mocks = vi.hoisted(() => ({
  serviceFindFirst: vi.fn(),
  serviceFindMany: vi.fn(),
  serviceFindUnique: vi.fn(),
  servicePaymentFindMany: vi.fn(),
  servicePaymentCreate: vi.fn(),
  transactionCreate: vi.fn(),
  categoryFindFirst: vi.fn(),
  checkingAccountFindFirst: vi.fn(),
  reminderLogFindUnique: vi.fn(),
  reminderLogCreate: vi.fn(),
  sendServiceReminderEmail: vi.fn(),
}))

vi.mock("@/app/service/db", () => {
  const tx = {
    service: {
      findFirst: mocks.serviceFindFirst,
    },
    servicePayment: {
      findMany: mocks.servicePaymentFindMany,
      create: mocks.servicePaymentCreate,
    },
    transaction: {
      create: mocks.transactionCreate,
    },
    category: {
      findFirst: mocks.categoryFindFirst,
    },
    checkingAccount: {
      findFirst: mocks.checkingAccountFindFirst,
    },
  }

  return {
    prisma: {
      ...tx,
      service: {
        findFirst: mocks.serviceFindFirst,
        findMany: mocks.serviceFindMany,
        findUnique: mocks.serviceFindUnique,
      },
      serviceReminderLog: {
        findUnique: mocks.reminderLogFindUnique,
        create: mocks.reminderLogCreate,
      },
      $transaction: vi.fn(async (callback: (client: typeof tx) => unknown) =>
        callback(tx),
      ),
    },
  }
})

vi.mock("@/app/service/email.service", () => ({
  sendServiceReminderEmail: mocks.sendServiceReminderEmail,
}))

import {
  payServiceCycle,
  sendReminderIfNeeded,
} from "@/app/service/service.service"
import { GET as cronGet } from "@/app/api/cron/services-reminder/route"

function makeService(
  overrides: Partial<ServiceScheduleInput> = {},
): ServiceScheduleInput {
  return {
    id: 1,
    amount: 10000,
    currency: "ARS",
    dueDate: "2026-01-31T00:00:00.000Z",
    isRecurring: true,
    frequency: "monthly",
    isActive: true,
    payments: [],
    ...overrides,
  }
}

describe("lib/service-schedule", () => {
  it("converts instants to America/Argentina/Buenos_Aires date keys", () => {
    // 2026-05-01 02:00 UTC is 2026-04-30 23:00 ART (UTC-3)
    expect(toArgentinaDateKey(new Date("2026-05-01T02:00:00.000Z"))).toBe(
      "2026-04-30",
    )
    // 2026-05-01 12:00 UTC is 2026-05-01 09:00 ART (cron execution time)
    expect(toArgentinaDateKey(new Date("2026-05-01T12:00:00.000Z"))).toBe(
      "2026-05-01",
    )
    expect(utcMidnightFromKey("2026-04-30").toISOString()).toBe(
      "2026-04-30T00:00:00.000Z",
    )
  })

  it("clamps monthly days 29/30/31 to month end and restores anchor day in longer months", () => {
    const monthly31 = makeService({
      dueDate: "2026-01-31",
      frequency: "monthly",
    })
    expect(
      getDueOccurrenceKeysInRange(monthly31, "2026-01-01", "2026-05-31"),
    ).toEqual([
      "2026-01-31",
      "2026-02-28",
      "2026-03-31",
      "2026-04-30",
      "2026-05-31",
    ])

    const monthly30 = makeService({
      dueDate: "2026-01-30",
      frequency: "monthly",
    })
    expect(
      getDueOccurrenceKeysInRange(monthly30, "2026-01-01", "2026-04-30"),
    ).toEqual(["2026-01-30", "2026-02-28", "2026-03-30", "2026-04-30"])

    const monthly29Leap = makeService({
      dueDate: "2024-01-29",
      frequency: "monthly",
    })
    expect(
      getDueOccurrenceKeysInRange(monthly29Leap, "2024-01-01", "2024-03-31"),
    ).toEqual(["2024-01-29", "2024-02-29", "2024-03-29"])

    const monthly31Leap = makeService({
      dueDate: "2024-01-31",
      frequency: "monthly",
    })
    expect(
      getDueOccurrenceKeysInRange(monthly31Leap, "2024-01-01", "2024-03-31"),
    ).toEqual(["2024-01-31", "2024-02-29", "2024-03-31"])
  })

  it("computes bimonthly occurrences with month-end clamping", () => {
    const dec31 = makeService({
      dueDate: "2025-12-31",
      frequency: "bimonthly",
    })
    expect(
      getDueOccurrenceKeysInRange(dec31, "2025-12-01", "2026-06-30"),
    ).toEqual(["2025-12-31", "2026-02-28", "2026-04-30", "2026-06-30"])
  })

  it("evaluates the inclusive 7-day reminder window [cycleDate - 7d, cycleDate]", () => {
    const window = getCycleWindow("2026-05-15")
    expect(window.startKey).toBe("2026-05-08")
    expect(window.endKey).toBe("2026-05-15")

    expect(isDateInCycleWindow("2026-05-07T12:00:00.000Z", "2026-05-15")).toBe(
      false,
    )
    expect(isDateInCycleWindow("2026-05-08T12:00:00.000Z", "2026-05-15")).toBe(
      true,
    )
    expect(isDateInCycleWindow("2026-05-15T12:00:00.000Z", "2026-05-15")).toBe(
      true,
    )
    expect(isDateInCycleWindow("2026-05-16T12:00:00.000Z", "2026-05-15")).toBe(
      false,
    )
  })

  it("calculates paidAmount, remainingAmount, and all cycle statuses", () => {
    const service = makeService({
      id: 10,
      amount: 1000,
      dueDate: "2026-05-10",
      frequency: "monthly",
      payments: [
        {
          id: 1,
          serviceId: 10,
          cycleDate: "2026-05-10T00:00:00.000Z",
          transactionId: 101,
          transaction: {
            amount: 400,
            currency: "ARS",
            date: "2026-05-05T00:00:00.000Z",
          },
        },
      ],
    })

    // Partial payment
    const [partial] = buildServiceCycles(
      service,
      "2026-05-01",
      "2026-05-31",
      "2026-05-06T12:00:00.000Z",
    )
    expect(partial.paidAmount).toBe(400)
    expect(partial.remainingAmount).toBe(600)
    expect(partial.status).toBe("partial")

    // Paid in full
    const paidService = makeService({
      id: 10,
      amount: 1000,
      dueDate: "2026-05-10",
      frequency: "monthly",
      payments: [
        {
          id: 1,
          serviceId: 10,
          cycleDate: "2026-05-10T00:00:00.000Z",
          transactionId: 101,
          transaction: { amount: 400 },
        },
        {
          id: 2,
          serviceId: 10,
          cycleDate: "2026-05-10T00:00:00.000Z",
          transactionId: 102,
          transaction: { amount: 600 },
        },
      ],
    })
    const [paid] = buildServiceCycles(
      paidService,
      "2026-05-01",
      "2026-05-31",
      "2026-05-06T12:00:00.000Z",
    )
    expect(paid.paidAmount).toBe(1000)
    expect(paid.remainingAmount).toBe(0)
    expect(paid.status).toBe("paid")

    // Overdue
    const unpaid = makeService({
      id: 11,
      amount: 500,
      dueDate: "2026-05-10",
      frequency: "monthly",
    })
    expect(
      buildServiceCycles(
        unpaid,
        "2026-05-01",
        "2026-05-31",
        "2026-05-11T12:00:00.000Z",
      )[0].status,
    ).toBe("overdue")

    // Due soon
    expect(
      buildServiceCycles(
        unpaid,
        "2026-05-01",
        "2026-05-31",
        "2026-05-03T12:00:00.000Z",
      )[0].status,
    ).toBe("due_soon")

    // Upcoming
    expect(
      buildServiceCycles(
        unpaid,
        "2026-05-01",
        "2026-05-31",
        "2026-05-02T12:00:00.000Z",
      )[0].status,
    ).toBe("upcoming")

    // Paused
    const paused = makeService({
      id: 12,
      amount: 500,
      dueDate: "2026-05-10",
      frequency: "monthly",
      isActive: false,
    })
    expect(
      buildServiceCycles(
        paused,
        "2026-05-01",
        "2026-05-31",
        "2026-05-10T12:00:00.000Z",
      )[0].status,
    ).toBe("paused")
  })

  it("returns sorted ServiceCycle entries for a month via getCyclesInMonth", () => {
    const services = [
      makeService({
        id: 2,
        amount: 200,
        dueDate: "2026-05-20",
        isRecurring: false,
        frequency: "once",
      }),
      makeService({
        id: 1,
        amount: 100,
        dueDate: "2026-05-05",
        isRecurring: true,
        frequency: "weekly",
      }),
    ]

    const cycles = getCyclesInMonth(services, 2026, 5, "2026-05-01T12:00:00.000Z")
    expect(cycles.map((c) => `${c.serviceId}:${c.cycleDate.slice(0, 10)}`)).toEqual([
      "1:2026-05-05",
      "1:2026-05-12",
      "1:2026-05-19",
      "2:2026-05-20",
      "1:2026-05-26",
    ])

    expect(cycles[0]).toMatchObject({
      serviceId: 1,
      cycleDate: "2026-05-05T00:00:00.000Z",
      expectedAmount: 100,
      paidAmount: 0,
      remainingAmount: 100,
      currency: "ARS",
      status: "due_soon",
      payments: [],
    })
  })

  it("finds active unpaid cycles due in [today, today + 7d] for cron reminders", () => {
    const services = [
      makeService({
        id: 1,
        dueDate: "2026-05-12",
        isRecurring: false,
        frequency: "once",
      }),
      makeService({
        id: 2,
        dueDate: "2026-05-13",
        isRecurring: false,
        frequency: "once",
      }),
      makeService({
        id: 3,
        dueDate: "2026-05-10",
        isRecurring: false,
        frequency: "once",
        isActive: false,
      }),
    ]

    const due = getActiveDueCyclesForReminder(services, "2026-05-05T12:00:00.000Z")
    expect(due.map((c) => c.serviceId)).toEqual([1])
    expect(
      getNextDueCycleForReminder(services[0], "2026-05-05T12:00:00.000Z")?.cycleDate,
    ).toBe("2026-05-12T00:00:00.000Z")
    expect(
      getNextDueCycleForReminder(services[1], "2026-05-05T12:00:00.000Z"),
    ).toBeNull()
  })
})

describe("payServiceCycle", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("accepts a partial payment and creates linked transaction and servicePayment", async () => {
    mocks.serviceFindFirst.mockResolvedValue({
      id: 7,
      name: "Internet Fibra",
      amount: 10000,
      currency: "ARS",
      categoryId: 3,
      checkingAccountId: 5,
      userId: 1,
    })
    mocks.servicePaymentFindMany.mockResolvedValue([
      { transaction: { amount: 2500 } },
    ])
    mocks.categoryFindFirst.mockResolvedValue({ id: 3, kind: "expense" })
    mocks.checkingAccountFindFirst.mockResolvedValue({ id: 5, currency: "ARS" })
    mocks.transactionCreate.mockResolvedValue({
      id: 99,
      amount: 4000,
      currency: "ARS",
      date: new Date("2026-05-08T00:00:00.000Z"),
      checkingAccountId: 5,
      description: "Pago de servicio: Internet Fibra",
    })
    mocks.servicePaymentCreate.mockResolvedValue({
      id: 42,
      serviceId: 7,
      cycleDate: new Date("2026-05-10T00:00:00.000Z"),
      transactionId: 99,
      userId: 1,
    })

    const result = await payServiceCycle({
      userId: 1,
      serviceId: 7,
      cycleDate: "2026-05-10",
      amount: 4000,
      date: "2026-05-08",
    })

    expect(mocks.transactionCreate).toHaveBeenCalledWith({
      data: {
        kind: "expense",
        description: "Pago de servicio: Internet Fibra",
        date: new Date("2026-05-08T00:00:00.000Z"),
        amount: 4000,
        currency: "ARS",
        categoryId: 3,
        checkingAccountId: 5,
        userId: 1,
      },
    })
    expect(mocks.servicePaymentCreate).toHaveBeenCalledWith({
      data: {
        serviceId: 7,
        cycleDate: new Date("2026-05-10T00:00:00.000Z"),
        transactionId: 99,
        userId: 1,
      },
    })
    expect(result.paidAmount).toBe(6500)
    expect(result.remainingAmount).toBe(3500)
  })

  it("rejects payments exceeding the remaining balance of the cycle", async () => {
    mocks.serviceFindFirst.mockResolvedValue({
      id: 7,
      name: "Internet Fibra",
      amount: 10000,
      currency: "ARS",
      categoryId: 3,
      checkingAccountId: null,
      userId: 1,
    })
    mocks.servicePaymentFindMany.mockResolvedValue([
      { transaction: { amount: 6500 } },
    ])

    await expect(
      payServiceCycle({
        userId: 1,
        serviceId: 7,
        cycleDate: "2026-05-10",
        amount: 3600,
        date: "2026-05-08",
      }),
    ).rejects.toThrow("El monto supera el saldo restante del ciclo")

    expect(mocks.transactionCreate).not.toHaveBeenCalled()
    expect(mocks.servicePaymentCreate).not.toHaveBeenCalled()
  })

  it("recalculates remaining balance after a linked transaction is deleted", async () => {
    mocks.serviceFindFirst.mockResolvedValue({
      id: 7,
      name: "Internet Fibra",
      amount: 10000,
      currency: "ARS",
      categoryId: 3,
      checkingAccountId: null,
      userId: 1,
    })
    mocks.categoryFindFirst.mockResolvedValue({ id: 3, kind: "expense" })

    // Transaction deleted (onDelete: Cascade removes ServicePayment row)
    mocks.servicePaymentFindMany.mockResolvedValue([])
    mocks.transactionCreate.mockResolvedValue({
      id: 105,
      amount: 10000,
      currency: "ARS",
      date: new Date("2026-05-09T00:00:00.000Z"),
      checkingAccountId: null,
      description: "Pago de servicio: Internet Fibra",
    })
    mocks.servicePaymentCreate.mockResolvedValue({
      id: 43,
      serviceId: 7,
      cycleDate: new Date("2026-05-10T00:00:00.000Z"),
      transactionId: 105,
      userId: 1,
    })

    const result = await payServiceCycle({
      userId: 1,
      serviceId: 7,
      cycleDate: "2026-05-10",
      amount: 10000,
      date: "2026-05-09",
    })

    expect(result.paidAmount).toBe(10000)
    expect(result.remainingAmount).toBe(0)
  })
})

describe("sendReminderIfNeeded", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("does not insert a reminder log when SMTP fails", async () => {
    mocks.reminderLogFindUnique.mockResolvedValue(null)
    mocks.serviceFindUnique.mockResolvedValue({
      id: 1,
      name: "Luz",
      amount: 5000,
      currency: "ARS",
      isActive: true,
      user: { email: "nico@example.com", name: "Nico" },
      payments: [],
    })
    mocks.sendServiceReminderEmail.mockRejectedValue(new Error("SMTP down"))

    await expect(sendReminderIfNeeded(1, "2026-05-10")).rejects.toThrow(
      "SMTP down",
    )
    expect(mocks.reminderLogCreate).not.toHaveBeenCalled()
  })

  it("skips when a log already exists for (serviceId, cycleDate)", async () => {
    mocks.reminderLogFindUnique.mockResolvedValue({ id: 1 })
    const result = await sendReminderIfNeeded(1, "2026-05-10")
    expect(result).toEqual({ status: "skipped", reason: "already_sent" })
    expect(mocks.sendServiceReminderEmail).not.toHaveBeenCalled()
  })
})

describe("GET /api/cron/services-reminder", () => {
  const originalSecret = process.env.CRON_SECRET

  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    if (originalSecret === undefined) {
      delete process.env.CRON_SECRET
    } else {
      process.env.CRON_SECRET = originalSecret
    }
  })

  it("returns 500 when CRON_SECRET is unset", async () => {
    delete process.env.CRON_SECRET
    const req = new Request("http://localhost/api/cron/services-reminder")
    const res = await cronGet(req)
    expect(res.status).toBe(500)
  })

  it("returns 401 when Authorization header is missing or invalid", async () => {
    process.env.CRON_SECRET = "super-secret-token"

    const missing = await cronGet(
      new Request("http://localhost/api/cron/services-reminder"),
    )
    expect(missing.status).toBe(401)

    const wrongLength = await cronGet(
      new Request("http://localhost/api/cron/services-reminder", {
        headers: { authorization: "Bearer short" },
      }),
    )
    expect(wrongLength.status).toBe(401)

    const wrongValue = await cronGet(
      new Request("http://localhost/api/cron/services-reminder", {
        headers: { authorization: "Bearer super-secret-tokeN" },
      }),
    )
    expect(wrongValue.status).toBe(401)
  })

  it("returns 200 with summary when CRON_SECRET matches", async () => {
    process.env.CRON_SECRET = "super-secret-token"
    mocks.serviceFindMany.mockResolvedValue([])

    const res = await cronGet(
      new Request("http://localhost/api/cron/services-reminder", {
        headers: { authorization: "Bearer super-secret-token" },
      }),
    )
    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toEqual({
      checked: 0,
      sent: 0,
      skipped: 0,
      failed: 0,
    })
  })
})
