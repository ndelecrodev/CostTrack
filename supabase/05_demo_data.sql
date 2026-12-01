-- =====================================================================
-- CostTrack — 05_demo_data.sql   (OPCIONAL — dados de exemplo)
-- Cria 2 espaços de exemplo para você ver o app cheio (Portfólio, seletor, relatórios).
-- Pré-requisito: o primeiro usuário já existir (ele é o proprietário).
-- Para remover: delete from public.workspaces where name in ('Clínica Aurora (demo)', 'Estúdio Pixel (demo)');
-- =====================================================================
do $$
declare adm uuid; w1 uuid; w2 uuid; p1 uuid; p2 uuid; p3 uuid; p4 uuid;
  c_pes uuid; c_inf uuid; c_lic uuid; c_mkt uuid; c_imp uuid;
begin
  select id into adm from public.profiles where is_owner order by created_at limit 1;
  if adm is null then raise exception 'Crie o primeiro usuário (proprietário) antes.'; end if;

  -- ===== Espaço 1 =====
  insert into public.workspaces (name, description, created_by) values ('Clínica Aurora (demo)', 'Plataforma de gestão para clínicas', adm) returning id into w1;
  perform public._seed_workspace(w1);
  insert into public.workspace_members (workspace_id, user_id, role, added_by) values (w1, adm, 'admin', adm);
  select id into c_pes from public.categories where workspace_id = w1 and name = 'Pessoas';
  select id into c_inf from public.categories where workspace_id = w1 and name = 'Infra e cloud';
  select id into c_lic from public.categories where workspace_id = w1 and name = 'Licenças e SaaS';
  select id into c_mkt from public.categories where workspace_id = w1 and name = 'Marketing';
  select id into c_imp from public.categories where workspace_id = w1 and name = 'Impostos e taxas';

  insert into public.projects (workspace_id, name, description, start_date, end_date, budget_total, created_by) values
    (w1, 'Plataforma Web v2', 'Nova versão do produto web', '2026-07-01', '2026-12-31', 220000, adm) returning id into p1;
  insert into public.projects (workspace_id, name, description, start_date, end_date, budget_total, created_by) values
    (w1, 'App Mobile', 'Aplicativo iOS e Android', '2026-07-01', '2026-12-31', 180000, adm) returning id into p2;
  insert into public.projects (workspace_id, name, description, start_date, end_date, budget_total, created_by) values
    (w1, 'Operação Interna', 'Custos recorrentes da empresa', '2026-07-01', '2026-12-31', 80000, adm) returning id into p3;

  insert into public.project_budgets (workspace_id, project_id, category_id, amount) values
    (w1, p1, c_pes, 120000), (w1, p1, c_inf, 50000), (w1, p1, c_lic, 30000), (w1, p1, c_imp, 20000),
    (w1, p2, c_pes, 110000), (w1, p2, c_mkt, 50000), (w1, p2, c_lic, 20000),
    (w1, p3, c_lic, 40000), (w1, p3, c_imp, 25000), (w1, p3, c_inf, 15000);

  insert into public.expenses (workspace_id, project_id, category_id, description, occurred_on, due_date, amount_original, currency, fx_rate, status, paid_on, created_by) values
    (w1, p1, c_inf, 'Vercel Pro — 5 assentos', '2026-11-30', '2026-11-30', 100, 'USD', 5.54, 'pago', '2026-11-30', adm),
    (w1, p1, c_inf, 'Supabase — plano Pro',    '2026-11-24', '2026-11-24', 25,  'USD', 5.54, 'pago', '2026-11-24', adm),
    (w1, p3, c_lic, 'Figma Organization',      '2026-11-29', '2026-11-29', 2340, 'BRL', null, 'pago', '2026-11-29', adm),
    (w1, p3, c_imp, 'Contabilidade — honorários', '2026-11-25', '2026-11-25', 1900, 'BRL', null, 'pago', '2026-11-25', adm),
    (w1, p2, c_pes, 'Freelancers — design',    '2026-12-01', '2026-12-10', 4800, 'BRL', null, 'a_pagar', null, adm),
    (w1, p2, c_mkt, 'Campanha de lançamento',  '2026-11-27', '2026-11-30', 4500, 'BRL', null, 'a_pagar', null, adm),
    (w1, p3, c_lic, 'Licença Notion — equipe', '2026-11-20', '2026-11-28', 1900, 'BRL', null, 'a_pagar', null, adm),
    (w1, p2, c_pes, 'Consultoria de segurança (pentest)', '2026-11-30', '2026-12-15', 9800, 'BRL', null, 'a_pagar', null, adm);  -- acima do limite: entra "em aprovação"

  -- ===== Espaço 2 =====
  insert into public.workspaces (name, description, created_by) values ('Estúdio Pixel (demo)', 'Estúdio de design e produto', adm) returning id into w2;
  perform public._seed_workspace(w2);
  insert into public.workspace_members (workspace_id, user_id, role, added_by) values (w2, adm, 'admin', adm);
  select id into c_pes from public.categories where workspace_id = w2 and name = 'Pessoas';
  select id into c_lic from public.categories where workspace_id = w2 and name = 'Licenças e SaaS';
  select id into c_mkt from public.categories where workspace_id = w2 and name = 'Marketing';

  insert into public.projects (workspace_id, name, description, start_date, end_date, budget_total, created_by) values
    (w2, 'Identidade — Cliente Norte', 'Branding completo', '2026-09-01', '2026-12-31', 60000, adm) returning id into p4;
  insert into public.project_budgets (workspace_id, project_id, category_id, amount) values
    (w2, p4, c_pes, 40000), (w2, p4, c_lic, 8000), (w2, p4, c_mkt, 6000);
  insert into public.expenses (workspace_id, project_id, category_id, description, occurred_on, due_date, amount_original, currency, fx_rate, status, paid_on, created_by) values
    (w2, p4, c_pes, 'Ilustrador freelancer', '2026-11-18', '2026-11-18', 3200, 'BRL', null, 'pago', '2026-11-18', adm),
    (w2, p4, c_lic, 'Adobe Creative Cloud',  '2026-11-26', '2026-12-05', 180, 'USD', 5.54, 'a_pagar', null, adm);
end $$;
