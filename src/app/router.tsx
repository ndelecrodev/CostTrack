import { Navigate, Route, Routes } from 'react-router-dom'
import { DEMO_DEFAULT_WORKSPACE, DemoWorkspaceRoute } from './DemoWorkspaces'
import { ForbiddenScreen, NotFoundScreen, SessionExpiredScreen } from './ErrorScreens'
import { PagePlaceholder } from './PagePlaceholder'
import { Shell } from './Shell'

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to={`/e/${DEMO_DEFAULT_WORKSPACE}`} replace />} />
      <Route path="/sessao-expirada" element={<SessionExpiredScreen />} />
      <Route path="/sem-permissao" element={<ForbiddenScreen />} />
      <Route path="/entrar" element={<PagePlaceholder title="Entrar" />} />

      <Route path="/e/:ws" element={<DemoWorkspaceRoute />}>
        <Route element={<Shell />}>
          <Route index element={<PagePlaceholder title="Visão geral" />} />
          <Route path="lancamentos" element={<PagePlaceholder title="Lançamentos" />} />
          <Route path="aprovacoes" element={<PagePlaceholder title="Aprovações" />} />
          <Route path="projetos" element={<PagePlaceholder title="Projetos" />} />
          <Route path="relatorios" element={<PagePlaceholder title="Relatórios" />} />
          <Route path="equipe" element={<PagePlaceholder title="Equipe" />} />
          <Route path="configuracoes/:aba" element={<PagePlaceholder title="Configurações" />} />
          <Route path="atividade" element={<PagePlaceholder title="Registro de atividade" />} />
          <Route path="*" element={<NotFoundScreen />} />
        </Route>
      </Route>

      <Route path="/portfolio" element={<PagePlaceholder title="Portfólio" />} />
      <Route path="/espacos" element={<PagePlaceholder title="Espaços" />} />
      <Route path="/perfil" element={<PagePlaceholder title="Perfil" />} />
      <Route path="*" element={<NotFoundScreen />} />
    </Routes>
  )
}
