import { createBrowserRouter, Navigate } from 'react-router-dom'
import { LoginPage } from '../../features/auth/pages/LoginPage'
import { RequireAuth } from './RequireAuth'
import { DashboardPlaceholder } from '../../features/auth/pages/DashboardPlaceholder'
import { SessionLostListener } from './SessionLostListener'

export const router = createBrowserRouter([
  {
    element: <SessionLostListener />,
    children: [
      {
        path: '/',
        element: <Navigate to="/dashboard" replace />,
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
            element: <DashboardPlaceholder />,
          },
          {
            path: '*',
            element: <Navigate to="/dashboard" replace />,
          },
        ],
      },
    ],
  },
])
