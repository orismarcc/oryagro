-- ════════════════════════════════════════════════════════════════════════════
-- Compra a prazo / parcelada (09/12/2026).
--  - despesas.valor_a_vista: o preço à vista; despesas.valor passa a ser o
--    TOTAL das parcelas (com juros) — o custo real. Juros = valor − valor_a_vista.
--    A despesa conta no Dinheiro na data da compra (competência), como as outras.
--  - despesa_parcelas: as parcelas (vencimento, valor, paga ou não) — "Contas a
--    pagar" no Início. Espelha venda_parcelas.
--  - despesa_rateios.parcela / vence_em: numa despesa parcelada, a parte de cada
--    sócio é dividida por parcela; a parte só é DEVIDA quando a parcela vence
--    (vence_em <= hoje). Partes sem vence_em = devidas já (como antes).
--  - salvar_parcelamento(jsonb): grava valor, parcelas e partes de uma ou várias
--    despesas (compra com vários itens) de uma vez — tudo ou nada.
-- Contas em src/lib/parcelamento.js.
-- ════════════════════════════════════════════════════════════════════════════

alter table public.despesas add column if not exists valor_a_vista numeric(12,2);
comment on column public.despesas.valor_a_vista is 'Compra parcelada: preço à vista. valor = total das parcelas (com juros). Juros = valor - valor_a_vista.';

create table if not exists public.despesa_parcelas (
  id              uuid primary key default gen_random_uuid(),
  despesa_id      uuid not null references public.despesas(id) on delete cascade,
  numero_parcela  integer not null,
  data_vencimento date not null,
  valor           numeric(12,2) not null default 0,
  status          text not null default 'pendente' check (status in ('pendente', 'pago')),
  data_pagamento  date,
  created_at      timestamptz not null default now(),
  unique (despesa_id, numero_parcela)
);
create index if not exists idx_despesa_parcelas_venc on public.despesa_parcelas(data_vencimento) where status = 'pendente';
comment on table public.despesa_parcelas is 'Parcelas de uma despesa a prazo (cartão, boleto). Ver lib/parcelamento.js.';

alter table public.despesa_rateios add column if not exists parcela integer;
alter table public.despesa_rateios add column if not exists vence_em date;
-- antes: uma parte por sócio por despesa; agora uma por sócio por PARCELA
alter table public.despesa_rateios drop constraint if exists despesa_rateios_despesa_id_membro_id_key;
create unique index if not exists despesa_rateios_despesa_membro_parcela
  on public.despesa_rateios (despesa_id, membro_id, coalesce(parcela, 0));
comment on column public.despesa_rateios.vence_em is 'Despesa parcelada: a parte só é devida a partir desta data (vencimento da parcela).';

alter table public.despesa_parcelas enable row level security;

drop policy if exists despesa_parcelas_ler on public.despesa_parcelas;
create policy despesa_parcelas_ler on public.despesa_parcelas for select using (
  exists (select 1 from public.despesas d where d.id = despesa_parcelas.despesa_id
          and (d.user_id = auth.uid() or public.pode_gerir_lote(d.plantio_id) or public.is_lote_membro(d.plantio_id)))
);
drop policy if exists despesa_parcelas_gerir on public.despesa_parcelas;
create policy despesa_parcelas_gerir on public.despesa_parcelas for all using (
  exists (select 1 from public.despesas d where d.id = despesa_parcelas.despesa_id
          and (d.user_id = auth.uid() or public.pode_gerir_lote(d.plantio_id)))
) with check (
  exists (select 1 from public.despesas d where d.id = despesa_parcelas.despesa_id
          and (d.user_id = auth.uid() or public.pode_gerir_lote(d.plantio_id)))
);
-- sócio do lote pode marcar a parcela como paga (como em despesa_rateios_quitar)
drop policy if exists despesa_parcelas_pagar on public.despesa_parcelas;
create policy despesa_parcelas_pagar on public.despesa_parcelas for update using (
  exists (select 1 from public.despesas d where d.id = despesa_parcelas.despesa_id and public.is_lote_membro(d.plantio_id))
) with check (
  exists (select 1 from public.despesas d where d.id = despesa_parcelas.despesa_id and public.is_lote_membro(d.plantio_id))
);

-- p_itens = [{ despesa_id, valor, valor_a_vista,
--              parcelas: [{ numero_parcela, data_vencimento, valor, status, data_pagamento }],
--              rateios:  [{ membro_id, valor, status, quitado_em, coberto_por, parcela, vence_em }] }]
create or replace function public.salvar_parcelamento(p_itens jsonb) returns integer
language plpgsql security invoker set search_path = public as $$
declare
  it jsonb;
  v_n int;
  v_total int := 0;
begin
  for it in select * from jsonb_array_elements(coalesce(p_itens, '[]'::jsonb)) loop
    update despesas
       set valor = round((it->>'valor')::numeric, 2),
           valor_a_vista = nullif(it->>'valor_a_vista', '')::numeric
     where id = (it->>'despesa_id')::uuid;
    get diagnostics v_n = row_count;
    if v_n <> 1 then raise exception 'sem_permissao'; end if;

    delete from despesa_parcelas where despesa_id = (it->>'despesa_id')::uuid;
    insert into despesa_parcelas (despesa_id, numero_parcela, data_vencimento, valor, status, data_pagamento)
    select (it->>'despesa_id')::uuid, p.numero_parcela, p.data_vencimento, round(p.valor, 2),
           coalesce(p.status, 'pendente'), p.data_pagamento
      from jsonb_to_recordset(coalesce(it->'parcelas', '[]'::jsonb))
           as p(numero_parcela int, data_vencimento date, valor numeric, status text, data_pagamento date);

    delete from despesa_rateios where despesa_id = (it->>'despesa_id')::uuid;
    insert into despesa_rateios (despesa_id, membro_id, valor, status, quitado_em, coberto_por, parcela, vence_em)
    select (it->>'despesa_id')::uuid, r.membro_id, round(r.valor, 2), coalesce(r.status, 'pago'),
           r.quitado_em, r.coberto_por, r.parcela, r.vence_em
      from jsonb_to_recordset(coalesce(it->'rateios', '[]'::jsonb))
           as r(membro_id uuid, valor numeric, status text, quitado_em date, coberto_por uuid[], parcela int, vence_em date)
     where r.valor > 0;
    v_total := v_total + 1;
  end loop;
  return v_total;
end $$;

grant execute on function public.salvar_parcelamento(jsonb) to authenticated;
