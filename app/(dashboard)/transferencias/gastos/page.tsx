"use client"

import { TransferenciasKindView } from "@/components/transferencias/transferencias-kind-view"

export default function GastosPage() {
  return (
    <TransferenciasKindView
      kind="expense"
      description="Revisá tus gastos por categoría y fecha."
      newLabel="Nuevo gasto"
    />
  )
}
