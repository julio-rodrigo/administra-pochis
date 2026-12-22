import { createBrowserRouter, Navigate } from 'react-router-dom'
import { LoginPage } from '../../features/auth/pages/LoginPage'
import { RequireAuth } from './RequireAuth'
import { SessionLostListener } from './SessionLostListener'
import { RequireRole } from './RequireRole'
import { adminRoles, navigationItems } from './navigation'
import { AppShell } from '../../layouts/AppShell'
import { ShellPlaceholder } from '../../pages/ShellPlaceholder'
import { PochisPage } from '../../features/pochis/pages/PochisPage'
import { PochiDetailPage } from '../../features/pochis/pages/PochiDetailPage'
import { PochiFormPage } from '../../features/pochis/pages/PochiFormPage'
import { DriversPage } from '../../features/drivers/pages/DriversPage'
import { DeletedDriversPage } from '../../features/drivers/pages/DeletedDriversPage'
import { DriverDetailPage } from '../../features/drivers/pages/DriverDetailPage'
import { DriverFormPage } from '../../features/drivers/pages/DriverFormPage'
import { AssignmentsPage } from '../../features/assignments/pages/AssignmentsPage'
import { AssignmentDetailPage } from '../../features/assignments/pages/AssignmentDetailPage'
import { AssignmentFormPage } from '../../features/assignments/pages/AssignmentFormPage'
import { SettlementsPage } from '../../features/settlements/pages/SettlementsPage'
import { SettlementDetailPage } from '../../features/settlements/pages/SettlementDetailPage'
import { SettlementFormPage } from '../../features/settlements/pages/SettlementFormPage'
import { RulesCatalogPage } from '../../features/settlement-rules/pages/RulesCatalogPage'
import { SettlementRulesPage } from '../../features/settlement-rules/pages/SettlementRulesPage'
import { SettlementRuleDetailPage } from '../../features/settlement-rules/pages/SettlementRuleDetailPage'
import { SettlementRuleFormPage } from '../../features/settlement-rules/pages/SettlementRuleFormPage'
import { WeeklyClosingsPage } from '../../features/weekly-closings/pages/WeeklyClosingsPage'
import { WeeklyClosingDetailPage } from '../../features/weekly-closings/pages/WeeklyClosingDetailPage'
import { DailyStatusesPage } from '../../features/daily-statuses/pages/DailyStatusesPage'
import { DailyStatusDetailPage } from '../../features/daily-statuses/pages/DailyStatusDetailPage'
import { DailyStatusFormPage } from '../../features/daily-statuses/pages/DailyStatusFormPage'
import { DebtsPage } from '../../features/debts/DebtsPage'
import { DebtDetailPage } from '../../features/debts/DebtDetailPage'
import { DebtCreatePage } from '../../features/debts/DebtCreatePage'
import { ChargesPage } from '../../features/administration-charges/ChargesPage'
import { ChargeDetailPage } from '../../features/administration-charges/ChargeDetailPage'
import { ChargeCreatePage } from '../../features/administration-charges/ChargeCreatePage'
import { AdministrativeRulesPage } from '../../features/administration-fee-rules/RulesPage'
import { AdministrativeRuleDetailPage } from '../../features/administration-fee-rules/RuleDetailPage'
import { AdministrativeRuleFormPage } from '../../features/administration-fee-rules/RuleFormPage'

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
              { path: '/app/pochis', element: <PochisPage /> },
              { path: '/app/pochis/:id', element: <PochiDetailPage /> },
              { path: '/app/drivers', element: <DriversPage /> },
              { path: '/app/drivers/:id', element: <DriverDetailPage /> },
              { path: '/app/assignments', element: <AssignmentsPage /> },
              { path: '/app/assignments/:id', element: <AssignmentDetailPage /> },
              { path: '/app/settlements', element: <SettlementsPage /> },
              { path: '/app/settlements/:id', element: <SettlementDetailPage /> },
              { path: '/app/debts', element: <DebtsPage /> },
              { path: '/app/debts/:id', element: <DebtDetailPage /> },
              { path: '/app/charges', element: <ChargesPage /> },
              { path: '/app/charges/:id', element: <ChargeDetailPage /> },
              { path: '/app/weekly-closings', element: <WeeklyClosingsPage /> },
              { path: '/app/weekly-closings/:id', element: <WeeklyClosingDetailPage /> },
              { path: '/app/daily-statuses', element: <DailyStatusesPage /> },
              { path: '/app/daily-statuses/:id', element: <DailyStatusDetailPage /> },
              {
                element: <RequireRole roles={adminRoles} />,
                children: [
                  { path: '/app/daily-statuses/new', element: <DailyStatusFormPage /> },
                  { path: '/app/daily-statuses/:id/edit', element: <DailyStatusFormPage /> },
                  { path: '/app/pochis/new', element: <PochiFormPage /> },
                  { path: '/app/pochis/:id/edit', element: <PochiFormPage /> },
                  { path: '/app/drivers/new', element: <DriverFormPage /> },
                  { path: '/app/drivers/deleted', element: <DeletedDriversPage /> },
                  { path: '/app/drivers/:id/edit', element: <DriverFormPage /> },
                  { path: '/app/assignments/new', element: <AssignmentFormPage /> },
                  { path: '/app/assignments/:id/edit', element: <AssignmentFormPage /> },
                  { path: '/app/settlements/new', element: <SettlementFormPage /> },
                  { path: '/app/settlements/:id/edit', element: <SettlementFormPage /> },
                  { path: '/app/debts/new', element: <DebtCreatePage /> },
                  { path: '/app/charges/new', element: <ChargeCreatePage /> },
                  { path: '/app/rules', element: <RulesCatalogPage /> },
                  { path: '/app/rules/administrative', element: <AdministrativeRulesPage /> },
                  { path: '/app/rules/administrative/new', element: <AdministrativeRuleFormPage /> },
                  { path: '/app/rules/administrative/:id', element: <AdministrativeRuleDetailPage /> },
                  { path: '/app/rules/administrative/:id/edit', element: <AdministrativeRuleFormPage /> },
                  { path: '/app/rules/settlement-rules', element: <SettlementRulesPage /> },
                  { path: '/app/rules/settlement-rules/new', element: <SettlementRuleFormPage /> },
                  { path: '/app/rules/settlement-rules/:id', element: <SettlementRuleDetailPage /> },
                  { path: '/app/rules/settlement-rules/:id/edit', element: <SettlementRuleFormPage /> },
                ],
              },
              ...navigationItems.filter((item) => item.path !== '/app' && item.path !== '/app/pochis' && item.path !== '/app/drivers' && item.path !== '/app/assignments' && item.path !== '/app/weekly-closings' && item.path !== '/app/daily-statuses' && item.path !== '/app/debts' && item.path !== '/app/charges' && item.roles.includes('OWNER')).map((item) => ({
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
