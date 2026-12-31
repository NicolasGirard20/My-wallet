"use server"

import { requireSession } from "@/app/lib/session"
import { logger } from "@/app/imports/dev"
import * as service from "@/app/service/service.service"
import type {
  CreateServiceInput,
  DueServiceCycle,
  PayServiceCycleInput,
  PayServiceCycleResult,
  ServiceWithPayments,
  UpdateServiceInput,
} from "@/app/service/service.service"
import {
  isDateInCycleWindow,
  REMINDER_WINDOW_DAYS,
} from "@/lib/service-schedule"

export interface CreateServiceActionResult extends ServiceWithPayments {
  reminderWarning?: string
}

export async function getServicesAction(): Promise<ServiceWithPayments[]> {
  try {
    const session = await requireSession()
    return await service.getServices(session.userId)
  } catch (error) {
    logger.error("getServicesAction failed:", error)
    throw new Error("Error al obtener los servicios")
  }
}

export async function getDueServicesAction(): Promise<DueServiceCycle[]> {
  try {
    const session = await requireSession()
    return await service.getDueServiceCycles(session.userId)
  } catch (error) {
    logger.error("getDueServicesAction failed:", error)
    throw new Error("Error al obtener los servicios próximos a vencer")
  }
}

export async function createServiceAction(
  data: CreateServiceInput,
): Promise<CreateServiceActionResult> {
  try {
    const session = await requireSession()
    const created = await service.createService(session.userId, data)

    let reminderWarning: string | undefined
    if (
      created.isActive &&
      isDateInCycleWindow(new Date(), created.dueDate, REMINDER_WINDOW_DAYS)
    ) {
      try {
        await service.sendReminderIfNeeded(created.id, created.dueDate)
      } catch (reminderError) {
        logger.error("createServiceAction reminder failed:", reminderError)
        reminderWarning =
          "El servicio fue creado, pero no se pudo enviar el recordatorio por correo."
      }
    }

    return reminderWarning ? { ...created, reminderWarning } : created
  } catch (error) {
    logger.error("createServiceAction failed:", error)
    if (error instanceof Error) {
      throw error
    }
    throw new Error("Error al crear el servicio")
  }
}

export async function updateServiceAction(
  id: number,
  data: UpdateServiceInput,
): Promise<ServiceWithPayments> {
  try {
    const session = await requireSession()
    if (!id || typeof id !== "number") throw new Error("ID inválido")
    return await service.updateService(session.userId, id, data)
  } catch (error) {
    logger.error("updateServiceAction failed:", error)
    if (error instanceof Error) {
      throw error
    }
    throw new Error("Error al actualizar el servicio")
  }
}

export async function toggleServiceActiveAction(
  id: number,
  isActive: boolean,
): Promise<ServiceWithPayments> {
  try {
    const session = await requireSession()
    if (!id || typeof id !== "number") throw new Error("ID inválido")
    return await service.toggleServiceActive(session.userId, id, isActive)
  } catch (error) {
    logger.error("toggleServiceActiveAction failed:", error)
    if (error instanceof Error) {
      throw error
    }
    throw new Error("Error al actualizar el estado del servicio")
  }
}

export async function deleteServiceAction(
  id: number,
): Promise<{ success: boolean }> {
  try {
    const session = await requireSession()
    if (!id || typeof id !== "number") throw new Error("ID inválido")
    await service.deleteService(session.userId, id)
    return { success: true }
  } catch (error) {
    logger.error("deleteServiceAction failed:", error)
    if (error instanceof Error) {
      throw error
    }
    throw new Error("Error al eliminar el servicio")
  }
}

export async function payServiceCycleAction(
  input: Omit<PayServiceCycleInput, "userId">,
): Promise<PayServiceCycleResult> {
  try {
    const session = await requireSession()
    if (!input.serviceId || typeof input.serviceId !== "number") {
      throw new Error("ID de servicio inválido")
    }
    return await service.payServiceCycle({
      ...input,
      userId: session.userId,
    })
  } catch (error) {
    logger.error("payServiceCycleAction failed:", error)
    if (error instanceof Error) {
      throw error
    }
    throw new Error("Error al registrar el pago del servicio")
  }
}
