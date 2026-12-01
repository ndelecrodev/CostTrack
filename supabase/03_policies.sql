-- =====================================================================
-- CostTrack — 03_policies.sql
-- RLS (quem vê/altera o quê) e permissões de coluna.
-- Princípio: tudo negado por padrão. Cada pessoa só enxerga os ESPAÇOS de que participa;
-- o papel dela naquele espaço (admin/gestor/leitor) decide o que pode alterar.
-- Dados de um espaço nunca aparecem em outro: toda linha carrega workspace_id.
-- =====================================================================

-- 1) Anônimo não toca em nada; autenticado começa sem nada e recebe só o necessário
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon;

-- 2) Liga o RLS em todas as tabelas
alter table public.profiles            enable row level security;
alter table public.workspaces          enable row level security;
alter table public.workspace_members   enable row level security;
alter table public.workspace_settings  enable row level security;
alter table public.categories          enable row level security;
alter table public.vendors             enable row level security;
alter table public.projects            enable row level security;
alter table public.project_budgets     enable row level security;
alter table public.expenses            enable row level security;
alter table public.audit_log           enable row level security;

-- 3) Permissões de tabela/coluna (o RLS abaixo restringe as LINHAS)
grant usage on schema public to authenticated;

grant select on public.profiles, public.workspaces, public.workspace_members, public.workspace_settings,
                public.categories, public.vendors, public.projects, public.project_budgets,
                public.expenses, public.audit_log to authenticated;
grant select on public.expenses_view to authenticated;

grant update (full_name) on public.profiles to authenticated;                       -- só o próprio nome
-- workspaces e workspace_members: SEM escrita direta (só pelas funções create_workspace, update_workspace, add_workspace_member...)
grant update (approval_required, approval_limit, alert_pct, default_usd_rate) on public.workspace_settings to authenticated;
grant insert (workspace_id, name), update (name, active) on public.categories to authenticated;
grant insert (workspace_id, name, default_currency), update (name, default_currency) on public.vendors to authenticated;
grant insert (workspace_id, name, description, start_date, end_date, budget_total, archived),
      update (name, description, start_date, end_date, budget_total, archived) on public.projects to authenticated;
grant insert (workspace_id, project_id, category_id, amount), delete, update (amount) on public.project_budgets to authenticated;
-- Lançamentos: o app NÃO escreve status/aprovação/exclusão/espaço diretamente (só via RPC e gatilhos)
grant insert (workspace_id, project_id, category_id, vendor_id, description, occurred_on, due_date, amount_original, currency, fx_rate,
              status, recurrence, installments_total, installment_number, recurrence_group, notes, receipt_path)
      on public.expenses to authenticated;
grant update (project_id, category_id, vendor_id, description, occurred_on, due_date, amount_original, currency, fx_rate,
              notes, receipt_path, recurrence_group, installment_number)
      on public.expenses to authenticated;

-- 4) Funções que o app pode chamar (as auxiliares do RLS precisam ser executáveis por quem consulta)
grant execute on function
  public.is_active(), public.is_owner(), public.ws_role(uuid), public.is_member(uuid), public.ws_open(uuid),
  public.can_write(uuid), public.can_admin(uuid), public.can_manage_ws(uuid), public.shares_workspace(uuid), public.path_ws(text),
  public.create_workspace(text, text), public.update_workspace(uuid, text, text, boolean),
  public.add_workspace_member(uuid, text, public.app_role), public.set_member_role(uuid, uuid, public.app_role),
  public.remove_member(uuid, uuid), public.owner_set_account(uuid, boolean),
  public.set_expense_paid(uuid[], boolean, date), public.approve_expense(uuid), public.reject_expense(uuid, text),
  public.resubmit_expense(uuid), public.delete_expenses(uuid[]), public.restore_expenses(uuid[]),
  public.expand_recurrence(uuid), public.save_project(uuid, uuid, jsonb),
  public.dashboard_kpis(uuid, date, date, uuid), public.report_by_project(uuid, date, date, uuid),
  public.report_by_category(uuid, date, date, uuid), public.report_by_month(uuid, date, date, uuid),
  public.portfolio_overview(date, date), public.portfolio_by_month(date, date)
  to authenticated;
-- (_seed_workspace e as funções de gatilho NÃO são executáveis pelo app)

-- 5) Políticas de linha ------------------------------------------------

-- profiles: você se vê; vê quem divide espaço com você; o proprietário vê todos. Edita só o próprio nome.
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.shares_workspace(id) or public.is_owner());
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- workspaces / membros: leitura para quem participa (proprietário também enxerga todos os espaços para resgate)
create policy workspaces_select on public.workspaces for select to authenticated
  using (public.is_member(id) or public.is_owner());
create policy members_select on public.workspace_members for select to authenticated
  using (public.is_member(workspace_id) or public.is_owner() or user_id = (select auth.uid()));

-- configurações do espaço: membros leem; só admin do espaço altera
create policy wsettings_select on public.workspace_settings for select to authenticated using (public.is_member(workspace_id));
create policy wsettings_update on public.workspace_settings for update to authenticated
  using (public.can_admin(workspace_id)) with check (public.can_admin(workspace_id));

-- categorias: membros leem; só admin cria/edita (nunca exclui: só desativa)
create policy categories_select on public.categories for select to authenticated using (public.is_member(workspace_id));
create policy categories_insert on public.categories for insert to authenticated with check (public.can_admin(workspace_id));
create policy categories_update on public.categories for update to authenticated
  using (public.can_admin(workspace_id)) with check (public.can_admin(workspace_id));

-- fornecedores: admin e gestor
create policy vendors_select on public.vendors for select to authenticated using (public.is_member(workspace_id));
create policy vendors_insert on public.vendors for insert to authenticated with check (public.can_write(workspace_id));
create policy vendors_update on public.vendors for update to authenticated
  using (public.can_write(workspace_id)) with check (public.can_write(workspace_id));

-- projetos e orçamento por categoria: admin e gestor escrevem
create policy projects_select on public.projects for select to authenticated using (public.is_member(workspace_id));
create policy projects_insert on public.projects for insert to authenticated with check (public.can_write(workspace_id));
create policy projects_update on public.projects for update to authenticated
  using (public.can_write(workspace_id)) with check (public.can_write(workspace_id));

create policy pbudgets_select on public.project_budgets for select to authenticated using (public.is_member(workspace_id));
create policy pbudgets_insert on public.project_budgets for insert to authenticated with check (public.can_write(workspace_id));
create policy pbudgets_update on public.project_budgets for update to authenticated
  using (public.can_write(workspace_id)) with check (public.can_write(workspace_id));
create policy pbudgets_delete on public.project_budgets for delete to authenticated using (public.can_write(workspace_id));

-- lançamentos: leitura para membros (excluídos só o admin do espaço vê); criação por admin/gestor;
-- edição: admin em tudo, gestor só no que criou. Não existe política de DELETE.
create policy expenses_select on public.expenses for select to authenticated
  using (public.is_member(workspace_id) and (deleted_at is null or public.ws_role(workspace_id) = 'admin'));
create policy expenses_insert on public.expenses for insert to authenticated
  with check (public.can_write(workspace_id) and created_by = (select auth.uid()));
create policy expenses_update on public.expenses for update to authenticated
  using (deleted_at is null and (public.can_admin(workspace_id) or (public.can_write(workspace_id) and created_by = (select auth.uid()))))
  with check (deleted_at is null and (public.can_admin(workspace_id) or (public.can_write(workspace_id) and created_by = (select auth.uid()))));

-- registro de atividade: admin do espaço lê o do próprio espaço; eventos da plataforma (sem espaço) só o proprietário
create policy audit_select on public.audit_log for select to authenticated
  using ((workspace_id is not null and public.ws_role(workspace_id) = 'admin') or (workspace_id is null and public.is_owner()));
