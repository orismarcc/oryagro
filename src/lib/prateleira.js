/**
 * Prateleira do Estoque: nível, situação e textos de cada produto (puro).
 * "Cheio" = `quantidade_referencia` (saldo logo após a última entrada, mantido
 * pelo banco); sem ela, o próprio saldo.
 */
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const fmt = (n) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });

/** 'acabou' | 'acabando' (no mínimo ou abaixo) | 'tem' */
export function situacaoDe(insumo) {
  const q = num(insumo.quantidade);
  if (q <= 0) return 'acabou';
  const min = num(insumo.quantidade_minima);
  return min > 0 && q <= min ? 'acabando' : 'tem';
}

/** Quanto do recipiente está cheio, de 0 a 1. */
export function nivelDe(insumo) {
  const q = num(insumo.quantidade);
  const cheio = Math.max(num(insumo.quantidade_referencia), q);
  return cheio > 0 ? Math.max(0, q / cheio) : 0;
}

/** Desenho pelo tipo de unidade: líquido no frasco, unidade no caixote, resto no saco. */
export function recipienteDe(unidade) {
  const u = String(unidade || '').trim().toLowerCase();
  if (u === 'l' || u === 'ml') return 'frasco';
  return u === 'un' || u === 'mudas' ? 'caixote' : 'saco';
}

/** Quantidade fácil de ler: 0,025 kg → 25 g; 0,5 L → 500 mL; 14.872 kg → 14,87 t. */
export function textoQtd(quantidade, unidade) {
  const q = num(quantidade);
  const u = String(unidade || '').trim();
  if (u.toLowerCase() === 'kg' && Math.abs(q) >= 1000) return `${fmt(q / 1000)} t`;
  const menor = { kg: 'g', l: 'mL' }[u.toLowerCase()];
  if (menor && q !== 0 && Math.abs(q) < 1) return `${fmt(q * 1000)} ${menor}`;
  return `${fmt(q)} ${u}`.trim();
}

/** "45,33 de 50 kg" — sem o "de" quando está cheio ou não há referência. */
export function textoSaldo(insumo) {
  if (num(insumo.quantidade) <= 0) return 'Acabou';
  const tem = textoQtd(insumo.quantidade, insumo.unidade);
  const cheio = textoQtd(insumo.quantidade_referencia, insumo.unidade);
  if (num(insumo.quantidade_referencia) <= num(insumo.quantidade) || cheio === tem) return tem;
  const un = (t) => t.slice(t.lastIndexOf(' '));
  return un(tem) === un(cheio) ? `${tem.slice(0, tem.lastIndexOf(' '))} de ${cheio}` : `${tem} de ${cheio}`;
}

const ORDEM = { acabou: 0, acabando: 1, tem: 2 };
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** O que pede atenção primeiro; depois por nome. `busca` ignora acento. */
export function arrumarPrateleira(insumos = [], busca = '') {
  const b = semAcento(busca).trim();
  return insumos.filter(i => !b || semAcento(i.nome).includes(b))
    .sort((x, y) => ORDEM[situacaoDe(x)] - ORDEM[situacaoDe(y)] || String(x.nome).localeCompare(String(y.nome), 'pt-BR'));
}

/** "1 acabou · 2 acabando" */
export function resumoPrateleira(insumos = []) {
  const n = (s) => insumos.filter(i => situacaoDe(i) === s).length;
  const a = n('acabou'), b = n('acabando');
  return [
    a ? `${a} ${a === 1 ? 'produto acabou' : 'produtos acabaram'}` : null,
    b ? `${b} acabando` : null,
  ].filter(Boolean).join(' · ') || 'Nada acabando';
}

/** Contagem à mão: a movimentação que leva o saldo até o contado (null = igual). */
export function ajusteDaContagem(insumo, contado) {
  const c = parseFloat(String(contado ?? '').replace(',', '.'));
  if (!Number.isFinite(c) || c < 0) return null;
  const dif = Math.round((c - num(insumo.quantidade)) * 1e6) / 1e6;
  if (dif === 0) return null;
  return {
    tipo: dif > 0 ? 'entrada' : 'saida',
    quantidade: Math.abs(dif),
    observacao: `Contagem: de ${textoQtd(insumo.quantidade, insumo.unidade)} para ${textoQtd(c, insumo.unidade)}`,
  };
}

/** Mudas do estoque da mesma cultura do lote ("Mudas de abacaxi" ↔ Abacaxi), ou null. */
export function mudaSugerida(insumos = [], culturaNome = '') {
  const nome = semAcento(culturaNome).trim();
  if (!nome) return null;
  const achadas = insumos.filter(i => recipienteDe(i.unidade) === 'caixote' && /\bmudas?\b/.test(semAcento(i.nome)) && semAcento(i.nome).includes(nome));
  return achadas.length === 1 ? achadas[0] : null; // com duas, quem anota escolhe
}
