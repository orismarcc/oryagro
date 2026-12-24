-- ════════════════════════════════════════════════════════════════════════════
-- Guia alterado por lote (24/12/2026).
-- Só a diferença em relação ao guia da cultura:
--   { "<fase>|<etapa>": { "dose": "15 g/planta", "dias": 10, "colheita": 548, "pular": true } }
-- `dias` = quanto a etapa anda; `colheita` = dias do plantio à 1ª colheita.
-- Nulo = igual ao guia. Quem pode editar o lote (RLS de plantios) pode mudar.
-- ════════════════════════════════════════════════════════════════════════════
alter table public.plantios add column if not exists guia_ajustes jsonb;

alter table public.plantios drop constraint if exists plantios_guia_ajustes_objeto;
alter table public.plantios add constraint plantios_guia_ajustes_objeto
  check (guia_ajustes is null or jsonb_typeof(guia_ajustes) = 'object');

comment on column public.plantios.guia_ajustes is 'O que a pessoa mudou no guia deste lote (dose, dias, pular). Ver src/lib/guiaLote.js';
