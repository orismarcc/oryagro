-- ════════════════════════════════════════════════════════════════════════════
-- Mudas no estoque (23/12/2026): o plantio é anotado em "mudas" e o item do
-- estoque fica em "un". fn_qtd_na_unidade passa a tratar as duas como iguais,
-- para o plantio ligado ao item (insumo_id) dar baixa. O resto não muda.
-- Espelho no app: qtdNaUnidadeDoEstoque (src/hooks/useAtividades.js).
-- ════════════════════════════════════════════════════════════════════════════
create or replace function public.fn_qtd_na_unidade(p_qtd numeric, p_de text, p_para text)
returns numeric language sql immutable as $function$
  select case
    when p_qtd is null or p_qtd <= 0 then null
    when nullif(trim(p_para), '') is null then p_qtd
    when coalesce(nullif(lower(trim(p_de)), ''), lower(trim(p_para))) = lower(trim(p_para)) then p_qtd
    else case lower(trim(p_de)) || '>' || lower(trim(p_para))
      when 'g>kg'   then p_qtd / 1000  when 'kg>g'   then p_qtd * 1000
      when 'ml>l'   then p_qtd / 1000  when 'l>ml'   then p_qtd * 1000
      when 'kg>t'   then p_qtd / 1000  when 't>kg'   then p_qtd * 1000
      when 'kg>ton' then p_qtd / 1000  when 'ton>kg' then p_qtd * 1000
      when 't>ton'  then p_qtd         when 'ton>t'  then p_qtd
      when 'mudas>un' then p_qtd       when 'un>mudas' then p_qtd
      else null end
  end
$function$;
