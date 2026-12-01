import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { ForbiddenScreen } from '@/app/ErrorScreens'
import { ROLE_LABEL } from '@/app/nav'
import { PageHeader } from '@/app/Shell'
import { Tabs, type TabItem } from '@/components/Tabs'
import { useWorkspace } from '@/features/workspaces/WorkspaceContext'
import { CategoriesTab } from './CategoriesTab'
import { PreferencesTab } from './PreferencesTab'
import { RecentActivity } from './RecentActivity'
import { SpaceTab } from './SpaceTab'
import { VendorsTab } from './VendorsTab'
import s from './settings.module.css'

const TABS: TabItem[] = [
  { id: 'categorias', label: 'Categorias' },
  { id: 'fornecedores', label: 'Fornecedores' },
  { id: 'preferencias', label: 'Preferências' },
  { id: 'espaco', label: 'Espaço' },
]

export function SettingsPage() {
  const { current } = useWorkspace()
  const ws = current.id
  const { aba } = useParams()
  const navigate = useNavigate()

  if (current.role !== 'admin') {
    return <ForbiddenScreen roleLabel={ROLE_LABEL[current.role]} home={`/e/${ws}`} />
  }
  if (!aba || !TABS.some((t) => t.id === aba)) {
    return <Navigate to={`/e/${ws}/configuracoes/categorias`} replace />
  }

  return (
    <>
      <PageHeader title="Configurações" subtitle={`Regras e cadastros de ${current.name}`} />
      <Tabs
        items={TABS}
        value={aba}
        label="Seções de configurações"
        idPrefix="cfg"
        onChange={(id) => navigate(`/e/${ws}/configuracoes/${id}`)}
      />
      <div
        className={s.layout}
        role="tabpanel"
        id={`cfg-panel-${aba}`}
        aria-labelledby={`cfg-${aba}`}
      >
        {aba === 'categorias' && <CategoriesTab ws={ws} />}
        {aba === 'fornecedores' && <VendorsTab ws={ws} />}
        {aba === 'preferencias' && <PreferencesTab ws={ws} />}
        {aba === 'espaco' && <SpaceTab ws={ws} />}
        <RecentActivity ws={ws} />
      </div>
    </>
  )
}
