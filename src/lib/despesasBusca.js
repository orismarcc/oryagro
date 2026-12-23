/**
 * despesasBusca.js — busca de despesas por texto (Dinheiro, dentro do lote).
 *
 * Procura em produto, descrição, observação, categoria, subcategoria,
 * fornecedor, valor ("82,80") e data ("07/12"). Sem acento e sem diferença de
 * maiúsculas; cada palavra digitada precisa aparecer (em qualquer campo).
 * Compra com vários itens (mesmo `nota_id`): se UM item bate, a nota inteira
 * aparece — o card mostra o total e os itens da compra completos.
 */
import { agruparPorNota } from './notaCompra';

export const normalizar = (s) =>
  String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

function textoDaDespesa(d) {
  const v = Number(d.valor);
  const [y, m, dia] = String(d.data || '').split('-');
  return normalizar([
    d.produto, d.descricao, d.observacao, d.categoria, d.subcategoria, d.prestador,
    Number.isFinite(v) ? v.toFixed(2).replace('.', ',') : '',
    dia && m ? `${dia}/${m}/${y}` : '',
  ].filter(Boolean).join(' · '));
}

/** A despesa bate com o termo? (termo vazio = tudo bate) */
export function despesaBate(d, termo) {
  const palavras = normalizar(termo).split(/\s+/).filter(Boolean);
  if (!palavras.length) return true;
  const t = textoDaDespesa(d);
  return palavras.every(p => t.includes(p));
}

/** Grupos de `agruparPorNota` que batem com o termo (nota inteira se um item bate). */
export function buscarGrupos(despesas = [], termo = '') {
  const grupos = agruparPorNota(despesas);
  if (!normalizar(termo)) return grupos;
  return grupos.filter(g => g.itens.some(d => despesaBate(d, termo)));
}
