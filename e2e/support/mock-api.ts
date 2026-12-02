import type { BrowserContext, Page, Route } from '@playwright/test'

export const HOST = 'https://mock.supabase.test'
export const USER_ID = '11111111-1111-4111-8111-111111111111'
export const EMAIL = 'ana@exemplo.com'
/** supabase-js keeps the session under sb-<first host label>-auth-token. */
const STORAGE_KEY = 'sb-mock-auth-token'

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url')

function session() {
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24
  const user = {
    id: USER_ID,
    aud: 'authenticated',
    role: 'authenticated',
    email: EMAIL,
    app_metadata: {},
    user_metadata: {},
    created_at: '2026-01-01T00:00:00Z',
  }
  return {
    access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USER_ID, exp, role: 'authenticated' })}.sig`,
    refresh_token: 'refresh',
    token_type: 'bearer',
    expires_in: 86400,
    expires_at: exp,
    user,
  }
}

export const WS = { aurora: 'aurora', borealis: 'borealis' }

const project = { id: 'p1', name: 'Plataforma web', archived: false }
const category = { id: 'c1', name: 'Infraestrutura', active: true }
const vendor = { id: 'v1', name: 'Vercel', default_currency: 'USD' as const }

const expense = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  workspace_id: WS.aurora,
  project_id: 'p1',
  category_id: 'c1',
  vendor_id: 'v1',
  description: `Servidor em nuvem ${id}`,
  occurred_on: '2026-11-10',
  due_date: '2026-11-20',
  amount_original: '1200.00',
  currency: 'BRL',
  fx_rate: null,
  amount_brl: '1200.00',
  status: 'a_pagar',
  status_display: 'a_pagar',
  paid_on: null,
  recurrence: 'none',
  installments_total: null,
  installment_number: null,
  notes: null,
  receipt_path: null,
  rejection_reason: null,
  created_by: USER_ID,
  created_at: '2026-11-10T12:00:00Z',
  project_name: project.name,
  category_name: category.name,
  vendor_name: vendor.name,
  created_by_name: 'Ana Souza',
  ...over,
})

const kpis = {
  orcamento: '100000.00',
  realizado: '42000.00',
  a_pagar: '8000.00',
  em_aprovacao: '1500.00',
  em_aprovacao_qtd: 1,
  saldo: '50000.00',
  atrasados_qtd: 1,
  atrasados_valor: '900.00',
  sem_comprovante_qtd: 2,
}

function memberRows(select: string, ws: string | null) {
  if (select.includes('workspaces(')) {
    return [
      {
        workspace_id: WS.aurora,
        role: 'admin',
        workspaces: { id: WS.aurora, name: 'Clínica Aurora', description: null, archived: false },
      },
      {
        workspace_id: WS.borealis,
        role: 'gestor',
        workspaces: { id: WS.borealis, name: 'Estúdio Boreal', description: null, archived: false },
      },
    ]
  }
  if (select.includes('profiles')) {
    return [
      {
        user_id: USER_ID,
        role: 'admin',
        created_at: '2026-01-01T00:00:00Z',
        profiles: { full_name: 'Ana Souza', email: EMAIL, is_owner: true, blocked: false },
      },
      {
        user_id: 'u2',
        role: 'leitor',
        created_at: '2026-02-01T00:00:00Z',
        profiles: {
          full_name: 'Bruno Lima',
          email: 'bruno@exemplo.com',
          is_owner: false,
          blocked: false,
        },
      },
    ]
  }
  return [{ workspace_id: ws ?? WS.aurora }]
}

function table(name: string, select: string, params: URLSearchParams): unknown[] {
  const ws = params.get('workspace_id')?.replace('eq.', '') ?? null
  switch (name) {
    case 'profiles':
      return [
        {
          id: USER_ID,
          email: EMAIL,
          full_name: 'Ana Souza',
          is_owner: true,
          active: true,
          blocked: false,
        },
      ]
    case 'workspace_members':
      return memberRows(select, ws)
    case 'projects':
      return select.includes('budget_total')
        ? [
            {
              ...project,
              workspace_id: WS.aurora,
              budget_total: '100000.00',
              description: null,
              start_date: '2026-01-01',
              end_date: '2026-12-31',
            },
          ]
        : [project]
    case 'categories':
      return [category]
    case 'vendors':
      return [vendor]
    case 'workspace_settings':
      return [
        {
          approval_required: true,
          approval_limit: '5000.00',
          default_usd_rate: '5.54',
          alert_pct: 70,
        },
      ]
    case 'expenses_view':
      return [
        expense('e1'),
        expense('e2', {
          status: 'em_aprovacao',
          status_display: 'em_aprovacao',
          description: 'Licença de software',
        }),
      ]
    case 'expenses':
      return [{ vendor_id: 'v1', amount_brl: '1200.00' }]
    case 'audit_log':
      return [
        {
          id: 2,
          at: '2026-11-27T18:40:00Z',
          actor_id: USER_ID,
          actor_name: 'Ana Souza',
          action: 'Criou',
          entity: 'expenses',
          entity_id: 'e1',
          summary: 'Servidor em nuvem',
          details: null,
        },
      ]
    case 'project_budgets':
      return [
        {
          project_id: 'p1',
          category_id: 'c1',
          amount: '100000.00',
          categories: { name: 'Infraestrutura' },
        },
      ]
    default:
      return []
  }
}

function rpc(name: string): unknown {
  switch (name) {
    case 'dashboard_kpis':
      return [kpis]
    case 'report_by_month':
      return [
        { month: '2026-10-01', realizado: '20000.00', a_pagar: '1000.00' },
        { month: '2026-11-01', realizado: '22000.00', a_pagar: '7000.00' },
      ]
    case 'report_by_category':
      return [
        {
          category_id: 'c1',
          category_name: 'Infraestrutura',
          orcamento: '100000.00',
          realizado: '42000.00',
          a_pagar: '8000.00',
        },
      ]
    case 'report_by_project':
      return [
        {
          project_id: 'p1',
          project_name: 'Plataforma web',
          orcamento: '100000.00',
          realizado: '42000.00',
          a_pagar: '8000.00',
          saldo: '50000.00',
          uso_pct: '42.0',
        },
      ]
    case 'portfolio_overview':
      return [
        {
          workspace_id: WS.aurora,
          workspace_name: 'Clínica Aurora',
          my_role: 'admin',
          orcamento: '100000.00',
          realizado: '42000.00',
          a_pagar: '8000.00',
          saldo: '50000.00',
          uso_pct: '42.0',
          em_aprovacao_qtd: 1,
          atrasados_qtd: 1,
          projetos_qtd: 1,
        },
        {
          workspace_id: WS.borealis,
          workspace_name: 'Estúdio Boreal',
          my_role: 'gestor',
          orcamento: '50000.00',
          realizado: '10000.00',
          a_pagar: '0.00',
          saldo: '40000.00',
          uso_pct: '20.0',
          em_aprovacao_qtd: 0,
          atrasados_qtd: 0,
          projetos_qtd: 1,
        },
      ]
    default:
      return null
  }
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
  'access-control-expose-headers': '*',
}

async function handle(route: Route): Promise<void> {
  const req = route.request()
  const url = new URL(req.url())
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })

  if (url.pathname.startsWith('/auth/v1/')) {
    if (url.pathname.endsWith('/token')) {
      const body = JSON.parse(req.postData() ?? '{}') as { password?: string }
      if (body.password === 'senha-errada') {
        return route.fulfill({
          status: 400,
          headers: CORS,
          json: { error: 'invalid_grant', error_description: 'Invalid login credentials' },
        })
      }
      return route.fulfill({ headers: CORS, json: session() })
    }
    return route.fulfill({ headers: CORS, json: {} })
  }

  if (url.pathname.startsWith('/storage/v1/object/')) {
    // uploads and removals of logos and photos
    return route.fulfill({ headers: CORS, json: req.method() === 'DELETE' ? [] : { Key: 'ok' } })
  }

  if (url.pathname.startsWith('/rest/v1/rpc/')) {
    return route.fulfill({ headers: CORS, json: rpc(url.pathname.split('/').pop() ?? '') })
  }

  if (url.pathname.startsWith('/rest/v1/')) {
    const name = url.pathname.split('/').pop() ?? ''
    const rows = table(name, url.searchParams.get('select') ?? '', url.searchParams)
    if (req.method() === 'GET' || req.method() === 'HEAD') {
      const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
      return route.fulfill({
        headers: { ...CORS, 'content-range': `0-${Math.max(rows.length - 1, 0)}/${rows.length}` },
        status: 200,
        body: req.method() === 'HEAD' ? '' : JSON.stringify(single ? rows[0] : rows),
        contentType: 'application/json',
      })
    }
    return route.fulfill({ status: 201, headers: CORS, json: [{ id: 'new', status: 'a_pagar' }] })
  }

  return route.fulfill({ status: 404, headers: CORS, json: {} })
}

/** Answers every call to the fake backend and, optionally, starts the page already signed in. */
export async function mockBackend(
  page: Page | BrowserContext,
  opts: { signedIn?: boolean } = {},
): Promise<void> {
  await page.route(`${HOST}/**`, handle)
  if (opts.signedIn ?? true) {
    const s = JSON.stringify(session())
    await page.addInitScript(
      ([k, v]) => {
        try {
          localStorage.setItem(k as string, v as string)
        } catch {
          /* ignore */
        }
      },
      [STORAGE_KEY, s],
    )
  }
}
