"use client"

import { TransferenciasKindView } from "@/components/transferencias/transferencias-kind-view"

export default function IngresosPage() {
  return (
    <TransferenciasKindView
      kind="income"
      description="Seguimiento de ingresos del período actual."
      newLabel="Nuevo ingreso"
    />
  )
}
