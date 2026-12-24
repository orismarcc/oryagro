-- Só o administrador da propriedade dá uma dívida entre sócios como paga (ou reabre).
-- Antes, qualquer sócio do lote podia quitar, inclusive quem devia.
create or replace function public.pode_acertar(p_despesa uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.despesas d
    left join public.plantios p on p.id = d.plantio_id
    left join public.propriedades pr on pr.id = coalesce(p.propriedade_id, d.propriedade_id)
    where d.id = p_despesa and (
      pr.user_id = auth.uid()
      or (pr.id is null and coalesce(p.user_id, d.user_id) = auth.uid())
      or exists (select 1 from public.farm_members fm
                 where fm.farm_id = pr.id and fm.user_id = auth.uid() and fm.role = 'admin')));
$$;
revoke all on function public.pode_acertar(uuid) from public, anon;
grant execute on function public.pode_acertar(uuid) to authenticated;

create or replace function public.trg_rateio_so_admin()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or public.pode_acertar(old.despesa_id) then return new; end if;
  if (new.status, new.quitado_em, new.quitado_por, new.acerto_id, new.despesa_id)
     is distinct from (old.status, old.quitado_em, old.quitado_por, old.acerto_id, old.despesa_id) then
    raise exception 'so_administrador';
  end if;
  -- valor e "pago por": só quem lançou a despesa
  if (new.valor, new.membro_id, new.coberto_por, new.parcela, new.vence_em)
     is distinct from (old.valor, old.membro_id, old.coberto_por, old.parcela, old.vence_em)
     and not exists (select 1 from public.despesas d where d.id = old.despesa_id and d.user_id = auth.uid()) then
    raise exception 'so_administrador';
  end if;
  return new;
end $$;
revoke all on function public.trg_rateio_so_admin() from public, anon, authenticated;

drop trigger if exists rateio_so_admin on public.despesa_rateios;
create trigger rateio_so_admin before update on public.despesa_rateios
  for each row execute function public.trg_rateio_so_admin();
