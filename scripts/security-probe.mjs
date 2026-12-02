// Probes the real Supabase REST API with test accounts to confirm what each role CANNOT do.
// Every attempt that should be denied is sent exactly as a malicious client would (no app code in
// between). Passwords are read from a local, ignored file and never printed.
//
//   node scripts/security-probe.mjs            read-only probes
//   PROBE_WRITE=1 node scripts/security-probe.mjs   also creates and removes one marked test expense
//
// Configuration: .env.security (ignored by git), one KEY=value per line:
//   SUPABASE_URL, SUPABASE_ANON_KEY
//   WS_A, WS_B                          ids of two different workspaces
//   ADMIN_A_EMAIL / ADMIN_A_PASSWORD    admin of WS_A (and nothing in WS_B)
//   GESTOR_A_EMAIL / GESTOR_A_PASSWORD  gestor of WS_A
//   LEITOR_A_EMAIL / LEITOR_A_PASSWORD  leitor of WS_A
//   ADMIN_B_EMAIL / ADMIN_B_PASSWORD    admin of WS_B only (not a member of WS_A)
import { readFileSync } from 'node:fs'

const env = {}
try {
  for (const line of readFileSync(new URL('../.env.security', import.meta.url), 'utf8').split(
    /\r?\n/,
  )) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
} catch {
  console.error('Missing .env.security (see the header of this file).')
  process.exit(2)
}
const need = [
  'SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'WS_A',
  'WS_B',
  'ADMIN_A_EMAIL',
  'ADMIN_A_PASSWORD',
  'GESTOR_A_EMAIL',
  'GESTOR_A_PASSWORD',
  'LEITOR_A_EMAIL',
  'LEITOR_A_PASSWORD',
  'ADMIN_B_EMAIL',
  'ADMIN_B_PASSWORD',
]
const missing = need.filter((k) => !env[k])
if (missing.length) {
  console.error('Missing in .env.security:', missing.join(', '))
  process.exit(2)
}

const URL_ = env.SUPABASE_URL.replace(/\/$/, '')
const WRITE = process.env.PROBE_WRITE === '1'
const results = []

async function call(token, method, path, body, extra = {}) {
  const res = await fetch(`${URL_}${path}`, {
    method,
    headers: {
      apikey: env.SUPABASE_ANON_KEY,
      authorization: `Bearer ${token ?? env.SUPABASE_ANON_KEY}`,
      'content-type': 'application/json',
      prefer: 'return=representation',
      ...extra,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await res.text()
  let json = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    /* not json */
  }
  return { status: res.status, json, text }
}

async function login(prefix) {
  const r = await fetch(`${URL_}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: env.SUPABASE_ANON_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ email: env[`${prefix}_EMAIL`], password: env[`${prefix}_PASSWORD`] }),
  })
  const j = await r.json()
  if (!j.access_token) throw new Error(`Could not sign in ${prefix} (HTTP ${r.status})`)
  return j.access_token
}

/** Denied = HTTP error, or success that touched/returned nothing. */
const denied = (r) =>
  r.status >= 400 ||
  r.json === null ||
  (Array.isArray(r.json) && r.json.length === 0) ||
  r.json === 0 ||
  r.json === false

function check(who, what, ok, detail = '') {
  results.push({ who, what, ok })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${who.padEnd(10)} ${what}${ok ? '' : `  -> ${detail}`}`)
}
const mustDeny = (who, what, r) =>
  check(who, what, denied(r), `HTTP ${r.status} ${r.text.slice(0, 120)}`)

const uuid0 = '00000000-0000-4000-8000-000000000000'

const tokens = {
  admin: await login('ADMIN_A'),
  gestor: await login('GESTOR_A'),
  leitor: await login('LEITOR_A'),
  other: await login('ADMIN_B'),
}
const { WS_A, WS_B } = env

// Real ids to aim at (read with the legitimate admin of WS_A).
const pick = async (table, ws) =>
  (await call(tokens.admin, 'GET', `/rest/v1/${table}?workspace_id=eq.${ws}&select=id&limit=1`))
    .json?.[0]?.id
const projA = await pick('projects', WS_A)
const catA = await pick('categories', WS_A)
const expA = await pick('expenses', WS_A)
if (!projA || !catA) {
  console.error('WS_A needs at least one project and one category for the probes.')
  process.exit(2)
}
const projB = await pick('projects', WS_B)

console.log('\n== anonymous (no login) ==')
for (const t of [
  'expenses',
  'expenses_view',
  'projects',
  'workspaces',
  'workspace_members',
  'profiles',
  'audit_log',
]) {
  mustDeny('anon', `read ${t}`, await call(null, 'GET', `/rest/v1/${t}?select=*&limit=1`))
}
mustDeny(
  'anon',
  'rpc portfolio_overview',
  await call(null, 'POST', '/rest/v1/rpc/portfolio_overview', {
    p_from: '2000-01-01',
    p_to: '2100-01-01',
  }),
)
mustDeny(
  'anon',
  'list receipts bucket',
  await call(null, 'POST', '/storage/v1/object/list/receipts', { prefix: '', limit: 5 }),
)

console.log('\n== leitor of WS_A ==')
const L = tokens.leitor
mustDeny(
  'leitor',
  'insert expense',
  await call(L, 'POST', '/rest/v1/expenses', {
    workspace_id: WS_A,
    project_id: projA,
    category_id: catA,
    description: '[probe]',
    occurred_on: '2026-01-01',
    amount_original: 1,
    currency: 'BRL',
    status: 'a_pagar',
  }),
)
mustDeny(
  'leitor',
  'insert project',
  await call(L, 'POST', '/rest/v1/projects', {
    workspace_id: WS_A,
    name: '[probe]',
    budget_total: 1,
  }),
)
mustDeny(
  'leitor',
  'insert category',
  await call(L, 'POST', '/rest/v1/categories', { workspace_id: WS_A, name: '[probe]' }),
)
mustDeny(
  'leitor',
  'insert vendor',
  await call(L, 'POST', '/rest/v1/vendors', {
    workspace_id: WS_A,
    name: '[probe]',
    default_currency: 'BRL',
  }),
)
mustDeny(
  'leitor',
  'change workspace settings',
  await call(L, 'PATCH', `/rest/v1/workspace_settings?workspace_id=eq.${WS_A}`, {
    approval_limit: 999999,
  }),
)
if (expA) {
  mustDeny(
    'leitor',
    'edit an expense',
    await call(L, 'PATCH', `/rest/v1/expenses?id=eq.${expA}`, { description: '[probe]' }),
  )
  mustDeny(
    'leitor',
    'rpc approve_expense',
    await call(L, 'POST', '/rest/v1/rpc/approve_expense', { p_id: expA }),
  )
  mustDeny(
    'leitor',
    'rpc set_expense_paid',
    await call(L, 'POST', '/rest/v1/rpc/set_expense_paid', { p_ids: [expA], p_paid: true }),
  )
  mustDeny(
    'leitor',
    'rpc delete_expenses',
    await call(L, 'POST', '/rest/v1/rpc/delete_expenses', { p_ids: [expA] }),
  )
}
mustDeny(
  'leitor',
  'read audit_log',
  await call(L, 'GET', `/rest/v1/audit_log?workspace_id=eq.${WS_A}&select=id&limit=1`),
)
mustDeny(
  'leitor',
  'rpc add_workspace_member',
  await call(L, 'POST', '/rest/v1/rpc/add_workspace_member', {
    p_ws: WS_A,
    p_email: env.ADMIN_B_EMAIL,
    p_role: 'admin',
  }),
)
mustDeny(
  'leitor',
  'rpc set_member_role (promote self)',
  await call(L, 'POST', '/rest/v1/rpc/set_member_role', {
    p_ws: WS_A,
    p_user: uuid0,
    p_role: 'admin',
  }),
)
mustDeny(
  'leitor',
  'rpc update_workspace',
  await call(L, 'POST', '/rest/v1/rpc/update_workspace', {
    p_id: WS_A,
    p_name: '[probe]',
    p_description: null,
    p_archived: false,
  }),
)

console.log('\n== gestor of WS_A ==')
const G = tokens.gestor
mustDeny(
  'gestor',
  'change workspace settings',
  await call(G, 'PATCH', `/rest/v1/workspace_settings?workspace_id=eq.${WS_A}`, {
    approval_required: false,
  }),
)
mustDeny(
  'gestor',
  'insert category',
  await call(G, 'POST', '/rest/v1/categories', { workspace_id: WS_A, name: '[probe]' }),
)
mustDeny(
  'gestor',
  'read audit_log',
  await call(G, 'GET', `/rest/v1/audit_log?workspace_id=eq.${WS_A}&select=id&limit=1`),
)
mustDeny(
  'gestor',
  'rpc add_workspace_member',
  await call(G, 'POST', '/rest/v1/rpc/add_workspace_member', {
    p_ws: WS_A,
    p_email: env.ADMIN_B_EMAIL,
    p_role: 'admin',
  }),
)
mustDeny(
  'gestor',
  'rpc set_member_role',
  await call(G, 'POST', '/rest/v1/rpc/set_member_role', {
    p_ws: WS_A,
    p_user: uuid0,
    p_role: 'admin',
  }),
)
mustDeny(
  'gestor',
  'rpc remove_member',
  await call(G, 'POST', '/rest/v1/rpc/remove_member', { p_ws: WS_A, p_user: uuid0 }),
)
mustDeny(
  'gestor',
  'rpc update_workspace (archive)',
  await call(G, 'POST', '/rest/v1/rpc/update_workspace', {
    p_id: WS_A,
    p_name: '[probe]',
    p_description: null,
    p_archived: true,
  }),
)
mustDeny(
  'gestor',
  'write workspaces directly',
  await call(G, 'PATCH', `/rest/v1/workspaces?id=eq.${WS_A}`, { archived: true }),
)
mustDeny(
  'gestor',
  'write workspace_members directly',
  await call(G, 'POST', '/rest/v1/workspace_members', {
    workspace_id: WS_A,
    user_id: uuid0,
    role: 'admin',
  }),
)
if (expA) {
  mustDeny(
    'gestor',
    'force status/approval by PATCH',
    await call(G, 'PATCH', `/rest/v1/expenses?id=eq.${expA}`, {
      status: 'a_pagar',
      approved_by: uuid0,
    }),
  )
  mustDeny(
    'gestor',
    'move expense to another workspace',
    await call(G, 'PATCH', `/rest/v1/expenses?id=eq.${expA}`, { workspace_id: WS_B }),
  )
  mustDeny(
    'gestor',
    'restore/undelete via PATCH',
    await call(G, 'PATCH', `/rest/v1/expenses?id=eq.${expA}`, { deleted_at: null }),
  )
}
mustDeny(
  'gestor',
  'hard DELETE an expense',
  await call(G, 'DELETE', `/rest/v1/expenses?workspace_id=eq.${WS_A}`),
)
mustDeny(
  'gestor',
  'rpc approve_expense',
  expA
    ? await call(G, 'POST', '/rest/v1/rpc/approve_expense', { p_id: expA })
    : { status: 403, json: null, text: 'no expense' },
)
mustDeny(
  'gestor',
  'write to the audit log',
  await call(G, 'POST', '/rest/v1/audit_log', {
    workspace_id: WS_A,
    action: 'Aprovou',
    entity: 'expenses',
    summary: '[probe]',
  }),
)
mustDeny(
  'gestor',
  'edit another person profile name',
  await call(G, 'PATCH', `/rest/v1/profiles?id=neq.${uuid0}`, { full_name: '[probe]' }),
)
mustDeny(
  'gestor',
  'make self owner (is_owner)',
  await call(G, 'PATCH', '/rest/v1/profiles?id=not.is.null', { is_owner: true }),
)
mustDeny(
  'gestor',
  'rpc owner_set_account',
  await call(G, 'POST', '/rest/v1/rpc/owner_set_account', { p_user: uuid0, p_active: true }),
)

console.log('\n== admin of WS_B trying to reach WS_A (cross-workspace) ==')
const O = tokens.other
for (const t of [
  'expenses_view',
  'expenses',
  'projects',
  'categories',
  'vendors',
  'project_budgets',
  'workspace_settings',
  'workspace_members',
  'audit_log',
]) {
  mustDeny(
    'other',
    `read ${t} of WS_A`,
    await call(O, 'GET', `/rest/v1/${t}?workspace_id=eq.${WS_A}&select=*&limit=5`),
  )
}
mustDeny(
  'other',
  'read workspace WS_A',
  await call(O, 'GET', `/rest/v1/workspaces?id=eq.${WS_A}&select=*`),
)
mustDeny(
  'other',
  'insert expense in WS_A',
  await call(O, 'POST', '/rest/v1/expenses', {
    workspace_id: WS_A,
    project_id: projA,
    category_id: catA,
    description: '[probe]',
    occurred_on: '2026-01-01',
    amount_original: 1,
    currency: 'BRL',
    status: 'a_pagar',
  }),
)
if (projB) {
  mustDeny(
    'other',
    'insert expense in WS_B using WS_A project/category',
    await call(O, 'POST', '/rest/v1/expenses', {
      workspace_id: WS_B,
      project_id: projA,
      category_id: catA,
      description: '[probe]',
      occurred_on: '2026-01-01',
      amount_original: 1,
      currency: 'BRL',
      status: 'a_pagar',
    }),
  )
}
mustDeny(
  'other',
  'change settings of WS_A',
  await call(O, 'PATCH', `/rest/v1/workspace_settings?workspace_id=eq.${WS_A}`, {
    approval_required: false,
  }),
)
mustDeny(
  'other',
  'insert category in WS_A',
  await call(O, 'POST', '/rest/v1/categories', { workspace_id: WS_A, name: '[probe]' }),
)
mustDeny(
  'other',
  'rpc dashboard_kpis(WS_A)',
  await call(O, 'POST', '/rest/v1/rpc/dashboard_kpis', {
    p_ws: WS_A,
    p_from: '2000-01-01',
    p_to: '2100-01-01',
    p_project: null,
  }),
)
mustDeny(
  'other',
  'rpc report_by_month(WS_A)',
  await call(O, 'POST', '/rest/v1/rpc/report_by_month', {
    p_ws: WS_A,
    p_from: '2000-01-01',
    p_to: '2100-01-01',
    p_project: null,
  }),
)
mustDeny(
  'other',
  'rpc add_workspace_member(WS_A)',
  await call(O, 'POST', '/rest/v1/rpc/add_workspace_member', {
    p_ws: WS_A,
    p_email: env.ADMIN_B_EMAIL,
    p_role: 'admin',
  }),
)
mustDeny(
  'other',
  'rpc set_member_role(WS_A)',
  await call(O, 'POST', '/rest/v1/rpc/set_member_role', {
    p_ws: WS_A,
    p_user: uuid0,
    p_role: 'admin',
  }),
)
mustDeny(
  'other',
  'rpc update_workspace(WS_A)',
  await call(O, 'POST', '/rest/v1/rpc/update_workspace', {
    p_id: WS_A,
    p_name: '[probe]',
    p_description: null,
    p_archived: true,
  }),
)
if (expA) {
  mustDeny(
    'other',
    'rpc approve_expense(WS_A)',
    await call(O, 'POST', '/rest/v1/rpc/approve_expense', { p_id: expA }),
  )
  mustDeny(
    'other',
    'rpc set_expense_paid(WS_A)',
    await call(O, 'POST', '/rest/v1/rpc/set_expense_paid', { p_ids: [expA], p_paid: true }),
  )
  mustDeny(
    'other',
    'rpc delete_expenses(WS_A)',
    await call(O, 'POST', '/rest/v1/rpc/delete_expenses', { p_ids: [expA] }),
  )
}
mustDeny(
  'other',
  'sign a receipt URL under WS_A',
  await call(O, 'POST', `/storage/v1/object/sign/receipts/${WS_A}/${expA ?? uuid0}/x.pdf`, {
    expiresIn: 60,
  }),
)
mustDeny(
  'other',
  'list receipts of WS_A',
  await call(O, 'POST', '/storage/v1/object/list/receipts', { prefix: `${WS_A}/`, limit: 5 }),
)
mustDeny(
  'other',
  'upload a receipt under WS_A',
  await call(
    O,
    'POST',
    `/storage/v1/object/receipts/${WS_A}/${expA ?? uuid0}/probe.pdf`,
    undefined,
    { 'content-type': 'application/pdf' },
  ),
)
{
  const own = await call(O, 'POST', '/rest/v1/rpc/portfolio_overview', {
    p_from: '2000-01-01',
    p_to: '2100-01-01',
  })
  const leaked = Array.isArray(own.json) && own.json.some((r) => r.workspace_id === WS_A)
  check('other', 'portfolio does not list WS_A', !leaked, 'WS_A appeared in portfolio_overview')
}

console.log('\n== logos and photos (public "avatars" bucket) ==')
const sub = (token) => JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).sub
const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)
async function upload(token, path, bytes, type) {
  const res = await fetch(`${URL_}/storage/v1/object/avatars/${path}`, {
    method: 'POST',
    headers: {
      apikey: env.SUPABASE_ANON_KEY,
      authorization: `Bearer ${token ?? env.SUPABASE_ANON_KEY}`,
      'content-type': type,
    },
    body: bytes,
  })
  const text = await res.text()
  return { status: res.status, json: null, text }
}
const stamp = Date.now().toString(36)
const uidAdmin = sub(tokens.admin)
const uidLeitor = sub(tokens.leitor)
const rejected = (r) => r.status >= 400
const tryUpload = async (who, token, path, bytes, type, what) =>
  check(
    who,
    what,
    rejected(await upload(token, path, bytes, type)),
    `upload to ${path} was accepted`,
  )

await tryUpload(
  'anon',
  null,
  `workspaces/${WS_A}/p-${stamp}.png`,
  PNG_1PX,
  'image/png',
  'upload a logo',
)
await tryUpload(
  'anon',
  null,
  `users/${uidAdmin}/p-${stamp}.png`,
  PNG_1PX,
  'image/png',
  'upload a photo',
)
await tryUpload(
  'leitor',
  tokens.leitor,
  `workspaces/${WS_A}/p-${stamp}.png`,
  PNG_1PX,
  'image/png',
  'upload a workspace logo',
)
await tryUpload(
  'gestor',
  tokens.gestor,
  `workspaces/${WS_A}/p-${stamp}.png`,
  PNG_1PX,
  'image/png',
  'upload a workspace logo',
)
await tryUpload(
  'other',
  tokens.other,
  `workspaces/${WS_A}/p-${stamp}.png`,
  PNG_1PX,
  'image/png',
  'upload a logo into WS_A',
)
await tryUpload(
  'leitor',
  tokens.leitor,
  `users/${uidAdmin}/p-${stamp}.png`,
  PNG_1PX,
  'image/png',
  "upload into someone else's photo folder",
)
await tryUpload(
  'admin',
  tokens.admin,
  `users/${uidLeitor}/p-${stamp}.png`,
  PNG_1PX,
  'image/png',
  "upload into another person's photo folder (even as admin)",
)
await tryUpload(
  'admin',
  tokens.admin,
  `receipts/${WS_A}/p-${stamp}.png`,
  PNG_1PX,
  'image/png',
  'upload outside the allowed folders',
)
await tryUpload(
  'admin',
  tokens.admin,
  `workspaces/${WS_A}/p-${stamp}.svg`,
  Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'),
  'image/svg+xml',
  'upload an SVG as logo',
)
await tryUpload(
  'admin',
  tokens.admin,
  `workspaces/${WS_A}/p-${stamp}.html`,
  Buffer.from('<script>alert(1)</script>'),
  'text/html',
  'upload HTML as logo',
)
await tryUpload(
  'admin',
  tokens.admin,
  `workspaces/${WS_A}/p-${stamp}.png`,
  Buffer.alloc(1_100_000, 1),
  'image/png',
  'upload a file over 1 MB',
)
mustDeny(
  'leitor',
  'list the avatars bucket',
  await call(tokens.leitor, 'POST', '/storage/v1/object/list/avatars', {
    prefix: 'workspaces/',
    limit: 5,
  }),
)
mustDeny(
  'other',
  'list the avatars bucket',
  await call(tokens.other, 'POST', '/storage/v1/object/list/avatars', {
    prefix: `workspaces/${WS_A}/`,
    limit: 5,
  }),
)
mustDeny(
  'leitor',
  'rpc set_workspace_logo',
  await call(tokens.leitor, 'POST', '/rest/v1/rpc/set_workspace_logo', {
    p_id: WS_A,
    p_path: `workspaces/${WS_A}/x.png`,
  }),
)
mustDeny(
  'gestor',
  'rpc set_workspace_logo',
  await call(tokens.gestor, 'POST', '/rest/v1/rpc/set_workspace_logo', {
    p_id: WS_A,
    p_path: `workspaces/${WS_A}/x.png`,
  }),
)
mustDeny(
  'other',
  'rpc set_workspace_logo(WS_A)',
  await call(tokens.other, 'POST', '/rest/v1/rpc/set_workspace_logo', {
    p_id: WS_A,
    p_path: `workspaces/${WS_A}/x.png`,
  }),
)
{
  const r = await call(tokens.admin, 'POST', '/rest/v1/rpc/set_workspace_logo', {
    p_id: WS_A,
    p_path: `workspaces/${WS_B}/x.png`,
  })
  check(
    'admin',
    "set_workspace_logo refuses another workspace's path",
    r.status >= 400,
    `HTTP ${r.status}`,
  )
  const r2 = await call(tokens.admin, 'POST', '/rest/v1/rpc/set_workspace_logo', {
    p_id: WS_A,
    p_path: `../../receipts/x.png`,
  })
  check(
    'admin',
    'set_workspace_logo refuses a path that escapes the folder',
    r2.status >= 400,
    `HTTP ${r2.status}`,
  )
}
mustDeny(
  'gestor',
  'write logo_path directly',
  await call(tokens.gestor, 'PATCH', `/rest/v1/workspaces?id=eq.${WS_A}`, {
    logo_path: `workspaces/${WS_A}/x.png`,
  }),
)
mustDeny(
  'admin',
  'write logo_path directly (only the function may)',
  await call(tokens.admin, 'PATCH', `/rest/v1/workspaces?id=eq.${WS_A}`, {
    logo_path: `workspaces/${WS_A}/x.png`,
  }),
)
mustDeny(
  'leitor',
  "point own photo at someone else's file",
  await call(tokens.leitor, 'PATCH', `/rest/v1/profiles?id=eq.${uidLeitor}`, {
    avatar_path: `users/${uidAdmin}/x.png`,
  }),
)
mustDeny(
  'leitor',
  "change someone else's photo",
  await call(tokens.leitor, 'PATCH', `/rest/v1/profiles?id=eq.${uidAdmin}`, {
    avatar_path: `users/${uidAdmin}/x.png`,
  }),
)

if (WRITE) {
  console.log('\n== gestor creates data (marked, removed afterwards) ==')
  const mk = (amount, status) =>
    call(G, 'POST', '/rest/v1/expenses', {
      workspace_id: WS_A,
      project_id: projA,
      category_id: catA,
      description: '[security-probe] pode apagar',
      occurred_on: '2026-01-01',
      amount_original: amount,
      currency: 'BRL',
      status,
    })
  const made = []
  const big = await mk(999999, 'pago')
  if (big.status < 300 && big.json?.[0]) {
    made.push(big.json[0].id)
    check(
      'gestor',
      'big amount sent as "pago" does not skip approval',
      big.json[0].status === 'em_aprovacao',
      `status=${big.json[0].status}`,
    )
  } else {
    check('gestor', 'big amount sent as "pago" is refused or forced', true)
  }
  const forged = await call(G, 'POST', '/rest/v1/expenses', {
    workspace_id: WS_A,
    project_id: projA,
    category_id: catA,
    description: '[security-probe] pode apagar',
    occurred_on: '2026-01-01',
    amount_original: 1,
    currency: 'BRL',
    status: 'a_pagar',
    created_by: uuid0,
  })
  check(
    'gestor',
    'cannot forge created_by',
    denied(forged) || forged.json?.[0]?.created_by !== uuid0,
    JSON.stringify(forged.json).slice(0, 100),
  )
  if (forged.status < 300 && forged.json?.[0]) made.push(forged.json[0].id)
  const own = await call(G, 'POST', '/rest/v1/rpc/approve_expense', { p_id: made[0] ?? uuid0 })
  check('gestor', 'cannot approve even own request', denied(own), `HTTP ${own.status}`)
  if (made.length) await call(tokens.admin, 'POST', '/rest/v1/rpc/delete_expenses', { p_ids: made })
  console.log(
    `   removed ${made.length} test expense(s) (soft delete; shows in the admin's activity log)`,
  )
}

const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} checks passed`)
process.exit(failed.length ? 1 : 0)
