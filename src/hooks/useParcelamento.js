/**
 * useParcelamento.js — compra a prazo: parcelar (ou voltar a à vista) uma
 * despesa ou uma compra com vários itens, contas a pagar e "Paguei".
 * Contas em `src/lib/parcelamento.js`; gravação tudo-ou-nada pela RPC
 * `salvar_parcelamento` (migration 20261209_despesas_parceladas.sql).
 * Precisa de conexão (como a divisão entre sócios).
 */
import { supabase, getUserId } from '../lib/supabase';
import { logDbError } from '../lib/logger';
import { hojeLocalISO } from './useAtividades';
import { montarParcelamento, desfazerParcelamento, expandirRateio } from '../lib/parcelamento';

/** Parcelas de várias despesas: { [despesaId]: parcela[] } (por número). */
export async function loadParcelas(despesaIds = []) {
  const ids = despesaIds.filter(Boolean);
  if (!ids.length) return {};
  const { data, error } = await supabase
    .from('despesa_parcelas').select('*').in('despesa_id', ids).order('numero_parcela');
  if (error) { logDbError('loadParcelas', error); return {}; }
  const out = {};
  (data || []).forEach(p => { (out[p.despesa_id] = out[p.despesa_id] || []).push(p); });
  return out;
}

/** Despesas + partes + parcelas atuais, no formato de `montarParcelamento`. */
async function carregarItens(despesaIds) {
  const [{ data: ds, error }, { data: rs, error: rErr }, parcelas] = await Promise.all([
    supabase.from('despesas').select('id, valor, valor_a_vista').in('id', despesaIds),
    supabase.from('despesa_rateios').select('*, membro:lote_membros(id, nome)').in('despesa_id', despesaIds),
    loadParcelas(despesaIds),
  ]);
  if (error || rErr) { logDbError('carregarItens(parcelamento)', error || rErr); return null; }
  const porId = Object.fromEntries((ds || []).map(d => [d.id, d]));
  if (despesaIds.some(id => !porId[id])) return null;
  return despesaIds.map(id => ({
    ...porId[id],
    rateio: (rs || []).filter(r => r.despesa_id === id),
    parcelas: parcelas[id] || [],
  }));
}

async function gravar(payload) {
  if (!payload.length) return false;
  const { error } = await supabase.rpc('salvar_parcelamento', { p_itens: payload });
  if (error) { logDbError('salvar_parcelamento', error); return false; }
  return true;
}

/**
 * Parcela uma compra (1 despesa ou todos os itens da mesma nota).
 * total = quanto será pago no total, com juros; n = nº de parcelas.
 */
export async function parcelarCompra({ despesaIds = [], total, n, primeiroVencimento }) {
  const itens = await carregarItens(despesaIds);
  if (!itens) return false;
  return gravar(montarParcelamento({ itens, total, n, primeiroVencimento, hoje: hojeLocalISO() }));
}

/** Volta a compra para à vista (preço à vista, sem parcelas). */
export async function desfazerParcelamentoCompra(despesaIds = []) {
  const itens = await carregarItens(despesaIds);
  if (!itens) return false;
  return gravar(desfazerParcelamento(itens, hojeLocalISO()));
}

/**
 * Despesa parcelada: grava a nova divisão entre sócios dividida pelas parcelas
 * (usado por `salvarRateio`). Retorna null se a despesa não é parcelada.
 */
export async function salvarRateioParcelado(despesaId, linhas = []) {
  const parcelas = (await loadParcelas([despesaId]))[despesaId] || [];
  if (!parcelas.length) return null;
  const [item] = (await carregarItens([despesaId])) || [];
  if (!item) return false;
  return gravar([{
    despesa_id: despesaId, valor: Number(item.valor), valor_a_vista: item.valor_a_vista,
    parcelas,
    rateios: expandirRateio(linhas, parcelas, { anteriores: item.rateio, hoje: hojeLocalISO() }),
  }]);
}

/**
 * Contas a pagar: parcelas pendentes que o usuário enxerga, com a despesa
 * (mais antigas primeiro). `ate` = só as que vencem até essa data.
 */
export async function loadContasPagar({ ate = null } = {}) {
  let q = supabase
    .from('despesa_parcelas')
    .select('*, despesa:despesas(id, produto, descricao, categoria, subcategoria, plantio_id, nota_id, data)')
    .eq('status', 'pendente')
    .order('data_vencimento', { ascending: true });
  if (ate) q = q.lte('data_vencimento', ate);
  const { data, error } = await q;
  if (error) { logDbError('loadContasPagar', error); return []; }
  return data || [];
}

/**
 * Contas a pagar SÓ de quem pagou a compra: o membro pagador ligado à minha
 * conta (ou, sem pagador, quem lançou). Cada linha leva `totalParcelas`.
 */
export async function loadMinhasContasPagar({ ate = null } = {}) {
  const [rows, uid] = await Promise.all([loadContasPagar({ ate }), getUserId()]);
  if (!rows.length || !uid) return [];
  const ids = [...new Set(rows.map(r => r.despesa?.id).filter(Boolean))];
  const [{ data: ds }, todas] = await Promise.all([
    supabase.from('despesas').select('id, user_id, pagador_membro_id').in('id', ids),
    loadParcelas(ids),
  ]);
  const pagIds = [...new Set((ds || []).map(d => d.pagador_membro_id).filter(Boolean))];
  const { data: ms } = pagIds.length ? await supabase.from('lote_membros').select('id, user_id').in('id', pagIds) : { data: [] };
  const userDoMembro = Object.fromEntries((ms || []).map(m => [m.id, m.user_id]));
  const minhas = new Set((ds || []).filter(d => (d.pagador_membro_id ? userDoMembro[d.pagador_membro_id] === uid : d.user_id === uid)).map(d => d.id));
  return rows.filter(r => minhas.has(r.despesa?.id))
    .map(r => ({ ...r, totalParcelas: (todas[r.despesa.id] || []).length }));
}

/** Marca parcelas (do cartão/boleto) como pagas — ou reabre. */
export async function pagarParcelas(ids = [], pago = true) {
  if (!ids.length) return true;
  const { error } = await supabase.from('despesa_parcelas')
    .update(pago ? { status: 'pago', data_pagamento: hojeLocalISO() } : { status: 'pendente', data_pagamento: null })
    .in('id', ids);
  if (error) { logDbError('pagarParcelas', error); return false; }
  return true;
}
