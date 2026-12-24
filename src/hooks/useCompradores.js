import { supabase, getUserId } from '../lib/supabase';
import { logDbError } from '../lib/logger';

// As leituras lançam erro quando falham: lista vazia aqui quer dizer "não tem", nunca "não consegui ler".

// ── Compradores ──────────────────────────────────────────────────────────────

export async function loadCompradores() {
  const userId = await getUserId();
  if (!userId) return [];
  const { data, error } = await supabase
    .from('compradores')
    .select('*')
    .eq('user_id', userId)
    .order('nome');
  if (error) { logDbError('loadCompradores', error); throw error; }
  return data || [];
}

export async function upsertComprador({
  id,
  documento,
  tipoDocumento,
  nome,
  tipo,
  telefone,
  cidade,
  status,
  observacao,
}) {
  const userId = await getUserId();
  if (!userId) return null;
  const payload = {
    user_id: userId,
    documento,
    tipo_documento: tipoDocumento,
    nome,
    tipo,
    telefone,
    cidade,
    status,
    observacao,
    updated_at: new Date().toISOString(),
  };
  const { data, error } = id
    ? await supabase.from('compradores').update(payload).eq('id', id).select().single()
    : await supabase.from('compradores').insert(payload).select().single();
  if (error) { logDbError('upsertComprador', error); return null; }
  return data;
}

export async function deleteComprador(id) {
  const { error } = await supabase.from('compradores').delete().eq('id', id);
  if (error) { logDbError('deleteComprador', error); return false; }
  return true;
}

// ── Parcelas ─────────────────────────────────────────────────────────────────

/** Compras de um comprador, da mais nova para a mais antiga, com o nome do lote e as parcelas em ordem. */
export async function loadComprasDoComprador(compradorId) {
  const { data, error } = await supabase
    .from('vendas')
    .select('id, data, quantidade, unidade, preco_unitario, plantio_id, plantios(nome), venda_parcelas(*)')
    .eq('comprador_id', compradorId)
    .is('deleted_at', null)
    .order('data', { ascending: false });
  if (error) { logDbError('loadComprasDoComprador', error); throw error; }
  return (data || []).map(v => ({
    ...v, lote: v.plantios?.nome || '',
    parcelas: [...(v.venda_parcelas || [])].sort((x, y) => x.numero_parcela - y.numero_parcela),
  }));
}

export async function loadTodasParcelasPendentes() {
  const userId = await getUserId();
  if (!userId) return [];
  const { data, error } = await supabase
    .from('venda_parcelas')
    .select(`
      *,
      vendas!inner(
        comprador_id,
        plantio_id,
        plantios(nome),
        compradores(nome)
      )
    `)
    .eq('user_id', userId)
    .eq('status', 'pendente')
    .is('vendas.deleted_at', null)
    .order('data_vencimento', { ascending: true });
  if (error) { logDbError('loadTodasParcelasPendentes', error); throw error; }
  return (data || []).map(p => ({
    ...p,
    comprador_id: p.vendas?.comprador_id,
    comprador_nome: p.vendas?.compradores?.nome,
    plantio_id: p.vendas?.plantio_id,
    lote: p.vendas?.plantios?.nome || '',
  }));
}

export async function updateParcela(id, { status, dataPagamento }) {
  const payload = {
    status,
    data_pagamento: dataPagamento ?? null,
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await supabase
    .from('venda_parcelas')
    .update(payload)
    .eq('id', id)
    .select()
    .single();
  if (error) { logDbError('updateParcela', error); return null; }
  return data;
}

/**
 * Carrega parcelas pagas de todos os compradores do usuário (para cálculo de
 * histórico de pagamento em batch — evita N+1 queries na lista de compradores).
 * Retorna array de { comprador_id, data_vencimento, data_pagamento }.
 */
export async function loadParcelasPagasBatch() {
  const userId = await getUserId();
  if (!userId) return [];
  const { data, error } = await supabase
    .from('venda_parcelas')
    .select(`
      id,
      data_vencimento,
      data_pagamento,
      status,
      vendas!inner(
        comprador_id
      )
    `)
    .eq('user_id', userId)
    .eq('status', 'pago')
    .not('data_pagamento', 'is', null)
    .order('data_pagamento', { ascending: false });
  if (error) { logDbError('loadParcelasPagasBatch', error); throw error; }
  return (data || []).map(p => ({
    comprador_id: p.vendas?.comprador_id,
    data_vencimento: p.data_vencimento,
    data_pagamento: p.data_pagamento,
  })).filter(p => p.comprador_id);
}

export async function addParcelas(vendaId, parcelas) {
  const userId = await getUserId();
  if (!userId) return null;
  const rows = parcelas.map(p => ({
    user_id: userId,
    venda_id: vendaId,
    numero_parcela: p.numeroParcela,
    valor: p.valor,
    data_vencimento: p.dataVencimento,
    status: p.status === 'pago' ? 'pago' : 'pendente',
    data_pagamento: p.status === 'pago' ? (p.dataPagamento || p.dataVencimento) : null,
  }));
  const { data, error } = await supabase
    .from('venda_parcelas')
    .insert(rows)
    .select();
  if (error) { logDbError('addParcelas', error); return null; }
  return data;
}
