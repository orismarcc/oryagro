import { supabase, getUserId } from '../lib/supabase';
import { logDbError } from '../lib/logger';
import { tirarComprasMae } from '../lib/despesasCategoria';

/**
 * Carrega todos os dados brutos para a DRE:
 * - vendas de todos os lotes do usuário (com data)
 * - movimentos de saída com preço (join estoque_insumos para preco_unitario)
 * - despesas de todos os lotes (de qualquer membro — o RLS decide quem vê, como
 *   em Dinheiro, dentro do lote)
 * - insumos cuja entrada no estoque veio de uma compra (despesa): o uso deles já
 *   está pago nas despesas e não entra de novo como custo
 * - plantios com data_plantio, status, cultura_id, nome, propriedade_id, mao_obra_total (legado)
 */
export async function loadDreRawData() {
  const userId = await getUserId();
  if (!userId) return { vendas: [], movimentos: [], despesas: [], plantios: [] };

  const [vendasRes, movimentosRes, despesasRes, plantiosRes, comprasRes] = await Promise.all([
    supabase
      .from('vendas')
      .select('id, plantio_id, comprador_id, data, quantidade, unidade, preco_unitario, destino')
      .eq('user_id', userId)
      .order('data', { ascending: false }),

    supabase
      .from('estoque_movimentos')
      .select('id, plantio_id, insumo_id, quantidade, data, tipo, estoque_insumos(preco_unitario, nome, unidade)')
      .eq('user_id', userId)
      .eq('tipo', 'saida')
      .order('data', { ascending: false }),

    supabase
      .from('despesas')
      .select('id, plantio_id, propriedade_id, despesa_origem_id, categoria, subcategoria, produto, descricao, prestador, valor, data')
      .order('data', { ascending: false }),

    supabase
      .from('plantios')
      .select('id, nome, cultura_id, propriedade_id, status, data_plantio, mao_obra_total, area_ha, total_plantas')
      .eq('user_id', userId)
      .order('data_plantio', { ascending: false }),

    supabase
      .from('estoque_movimentos')
      .select('insumo_id')
      .eq('tipo', 'entrada')
      .not('despesa_id', 'is', null),
  ]);

  if (vendasRes.error)     logDbError('loadDreRawData.vendas', vendasRes.error);
  if (movimentosRes.error) logDbError('loadDreRawData.movimentos', movimentosRes.error);
  if (despesasRes.error)   logDbError('loadDreRawData.despesas', despesasRes.error);
  if (plantiosRes.error)   logDbError('loadDreRawData.plantios', plantiosRes.error);
  if (comprasRes.error)    logDbError('loadDreRawData.compras', comprasRes.error);

  return {
    // sem sinal, as listas voltam vazias: quem mostra não pode dizer "nenhum gasto"
    erro: !!(vendasRes.error || despesasRes.error || plantiosRes.error || movimentosRes.error || comprasRes.error),
    vendas:     vendasRes.data     || [],
    movimentos: movimentosRes.data || [],
    // Compra da propriedade: só as filhas (a mãe sem lote repetia o dinheiro
    // e entrava como "custo indireto", contando a compra em dobro).
    despesas:   tirarComprasMae(despesasRes.data || []),
    plantios:   plantiosRes.data   || [],
    insumosComCompra: [...new Set((comprasRes.data || []).map(r => r.insumo_id))],
  };
}
