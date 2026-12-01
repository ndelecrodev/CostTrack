-- =====================================================================
-- CostTrack — 01_schema.sql
-- Tabelas, tipos e índices. Modelo multi-espaço: cada espaço de trabalho (empresa/negócio)
-- tem equipe, categorias, fornecedores, projetos, lançamentos e regras próprios.
-- Como usar: Supabase > SQL Editor > cole e execute (ordem: 01, 02, 03, 04).
-- Para recomeçar do zero use 00_reset.sql (apaga TUDO que é do app).
-- =====================================================================

-- ---------- Tipos ----------
create type public.app_role        as enum ('admin', 'gestor', 'leitor');   -- papel DENTRO de um espaço
create type public.expense_status  as enum ('em_aprovacao', 'recusado', 'a_pagar', 'pago');
create type public.recurrence_kind as enum ('none', 'monthly', 'yearly', 'installments');

-- ---------- Perfis (1 linha por usuário do Supabase Auth) ----------
-- Nasce sozinha (trigger) com active = false. O PRIMEIRO usuário vira proprietário (is_owner) e ativo.
-- is_owner: pode criar espaços, bloquear contas e resgatar um espaço sem administrador.
-- active: conta liberada (acontece ao ser adicionada a um espaço). blocked: bloqueio do proprietário.
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       text not null,
  full_name   text not null default '',
  is_owner    boolean not null default false,
  active      boolean not null default false,
  blocked     boolean not null default false,
  created_at  timestamptz not null default now(),
  constraint profiles_name_len check (char_length(full_name) <= 120)
);
create unique index profiles_single_owner_idx on public.profiles ((true)) where is_owner;   -- um único proprietário

-- ---------- Espaços de trabalho ----------
create table public.workspaces (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 1 and 80),
  description text check (char_length(description) <= 300),
  archived    boolean not null default false,
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index workspaces_name_uq on public.workspaces (lower(btrim(name)));

-- Quem participa de cada espaço, e com qual papel
create table public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  role         public.app_role not null default 'leitor',
  added_by     uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index workspace_members_user_idx on public.workspace_members (user_id);

-- ---------- Configurações (uma linha por espaço) ----------
create table public.workspace_settings (
  workspace_id      uuid primary key references public.workspaces(id) on delete cascade,
  approval_required boolean       not null default true,
  approval_limit    numeric(14,2) not null default 5000 check (approval_limit >= 0),
  alert_pct         smallint      not null default 70   check (alert_pct between 1 and 100),
  default_usd_rate  numeric(10,4) not null default 5.54 check (default_usd_rate > 0),
  updated_at        timestamptz   not null default now()
);

-- ---------- Categorias e fornecedores (por espaço) ----------
create table public.categories (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name         text not null check (char_length(btrim(name)) between 1 and 80),
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  unique (id, workspace_id)
);
create unique index categories_name_uq on public.categories (workspace_id, lower(btrim(name)));

create table public.vendors (
  id               uuid primary key default gen_random_uuid(),
  workspace_id     uuid not null references public.workspaces(id) on delete cascade,
  name             text not null check (char_length(btrim(name)) between 1 and 120),
  default_currency text not null default 'BRL' check (default_currency in ('BRL', 'USD')),
  created_at       timestamptz not null default now(),
  unique (id, workspace_id)
);
create unique index vendors_name_uq on public.vendors (workspace_id, lower(btrim(name)));

-- ---------- Projetos e orçamento por categoria ----------
create table public.projects (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name         text not null check (char_length(btrim(name)) between 1 and 120),
  description  text check (char_length(description) <= 500),
  start_date   date,
  end_date     date,
  budget_total numeric(14,2) not null default 0 check (budget_total >= 0),
  archived     boolean not null default false,
  created_by   uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (id, workspace_id),
  constraint projects_dates check (end_date is null or start_date is null or end_date >= start_date)
);
create unique index projects_name_uq on public.projects (workspace_id, lower(btrim(name)));

create table public.project_budgets (
  workspace_id uuid not null,
  project_id   uuid not null,
  category_id  uuid not null,
  amount       numeric(14,2) not null check (amount >= 0),
  primary key (project_id, category_id),
  -- chaves compostas: projeto e categoria TÊM que ser do mesmo espaço
  foreign key (project_id,  workspace_id) references public.projects(id, workspace_id)   on delete cascade,
  foreign key (category_id, workspace_id) references public.categories(id, workspace_id)
);

-- ---------- Lançamentos ----------
-- "Atrasado" não é status gravado: é a_pagar com vencimento passado (ver expenses_view).
-- Remoção é lógica (deleted_at) para permitir "Desfazer" e manter o histórico.
-- Valores sempre convertidos para BRL (amount_brl): moeda-base única da plataforma.
create table public.expenses (
  id                uuid primary key default gen_random_uuid(),
  workspace_id      uuid not null references public.workspaces(id) on delete cascade,
  project_id        uuid not null,
  category_id       uuid not null,
  vendor_id         uuid,
  description       text not null check (char_length(btrim(description)) between 1 and 160),
  occurred_on       date not null default current_date,
  due_date          date,
  amount_original   numeric(14,2) not null check (amount_original > 0 and amount_original < 1000000000),
  currency          text not null default 'BRL' check (currency in ('BRL', 'USD')),
  fx_rate           numeric(10,4) check (fx_rate > 0),
  amount_brl        numeric(14,2) generated always as (
                      case when currency = 'BRL' then amount_original
                           else round(amount_original * coalesce(fx_rate, 0), 2) end
                    ) stored,
  status            public.expense_status not null default 'a_pagar',
  paid_on           date,
  recurrence        public.recurrence_kind not null default 'none',
  installments_total  smallint check (installments_total between 2 and 60),
  installment_number  smallint check (installment_number >= 1),
  recurrence_group  uuid,
  notes             text check (char_length(notes) <= 1000),
  -- caminho no storage: <workspace_id>/<expense_id>/<arquivo>
  receipt_path      text check (receipt_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9._-]{1,120}$'),
  created_by        uuid not null references public.profiles(id) default auth.uid(),
  approved_by       uuid references public.profiles(id),
  approved_at       timestamptz,
  rejection_reason  text check (char_length(rejection_reason) between 3 and 500),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  deleted_by        uuid references public.profiles(id),
  foreign key (project_id,  workspace_id) references public.projects(id, workspace_id),
  foreign key (category_id, workspace_id) references public.categories(id, workspace_id),
  foreign key (vendor_id,   workspace_id) references public.vendors(id, workspace_id),
  constraint expenses_fx_required  check (currency = 'BRL' or fx_rate is not null),
  constraint expenses_paid_date    check (status <> 'pago' or paid_on is not null),
  constraint expenses_reject_reason check (status <> 'recusado' or rejection_reason is not null)
);
create index expenses_ws_date_idx   on public.expenses (workspace_id, occurred_on) where deleted_at is null;
create index expenses_project_idx   on public.expenses (project_id)  where deleted_at is null;
create index expenses_category_idx  on public.expenses (category_id) where deleted_at is null;
create index expenses_status_idx    on public.expenses (workspace_id, status) where deleted_at is null;
create index expenses_due_idx       on public.expenses (due_date)    where deleted_at is null and status = 'a_pagar';

-- ---------- Registro de atividade (somente leitura para o app) ----------
-- workspace_id nulo = evento da plataforma (contas, bloqueios), visível só ao proprietário.
create table public.audit_log (
  id           bigint generated always as identity primary key,
  at           timestamptz not null default now(),
  workspace_id uuid,
  actor_id     uuid,
  actor_name   text not null default 'Sistema',
  action       text not null,
  entity       text not null,
  entity_id    text,
  summary      text not null,
  details      jsonb
);
create index audit_log_ws_at_idx on public.audit_log (workspace_id, at desc);
