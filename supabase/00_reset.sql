-- ⚠️ APAGA TODOS OS DADOS do app (não mexe nos usuários do Auth). Use só para recomeçar.
drop trigger if exists on_auth_user_created      on auth.users;
drop trigger if exists on_auth_user_email_changed on auth.users;
drop trigger if exists on_auth_user_sign_in      on auth.users;
drop view  if exists public.expenses_view;
drop table if exists public.audit_log, public.expenses, public.project_budgets, public.projects,
                     public.vendors, public.categories, public.workspace_settings, public.workspace_members,
                     public.workspaces, public.profiles cascade;
drop function if exists public.is_active(), public.is_owner(), public.ws_role(uuid), public.is_member(uuid), public.ws_open(uuid),
  public.can_write(uuid), public.can_admin(uuid), public.can_manage_ws(uuid), public.shares_workspace(uuid), public.path_ws(text),
  public.handle_new_user(), public.sync_user_email(), public.touch_updated_at(), public.expenses_before_write(),
  public.audit_log_immutable(), public.log_change(), public.log_sign_in(), public._seed_workspace(uuid),
  public.create_workspace(text, text), public.update_workspace(uuid, text, text, boolean),
  public.add_workspace_member(uuid, text, public.app_role), public.set_member_role(uuid, uuid, public.app_role),
  public.remove_member(uuid, uuid), public.owner_set_account(uuid, boolean),
  public.set_expense_paid(uuid[], boolean, date), public.approve_expense(uuid), public.reject_expense(uuid, text),
  public.resubmit_expense(uuid), public.delete_expenses(uuid[]), public.restore_expenses(uuid[]),
  public.expand_recurrence(uuid), public.save_project(uuid, uuid, jsonb),
  public.dashboard_kpis(uuid, date, date, uuid), public.report_by_project(uuid, date, date, uuid),
  public.report_by_category(uuid, date, date, uuid), public.report_by_month(uuid, date, date, uuid),
  public.portfolio_overview(date, date), public.portfolio_by_month(date, date) cascade;
drop type if exists public.recurrence_kind, public.expense_status, public.app_role cascade;
drop policy if exists receipts_select on storage.objects;
drop policy if exists receipts_insert on storage.objects;
drop policy if exists receipts_update on storage.objects;
drop policy if exists receipts_delete on storage.objects;
