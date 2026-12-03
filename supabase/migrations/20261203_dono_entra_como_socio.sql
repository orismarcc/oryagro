-- Dono do lote entra como sócio quando o lote ganha a 1ª pessoa.
--
-- A divisão de despesas (despesa_rateios) só enxerga quem está em
-- lote_membros. Quem cria o lote é o dono (plantios.user_id), mas não
-- aparecia na lista: no abacaxi (03/12/2026) só o outro sócio ficou na
-- divisão. Agora, ao adicionar alguém a um lote cujo dono ainda não está na
-- lista, o dono é incluído junto, como sócio (participa_rateio = true).
-- Lote sem ninguém continua sem lista (sem divisão).

create or replace function public.lote_membros_inclui_dono()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dono uuid;
  v_email text;
  v_nome text;
begin
  select p.user_id into v_dono from plantios p where p.id = new.plantio_id;
  if v_dono is null then
    return new;
  end if;
  select u.email into v_email from auth.users u where u.id = v_dono;
  if exists (
    select 1 from lote_membros m
    where m.plantio_id = new.plantio_id
      and (m.user_id = v_dono or (v_email is not null and lower(m.email) = lower(v_email)))
  ) then
    return new;
  end if;
  select coalesce(nullif(trim(pr.display_name), ''), split_part(v_email, '@', 1))
    into v_nome from profiles pr where pr.id = v_dono;
  insert into lote_membros (plantio_id, email, nome, user_id, papel, participa_rateio)
  values (new.plantio_id, lower(v_email), coalesce(v_nome, split_part(v_email, '@', 1)), v_dono, 'membro', true)
  on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists trg_lote_membros_inclui_dono on public.lote_membros;
create trigger trg_lote_membros_inclui_dono
  after insert on public.lote_membros
  for each row execute function public.lote_membros_inclui_dono();
