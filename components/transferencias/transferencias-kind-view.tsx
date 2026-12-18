"use client"

import { useState } from "react"
import { CirclePlus } from "lucide-react"

import { TransactionForm } from "@/components/transferencias/transaction-form"
import {
  CategoryFilterDropdown,
  TransactionTable,
} from "@/components/transferencias/transaction-table"
import { Button } from "@/components/ui/button"
import type { Transaction, TransactionKind } from "@/lib/types"

export function TransferenciasKindView({
  kind,
  description,
  newLabel,
}: {
  kind: TransactionKind
  description: string
  newLabel: string
}) {
  const [openForm, setOpenForm] = useState(false)
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [selectedCategories, setSelectedCategories] = useState<Set<number>>(new Set())

  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-sm text-muted-foreground">{description}</div>
        <div className="flex w-full sm:w-auto flex-wrap items-center gap-2">
          <CategoryFilterDropdown
            kind={kind}
            selectedCategories={selectedCategories}
            onChange={setSelectedCategories}
            className="flex-1 sm:w-48 sm:flex-initial justify-between gap-2"
          />
          <Button
            className="flex-1 sm:flex-initial"
            onClick={() => {
              setEditing(null)
              setOpenForm(true)
            }}
          >
            <CirclePlus className="size-4" data-icon="inline-start" />
            {newLabel}
          </Button>
        </div>
      </div>

      <TransactionTable
        kind={kind}
        selectedCategories={selectedCategories}
        onEdit={(tx) => {
          setEditing(tx)
          setOpenForm(true)
        }}
      />

      <TransactionForm
        kind={kind}
        open={openForm}
        editing={editing}
        onOpenChange={(next) => {
          setOpenForm(next)
          if (!next) setEditing(null)
        }}
      />
    </>
  )
}
