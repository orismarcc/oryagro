/**
 * Despesas por categoria e subcategoria (Dinheiro → Quanto gastei?).
 * Funções puras: agrupam, ordenam e montam a série mês a mês.
 */

export const SEM_CATEGORIA = 'Sem categoria';
export const SEM_SUBCATEGORIA = 'Sem subcategoria';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const valorDe = (d) => {
  const v = Number(d?.valor);
  return Number.isFinite(v) && v > 0 ? v : 0;
};
const nome = (s, padrao) => (typeof s === 'string' && s.trim() ? s.trim() : padrao);

/** Nome curto do gasto: o produto; senão a descrição, menos o texto automático do rateio. */
export function nomeDaDespesa(d = {}) {
  const descricao = /^\s*rateio\b/i.test(d.descricao || '') ? '' : d.descricao;
  return nome(d.produto, nome(descricao, nome(d.subcategoria, nome(d.categoria, 'Gasto'))));
}

/**
 * Compra da propriedade: a despesa "mãe" (sem lote) repete o dinheiro das
 * filhas (`despesa_origem_id`). Somar as duas conta a compra em dobro.
 */
export function tirarComprasMae(despesas = []) {
  const maes = new Set(despesas.map((d) => d?.despesa_origem_id).filter(Boolean));
  return despesas.filter((d) => d && !maes.has(d.id));
}

/**
 * Agrupa por categoria → subcategoria → lançamentos (maior valor primeiro).
 * @returns {{ total, n, categorias: Array<{ nome, total, n, pct, subcategorias: Array<{ nome, total, n, pct, pctTotal, itens }> }> }}
 *   pct da categoria = % do total; pct da subcategoria = % da categoria.
 */
export function agruparPorCategoria(despesas = []) {
  const cats = new Map();
  let total = 0;
  let n = 0;
  for (const d of despesas) {
    const v = valorDe(d);
    if (v <= 0) continue;
    total += v;
    n += 1;
    const c = nome(d.categoria, SEM_CATEGORIA);
    const s = nome(d.subcategoria, SEM_SUBCATEGORIA);
    if (!cats.has(c)) cats.set(c, { nome: c, total: 0, n: 0, subs: new Map() });
    const cat = cats.get(c);
    cat.total += v;
    cat.n += 1;
    if (!cat.subs.has(s)) cat.subs.set(s, { nome: s, total: 0, n: 0, itens: [] });
    const sub = cat.subs.get(s);
    sub.total += v;
    sub.n += 1;
    sub.itens.push({ ...d, valor: v });
  }
  const pct = (parte, de) => (de > 0 ? (parte / de) * 100 : 0);
  const categorias = [...cats.values()]
    .map((c) => ({
      nome: c.nome,
      total: c.total,
      n: c.n,
      pct: pct(c.total, total),
      subcategorias: [...c.subs.values()]
        .map((s) => ({
          nome: s.nome,
          total: s.total,
          n: s.n,
          pct: pct(s.total, c.total),
          pctTotal: pct(s.total, total),
          itens: s.itens.sort((a, b) => b.valor - a.valor || String(b.data || '').localeCompare(String(a.data || ''))),
        }))
        .sort((a, b) => b.total - a.total),
    }))
    .sort((a, b) => b.total - a.total);
  return { total, n, categorias };
}

/**
 * Série mês a mês (meses seguidos, inclusive os sem gasto), até `maxMeses`
 * mais recentes. Cada mês traz o total e o valor por categoria.
 */
export function serieMensal(despesas = [], maxMeses = 12) {
  const porMes = new Map();
  for (const d of despesas) {
    const v = valorDe(d);
    const m = /^(\d{4})-(\d{2})/.exec(String(d?.data || ''));
    if (v <= 0 || !m) continue;
    const chave = `${m[1]}-${m[2]}`;
    if (!porMes.has(chave)) porMes.set(chave, { total: 0, porCategoria: {} });
    const mes = porMes.get(chave);
    const c = nome(d.categoria, SEM_CATEGORIA);
    mes.total += v;
    mes.porCategoria[c] = (mes.porCategoria[c] || 0) + v;
  }
  if (!porMes.size) return [];
  const chaves = [...porMes.keys()].sort();
  let [a, m] = chaves[0].split('-').map(Number);
  const [aFim, mFim] = chaves[chaves.length - 1].split('-').map(Number);
  const serie = [];
  while (a < aFim || (a === aFim && m <= mFim)) {
    const chave = `${a}-${String(m).padStart(2, '0')}`;
    const mes = porMes.get(chave) || { total: 0, porCategoria: {} };
    serie.push({ mes: chave, rotulo: `${MESES[m - 1]}/${String(a).slice(2)}`, ...mes });
    m += 1;
    if (m > 12) { m = 1; a += 1; }
  }
  return serie.slice(-Math.max(1, maxMeses));
}
