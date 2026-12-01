-- =====================================================================
-- CostTrack — 04_storage.sql
-- Bucket privado "receipts" (comprovantes). PDF/JPG/PNG até 5 MB.
-- Caminho do arquivo: <id-do-espaço>/<id-do-lançamento>/<nome-do-arquivo>
--   ex.: 3b1f…/6f1c…/nf-nov.pdf
-- O app gera links temporários (createSignedUrl, 1 hora) sob demanda — nunca links públicos.
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 5242880, array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = false, file_size_limit = 5242880, allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png'];

-- Ler: membros do espaço, só de lançamentos existentes naquele espaço
create policy receipts_select on storage.objects for select to authenticated
using (
  bucket_id = 'receipts' and public.is_member(public.path_ws(name))
  and exists (select 1 from public.expenses e
               where e.workspace_id = public.path_ws(name) and e.id::text = (storage.foldername(name))[2])
);

-- Enviar: admin/gestor do espaço, e só para lançamento que podem editar
create policy receipts_insert on storage.objects for insert to authenticated
with check (
  bucket_id = 'receipts' and public.can_write(public.path_ws(name))
  and exists (select 1 from public.expenses e
               where e.workspace_id = public.path_ws(name) and e.id::text = (storage.foldername(name))[2] and e.deleted_at is null
                 and (public.can_admin(e.workspace_id) or e.created_by = (select auth.uid())))
);

-- Substituir/remover: admin do espaço, ou quem enviou
create policy receipts_update on storage.objects for update to authenticated
using (bucket_id = 'receipts' and (public.can_admin(public.path_ws(name)) or owner = (select auth.uid())))
with check (bucket_id = 'receipts' and (public.can_admin(public.path_ws(name)) or owner = (select auth.uid())));

create policy receipts_delete on storage.objects for delete to authenticated
using (bucket_id = 'receipts' and (public.can_admin(public.path_ws(name)) or owner = (select auth.uid())));
