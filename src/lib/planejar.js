/**
 * Regras do Planejar (puro): ajustes guardados, preços que a pessoa já pagou e a
 * comparação entre culturas. A conta em si é `calcularSimulacao` (hooks/useSimulador).
 *
 * Ajustes = só o que a pessoa mudou, por hectare (campo) ou por canteiro.
 * Ordem do preço: o que ela digitou → o que ela pagou (estoque) → média de MT.
 */
import { calcularSimulacao } from '../hooks/useSimulador';
import { getOpCosts, getPrecosPadrao } from '../data/precos';
import { mudaSugerida } from './prateleira';

const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const num = (v) => { const n = typeof v === 'number' ? v : parseFloat(v); return Number.isFinite(n) ? n : null; };
const igual = (a, b) => a != null && b != null && Math.abs(a - b) <= Math.max(1e-6, Math.abs(b) * 0.002);

const VERSAO = 2;
const QUANTIDADES = ['calcareo', 'esterco', 'npk', 'ureia', 'nitratoCalcio'];
/** Definem o tamanho do plantio: não contam como "ajuste de conta". */
const TAMANHO = ['v', 'areaHa', 'canteiros'];
export const CORREDOR_M = 0.5;

/** Valor padrão de cada campo, por hectare (campo) ou por canteiro. */
export function padroesDaConta(cultura) {
  const campo = cultura.tipo === 'campo';
  const ins = cultura.insumos;
  const op = getOpCosts(cultura.id, campo);
  const esp = campo ? { linhas: cultura.espacamento.linhas, plantas: cultura.espacamento.plantas }
    : { linhas: cultura.canteiro.espacamentoLinhas, plantas: cultura.canteiro.espacamentoPlantas };
  return {
    espacamentoLinhas: esp.linhas, espacamentoPlantas: esp.plantas,
    entreLinhasDupla: cultura.fileiraDupla?.entreLinhas ?? null,
    comprimento: cultura.canteiro?.comprimento ?? null, largura: cultura.canteiro?.largura ?? null,
    ...Object.fromEntries(QUANTIDADES.map(q => [q, ins[q]?.padrao ?? 0])),
    modObra: ins.modObra.padrao,
    precoVenda: cultura.venda.precoUnitario, sobrevivencia: cultura.venda.sobrevivencia,
    precoSementes: ins.sementes.precoUnitario,
    ...getPrecosPadrao(campo),
    custoEmbalagem: op.embalagem, custoTransporte: op.transporte, custoDefensivos: op.defensivos, custoEnergia: op.energia,
  };
}

/**
 * Lê a simulação guardada. As antigas (sem `v`) gravavam TODOS os campos e o adubo
 * já multiplicado pela área: aqui o que é igual ao padrão sai (não é ajuste) e o
 * adubo mudado à mão volta para "por hectare". Nada que a pessoa digitou se perde.
 */
export function lerAjustes(cultura, salvo) {
  if (!salvo || typeof salvo !== 'object') return { v: VERSAO };
  if (salvo.v === VERSAO) return salvo;
  const campo = cultura.tipo === 'campo';
  const padrao = padroesDaConta(cultura);
  const tamanho = campo
    ? (num(salvo.areaHa) > 0 ? num(salvo.areaHa) : 1)
    : ((num(salvo.comprimento) || cultura.canteiro.comprimento) * (num(salvo.largura) || cultura.canteiro.largura))
      / (cultura.canteiro.comprimento * cultura.canteiro.largura);
  const novo = { v: VERSAO };
  for (const [k, bruto] of Object.entries(salvo)) {
    const v = num(bruto);
    if (v == null || k === 'numLinhas') continue; // nº de linhas era uma cópia velha da conta
    if (k === 'areaHa') { if (v > 0) novo.areaHa = v; continue; }
    if (QUANTIDADES.includes(k)) {
      if (igual(v, padrao[k]) || igual(v, padrao[k] * tamanho)) continue;
      novo[k] = Math.round((campo ? v / tamanho : v) * 1000) / 1000;
      continue;
    }
    if (k === 'arameKg') { novo[k] = Math.round((v / tamanho) * 1000) / 1000; continue; }
    if (!igual(v, padrao[k])) novo[k] = v;
  }
  return novo;
}

/** Muda um campo; vazio tira o ajuste (volta ao preço pago ou ao padrão). */
export function mudarAjuste(ajustes, campo, valor) {
  const novo = { ...ajustes, v: VERSAO };
  if (valor == null || !Number.isFinite(valor)) delete novo[campo]; else novo[campo] = valor;
  return novo;
}

export const temAjustes = (ajustes) => Object.keys(ajustes || {}).some(k => !TAMANHO.includes(k));

/** Volta tudo ao padrão, sem mexer no tamanho escolhido. */
export const limparAjustes = (ajustes) =>
  Object.fromEntries(Object.entries({ ...ajustes, v: VERSAO }).filter(([k]) => TAMANHO.includes(k)));

/**
 * Preço por kg (ou por muda) que a pessoa já pagou, tirado do estoque.
 * Só casa produto igual: NPK precisa ter a MESMA fórmula que a cultura usa.
 */
export function precosPagos(insumos = [], cultura) {
  const porKg = insumos
    .map(i => {
      const un = semAcento(i.unidade).trim();
      const p = num(i.preco_medio) || num(i.preco_unitario);
      const fator = un === 'kg' ? 1 : un === 't' || un === 'ton' ? 1 / 1000 : null;
      return p > 0 && fator ? { nome: i.nome, n: semAcento(i.nome), valor: p * fator, data: i.ultima_compra_data || '' } : null;
    })
    .filter(Boolean)
    .sort((a, b) => b.data.localeCompare(a.data));
  const achar = (re) => porKg.find(i => re.test(i.n));
  const out = {};
  const por = (campo, i) => { if (i) out[campo] = { valor: i.valor, nome: i.nome }; };
  por('precoCalcareo', achar(/^calcari/));
  por('precoEsterco', achar(/^esterco/));
  por('precoUreia', achar(/^ureia/));
  por('precoNitratoCa', achar(/^nitrato de calcio/));

  const formulas = String(cultura.insumos?.npk?.formula || '').match(/\d{2}-\d{2}-\d{2}/g) || [];
  const npks = formulas.map(f => porKg.find(i => i.n.includes(f)));
  if (npks.length && npks.every(Boolean)) {
    por('precoNPK', { valor: npks.reduce((s, i) => s + i.valor, 0) / npks.length, nome: npks.map(i => i.nome).join(' + ') });
  }
  if (/muda/i.test(cultura.insumos?.sementes?.unidade || '')) {
    const m = mudaSugerida(insumos, cultura.nome);
    const p = m && (num(m.preco_medio) || num(m.preco_unitario));
    if (p > 0) out.precoSementes = { valor: p, nome: m.nome };
  }
  return out;
}

/** A conta com os ajustes e os preços pagos. `tamanho` ({areaHa} ou {canteiros}) troca a área. */
export function fazerConta(cultura, ajustes = {}, pagos = {}, tamanho = null) {
  const precos = Object.fromEntries(Object.entries(pagos).map(([k, p]) => [k, p.valor]));
  return calcularSimulacao(cultura, { ...precos, ...ajustes, ...(tamanho || {}) });
}

/** Quantos canteiros cabem na área, já com 50 cm de corredor. */
export function canteirosNaArea(cultura, areaHa, ajustes = {}) {
  const comp = num(ajustes.comprimento) || cultura.canteiro.comprimento;
  const larg = num(ajustes.largura) || cultura.canteiro.largura;
  return Math.max(1, Math.floor((areaHa * 10000) / (comp * (larg + CORREDOR_M))));
}

/** Meses do ciclo quando ele passa de um ano (abacaxi "12–20 meses" → 20); senão null. */
export function mesesDoCiclo(cultura) {
  if (cultura.tipoCultura === 'perene' || !/m[eê]s/i.test(cultura.ciclo || '')) return null;
  const n = Math.max(...(String(cultura.ciclo).match(/\d+/g) || [0]).map(Number));
  return n > 12 ? n : null;
}

/** "60–70 dias (1ª colheita)" → "60 a 70 dias". */
export function tempoDoCiclo(cultura) {
  const m = String(cultura.ciclo || '').match(/(\d+)(?:\s*[–-]\s*(\d+))?\s*(dias|meses|anos)/);
  return m ? `${m[1]}${m[2] ? ` a ${m[2]}` : ''} ${m[3]}` : String(cultura.ciclo || '');
}

/**
 * Uma linha da comparação. `porAno` é o que ordena: ciclo maior que um ano é
 * dividido (pelo prazo mais longo); ciclo curto conta UM ciclo, sem supor que
 * a pessoa vai replantar.
 */
export function linhaComparar(cultura, { areaHa = 1, ajustes = {}, pagos = {} } = {}) {
  const campo = cultura.tipo === 'campo';
  const canteiros = campo ? null : canteirosNaArea(cultura, areaHa, ajustes);
  const r = fazerConta(cultura, ajustes, pagos, campo ? { areaHa } : { canteiros });
  const meses = mesesDoCiclo(cultura);
  const porAno = meses ? (r.lucro * 12) / meses : r.lucro;
  const quando = cultura.tipoCultura === 'perene' ? 'por ano, com a planta produzindo cheio'
    : meses ? `por ano (${reaisCurto(r.lucro)} num ciclo de até ${meses} meses)`
      : `num ciclo de ${tempoDoCiclo(cultura)}`;
  return { cultura, r, canteiros, meses, porAno, quando, ajustada: temAjustes(ajustes) };
}

/** R$ 185 mil · R$ 1,2 milhão · R$ 850 */
export function reaisCurto(v) {
  const n = Number(v) || 0, a = Math.abs(n), sinal = n < 0 ? '− ' : '';
  const f = (x, d) => x.toLocaleString('pt-BR', { maximumFractionDigits: d });
  if (a >= 999500) return `${sinal}R$ ${f(a / 1e6, 1)} ${a >= 1.95e6 ? 'milhões' : 'milhão'}`;
  if (a >= 10000) return `${sinal}R$ ${f(a / 1000, 0)} mil`;
  return `${sinal}R$ ${f(a, 0)}`;
}

export const numeroBR = (n, casas = 2) => (Number.isFinite(n) ? n.toLocaleString('pt-BR', { maximumFractionDigits: casas }) : '');

/**
 * Texto digitado → número: "1.234,5", "1,5" e "1.5"; vazio ou inválido = null.
 * `milhar`: em dinheiro e quilos, "50.000" é cinquenta mil (e não 50).
 */
export function lerNumero(txt, milhar = false) {
  const s = String(txt ?? '').replace(/[^\d.,]/g, '');
  if (!/\d/.test(s)) return null;
  if (milhar && /^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) return Number(s.replace(/\./g, ''));
  const n = parseFloat(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s);
  return Number.isFinite(n) ? n : null;
}

/** Passo dos botões − e + da área. */
export function passoArea(areaHa, sentido) {
  const a = Number(areaHa) || 0;
  const passo = a < 1 || (a === 1 && sentido < 0) ? 0.1 : a < 5 || (a === 5 && sentido < 0) ? 0.5 : 1;
  return Math.max(0.1, Math.round((a + passo * sentido) * 100) / 100);
}
