-- ════════════════════════════════════════════════════════════════════════════
-- Compra da propriedade dividida entre pessoas de lotes diferentes: quem pagou
-- pode não ser sócio do lote que deve a ele (ex.: Samuel pagou, o lote do
-- Heriel deve a parte). A despesa aponta para o membro do pagador em OUTRO
-- lote (despesas.pagador_membro_id / despesa_rateios.coberto_por), e os
-- sócios do lote devedor precisam ler esse membro para ver "deve a Samuel".
-- Libera só a leitura desses membros credores para quem vê a despesa.
-- ════════════════════════════════════════════════════════════════════════════

drop policy if exists lote_membros_ler_credor on public.lote_membros;
create policy lote_membros_ler_credor on public.lote_membros
  for select using (
    exists (
      select 1 from public.despesas d
      where d.pagador_membro_id = lote_membros.id
        and d.plantio_id is not null
        and (public.is_lote_membro(d.plantio_id) or public.pode_gerir_lote(d.plantio_id))
    )
    or exists (
      select 1 from public.despesa_rateios r
      join public.despesas d on d.id = r.despesa_id
      where lote_membros.id = any (r.coberto_por)
        and d.plantio_id is not null
        and (public.is_lote_membro(d.plantio_id) or public.pode_gerir_lote(d.plantio_id))
    )
  );
