-- 1) Venda lançada por um sócio: o administrador da propriedade vê as parcelas
--    e o comprador, e pode marcar a parcela como recebida.
create or replace function public.gere_venda(p_venda uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.vendas v
    join public.plantios p on p.id = v.plantio_id
    join public.propriedades pr on pr.id = p.propriedade_id
    where v.id = p_venda and (
      pr.user_id = auth.uid()
      or exists (select 1 from public.farm_members fm
                 where fm.farm_id = pr.id and fm.user_id = auth.uid() and fm.role = 'admin')));
$$;
revoke all on function public.gere_venda(uuid) from public, anon;
grant execute on function public.gere_venda(uuid) to authenticated;

create policy venda_parcelas_admin_ler on public.venda_parcelas for select to authenticated
  using (public.gere_venda(venda_id));
create policy venda_parcelas_admin_receber on public.venda_parcelas for update to authenticated
  using (public.gere_venda(venda_id)) with check (public.gere_venda(venda_id));

create policy compradores_admin_ler on public.compradores for select to authenticated
  using (exists (select 1 from public.vendas v where v.comprador_id = compradores.id and public.gere_venda(v.id)));
create policy compradores_admin_editar on public.compradores for update to authenticated
  using (exists (select 1 from public.vendas v where v.comprador_id = compradores.id and public.gere_venda(v.id)))
  with check (exists (select 1 from public.vendas v where v.comprador_id = compradores.id and public.gere_venda(v.id)));

-- 2) Regravar a divisão (apaga e recria as partes) não pode dar uma dívida como
--    paga nem fazê-la sumir. Conferido no fim da transação, com as partes novas no lugar.
create or replace function public.trg_rateio_divida_mantida()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or old.status <> 'pendente' then return null; end if;
  -- despesa ou sócio apagados levam as partes junto
  if not exists (select 1 from public.despesas where id = old.despesa_id)
     or not exists (select 1 from public.lote_membros where id = old.membro_id) then return null; end if;
  if public.pode_acertar(old.despesa_id) then return null; end if;
  if not exists (select 1 from public.despesa_rateios r
                 where r.despesa_id = old.despesa_id and r.membro_id = old.membro_id and r.status = 'pendente')
     or exists (select 1 from public.despesa_rateios r
                where r.despesa_id = old.despesa_id and r.membro_id = old.membro_id and r.status = 'pago'
                  and (r.parcela is null or old.parcela is null or r.parcela = old.parcela)) then
    raise exception 'so_administrador';
  end if;
  return null;
end $$;

create constraint trigger rateio_divida_mantida after delete on public.despesa_rateios
  deferrable initially deferred for each row execute function public.trg_rateio_divida_mantida();

-- Grava a divisão de uma vez só: ou troca tudo, ou fica como estava.
create or replace function public.salvar_rateio(p_despesa uuid, p_partes jsonb, p_pagador uuid default null)
returns integer language plpgsql set search_path to 'public' as $$
declare v_n int;
begin
  update despesas set pagador_membro_id = p_pagador where id = p_despesa;
  get diagnostics v_n = row_count;
  if v_n <> 1 then raise exception 'sem_permissao'; end if;
  delete from despesa_rateios where despesa_id = p_despesa;
  insert into despesa_rateios (despesa_id, membro_id, valor, status, quitado_em, coberto_por)
  select p_despesa, r.membro_id, round(r.valor, 2), coalesce(r.status, 'pago'), r.quitado_em, r.coberto_por
    from jsonb_to_recordset(coalesce(p_partes, '[]'::jsonb))
         as r(membro_id uuid, valor numeric, status text, quitado_em date, coberto_por uuid[])
   where r.valor > 0;
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function public.salvar_rateio(uuid, jsonb, uuid) from public, anon;
grant execute on function public.salvar_rateio(uuid, jsonb, uuid) to authenticated;
