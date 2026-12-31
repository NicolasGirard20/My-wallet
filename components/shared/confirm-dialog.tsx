"use client"

import { useState } from "react"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { LoadingDots } from "@/components/shared/loading-dots"

interface ConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  confirmLabel?: string
  loadingLabel?: string
  confirmVariant?: "default" | "destructive"
  loading?: boolean
  onConfirm: () => void | Promise<unknown>
  children?: React.ReactNode
}

function deriveLoadingLabel(confirmLabel: string): string {
  const lower = confirmLabel.trim().toLowerCase()
  if (lower.startsWith("eliminar")) return "Eliminando"
  if (lower.startsWith("guardar")) return "Guardando"
  if (lower.startsWith("confirmar")) return "Confirmando"
  if (lower.startsWith("agregar")) return "Agregando"
  if (lower.startsWith("crear")) return "Creando"
  if (lower.startsWith("actualizar")) return "Actualizando"
  return "Procesando"
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Eliminar",
  loadingLabel,
  confirmVariant = "destructive",
  loading = false,
  onConfirm,
  children,
}: ConfirmDialogProps) {
  const [submitting, setSubmitting] = useState(false)
  const isBusy = submitting || loading

  const handleOpenChange = (nextOpen: boolean) => {
    if (isBusy && !nextOpen) return
    onOpenChange(nextOpen)
  }

  const handleConfirm = async () => {
    if (isBusy) return
    setSubmitting(true)
    try {
      await onConfirm()
      onOpenChange(false)
    } catch {
      // Keep the dialog open so the user can see the error and retry or cancel
    } finally {
      setSubmitting(false)
    }
  }

  const activeLoadingLabel = loadingLabel ?? deriveLoadingLabel(confirmLabel)

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent showCloseButton={!isBusy}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        {children}
        <DialogFooter>
          <DialogClose render={<Button variant="outline" disabled={isBusy} />}>
            Cancelar
          </DialogClose>
          <Button
            variant={confirmVariant}
            disabled={isBusy}
            onClick={() => void handleConfirm()}
          >
            {isBusy ? <LoadingDots label={activeLoadingLabel} /> : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
