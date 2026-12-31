"use client"

import { useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { LayoutGrid } from "lucide-react"

import { navItems, type NavItem } from "@/lib/nav"
import { cn } from "@/lib/utils"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { CurrencyToggle } from "@/components/layout/currency-toggle"
import { AccountMenu } from "@/components/layout/account-menu"

function BottomNavItem({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = item.icon
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-14 flex-1 flex-col items-center justify-center gap-1 px-1 py-1.5 text-[11px] font-medium transition-colors",
        active ? "text-primary" : "text-muted-foreground hover:text-foreground",
      )}
    >
      <span
        className={cn(
          "flex h-7 w-11 items-center justify-center rounded-full transition-colors",
          active && "bg-primary/10",
        )}
      >
        <Icon className="size-[18px]" />
      </span>
      <span className="max-w-full truncate leading-none">{item.shortLabel}</span>
    </Link>
  )
}

export function MobileNav() {
  const [open, setOpen] = useState(false)
  const pathname = usePathname()

  const primaryItems = navItems.filter((item) => item.mobilePrimary)
  const secondaryItems = navItems.filter((item) => !item.mobilePrimary)
  const isSecondaryActive = secondaryItems.some((item) => item.match(pathname))

  return (
    <nav
      aria-label="Navegación principal"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border/80 bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      {/* Mobile (< md): 4 primary items + "Más" sheet */}
      <div className="flex items-stretch justify-around md:hidden">
        {primaryItems.map((item) => (
          <BottomNavItem key={item.href} item={item} active={item.match(pathname)} />
        ))}

        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger
            render={
              <button
                type="button"
                aria-label="Más secciones y cuenta"
                className={cn(
                  "flex min-h-14 flex-1 flex-col items-center justify-center gap-1 px-1 py-1.5 text-[11px] font-medium transition-colors",
                  isSecondaryActive || open
                    ? "text-primary"
                    : "text-muted-foreground hover:text-foreground",
                )}
              />
            }
          >
            <span
              className={cn(
                "flex h-7 w-11 items-center justify-center rounded-full transition-colors",
                (isSecondaryActive || open) && "bg-primary/10",
              )}
            >
              <LayoutGrid className="size-[18px]" />
            </span>
            <span className="max-w-full truncate leading-none">Más</span>
          </SheetTrigger>

          <SheetContent
            side="bottom"
            overlayClassName="bottom-[calc(3.5rem+env(safe-area-inset-bottom)+1px)]"
            className="gap-4 rounded-t-2xl px-4 pb-4 pt-2.5 data-[side=bottom]:bottom-[calc(3.5rem+env(safe-area-inset-bottom)+1px)]"
          >
            <div className="mx-auto h-1 w-10 rounded-full bg-muted-foreground/20" aria-hidden />

            <SheetHeader className="p-0">
              <SheetTitle className="text-left text-base font-semibold">Más opciones</SheetTitle>
            </SheetHeader>

            <div className="grid grid-cols-3 gap-2">
              {secondaryItems.map((item) => {
                const active = item.match(pathname)
                const Icon = item.icon
                return (
                  <SheetClose
                    key={item.href}
                    nativeButton={false}
                    render={
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "flex flex-col items-center justify-center gap-2 rounded-xl border px-2 py-3.5 text-xs font-medium transition-colors",
                          active
                            ? "border-primary/40 bg-primary/10 text-primary"
                            : "border-border/70 bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
                        )}
                      >
                        <Icon className="size-5" />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    }
                  />
                )
              })}
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="px-0.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Moneda
              </span>
              <div className="rounded-xl border border-border/70 bg-muted/25 p-2">
                <CurrencyToggle
                  orientation="horizontal"
                  dropdownAlign="end"
                  className="w-full justify-between"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="px-0.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Cuenta
              </span>
              <AccountMenu variant="inline" onNavigate={() => setOpen(false)} />
            </div>
          </SheetContent>
        </Sheet>
      </div>

      {/* Tablet (md to < lg): all 7 items directly */}
      <div className="mx-auto hidden max-w-4xl items-stretch justify-around px-2 md:flex">
        {navItems.map((item) => (
          <BottomNavItem key={item.href} item={item} active={item.match(pathname)} />
        ))}
      </div>
    </nav>
  )
}
