-- ════════════════════════════════════════════════════════════════════════════
-- Parte de um sócio paga por OUTRO(S) sócio(s).
--  despesa_rateios.coberto_por = membros (lote_membros.id) que adiantaram a
--  parte; mais de um = dividiram igual. Enquanto a parte estiver `pendente`, o
--  sócio deve esse valor a quem cobriu; ao quitar, a dívida acaba.
--  Vazio = vale o pagador da despesa (despesas.pagador_membro_id), se houver.
-- ════════════════════════════════════════════════════════════════════════════

alter table public.despesa_rateios
  add column if not exists coberto_por uuid[];
