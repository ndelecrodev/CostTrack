-- =====================================================================
-- CostTrack — 02_functions.sql
-- Funções auxiliares, gatilhos (triggers), regras de aprovação, espaços e relatórios.
-- Todas usam search_path vazio (nomes sempre completos) por segurança.
-- =====================================================================

-- ---------- Auxiliares usadas pelo RLS ----------
create or replace function public.is_active()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.active and not p.blocked)
$$;

create or replace function public.is_owner()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.active and not p.blocked and p.is_owner)
$$;

-- Papel da pessoa no espaço (nulo se não participa ou a conta está inativa)
create or replace function public.ws_role(p_ws uuid)
returns public.app_role language sql stable security definer set search_path = '' as $$
  select m.role
    from public.workspace_members m
    join public.profiles p on p.id = m.user_id and p.active and not p.blocked
   where m.workspace_id = p_ws and m.user_id = auth.uid()
$$;

create or replace function public.is_member(p_ws uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.ws_role(p_ws) is not null
$$;

create or replace function public.ws_open(p_ws uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.workspaces w where w.id = p_ws and not w.archived)
$$;

-- Escrever (admin/gestor) e administrar (admin): ambos exigem espaço NÃO arquivado
create or replace function public.can_write(p_ws uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.ws_role(p_ws) in ('admin', 'gestor'), false) and public.ws_open(p_ws)
$$;

create or replace function public.can_admin(p_ws uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.ws_role(p_ws) = 'admin', false) and public.ws_open(p_ws)
$$;

-- Gerir equipe/espaço: administrador do espaço ou o proprietário da plataforma (resgate)
create or replace function public.can_manage_ws(p_ws uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.ws_role(p_ws) = 'admin', false) or public.is_owner()
$$;

-- Duas pessoas dividem algum espaço? (para enxergar nome/e-mail do colega)
create or replace function public.shares_workspace(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspace_members a
      join public.workspace_members b on b.workspace_id = a.workspace_id
     where a.user_id = auth.uid() and b.user_id = p_user
  ) and public.is_active()
$$;

-- Extrai o id do espaço do caminho do arquivo no storage (nulo se malformado)
create or replace function public.path_ws(p_name text)
returns uuid language sql immutable set search_path = '' as $$
  select case when split_part(p_name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then split_part(p_name, '/', 1)::uuid end
$$;

-- ---------- Novo usuário no Auth => perfil bloqueado (o primeiro vira proprietário) ----------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare first_user boolean;
begin
  select not exists (select 1 from public.profiles) into first_user;
  insert into public.profiles (id, email, full_name, is_owner, active)
  values (
    new.id,
    coalesce(new.email, ''),
    left(coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(coalesce(new.email, ''), '@', 1)), 120),
    first_user, first_user
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Mantém o e-mail do perfil igual ao do Auth
create or replace function public.sync_user_email()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email is distinct from old.email then
    update public.profiles set email = coalesce(new.email, '') where id = new.id;
  end if;
  return new;
end $$;
create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function public.sync_user_email();

-- ---------- updated_at ----------
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

create trigger workspaces_touch before update on public.workspaces          for each row execute function public.touch_updated_at();
create trigger projects_touch   before update on public.projects            for each row execute function public.touch_updated_at();
create trigger expenses_touch   before update on public.expenses            for each row execute function public.touch_updated_at();
create trigger settings_touch   before update on public.workspace_settings  for each row execute function public.touch_updated_at();

-- ---------- Regras do lançamento (aprovação, câmbio, datas, espaço) ----------
-- Esta é a regra de segurança do negócio: ela vive no banco, então
-- nenhum cliente (nem uma chamada direta à API) consegue contorná-la.
create or replace function public.expenses_before_write()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  s public.workspace_settings;
  v numeric(14,2);
  needs boolean;
  archived_project boolean;
begin
  select * into s from public.workspace_settings where workspace_id = new.workspace_id;
  if not found then raise exception 'Espaço de trabalho sem configurações.'; end if;

  if tg_op = 'UPDATE' then new.workspace_id := old.workspace_id; end if;   -- um lançamento nunca muda de espaço

  if new.currency = 'BRL' then new.fx_rate := null;
  elsif new.fx_rate is null then new.fx_rate := s.default_usd_rate;
  end if;

  v := case when new.currency = 'BRL' then new.amount_original
            else round(new.amount_original * new.fx_rate, 2) end;
  needs := s.approval_required and v > s.approval_limit;

  if tg_op = 'INSERT' then
    if not public.ws_open(new.workspace_id) then
      raise exception 'Este espaço está arquivado. Reative-o para lançar custos.' using errcode = 'P0001';
    end if;
    new.created_by := coalesce(auth.uid(), new.created_by);
    new.approved_by := null; new.approved_at := null; new.rejection_reason := null;
    new.deleted_at := null;  new.deleted_by := null;
    select pr.archived into archived_project from public.projects pr where pr.id = new.project_id;
    if archived_project then
      raise exception 'Este projeto está arquivado. Reative-o para lançar custos.' using errcode = 'P0001';
    end if;
    if needs then new.status := 'em_aprovacao';
    elsif new.status in ('em_aprovacao', 'recusado') then new.status := 'a_pagar';
    end if;
  else
    -- Alterou o valor: reavalia a aprovação
    if (old.amount_original, old.currency, old.fx_rate) is distinct from (new.amount_original, new.currency, new.fx_rate) then
      if needs then
        new.status := 'em_aprovacao'; new.approved_by := null; new.approved_at := null; new.rejection_reason := null;
      elsif old.status in ('em_aprovacao', 'recusado') then
        new.status := 'a_pagar'; new.rejection_reason := null;
      end if;
    end if;
  end if;

  if new.status = 'pago' and new.paid_on is null then new.paid_on := current_date; end if;
  if new.status <> 'pago' then new.paid_on := null; end if;
  if new.status <> 'recusado' then new.rejection_reason := null; end if;
  return new;
end $$;

create trigger expenses_rules before insert or update on public.expenses
  for each row execute function public.expenses_before_write();

-- ---------- Registro de atividade ----------
create or replace function public.audit_log_immutable()
returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'O registro de atividade não pode ser alterado.'; end $$;
create trigger audit_log_no_update before update or delete on public.audit_log
  for each row execute function public.audit_log_immutable();

create or replace function public.log_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  aname text := 'Sistema';
  act text; summ text; det jsonb := null; eid text; ws uuid;
  o jsonb; n jsonb; k text; changes jsonb := '{}'::jsonb; mail text;
begin
  if actor is not null then
    select coalesce(nullif(p.full_name, ''), p.email) into aname from public.profiles p where p.id = actor;
    aname := coalesce(aname, 'Sistema');
  end if;

  if tg_op = 'DELETE' then
    o := to_jsonb(old); n := null;
  elsif tg_op = 'INSERT' then
    o := null; n := to_jsonb(new);
  else
    o := to_jsonb(old); n := to_jsonb(new);
    for k in select key from jsonb_each(n) loop
      if k not in ('updated_at') and (o -> k) is distinct from (n -> k) then
        changes := changes || jsonb_build_object(k, jsonb_build_object('de', o -> k, 'para', n -> k));
      end if;
    end loop;
    if changes = '{}'::jsonb then return new; end if;
    det := changes;
  end if;

  ws := case tg_table_name
          when 'workspaces' then coalesce(n ->> 'id', o ->> 'id')::uuid
          when 'profiles'   then null
          else coalesce(n ->> 'workspace_id', o ->> 'workspace_id')::uuid end;
  eid := coalesce(n ->> 'id', o ->> 'id', n ->> 'user_id', o ->> 'user_id', n ->> 'project_id', o ->> 'project_id', n ->> 'workspace_id');

  if tg_table_name = 'expenses' then
    summ := coalesce(n ->> 'description', o ->> 'description');
    if tg_op = 'INSERT' then
      act := case when new.status = 'em_aprovacao' then 'Criou (em aprovação)' else 'Criou' end;
    elsif (o ->> 'deleted_at') is null and (n ->> 'deleted_at') is not null then act := 'Excluiu';
    elsif (o ->> 'deleted_at') is not null and (n ->> 'deleted_at') is null then act := 'Restaurou';
    elsif old.status = 'em_aprovacao' and new.status = 'a_pagar' and new.approved_at is not null then act := 'Aprovou';
    elsif new.status = 'recusado' and old.status <> 'recusado' then
      act := 'Recusou'; summ := summ || ' — motivo: ' || coalesce(new.rejection_reason, '');
    elsif new.status = 'pago' and old.status <> 'pago' then act := 'Marcou como pago';
    elsif old.status = 'pago' and new.status <> 'pago' then act := 'Reabriu';
    else act := 'Editou'; end if;
  elsif tg_table_name = 'profiles' then
    summ := 'Conta ' || coalesce(n ->> 'email', o ->> 'email');
    act := case tg_op when 'INSERT' then 'Criou' when 'DELETE' then 'Excluiu' else 'Editou' end;
  elsif tg_table_name = 'workspace_members' then
    select p.email into mail from public.profiles p where p.id = coalesce(n ->> 'user_id', o ->> 'user_id')::uuid;
    summ := 'Acesso de ' || coalesce(mail, '?') || ' (' || coalesce(n ->> 'role', o ->> 'role') || ')';
    act := case tg_op when 'INSERT' then 'Adicionou' when 'DELETE' then 'Removeu' else 'Alterou perfil' end;
  elsif tg_table_name = 'workspace_settings' then
    summ := 'Configurações do espaço'; act := 'Editou';
  elsif tg_table_name = 'workspaces' then
    summ := coalesce(n ->> 'name', o ->> 'name');
    act := case tg_op when 'INSERT' then 'Criou o espaço' else 'Editou o espaço' end;
  else
    summ := coalesce(n ->> 'name', o ->> 'name', tg_table_name);
    act := case tg_op when 'INSERT' then 'Criou' when 'DELETE' then 'Excluiu' else 'Editou' end;
  end if;

  insert into public.audit_log (workspace_id, actor_id, actor_name, action, entity, entity_id, summary, details)
  values (ws, actor, aname, act, tg_table_name, eid, left(summ, 300), det);
  return coalesce(new, old);
end $$;

create trigger audit_workspaces after insert or update on public.workspaces          for each row execute function public.log_change();
create trigger audit_members    after insert or update or delete on public.workspace_members for each row execute function public.log_change();
create trigger audit_expenses   after insert or update on public.expenses            for each row execute function public.log_change();
create trigger audit_projects   after insert or update or delete on public.projects  for each row execute function public.log_change();
create trigger audit_budgets    after insert or update or delete on public.project_budgets for each row execute function public.log_change();
create trigger audit_category   after insert or update on public.categories          for each row execute function public.log_change();
create trigger audit_vendors    after insert or update on public.vendors             for each row execute function public.log_change();
create trigger audit_profiles   after insert or update or delete on public.profiles  for each row execute function public.log_change();
create trigger audit_settings   after update on public.workspace_settings            for each row execute function public.log_change();

-- Login no Auth => registro "Entrou" em cada espaço de que a pessoa participa
create or replace function public.log_sign_in()
returns trigger language plpgsql security definer set search_path = '' as $$
declare nm text; m record; found_any boolean := false;
begin
  if new.last_sign_in_at is distinct from old.last_sign_in_at and new.last_sign_in_at is not null then
    nm := coalesce((select nullif(p.full_name, '') from public.profiles p where p.id = new.id), new.email, 'Usuário');
    for m in select workspace_id from public.workspace_members where user_id = new.id loop
      insert into public.audit_log (workspace_id, actor_id, actor_name, action, entity, entity_id, summary)
      values (m.workspace_id, new.id, nm, 'Entrou', 'auth', new.id::text, 'Login');
      found_any := true;
    end loop;
    if not found_any then
      insert into public.audit_log (workspace_id, actor_id, actor_name, action, entity, entity_id, summary)
      values (null, new.id, nm, 'Entrou', 'auth', new.id::text, 'Login');
    end if;
  end if;
  return new;
end $$;
create trigger on_auth_user_sign_in
  after update of last_sign_in_at on auth.users
  for each row execute function public.log_sign_in();

-- =====================================================================
-- Espaços de trabalho e equipe (RPC)
-- =====================================================================

-- Dados-base de um espaço novo (uso interno; não exposta ao app)
create or replace function public._seed_workspace(p_ws uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.workspace_settings (workspace_id) values (p_ws) on conflict do nothing;
  insert into public.categories (workspace_id, name)
  select p_ws, n from unnest(array['Pessoas', 'Infra e cloud', 'Licenças e SaaS', 'Marketing', 'Impostos e taxas', 'Outros']) n
  on conflict do nothing;
end $$;

-- Só o proprietário cria espaços; quem cria vira administrador dele
create or replace function public.create_workspace(p_name text, p_description text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare ws uuid;
begin
  if not public.is_owner() then raise exception 'Só o proprietário cria espaços de trabalho.' using errcode = '42501'; end if;
  if p_name is null or char_length(btrim(p_name)) < 1 then raise exception 'Informe o nome do espaço.'; end if;
  insert into public.workspaces (name, description, created_by)
  values (btrim(p_name), nullif(btrim(p_description), ''), auth.uid()) returning id into ws;
  perform public._seed_workspace(ws);
  insert into public.workspace_members (workspace_id, user_id, role, added_by) values (ws, auth.uid(), 'admin', auth.uid());
  return ws;
end $$;

-- Renomear / arquivar / reativar (administrador do espaço ou proprietário)
create or replace function public.update_workspace(p_id uuid, p_name text, p_description text, p_archived boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_manage_ws(p_id) then raise exception 'Sem permissão.' using errcode = '42501'; end if;
  if p_name is null or char_length(btrim(p_name)) < 1 then raise exception 'Informe o nome do espaço.'; end if;
  update public.workspaces set name = btrim(p_name), description = nullif(btrim(p_description), ''), archived = coalesce(p_archived, archived)
   where id = p_id;
  if not found then raise exception 'Espaço não encontrado.'; end if;
end $$;

-- Adiciona ao espaço uma pessoa que JÁ tem conta (Authentication > Users). Libera a conta se ainda estava inativa.
create or replace function public.add_workspace_member(p_ws uuid, p_email text, p_role public.app_role)
returns void language plpgsql security definer set search_path = '' as $$
declare pr public.profiles;
begin
  if not public.can_manage_ws(p_ws) then raise exception 'Só administradores adicionam pessoas.' using errcode = '42501'; end if;
  select * into pr from public.profiles where lower(email) = lower(btrim(p_email));
  if not found then raise exception 'Nenhuma conta com esse e-mail. Crie o usuário em Authentication > Users primeiro.'; end if;
  if pr.blocked then raise exception 'Esta conta está bloqueada pelo proprietário.'; end if;
  if exists (select 1 from public.workspace_members where workspace_id = p_ws and user_id = pr.id) then
    raise exception 'Esta pessoa já participa do espaço.';
  end if;
  if not pr.active then update public.profiles set active = true where id = pr.id; end if;
  insert into public.workspace_members (workspace_id, user_id, role, added_by) values (p_ws, pr.id, p_role, auth.uid());
end $$;

-- Troca o papel de alguém no espaço. Nunca deixa o espaço sem administrador.
create or replace function public.set_member_role(p_ws uuid, p_user uuid, p_role public.app_role)
returns void language plpgsql security definer set search_path = '' as $$
declare admins integer;
begin
  if not public.can_manage_ws(p_ws) then raise exception 'Só administradores alteram acessos.' using errcode = '42501'; end if;
  update public.workspace_members set role = p_role where workspace_id = p_ws and user_id = p_user;
  if not found then raise exception 'Esta pessoa não participa do espaço.'; end if;
  select count(*) into admins from public.workspace_members m join public.profiles p on p.id = m.user_id and p.active and not p.blocked
   where m.workspace_id = p_ws and m.role = 'admin';
  if admins = 0 then raise exception 'O espaço precisa de pelo menos um administrador ativo.'; end if;
end $$;

create or replace function public.remove_member(p_ws uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare admins integer;
begin
  if not public.can_manage_ws(p_ws) then raise exception 'Só administradores removem pessoas.' using errcode = '42501'; end if;
  delete from public.workspace_members where workspace_id = p_ws and user_id = p_user;
  if not found then raise exception 'Esta pessoa não participa do espaço.'; end if;
  select count(*) into admins from public.workspace_members m join public.profiles p on p.id = m.user_id and p.active and not p.blocked
   where m.workspace_id = p_ws and m.role = 'admin';
  if admins = 0 then raise exception 'O espaço precisa de pelo menos um administrador ativo.'; end if;
end $$;

-- Proprietário bloqueia/desbloqueia uma conta em toda a plataforma
create or replace function public.owner_set_account(p_user uuid, p_blocked boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner() then raise exception 'Só o proprietário bloqueia contas.' using errcode = '42501'; end if;
  if p_user = auth.uid() then raise exception 'Você não pode bloquear a própria conta.'; end if;
  update public.profiles set blocked = p_blocked, active = case when p_blocked then false else exists (
           select 1 from public.workspace_members m where m.user_id = p_user) end
   where id = p_user;
  if not found then raise exception 'Conta não encontrada.'; end if;
end $$;

-- =====================================================================
-- Ações sobre lançamentos e projetos (RPC)
-- =====================================================================

-- Marcar como pago / reabrir (vários de uma vez; só os que a pessoa pode alterar)
create or replace function public.set_expense_paid(p_ids uuid[], p_paid boolean default true, p_date date default current_date)
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  update public.expenses e
     set status = case when p_paid then 'pago'::public.expense_status else 'a_pagar'::public.expense_status end,
         paid_on = case when p_paid then coalesce(p_date, current_date) else null end
   where e.id = any (p_ids) and e.deleted_at is null and e.status in ('a_pagar', 'pago') and public.can_write(e.workspace_id);
  get diagnostics n = row_count;
  return n;
end $$;

-- Aprovar (administrador do espaço; ninguém aprova o próprio pedido, exceto se houver um único admin ativo)
create or replace function public.approve_expense(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare e public.expenses; admins integer;
begin
  select * into e from public.expenses where id = p_id and deleted_at is null for update;
  if not found or not public.is_member(e.workspace_id) then raise exception 'Lançamento não encontrado.'; end if;
  if not public.can_admin(e.workspace_id) then raise exception 'Só administradores aprovam custos.' using errcode = '42501'; end if;
  if e.status <> 'em_aprovacao' then raise exception 'Este lançamento não está aguardando aprovação.'; end if;
  select count(*) into admins from public.workspace_members m join public.profiles p on p.id = m.user_id and p.active and not p.blocked
   where m.workspace_id = e.workspace_id and m.role = 'admin';
  if e.created_by = auth.uid() and admins > 1 then
    raise exception 'Você não pode aprovar o próprio pedido. Peça a outro administrador.' using errcode = '42501';
  end if;
  update public.expenses set status = 'a_pagar', approved_by = auth.uid(), approved_at = now(), rejection_reason = null where id = p_id;
end $$;

create or replace function public.reject_expense(p_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare e public.expenses;
begin
  if p_reason is null or char_length(btrim(p_reason)) < 3 then raise exception 'Informe o motivo da recusa.'; end if;
  select * into e from public.expenses where id = p_id and deleted_at is null for update;
  if not found or not public.is_member(e.workspace_id) then raise exception 'Lançamento não encontrado.'; end if;
  if not public.can_admin(e.workspace_id) then raise exception 'Só administradores recusam custos.' using errcode = '42501'; end if;
  if e.status <> 'em_aprovacao' then raise exception 'Este lançamento não está aguardando aprovação.'; end if;
  update public.expenses set status = 'recusado', rejection_reason = left(btrim(p_reason), 500), approved_by = null, approved_at = null where id = p_id;
end $$;

-- Quem criou (ou um admin) reenvia um pedido recusado depois de ajustar
create or replace function public.resubmit_expense(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare e public.expenses; s public.workspace_settings;
begin
  select * into e from public.expenses where id = p_id and deleted_at is null for update;
  if not found or not public.is_member(e.workspace_id) then raise exception 'Lançamento não encontrado.'; end if;
  if not (public.can_admin(e.workspace_id) or (public.can_write(e.workspace_id) and e.created_by = auth.uid())) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if e.status <> 'recusado' then raise exception 'Só pedidos recusados podem ser reenviados.'; end if;
  select * into s from public.workspace_settings where workspace_id = e.workspace_id;
  update public.expenses
     set status = case when s.approval_required and e.amount_brl > s.approval_limit then 'em_aprovacao'::public.expense_status else 'a_pagar'::public.expense_status end,
         rejection_reason = null
   where id = p_id;
end $$;

-- Excluir (lógico) e desfazer. Gestor só mexe nos próprios; admin em todos.
create or replace function public.delete_expenses(p_ids uuid[])
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  update public.expenses e set deleted_at = now(), deleted_by = auth.uid()
   where e.id = any (p_ids) and e.deleted_at is null and public.can_write(e.workspace_id)
     and (public.can_admin(e.workspace_id) or e.created_by = auth.uid());
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.restore_expenses(p_ids uuid[])
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  update public.expenses e set deleted_at = null, deleted_by = null
   where e.id = any (p_ids) and e.deleted_at is not null and public.can_write(e.workspace_id)
     and (public.can_admin(e.workspace_id) or e.deleted_by = auth.uid());
  get diagnostics n = row_count;
  return n;
end $$;

-- Gera as próximas ocorrências de um lançamento recorrente (mensal: +11, anual: +2, parcelado: até a última parcela).
-- Roda com as permissões de quem chama (RLS vale).
create or replace function public.expand_recurrence(p_expense_id uuid)
returns integer language plpgsql security invoker set search_path = '' as $$
declare e public.expenses; total integer; i integer; step interval; n integer := 0; grp uuid;
begin
  select * into e from public.expenses where id = p_expense_id and deleted_at is null;
  if not found then raise exception 'Lançamento não encontrado.'; end if;
  if e.recurrence = 'none' then return 0; end if;
  if e.recurrence_group is not null then raise exception 'Este lançamento já foi expandido.'; end if;
  if e.created_by <> auth.uid() and not public.can_admin(e.workspace_id) then raise exception 'Sem permissão.' using errcode = '42501'; end if;
  grp := e.id;
  step := case e.recurrence when 'yearly' then interval '1 year' else interval '1 month' end;
  total := case e.recurrence when 'monthly' then 12 when 'yearly' then 3 else coalesce(e.installments_total, 1) end;
  update public.expenses set recurrence_group = grp, installment_number = 1 where id = e.id;
  if not found then raise exception 'Sem permissão.' using errcode = '42501'; end if;
  for i in 1 .. total - 1 loop
    insert into public.expenses (workspace_id, project_id, category_id, vendor_id, description, occurred_on, due_date, amount_original, currency, fx_rate,
                                 status, recurrence, installments_total, installment_number, recurrence_group, notes)
    values (e.workspace_id, e.project_id, e.category_id, e.vendor_id, e.description,
            (e.occurred_on + step * i)::date, case when e.due_date is null then null else (e.due_date + step * i)::date end,
            e.amount_original, e.currency, e.fx_rate, 'a_pagar', e.recurrence, e.installments_total, i + 1, grp, e.notes);
    n := n + 1;
  end loop;
  return n;
end $$;

-- Salvar projeto + orçamento por categoria de uma vez.
-- p_data: {"name":"...","description":"...","start_date":"2026-07-01","end_date":"2026-12-31","budget_total":220000,
--          "archived":false,"budgets":[{"category_id":"<uuid>","amount":90000}, ...]}
create or replace function public.save_project(p_ws uuid, p_id uuid, p_data jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare pid uuid := p_id; total numeric(14,2); soma numeric(14,2); b jsonb;
begin
  total := coalesce((p_data ->> 'budget_total')::numeric, 0);
  select coalesce(sum((x ->> 'amount')::numeric), 0) into soma from jsonb_array_elements(coalesce(p_data -> 'budgets', '[]'::jsonb)) x;
  if soma > total then
    raise exception 'A soma das categorias (%) passa do orçamento total (%).', soma, total;
  end if;
  if pid is null then
    insert into public.projects (workspace_id, name, description, start_date, end_date, budget_total, archived)
    values (p_ws, p_data ->> 'name', p_data ->> 'description', (p_data ->> 'start_date')::date, (p_data ->> 'end_date')::date, total,
            coalesce((p_data ->> 'archived')::boolean, false))
    returning id into pid;
  else
    update public.projects set name = p_data ->> 'name', description = p_data ->> 'description',
           start_date = (p_data ->> 'start_date')::date, end_date = (p_data ->> 'end_date')::date,
           budget_total = total, archived = coalesce((p_data ->> 'archived')::boolean, false)
     where id = pid and workspace_id = p_ws;
    if not found then raise exception 'Projeto não encontrado ou sem permissão.'; end if;
    delete from public.project_budgets where project_id = pid and workspace_id = p_ws;
  end if;
  for b in select * from jsonb_array_elements(coalesce(p_data -> 'budgets', '[]'::jsonb)) loop
    if (b ->> 'amount')::numeric > 0 then
      insert into public.project_budgets (workspace_id, project_id, category_id, amount)
      values (p_ws, pid, (b ->> 'category_id')::uuid, (b ->> 'amount')::numeric);
    end if;
  end loop;
  return pid;
end $$;

-- =====================================================================
-- Views e relatórios (rodam com as permissões de quem consulta)
-- Definições: Realizado = pago · A pagar = a_pagar (inclui atrasados) · Saldo = orçamento − realizado − a pagar
-- "Em aprovação" NÃO entra em nenhum dos três.
-- =====================================================================
create or replace view public.expenses_view with (security_invoker = true) as
select e.*,
       case when e.status = 'a_pagar' and e.due_date is not null and e.due_date < current_date then 'atrasado' else e.status::text end as status_display,
       p.name  as project_name,
       c.name  as category_name,
       v.name  as vendor_name,
       cb.full_name as created_by_name
  from public.expenses e
  join public.projects   p on p.id = e.project_id
  join public.categories c on c.id = e.category_id
  left join public.vendors  v on v.id = e.vendor_id
  left join public.profiles cb on cb.id = e.created_by
 where e.deleted_at is null;

create or replace function public.dashboard_kpis(p_ws uuid, p_from date, p_to date, p_project uuid default null)
returns table (orcamento numeric, realizado numeric, a_pagar numeric, em_aprovacao numeric, em_aprovacao_qtd bigint,
               saldo numeric, atrasados_qtd bigint, atrasados_valor numeric, sem_comprovante_qtd bigint)
language sql stable security invoker set search_path = '' as $$
  with b as (
    select coalesce(sum(pr.budget_total), 0) as total
      from public.projects pr
     where pr.workspace_id = p_ws and not pr.archived and (p_project is null or pr.id = p_project)
       and coalesce(pr.start_date, p_from) <= p_to and coalesce(pr.end_date, p_to) >= p_from
  ), x as (
    select * from public.expenses e
     where e.workspace_id = p_ws and e.deleted_at is null and e.occurred_on between p_from and p_to and (p_project is null or e.project_id = p_project)
  )
  select b.total,
         coalesce(sum(x.amount_brl) filter (where x.status = 'pago'), 0),
         coalesce(sum(x.amount_brl) filter (where x.status = 'a_pagar'), 0),
         coalesce(sum(x.amount_brl) filter (where x.status = 'em_aprovacao'), 0),
         count(*) filter (where x.status = 'em_aprovacao'),
         b.total - coalesce(sum(x.amount_brl) filter (where x.status = 'pago'), 0) - coalesce(sum(x.amount_brl) filter (where x.status = 'a_pagar'), 0),
         count(*) filter (where x.status = 'a_pagar' and x.due_date < current_date),
         coalesce(sum(x.amount_brl) filter (where x.status = 'a_pagar' and x.due_date < current_date), 0),
         count(*) filter (where x.receipt_path is null and x.status in ('a_pagar', 'pago'))
    from b left join x on true
   group by b.total
$$;

create or replace function public.report_by_project(p_ws uuid, p_from date, p_to date, p_project uuid default null)
returns table (project_id uuid, project_name text, orcamento numeric, realizado numeric, a_pagar numeric, saldo numeric, uso_pct numeric)
language sql stable security invoker set search_path = '' as $$
  select pr.id, pr.name, pr.budget_total,
         coalesce(sum(e.amount_brl) filter (where e.status = 'pago'), 0),
         coalesce(sum(e.amount_brl) filter (where e.status = 'a_pagar'), 0),
         pr.budget_total - coalesce(sum(e.amount_brl) filter (where e.status in ('pago', 'a_pagar')), 0),
         case when pr.budget_total = 0 then 0
              else round(100 * coalesce(sum(e.amount_brl) filter (where e.status = 'pago'), 0) / pr.budget_total, 1) end
    from public.projects pr
    left join public.expenses e on e.project_id = pr.id and e.deleted_at is null and e.occurred_on between p_from and p_to
   where pr.workspace_id = p_ws and not pr.archived and (p_project is null or pr.id = p_project)
   group by pr.id, pr.name, pr.budget_total
   order by pr.name
$$;

create or replace function public.report_by_category(p_ws uuid, p_from date, p_to date, p_project uuid default null)
returns table (category_id uuid, category_name text, orcamento numeric, realizado numeric, a_pagar numeric, saldo numeric, uso_pct numeric)
language sql stable security invoker set search_path = '' as $$
  with bud as (
    select pb.category_id, sum(pb.amount) as amount
      from public.project_budgets pb join public.projects pr on pr.id = pb.project_id
     where pb.workspace_id = p_ws and not pr.archived and (p_project is null or pr.id = p_project)
     group by pb.category_id
  ), ex as (
    select e.category_id,
           sum(e.amount_brl) filter (where e.status = 'pago') as realizado,
           sum(e.amount_brl) filter (where e.status = 'a_pagar') as a_pagar
      from public.expenses e
     where e.workspace_id = p_ws and e.deleted_at is null and e.occurred_on between p_from and p_to and (p_project is null or e.project_id = p_project)
     group by e.category_id
  )
  select c.id, c.name, coalesce(bud.amount, 0), coalesce(ex.realizado, 0), coalesce(ex.a_pagar, 0),
         coalesce(bud.amount, 0) - coalesce(ex.realizado, 0) - coalesce(ex.a_pagar, 0),
         case when coalesce(bud.amount, 0) = 0 then 0 else round(100 * coalesce(ex.realizado, 0) / bud.amount, 1) end
    from public.categories c
    left join bud on bud.category_id = c.id
    left join ex  on ex.category_id = c.id
   where c.workspace_id = p_ws and (c.active or ex.realizado is not null or ex.a_pagar is not null)
   order by c.name
$$;

create or replace function public.report_by_month(p_ws uuid, p_from date, p_to date, p_project uuid default null)
returns table (month date, realizado numeric, a_pagar numeric)
language sql stable security invoker set search_path = '' as $$
  select m::date,
         coalesce(sum(e.amount_brl) filter (where e.status = 'pago'), 0),
         coalesce(sum(e.amount_brl) filter (where e.status = 'a_pagar'), 0)
    from generate_series(date_trunc('month', p_from), date_trunc('month', p_to), interval '1 month') m
    left join public.expenses e
      on e.workspace_id = p_ws and e.deleted_at is null and date_trunc('month', e.occurred_on) = m and (p_project is null or e.project_id = p_project)
   group by m order by m
$$;

-- ---------- Portfólio: visão consolidada de TODOS os espaços ativos de que a pessoa participa ----------
-- (RLS filtra: cada pessoa só soma o que já pode ver.)
create or replace function public.portfolio_overview(p_from date, p_to date)
returns table (workspace_id uuid, workspace_name text, my_role public.app_role, orcamento numeric, realizado numeric, a_pagar numeric,
               saldo numeric, uso_pct numeric, em_aprovacao_qtd bigint, atrasados_qtd bigint, projetos_qtd bigint)
language sql stable security invoker set search_path = '' as $$
  select w.id, w.name, m.role,
         coalesce(b.total, 0),
         coalesce(x.realizado, 0), coalesce(x.a_pagar, 0),
         coalesce(b.total, 0) - coalesce(x.realizado, 0) - coalesce(x.a_pagar, 0),
         case when coalesce(b.total, 0) = 0 then 0 else round(100 * coalesce(x.realizado, 0) / b.total, 1) end,
         coalesce(x.em_aprovacao_qtd, 0), coalesce(x.atrasados_qtd, 0), coalesce(b.qtd, 0)
    from public.workspaces w
    join public.workspace_members m on m.workspace_id = w.id and m.user_id = auth.uid()
    left join lateral (
      select sum(pr.budget_total) as total, count(*) as qtd from public.projects pr
       where pr.workspace_id = w.id and not pr.archived
         and coalesce(pr.start_date, p_from) <= p_to and coalesce(pr.end_date, p_to) >= p_from
    ) b on true
    left join lateral (
      select sum(e.amount_brl) filter (where e.status = 'pago') as realizado,
             sum(e.amount_brl) filter (where e.status = 'a_pagar') as a_pagar,
             count(*) filter (where e.status = 'em_aprovacao') as em_aprovacao_qtd,
             count(*) filter (where e.status = 'a_pagar' and e.due_date < current_date) as atrasados_qtd
        from public.expenses e
       where e.workspace_id = w.id and e.deleted_at is null and e.occurred_on between p_from and p_to
    ) x on true
   where not w.archived
   order by w.name
$$;

create or replace function public.portfolio_by_month(p_from date, p_to date)
returns table (month date, realizado numeric, a_pagar numeric)
language sql stable security invoker set search_path = '' as $$
  select m::date,
         coalesce(sum(e.amount_brl) filter (where e.status = 'pago'), 0),
         coalesce(sum(e.amount_brl) filter (where e.status = 'a_pagar'), 0)
    from generate_series(date_trunc('month', p_from), date_trunc('month', p_to), interval '1 month') m
    left join public.expenses e
      on e.deleted_at is null and date_trunc('month', e.occurred_on) = m
     and exists (select 1 from public.workspaces w where w.id = e.workspace_id and not w.archived)
   group by m order by m
$$;
