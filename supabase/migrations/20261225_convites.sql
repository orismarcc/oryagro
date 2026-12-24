-- ════════════════════════════════════════════════════════════════════════════
-- Convite com nome (25/12/2026).
-- Quem gere o lote cria um link para UMA pessoa já cadastrada em lote_membros.
-- Quem entra pelo link passa a ser aquela pessoa em todos os lotes do convite:
-- só mudam user_id e email; despesa_rateios aponta para o id do membro e não muda.
-- O link vale uma vez, vence em 7 dias, e o banco guarda só o hash dele.
-- Quem já entrou no app não pode ser convidado de novo (ninguém toma a conta de outro).
-- ════════════════════════════════════════════════════════════════════════════
create table if not exists public.convites (
  id          uuid primary key default gen_random_uuid(),
  token_hash  text not null unique,
  nome        text not null,
  membro_ids  uuid[] not null,
  criado_por  uuid not null references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  expira_em   timestamptz not null default now() + interval '7 days',
  usado_em    timestamptz,
  usado_por   uuid references auth.users(id) on delete set null,
  cancelado_em timestamptz
);
create index if not exists idx_convites_criado_por on public.convites(criado_por);
create index if not exists idx_convites_usado_por on public.convites(usado_por);
alter table public.convites enable row level security;
revoke all on public.convites from anon, authenticated; -- só pelas funções abaixo

create or replace function public.membro_ja_entrou(p_user uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (select 1 from auth.users u where u.id = p_user and u.last_sign_in_at is not null);
$$;

create or replace function public.criar_convite(p_membro uuid)
returns text language plpgsql security definer set search_path to '' as $$
declare
  v public.lote_membros;
  v_ids uuid[];
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  select * into v from public.lote_membros where id = p_membro;
  if v.id is null or not public.pode_gerir_lote(v.plantio_id) then raise exception 'sem_permissao'; end if;
  if v.user_id is not null and public.membro_ja_entrou(v.user_id) then raise exception 'ja_entrou'; end if;
  -- A mesma pessoa nos outros lotes que quem convida também administra
  select array_agg(m.id) into v_ids from public.lote_membros m
   where lower(m.email) = lower(v.email) and public.pode_gerir_lote(m.plantio_id);
  update public.convites set cancelado_em = now()
   where membro_ids && v_ids and usado_em is null and cancelado_em is null;
  insert into public.convites (token_hash, nome, membro_ids, criado_por)
  values (encode(sha256(convert_to(v_token, 'UTF8')), 'hex'), v.nome, v_ids, auth.uid());
  return v_token;
end $$;

create or replace function public.cancelar_convite(p_membro uuid)
returns boolean language plpgsql security definer set search_path to '' as $$
declare v_plantio uuid;
begin
  select plantio_id into v_plantio from public.lote_membros where id = p_membro;
  if v_plantio is null or not public.pode_gerir_lote(v_plantio) then raise exception 'sem_permissao'; end if;
  update public.convites set cancelado_em = now()
   where p_membro = any(membro_ids) and usado_em is null and cancelado_em is null;
  return found;
end $$;

-- Quem já entrou e quem tem convite aberto (só dos lotes que a pessoa administra).
create or replace function public.situacao_membros(p_lotes uuid[])
returns table (membro_id uuid, entrou boolean, convite_ate timestamptz)
language sql stable security definer set search_path to '' as $$
  select m.id,
         m.user_id is not null and public.membro_ja_entrou(m.user_id),
         (select max(c.expira_em) from public.convites c
           where m.id = any(c.membro_ids) and c.usado_em is null and c.cancelado_em is null and c.expira_em > now())
    from public.lote_membros m
   where m.plantio_id = any(p_lotes) and public.pode_gerir_lote(m.plantio_id);
$$;

create or replace function public.situacao_convite(c public.convites)
returns text language sql stable set search_path to '' as $$
  select case when c.id is null then 'invalido' when c.usado_em is not null then 'usado'
              when c.cancelado_em is not null then 'cancelado' when c.expira_em <= now() then 'vencido' else 'ok' end;
$$;

-- Aberto antes de ter conta: quem tem o link vê só o próprio nome, os lotes e quem convidou.
create or replace function public.ver_convite(p_token text)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare c public.convites; s text;
begin
  select * into c from public.convites where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
  s := public.situacao_convite(c);
  if s <> 'ok' then return jsonb_build_object('situacao', s); end if;
  return jsonb_build_object('situacao', 'ok', 'nome', c.nome,
    'de', (select p.display_name from public.profiles p where p.id = c.criado_por),
    'lotes', (select jsonb_agg(l.nome order by l.nome) from public.lote_membros m
              join public.plantios l on l.id = m.plantio_id where m.id = any(c.membro_ids)));
end $$;

create or replace function public.aceitar_convite(p_token text)
returns text language plpgsql security definer set search_path to '' as $$
declare c public.convites; s text; v_uid uuid := auth.uid(); v_email text;
begin
  if v_uid is null then raise exception 'sem_permissao'; end if;
  select * into c from public.convites
   where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') for update;
  s := public.situacao_convite(c);
  if s = 'usado' and c.usado_por = v_uid then return 'ok'; end if; -- tocou duas vezes
  if s <> 'ok' then return s; end if;
  if c.criado_por = v_uid then return 'proprio'; end if;
  if exists (select 1 from public.lote_membros m where m.id = any(c.membro_ids)
              and m.user_id is not null and m.user_id <> v_uid and public.membro_ja_entrou(m.user_id)) then
    return 'usado';
  end if;
  select lower(email) into v_email from auth.users where id = v_uid;
  if exists (select 1 from public.lote_membros m join public.lote_membros alvo on alvo.plantio_id = m.plantio_id
              where alvo.id = any(c.membro_ids) and m.id <> all(c.membro_ids)
                and (m.user_id = v_uid or lower(m.email) = v_email)) then
    return 'ja_participa';
  end if;
  update public.lote_membros set user_id = v_uid, email = v_email where id = any(c.membro_ids);
  if not found then return 'invalido'; end if;
  update public.convites set usado_em = now(), usado_por = v_uid where id = c.id;
  update public.profiles set display_name = c.nome where id = v_uid and coalesce(trim(display_name), '') = '';
  return 'ok';
end $$;

revoke all on function public.membro_ja_entrou(uuid), public.criar_convite(uuid), public.cancelar_convite(uuid),
  public.situacao_membros(uuid[]), public.situacao_convite(public.convites), public.ver_convite(text),
  public.aceitar_convite(text) from public, anon, authenticated;
grant execute on function public.criar_convite(uuid), public.cancelar_convite(uuid),
  public.situacao_membros(uuid[]), public.aceitar_convite(text) to authenticated;
grant execute on function public.ver_convite(text) to anon, authenticated;
