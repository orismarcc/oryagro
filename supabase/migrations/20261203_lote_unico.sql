-- Fase 3 — Lote único: talhão e lote viram uma coisa só ("Lote").
-- Perene ou anual, cada plantio é um registro em `plantios`. Na perene a safra
-- é um dado dentro do lote (safra_numero + safra_inicio), não um nível a mais.
-- A tabela `talhoes` fica só como legado (inativa), sem uso pelo app.

-- 1) Início da safra atual (perene). Anual não usa.
alter table public.plantios add column if not exists safra_inicio date;

-- 2) Copia para o lote o que só existia no talhão (mapa, irrigação, espaçamento…)
--    e tira o sufixo " — Safra N" do nome.
update public.plantios p set
  latitude                   = coalesce(p.latitude, t.latitude),
  longitude                  = coalesce(p.longitude, t.longitude),
  geojson                    = coalesce(p.geojson, t.geojson),
  area_gps_ha                = coalesce(p.area_gps_ha, t.area_gps_ha),
  area_ha                    = coalesce(p.area_ha, t.area_ha),
  total_plantas              = coalesce(p.total_plantas, t.total_plantas),
  espacamento_linhas         = coalesce(p.espacamento_linhas, t.espacamento_linhas),
  espacamento_plantas        = coalesce(p.espacamento_plantas, t.espacamento_plantas),
  metodo_propagacao          = coalesce(p.metodo_propagacao, t.metodo_propagacao),
  observacoes                = coalesce(p.observacoes, t.observacoes),
  irrigacao_tipo             = coalesce(p.irrigacao_tipo, t.irrigacao_tipo),
  irrigacao_taxa_mm_h        = coalesce(p.irrigacao_taxa_mm_h, t.irrigacao_taxa_mm_h),
  irrigacao_vazao_emissor_lh = coalesce(p.irrigacao_vazao_emissor_lh, t.irrigacao_vazao_emissor_lh),
  irrigacao_area_emissor_m2  = coalesce(p.irrigacao_area_emissor_m2, t.irrigacao_area_emissor_m2),
  irrigacao_eficiencia       = coalesce(p.irrigacao_eficiencia, t.irrigacao_eficiencia),
  safra_inicio               = coalesce(p.safra_inicio, p.data_plantio),
  -- data de plantio do lote = implantação da área (base da curva de maturação)
  data_plantio               = coalesce(t.data_implantacao, p.data_plantio),
  nome                       = regexp_replace(p.nome, '\s+—\s+Safra\s+\d+$', ''),
  updated_at                 = now()
from public.talhoes t
where p.talhao_id = t.id;

-- 3) Toda cultura perene vira lote perene com safra (corrige o maracujá, que
--    tinha sido gravado como anual).
update public.plantios set
  tipo_cultura = 'perene',
  safra_numero = coalesce(safra_numero, 1),
  safra_inicio = coalesce(safra_inicio, data_plantio),
  updated_at   = now()
where cultura_id in ('acerola', 'cupuacu', 'banana_ana', 'mamao_tainung', 'maracuja', 'uva')
  and (tipo_cultura is distinct from 'perene' or safra_numero is null or safra_inicio is null);

update public.plantios set tipo_cultura = 'anual'
where tipo_cultura is null
  and cultura_id not in ('acerola', 'cupuacu', 'banana_ana', 'mamao_tainung', 'maracuja', 'uva');

-- 4) Talhões: legado, inativos.
update public.talhoes set status = 'inativo', updated_at = now() where status is distinct from 'inativo';
comment on table public.talhoes is
  'LEGADO (Fase 3, dez/2026): substituída pelo lote único em plantios. Não usar.';

-- 5) Histórico: uma linha por safra do lote (antes era uma por lote).
update public.ciclos_historico set safra_numero = 1 where safra_numero is null;
alter table public.ciclos_historico alter column safra_numero set default 1;
alter table public.ciclos_historico alter column safra_numero set not null;
drop index if exists public.idx_ciclos_historico_lote_id_unique;
create unique index if not exists idx_ciclos_historico_lote_safra_unique
  on public.ciclos_historico (lote_id, safra_numero);
