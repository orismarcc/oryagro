/**
 * contasPagar.js — parcelas de compras a prazo, juntas por compra (puro).
 * Usado no Início, no Dinheiro, na Agenda e no Mais.
 */

/** Junta as parcelas do mesmo número da mesma nota (compra com vários itens). */
export function agruparContas(parcelas = []) {
  const m = new Map();
  for (const p of parcelas) {
    const d = p.despesa || {};
    const chave = `${d.nota_id || p.despesa_id}:${p.numero_parcela}`;
    const g = m.get(chave) || { chave, ids: [], valor: 0, numero: p.numero_parcela, de: 0, vencimento: p.data_vencimento, despesa: d, nItens: 0 };
    g.ids.push(p.id);
    g.valor = Math.round((g.valor + Number(p.valor || 0)) * 100) / 100;
    g.de = Math.max(g.de, Number(p.totalParcelas) || 0);
    g.nItens += 1;
    m.set(chave, g);
  }
  return [...m.values()].sort((a, b) => (a.vencimento > b.vencimento ? 1 : -1));
}

export const nomeConta = (g) => (g.nItens > 1
  ? `Compra com ${g.nItens} itens`
  : (g.despesa.produto || g.despesa.subcategoria || g.despesa.categoria || 'Compra'));

/** "Parcela 2 de 12" (sem o total, só "Parcela 2"). */
export const rotuloParcela = (g) => `Parcela ${g.numero}${g.de ? ` de ${g.de}` : ''}`;
