import { useState } from 'react'
import { ChevronDown, LogOut, Menu, X } from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'
import { Avatar, AvatarFallback } from '../components/ui/avatar'
import { Button } from '../components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '../components/ui/dropdown-menu'
import { Separator } from '../components/ui/separator'
import {
  Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger,
} from '../components/ui/sheet'
import {
  SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarMenu, SidebarMenuItem,
} from '../components/ui/sidebar'
import { navigation } from '../app/router/navigation'
import { useCurrentUser } from '../features/auth/hooks/useCurrentUser'
import { useLogout } from '../features/auth/hooks/useLogout'
import type { AuthenticatedUser, UserRole } from '../features/auth/types/auth.types'

function Navigation({ role, onNavigate }: { role: UserRole; onNavigate?: () => void }) {
  return (
    <nav aria-label="Navegación principal" className="min-h-0 overflow-y-auto px-2 pb-4">
      {navigation.map((group) => {
        const items = group.items.filter((item) => item.roles.includes(role))
        if (!items.length) return null
        return (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {items.map(({ id, label, path, icon: Icon }) => (
                  <SidebarMenuItem key={id}>
                    <NavLink
                      to={path}
                      end={path === '/app'}
                      onClick={onNavigate}
                      className={({ isActive }) =>
                        `flex min-h-11 items-center gap-3 rounded-md px-2 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-sidebar-ring ${
                          isActive
                            ? 'bg-sidebar-accent font-semibold text-sidebar-accent-foreground'
                            : 'text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'
                        }`
                      }
                    >
                      <Icon aria-hidden="true" className="size-4 shrink-0" />
                      <span>{label}</span>
                    </NavLink>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )
      })}
    </nav>
  )
}

function UserMenu({ user }: { user: AuthenticatedUser }) {
  const logout = useLogout()
  const initials = user.name.trim().split(/\s+/).filter(Boolean).slice(0, 2)
    .map((part) => part[0].toLocaleUpperCase()).join('') || user.username.slice(0, 2).toLocaleUpperCase()

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" className="h-11 max-w-full gap-2 px-2" />}>
          <Avatar aria-hidden="true"><AvatarFallback className="bg-primary text-primary-foreground">{initials}</AvatarFallback></Avatar>
          <span className="hidden min-w-0 text-left sm:block">
            <span className="block max-w-36 truncate text-sm font-medium">{user.name}</span>
            <span className="block text-xs text-muted-foreground">{user.role}</span>
          </span>
          <ChevronDown aria-hidden="true" />
          <span className="sr-only">Menú de usuario</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <div className="px-2 py-2">
            <p className="break-words font-medium">{user.name}</p>
            <p className="text-xs text-muted-foreground">{user.role}</p>
          </div>
          <Separator />
          <DropdownMenuItem className="min-h-11" disabled={logout.isPending} onClick={() => logout.mutate()}>
            <LogOut aria-hidden="true" />
            {logout.isPending ? 'Cerrando sesión...' : 'Cerrar sesión'}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {logout.isError && (
        <p role="alert" className="absolute inset-x-4 top-full z-10 rounded-lg border bg-card p-3 text-sm text-destructive shadow-md">
          No fue posible cerrar la sesión. Intenta nuevamente.
        </p>
      )}
    </>
  )
}

export function AppShell() {
  const { data: user } = useCurrentUser()
  const [mobileOpen, setMobileOpen] = useState(false)

  if (!user) return null

  return (
    <div className="min-h-svh bg-background">
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r bg-sidebar text-sidebar-foreground md:flex">
        <div className="flex h-16 shrink-0 items-center px-6 text-lg font-bold text-primary">AdministraPochi</div>
        <Separator />
        <Navigation role={user.role} />
      </aside>
      <div className="min-w-0 md:pl-64">
        <header className="relative flex min-h-16 items-center justify-between gap-2 border-b bg-card py-1 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] md:justify-end md:px-8" style={{ paddingTop: 'max(0.25rem, env(safe-area-inset-top))' }}>
          <div className="flex min-w-0 items-center gap-2 md:hidden">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger render={<Button variant="ghost" className="size-11" aria-label="Abrir navegación" />}>
                <Menu aria-hidden="true" />
              </SheetTrigger>
              <SheetContent side="left" showCloseButton={false} className="w-72 max-w-[85vw] gap-0 bg-sidebar p-0 text-sidebar-foreground">
                <div className="flex min-h-16 items-center justify-between px-4">
                  <SheetTitle className="text-lg font-bold text-primary">AdministraPochi</SheetTitle>
                  <SheetClose render={<Button variant="ghost" className="size-11" aria-label="Cerrar navegación" />}>
                    <X aria-hidden="true" />
                  </SheetClose>
                </div>
                <Separator />
                <Navigation role={user.role} onNavigate={() => setMobileOpen(false)} />
              </SheetContent>
            </Sheet>
            <span className="truncate font-bold text-primary">AdministraPochi</span>
          </div>
          <UserMenu user={user} />
        </header>
        <main className="mx-auto w-full max-w-7xl min-w-0 py-6 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] md:px-8 md:py-8" style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}>
          <Outlet />
        </main>
      </div>
    </div>
  )
}
