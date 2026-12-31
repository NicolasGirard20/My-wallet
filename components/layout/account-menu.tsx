"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { ChevronsUpDown, KeyRound, LogOut, Settings, Users } from "lucide-react"
import { toast } from "sonner"

import { useAuth } from "@/context/auth-context"
import { SettingsDialog } from "@/components/layout/settings-dialog"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

interface AccountMenuProps {
  align?: "start" | "end"
  onNavigate?: () => void
  showUserInfo?: boolean
  variant?: "dropdown" | "inline"
  className?: string
}

export function AccountMenu({
  align = "end",
  onNavigate,
  showUserInfo = false,
  variant = "dropdown",
  className,
}: AccountMenuProps) {
  const router = useRouter()
  const { username, isAdmin, logout, changePassword } = useAuth()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [submitting, setSubmitting] = useState(false)

  const initials = (username ?? "U").slice(0, 2).toUpperCase()

  function handleLogout() {
    onNavigate?.()
    logout()
    router.replace("/login")
  }

  function openPasswordDialog() {
    setSettingsOpen(false)
    setCurrentPassword("")
    setNewPassword("")
    setConfirmPassword("")
    setPasswordOpen(true)
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault()
    if (newPassword.length < 6) {
      toast.error("La nueva contraseña debe tener al menos 6 caracteres")
      return
    }
    if (newPassword !== confirmPassword) {
      toast.error("Las contraseñas no coinciden")
      return
    }

    setSubmitting(true)
    const result = await changePassword(currentPassword, newPassword)
    setSubmitting(false)

    if (!result.ok) {
      toast.error(result.error ?? "No se pudo cambiar la contraseña")
      return
    }

    setPasswordOpen(false)
    toast.success("Contraseña actualizada. Iniciá sesión de nuevo.")
    onNavigate?.()
    router.replace("/login")
  }

  return (
    <>
      {variant === "inline" ? (
        <div
          className={cn(
            "overflow-hidden rounded-xl border border-border/70 bg-card",
            className,
          )}
        >
          <div className="flex items-center gap-3 border-b border-border/60 bg-muted/25 px-3 py-2.5">
            <Avatar className="size-9 shrink-0">
              <AvatarFallback className="bg-primary/10 text-primary text-sm font-semibold">
                {initials}
              </AvatarFallback>
            </Avatar>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-medium leading-tight text-foreground">
                {username ?? "Usuario"}
              </span>
              <span className="truncate text-xs text-muted-foreground">
                Cuenta personal
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-2">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="flex items-center justify-center gap-2 rounded-lg border border-border/60 bg-background px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              <Settings className="size-3.5 text-muted-foreground" />
              <span className="truncate">Configuración</span>
            </button>
            <button
              type="button"
              onClick={openPasswordDialog}
              className="flex items-center justify-center gap-2 rounded-lg border border-border/60 bg-background px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              <KeyRound className="size-3.5 text-muted-foreground" />
              <span className="truncate">Contraseña</span>
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  router.push("/usuarios")
                  onNavigate?.()
                }}
                className="col-span-2 flex items-center justify-center gap-2 rounded-lg border border-border/60 bg-background px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted"
              >
                <Users className="size-3.5 text-muted-foreground" />
                <span>Gestionar usuarios</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="col-span-2 flex items-center justify-center gap-2 rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10"
            >
              <LogOut className="size-3.5" />
              <span>Cerrar sesión</span>
            </button>
          </div>
        </div>
      ) : (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              showUserInfo ? (
                <Button
                  variant="ghost"
                  className={cn(
                    "flex h-auto w-full items-center justify-start gap-3 rounded-lg p-2 text-left hover:bg-muted/80 transition-colors",
                    className
                  )}
                  aria-label="Menú de cuenta"
                />
              ) : (
                <Button
                  variant="ghost"
                  className={cn(
                    "flex size-10 items-center justify-center rounded-full p-0 hover:bg-muted/80 transition-colors",
                    className
                  )}
                  aria-label="Menú de cuenta"
                />
              )
            }
          >
            {showUserInfo ? (
              <>
                <Avatar className="size-9 shrink-0">
                  <AvatarFallback className="bg-primary/10 text-primary text-sm font-semibold">
                    {initials}
                  </AvatarFallback>
                </Avatar>
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium leading-tight">
                    {username ?? "Usuario"}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    Cuenta personal
                  </span>
                </div>
                <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
              </>
            ) : (
              <Avatar className="size-9">
                <AvatarFallback className="bg-primary/10 text-primary text-sm font-semibold">
                  {initials}
                </AvatarFallback>
              </Avatar>
            )}
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align={align}
            sideOffset={8}
            className={showUserInfo ? "w-(--anchor-width) min-w-56" : "w-56"}
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel>
                <div className="flex flex-col">
                  <span className="truncate text-sm font-medium">{username ?? "Usuario"}</span>
                  <span className="text-xs font-normal text-muted-foreground">Cuenta personal</span>
                </div>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => setSettingsOpen(true)}>
              <Settings />
              Configuración
            </DropdownMenuItem>
            <DropdownMenuItem onClick={openPasswordDialog}>
              <KeyRound />
              Cambiar contraseña
            </DropdownMenuItem>
            {isAdmin && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => { router.push("/usuarios"); onNavigate?.() }}>
                  <Users />
                  Gestionar usuarios
                </DropdownMenuItem>
              </>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={handleLogout}>
              <LogOut />
              Cerrar sesión
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      <Dialog open={passwordOpen} onOpenChange={setPasswordOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cambiar contraseña</DialogTitle>
            <DialogDescription>
              Ingresá tu contraseña actual y una nueva. Al confirmar, se cerrará tu sesión.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleChangePassword} id="change-password-form">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="current-password">Contraseña actual</FieldLabel>
                <Input
                  id="current-password"
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="new-password">Nueva contraseña</FieldLabel>
                <Input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="confirm-password">Confirmar nueva contraseña</FieldLabel>
                <Input
                  id="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </Field>
            </FieldGroup>
          </form>

          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Cancelar</DialogClose>
            <Button type="submit" form="change-password-form" disabled={submitting}>
              <KeyRound className="size-4" data-icon="inline-start" />
              {submitting ? "Guardando…" : "Guardar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        onOpenChangePassword={openPasswordDialog}
      />
    </>
  )
}
