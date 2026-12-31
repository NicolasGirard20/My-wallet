"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { Loader2, Wallet } from "lucide-react"
import { toast } from "sonner"

import { useAuth } from "@/context/auth-context"
import { useData } from "@/context/data-context"
import { Sidebar } from "@/components/layout/sidebar"
import { MobileNav } from "@/components/layout/mobile-nav"
import { CheckingAccountSelector } from "@/components/layout/checking-account-selector"
import { CurrencyToggle } from "@/components/layout/currency-toggle"
import { AccountMenu } from "@/components/layout/account-menu"
import { FloatingQuickCreate } from "@/components/layout/floating-quick-create"
import { FloatingCalculator } from "@/components/calculator/floating-calculator"
import { ServiceDuePrompt } from "@/components/servicios/service-due-prompt"

const WELCOME_STORAGE_KEY = "mywallet_pending_welcome"

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const { isAuthenticated, hydrated } = useAuth()
  const { dataLoaded } = useData()

  useEffect(() => {
    if (hydrated && !isAuthenticated) router.replace("/login")
  }, [hydrated, isAuthenticated, router])

  useEffect(() => {
    if (!hydrated || !isAuthenticated || !dataLoaded) return
    try {
      if (window.sessionStorage.getItem(WELCOME_STORAGE_KEY) === "1") {
        window.sessionStorage.removeItem(WELCOME_STORAGE_KEY)
        toast.success("Bienvenido a My Wallet")
      }
    } catch {
      // ignore storage errors
    }
  }, [hydrated, isAuthenticated, dataLoaded])

  if (!hydrated || !isAuthenticated || !dataLoaded) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-background">
        <span className="flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
          <Wallet className="size-6 animate-pulse" />
        </span>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          <span>{isAuthenticated ? "Cargando tus datos..." : "Verificando sesión..."}</span>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-dvh bg-background">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top panel header */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b bg-background/95 px-4 py-2.5 backdrop-blur">
          <div className="flex items-center gap-2 sm:gap-3">
            <span className="flex items-center gap-2 font-semibold lg:hidden">
              <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <Wallet className="size-4" />
              </span>
              <span className="hidden sm:inline">My Wallet</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-2 md:flex lg:hidden">
              <CurrencyToggle orientation="horizontal" showRate={false} />
              <AccountMenu align="end" />
            </div>
            <CheckingAccountSelector />
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-4 pb-24 sm:p-6 sm:pb-24 lg:p-8">
          {children}
        </main>
      </div>
      <MobileNav />
      <FloatingQuickCreate />
      <FloatingCalculator />
      <ServiceDuePrompt />
    </div>
  )
}
