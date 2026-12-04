import { createBrowserRouter, Navigate } from 'react-router-dom'
import { LoginPage } from '../../features/auth/pages/LoginPage'
import { RequireAuth } from './RequireAuth'
import { SessionLostListener } from './SessionLostListener'
import { RequireRole } from './RequireRole'
import { adminRoles, navigationItems } from './navigation'
import { AppShell } from '../../layouts/AppShell'
import { ShellPlaceholder } from '../../pages/ShellPlaceholder'

export const routes = [
  {
    element: <SessionLostListener />,
    children: [
      {
        path: '/',
        element: <Navigate to="/app" replace />,
      },
      {
        path: '/login',
        element: <LoginPage />,
      },
      {
        element: <RequireAuth />,
        children: [
          {
            path: '/dashboard',
            element: <Navigate to="/app" replace />,
          },
          {
            element: <AppShell />,
            children: [
              { path: '/app', element: <ShellPlaceholder title="Inicio" home /> },
              ...navigationItems.filter((item) => item.path !== '/app' && item.roles.includes('OWNER')).map((item) => ({
                path: `${item.path}/*`,
                element: <ShellPlaceholder title={item.label} />,
              })),
              {
                element: <RequireRole roles={adminRoles} />,
                children: navigationItems.filter((item) => !item.roles.includes('OWNER')).map((item) => ({
                  path: `${item.path}/*`,
                  element: <ShellPlaceholder title={item.label} />,
                })),
              },
              { path: '*', element: <section><h1 className="text-2xl font-semibold">Página no encontrada</h1><p className="mt-2 text-sm text-muted-foreground">La página solicitada no existe.</p></section> },
            ],
          },
        ],
      },
    ],
  },
]

export const router = createBrowserRouter(routes)
