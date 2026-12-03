-- ════════════════════════════════════════════════════════════════════════════
-- Plantio em FILEIRA DUPLA (ex.: abacaxi 0,90 × 0,40 × 0,35 m).
--  espacamento_linhas   = distância entre as fileiras duplas (a "rua", L)
--  espacamento_fileira_dupla = distância entre as 2 linhas da dupla (e)
--  espacamento_plantas  = distância entre plantas na linha (P)
--  plantas/ha = 2 × 10.000 / ((L + e) × P). Nulo = fileira simples.
-- ════════════════════════════════════════════════════════════════════════════

alter table public.plantios
  add column if not exists espacamento_fileira_dupla numeric;

comment on column public.plantios.espacamento_fileira_dupla is
  'Distância (m) entre as duas linhas da fileira dupla; nulo = fileira simples.';
