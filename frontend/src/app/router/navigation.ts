import {
  BarChart3, BookOpen, CalendarCheck, CarFront, CircleDollarSign,
  ClipboardList, CreditCard, HandCoins, Home, Settings2,
  Users, Wallet, type LucideIcon,
} from 'lucide-react'
import type { UserRole } from '../../features/auth/types/auth.types'

export interface NavigationItem {
  id: string
  label: string
  path: string
  icon: LucideIcon
  roles: readonly UserRole[]
}

const allRoles: readonly UserRole[] = ['ADMIN', 'OWNER']
export const adminRoles: readonly UserRole[] = ['ADMIN']

export const navigation: { label: string; items: readonly NavigationItem[] }[] = [
  { label: 'General', items: [
    { id: 'home', label: 'Inicio', path: '/app', icon: Home, roles: allRoles },
  ] },
  { label: 'Análisis', items: [
    { id: 'reports', label: 'Reportes', path: '/app/reports', icon: BarChart3, roles: allRoles },
  ] },
  { label: 'Operación', items: [
    { id: 'pochis', label: 'Pochis', path: '/app/pochis', icon: CarFront, roles: allRoles },
    { id: 'drivers', label: 'Conductores', path: '/app/drivers', icon: Users, roles: allRoles },
    { id: 'assignments', label: 'Asignaciones', path: '/app/assignments', icon: ClipboardList, roles: allRoles },
    { id: 'daily-statuses', label: 'Estados diarios', path: '/app/daily-statuses', icon: CalendarCheck, roles: allRoles },
  ] },
  { label: 'Finanzas', items: [
    { id: 'settlements', label: 'Liquidaciones', path: '/app/settlements', icon: CircleDollarSign, roles: allRoles },
    { id: 'debts', label: 'Deudas', path: '/app/debts', icon: CreditCard, roles: allRoles },
    { id: 'charges', label: 'Cobros administrativos', path: '/app/charges', icon: HandCoins, roles: allRoles },
    { id: 'expenses', label: 'Gastos', path: '/app/expenses', icon: Wallet, roles: allRoles },
    { id: 'weekly-closings', label: 'Cierres semanales', path: '/app/weekly-closings', icon: BookOpen, roles: allRoles },
  ] },
  { label: 'Configuración', items: [
    { id: 'users', label: 'Usuarios', path: '/app/users', icon: Users, roles: adminRoles },
    { id: 'rules', label: 'Reglas y catálogos', path: '/app/rules', icon: Settings2, roles: adminRoles },
  ] },
]

export const navigationItems = navigation.flatMap((group) => group.items)
