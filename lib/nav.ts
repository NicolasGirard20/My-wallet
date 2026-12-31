import { ArrowLeftRight, CalendarClock, Home, PiggyBank, Tags, Target, TrendingUp, type LucideIcon } from "lucide-react"

export interface NavItem {
  label: string
  shortLabel: string
  href: string
  icon: LucideIcon
  match: (pathname: string) => boolean
  mobilePrimary?: boolean
}

export const navItems: NavItem[] = [
  {
    label: "Inicio",
    shortLabel: "Inicio",
    href: "/inicio",
    icon: Home,
    match: (p) => p === "/inicio",
    mobilePrimary: true,
  },
  {
    label: "Transferencias",
    shortLabel: "Movs.",
    href: "/transferencias/ingresos",
    icon: ArrowLeftRight,
    match: (p) => p.startsWith("/transferencias"),
    mobilePrimary: true,
  },
  {
    label: "Servicios",
    shortLabel: "Serv.",
    href: "/servicios",
    icon: CalendarClock,
    match: (p) => p.startsWith("/servicios"),
    mobilePrimary: true,
  },
  {
    label: "Presupuestos",
    shortLabel: "Presup.",
    href: "/presupuestos",
    icon: Target,
    match: (p) => p.startsWith("/presupuestos"),
  },
  {
    label: "Ahorros",
    shortLabel: "Ahorros",
    href: "/ahorros",
    icon: PiggyBank,
    match: (p) => p.startsWith("/ahorros"),
    mobilePrimary: true,
  },
  {
    label: "Inversiones",
    shortLabel: "Invers.",
    href: "/inversiones",
    icon: TrendingUp,
    match: (p) => p.startsWith("/inversiones"),
  },
  {
    label: "Categorías",
    shortLabel: "Categ.",
    href: "/categorias",
    icon: Tags,
    match: (p) => p.startsWith("/categorias"),
  },
]
