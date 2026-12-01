import { Route, Routes } from 'react-router-dom'
import { LoginPage } from '@/features/auth/LoginPage'
import { NewPasswordPage } from '@/features/auth/NewPasswordPage'
import { RecoverPage } from '@/features/auth/RecoverPage'
import { ApprovalsPage } from '@/features/approvals/ApprovalsPage'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { ExpensesPage } from '@/features/expenses/ExpensesPage'
import { ProjectDetailPage } from '@/features/projects/ProjectDetailPage'
import { ProjectsPage } from '@/features/projects/ProjectsPage'
import { PortfolioPage } from '@/features/portfolio/PortfolioPage'
import { ReportsPage } from '@/features/reports/ReportsPage'
import { TeamPage } from '@/features/team/TeamPage'
import { SpacesPage } from '@/features/workspaces/SpacesPage'
import { ForbiddenScreen, NotFoundScreen, SessionExpiredScreen } from './ErrorScreens'
import {
  FirstAccessRedirect,
  HomeRedirect,
  PlatformRoute,
  RequireAccount,
  RequireAuth,
  WorkspaceRoute,
} from './guards'
import { PagePlaceholder } from './PagePlaceholder'
import { Shell } from './Shell'

export function AppRoutes() {
  return (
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
              <Route path="/perfil" element={<PagePlaceholder title="Perfil" eyebrow="Conta" />} />
            </Route>
          </Route>

          {/* Workspace screens */}
          <Route path="/e/:ws" element={<WorkspaceRoute />}>
            <Route element={<Shell />}>
              <Route index element={<DashboardPage />} />
              <Route path="lancamentos" element={<ExpensesPage />} />
              <Route path="lancamentos/novo" element={<ExpensesPage mode="new" />} />
              <Route path="lancamentos/:id" element={<ExpensesPage mode="edit" />} />
              <Route path="lancamentos/:id/comprovante" element={<ExpensesPage mode="receipt" />} />
              <Route path="aprovacoes" element={<ApprovalsPage />} />
              <Route path="projetos" element={<ProjectsPage />} />
              `n <Route path="projetos/novo" element={<ProjectsPage mode="new" />} />
              `n <Route path="projetos/:id" element={<ProjectDetailPage />} />
              `n <Route path="projetos/:id/editar" element={<ProjectDetailPage mode="edit" />} />
              <Route path="relatorios" element={<ReportsPage />} />
              <Route path="equipe" element={<TeamPage />} />
              `n <Route path="equipe/adicionar" element={<TeamPage mode="add" />} />
              <Route
                path="configuracoes/:aba"
                element={<PagePlaceholder title="Configurações" />}
              />
              <Route path="atividade" element={<PagePlaceholder title="Registro de atividade" />} />
              <Route path="*" element={<NotFoundScreen />} />
            </Route>
          </Route>

          <Route path="*" element={<NotFoundScreen />} />
        </Route>
      </Route>
    </Routes>
  )
}
