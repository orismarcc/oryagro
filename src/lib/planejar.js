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

const DIAS_MES = 365 / 12;
/**
 * Quanto tempo a terra fica ocupada, onde a faixa de `cultura.ciclo` não serve:
 * abacaxi = o que o produtor colhe (18 meses); quiabo e couve = 1ª colheita + os 6
 * meses de colheita do guia; cebolinha rebrota (8 a 10 cortes no ano), sem preparo no meio.
 */
const OCUPACAO = {
  abacaxi: { n: 18, un: 'meses' }, quiabo: { n: 8, un: 'meses' }, couve: { n: 8, un: 'meses' },
  cebolinha: { n: 45, un: 'dias', pausa: 0 },
};

/** Tempo padrão da cultura: { perene, anos } ou { n, un, pausa } (preparo entre um plantio e outro, em dias). */
export function tempoPadrao(cultura) {
  if (cultura.tipoCultura === 'perene') return { perene: true, anos: Math.min(cultura.vidaUtilAnos || 10, 12) };
  const pausa = cultura.tipo === 'campo' ? 30 : 15; // estimativa editável, não vem do guia
  if (OCUPACAO[cultura.id]) return { pausa, ...OCUPACAO[cultura.id] };
  const m = String(cultura.ciclo || '').match(/(\d+)(?:\s*[–-]\s*(\d+))?\s*(dias|meses)/);
  return { n: Number(m?.[2] || m?.[1] || 60), un: m?.[3] || 'dias', pausa }; // o prazo mais longo da faixa
}

/**
 * Média por mês e por ano: a régua para comparar culturas de tempos diferentes.
 * Anual: o que sobra num ciclo ÷ (ciclo + preparo da terra), como se replantasse sem parar.
 * Perene: a soma de TODOS os anos, inclusive a formação ÷ os meses de vida.
 */
export function mediaNoTempo(cultura, r, ajustes = {}) {
  const t = tempoPadrao(cultura);
  if (t.perene) {
    const anos = r.projecaoMultiAno.length;
    const soma = (k) => r.projecaoMultiAno.reduce((s, a) => s + a[k], 0);
    const porMes = soma('lucro') / (anos * 12);
    return { perene: true, anos, porMes, porAno: porMes * 12, vendeMes: soma('receita') / (anos * 12), gastaMes: soma('custo') / (anos * 12),
      tempo: anos === 1 ? '1 ano' : `${anos} anos`, quando: `média de ${anos === 1 ? '1 ano' : `${anos} anos`}, com a formação` };
  }
  const n = num(ajustes.cicloTempo) > 0 ? num(ajustes.cicloTempo) : t.n;
  const pausa = num(ajustes.pausaDias) >= 0 && num(ajustes.pausaDias) != null ? num(ajustes.pausaDias) : t.pausa;
  const meses = ((t.un === 'meses' ? n * DIAS_MES : n) + pausa) / DIAS_MES;
  const vezes = 12 / meses;
  const tempo = `${numeroBR(n, 1)} ${n === 1 ? t.un.replace(/s$/, '').replace('mese', 'mês') : t.un}`;
  return { perene: false, pausa, meses, vezesNoAno: vezes, porMes: r.lucro / meses, porAno: r.lucro * vezes,
    vendeMes: r.receita / meses, gastaMes: r.custoTotal / meses, tempo,
    quando: `ciclo de ${tempo}${pausa > 0 ? ` + ${numeroBR(pausa, 0)} dias de preparo` : ''}${vezes >= 1.5 ? ` · ${numeroBR(vezes, 1)} vezes no ano` : ''}` };
}

/** Uma linha da comparação; `porMes` é o que ordena. */
export function linhaComparar(cultura, { areaHa = 1, ajustes = {}, pagos = {} } = {}) {
  const campo = cultura.tipo === 'campo';
  const canteiros = campo ? null : canteirosNaArea(cultura, areaHa, ajustes);
  const r = fazerConta(cultura, ajustes, pagos, campo ? { areaHa } : { canteiros });
  return { cultura, r, canteiros, ...mediaNoTempo(cultura, r, ajustes), ajustada: temAjustes(ajustes) };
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
