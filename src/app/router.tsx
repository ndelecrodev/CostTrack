import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'
import { LoginPage } from '@/features/auth/LoginPage'
import { NewPasswordPage } from '@/features/auth/NewPasswordPage'
import { RecoverPage } from '@/features/auth/RecoverPage'
import { ForbiddenScreen, NotFoundScreen, SessionExpiredScreen } from './ErrorScreens'
import {
  FirstAccessRedirect,
  HomeRedirect,
  PlatformRoute,
  RequireAccount,
  RequireAuth,
  WorkspaceRoute,
} from './guards'
import { RouteEffects } from './RouteEffects'
import { Shell } from './Shell'

// Screens load on demand so the first paint only carries what the login and shell need.
const ApprovalsPage = lazy(() =>
  import('@/features/approvals/ApprovalsPage').then((m) => ({ default: m.ApprovalsPage })),
)
const DashboardPage = lazy(() =>
  import('@/features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })),
)
const ExpensesPage = lazy(() =>
  import('@/features/expenses/ExpensesPage').then((m) => ({ default: m.ExpensesPage })),
)
const ProjectDetailPage = lazy(() =>
  import('@/features/projects/ProjectDetailPage').then((m) => ({ default: m.ProjectDetailPage })),
)
const ProjectsPage = lazy(() =>
  import('@/features/projects/ProjectsPage').then((m) => ({ default: m.ProjectsPage })),
)
const PortfolioPage = lazy(() =>
  import('@/features/portfolio/PortfolioPage').then((m) => ({ default: m.PortfolioPage })),
)
const ReportsPage = lazy(() =>
  import('@/features/reports/ReportsPage').then((m) => ({ default: m.ReportsPage })),
)
const TeamPage = lazy(() =>
  import('@/features/team/TeamPage').then((m) => ({ default: m.TeamPage })),
)
const SpacesPage = lazy(() =>
  import('@/features/workspaces/SpacesPage').then((m) => ({ default: m.SpacesPage })),
)
const ActivityPage = lazy(() =>
  import('@/features/activity/ActivityPage').then((m) => ({ default: m.ActivityPage })),
)
const HelpPage = lazy(() =>
  import('@/features/help/HelpPage').then((m) => ({ default: m.HelpPage })),
)
const ProfilePage = lazy(() =>
  import('@/features/profile/ProfilePage').then((m) => ({ default: m.ProfilePage })),
)
const SettingsPage = lazy(() =>
  import('@/features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })),
)

export function AppRoutes() {
  return (
    <Suspense fallback={<div role="status" aria-label="Carregando" />}>
      <RouteEffects />
      <Routes>
        {/* Public */}
        <Route path="/entrar" element={<LoginPage />} />
        <Route path="/recuperar" element={<RecoverPage />} />
        <Route path="/nova-senha" element={<NewPasswordPage />} />
        <Route path="/sessao-expirada" element={<SessionExpiredScreen />} />

        {/* Signed in */}
        <Route element={<RequireAuth />}>
          <Route element={<RequireAccount />}>
            <Route path="/" element={<HomeRedirect />} />
            <Route path="/primeiro-acesso" element={<FirstAccessRedirect />} />
            <Route path="/sem-permissao" element={<ForbiddenScreen />} />

            {/* Platform screens (outside any workspace) */}
            <Route element={<PlatformRoute />}>
              <Route element={<Shell />}>
                <Route path="/portfolio" element={<PortfolioPage />} />
                <Route path="/espacos" element={<SpacesPage />} />
                <Route path="/espacos/novo" element={<SpacesPage newOpen />} />
                <Route path="/perfil" element={<ProfilePage />} />
                <Route path="/ajuda" element={<HelpPage />} />
              </Route>
            </Route>

            {/* Workspace screens */}
            <Route path="/e/:ws" element={<WorkspaceRoute />}>
              <Route element={<Shell />}>
                <Route index element={<DashboardPage />} />
                <Route path="lancamentos" element={<ExpensesPage />} />
                <Route path="lancamentos/novo" element={<ExpensesPage mode="new" />} />
                <Route path="lancamentos/:id" element={<ExpensesPage mode="edit" />} />
                <Route
                  path="lancamentos/:id/comprovante"
                  element={<ExpensesPage mode="receipt" />}
                />
                <Route path="aprovacoes" element={<ApprovalsPage />} />
                <Route path="projetos" element={<ProjectsPage />} />
                <Route path="projetos/novo" element={<ProjectsPage mode="new" />} />
                <Route path="projetos/:id" element={<ProjectDetailPage />} />
                <Route path="projetos/:id/editar" element={<ProjectDetailPage mode="edit" />} />
                <Route path="relatorios" element={<ReportsPage />} />
                <Route path="equipe" element={<TeamPage />} />
                <Route path="equipe/adicionar" element={<TeamPage mode="add" />} />
                <Route path="configuracoes/:aba" element={<SettingsPage />} />
                <Route path="atividade" element={<ActivityPage />} />
                <Route path="*" element={<NotFoundScreen />} />
              </Route>
            </Route>

            <Route path="*" element={<NotFoundScreen />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  )
}
