-- ════════════════════════════════════════════════════════════════════════════
-- Compensação de pendências entre sócios (09/12/2026).
-- O saldo líquido entre duas pessoas é CALCULADO no app (lib/compensacao.js) —
-- nada é gravado só para exibir. Gravado é só o ACERTO: quando quem deve paga
-- a diferença, todas as partes pendentes entre os dois (nos dois sentidos)
-- viram "pago" de uma vez, ligadas ao acerto (despesa_rateios.acerto_id), e o
-- acerto pode ser desfeito (as partes voltam a pendente).
-- As funções rodam com a permissão de quem chama (RLS vale): se alguma parte
-- mudou ou não pode ser quitada por ele, nada é gravado.
-- ════════════════════════════════════════════════════════════════════════════

create table if not exists public.acertos (
  id           uuid primary key default gen_random_uuid(),
  criado_por   uuid not null default auth.uid(),
  devedor_nome text not null,
  credor_nome  text not null,
  valor        numeric(12,2) not null default 0,   -- o que foi pago de fato (saldo líquido)
  descontado   numeric(12,2) not null default 0,   -- o que o credor devia e foi abatido
  partes       integer not null default 0,
  data         date not null default current_date,
  created_at   timestamptz not null default now()
);
comment on table public.acertos is 'Acerto de contas entre dois sócios: quita de uma vez as partes pendentes entre eles (compensação). Ver lib/compensacao.js.';

alter table public.despesa_rateios
  add column if not exists acerto_id uuid references public.acertos(id) on delete set null;
create index if not exists idx_despesa_rateios_acerto on public.despesa_rateios(acerto_id) where acerto_id is not null;

alter table public.acertos enable row level security;

drop policy if exists acertos_ler on public.acertos;
create policy acertos_ler on public.acertos for select using (
  criado_por = auth.uid()
  or exists (select 1 from public.despesa_rateios r where r.acerto_id = acertos.id)
);
drop policy if exists acertos_criar on public.acertos;
create policy acertos_criar on public.acertos for insert with check (criado_por = auth.uid());
drop policy if exists acertos_apagar on public.acertos;
create policy acertos_apagar on public.acertos for delete using (
  criado_por = auth.uid()
  or exists (select 1 from public.despesa_rateios r where r.acerto_id = acertos.id)
);

-- Acerta: quita TODAS as partes indicadas (precisam estar pendentes e visíveis).
create or replace function public.acertar_pendencias(
  p_ids uuid[], p_devedor text, p_credor text, p_valor numeric, p_descontado numeric, p_data date default current_date
) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  v_id uuid;
  v_esperado int := (select count(distinct x) from unnest(p_ids) x);
  v_n int;
begin
  if coalesce(v_esperado, 0) = 0 then raise exception 'sem_partes'; end if;
  insert into acertos (devedor_nome, credor_nome, valor, descontado, partes, data)
  values (p_devedor, p_credor, round(coalesce(p_valor, 0), 2), round(coalesce(p_descontado, 0), 2), v_esperado, coalesce(p_data, current_date))
  returning id into v_id;
  update despesa_rateios
     set status = 'pago', quitado_em = coalesce(p_data, current_date), quitado_por = auth.uid(), acerto_id = v_id
   where id = any (p_ids) and status = 'pendente';
  get diagnostics v_n = row_count;
  if v_n <> v_esperado then raise exception 'pendencias_mudaram'; end if;  -- desfaz tudo
  return v_id;
end $$;

-- Desfaz: as partes do acerto voltam a pendente e o acerto é apagado.
create or replace function public.desfazer_acerto(p_id uuid) returns integer
language plpgsql security invoker set search_path = public as $$
declare
  v_ids uuid[];
  v_n int;
begin
  select array_agg(id) into v_ids from despesa_rateios where acerto_id = p_id;
  -- apaga primeiro (a permissão depende das partes ainda ligadas); o FK solta as partes
  delete from acertos where id = p_id;
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'sem_permissao'; end if;
  update despesa_rateios
     set status = 'pendente', quitado_em = null, quitado_por = null, acerto_id = null
   where id = any (coalesce(v_ids, '{}'));
  get diagnostics v_n = row_count;
  if v_n <> coalesce(array_length(v_ids, 1), 0) then raise exception 'sem_permissao'; end if;  -- desfaz tudo
  return v_n;
end $$;

grant execute on function public.acertar_pendencias(uuid[], text, text, numeric, numeric, date) to authenticated;
grant execute on function public.desfazer_acerto(uuid) to authenticated;
