/**
 * contaLote.js — a conta de cada lote na tela Dinheiro: quanto gastou, quanto
 * vendeu e quanto falta vender para se pagar. Puro, sem banco: parte do mapa de
 * `buildDreMap` (que já evita contar a compra e o uso do mesmo produto) e do
 * filtro da tela.
 */
import { aggregateDreEntry } from './financeiro';

const cents = (v) => Math.round((Number(v) || 0) * 100);
const SEM_PROP = '__sem__';

export const FILTRO_VAZIO = { modo: 'ano', periodo: '', propriedade: '', cultura: '' };

export const chaveProp = (row) => (row?.propriedade_id ? String(row.propriedade_id) : SEM_PROP);

/** Gastou × vendeu → { gasto, vendido, falta, sobrou, pct, pago }. `pct` só chega a 100 quando se pagou. */
export function contaDe(gasto, vendido) {
  const g = Math.max(0, cents(gasto));
  const v = Math.max(0, cents(vendido));
  const pago = v > 0 && v >= g;
  const pct = pago ? 100 : g > 0 ? Math.min(99, Math.floor((v / g) * 100)) : 0;
  return { gasto: g / 100, vendido: v / 100, falta: Math.max(0, g - v) / 100, sobrou: Math.max(0, v - g) / 100, pct, pago };
}

/** Conta de cada lote com movimento no filtro (maior gasto primeiro). */
export function contasDosLotes({ plantios = [], dreMap = {}, filtro = FILTRO_VAZIO }) {
  const contas = [];
  for (const lote of plantios) {
    if (filtro.propriedade && chaveProp(lote) !== filtro.propriedade) continue;
    if (filtro.cultura && String(lote.cultura_id) !== String(filtro.cultura)) continue;
    const periodos = Object.entries(dreMap[String(lote.id)] || {})
      .filter(([p]) => !filtro.periodo || String(p) === String(filtro.periodo))
      .sort(([a], [b]) => parseInt(b, 10) - parseInt(a, 10));
    if (!periodos.length) continue;
    let gasto = 0, vendido = 0, maoObra = 0, insumos = 0;
    const vendas = [], despesas = [], movimentos = [];
    const anos = periodos.map(([periodo, entry]) => {
      const t = aggregateDreEntry(entry);
      gasto += t.custo; vendido += t.receita; maoObra += t.custoMaoObra; insumos += t.custoInsumos;
      vendas.push(...(entry.vendas || []));
      despesas.push(...(entry.despesas || []));
      movimentos.push(...(entry.movimentos || []));
      return { periodo, gasto: t.custo, vendido: t.receita };
    });
    contas.push({ lote, ...contaDe(gasto, vendido), maoObra, insumos, vendas, despesas, movimentos, anos });
  }
  return contas.sort((a, b) => b.gasto - a.gasto);
}

/** Despesas que passam no filtro. Sem lote = gasto da propriedade (sai quando há filtro de cultura). */
export function filtrarDespesas({ despesas = [], plantios = [], filtro = FILTRO_VAZIO, periodoDe }) {
  const porId = new Map(plantios.map((p) => [String(p.id), p]));
  return despesas.filter((d) => {
    if (!d.data) return false;
    if (filtro.periodo && String(periodoDe(d.data, filtro.modo)) !== String(filtro.periodo)) return false;
    const lote = d.plantio_id ? porId.get(String(d.plantio_id)) : null;
    if (filtro.cultura && String(lote?.cultura_id ?? '') !== String(filtro.cultura)) return false;
    return !filtro.propriedade || chaveProp(lote || d) === filtro.propriedade;
  });
}

/** Total da tela: lotes + gastos da propriedade sem lote. */
export function contaGeral(contas = [], semLote = 0) {
  return contaDe(contas.reduce((s, c) => s + c.gasto, 0) + semLote, contas.reduce((s, c) => s + c.vendido, 0));
}

/**
 * O que cada cultura deixou — só as que já venderam, da melhor para a pior.
 * `porPlanta` / `porHa`: resultado dividido pelas plantas ou pela área.
 */
export function contaPorCultura(contas = []) {
  const m = new Map();
  for (const c of contas) {
    if (!(c.vendido > 0) || !c.lote.cultura_id) continue;
    const x = m.get(c.lote.cultura_id) || { culturaId: c.lote.cultura_id, gasto: 0, vendido: 0, plantas: 0, area: 0, lotes: 0 };
    x.gasto += c.gasto; x.vendido += c.vendido; x.lotes += 1;
    x.plantas += Number(c.lote.total_plantas) || 0;
    x.area += Number(c.lote.area_ha) || 0;
    m.set(c.lote.cultura_id, x);
  }
  return [...m.values()].map((x) => {
    const resultado = (cents(x.vendido) - cents(x.gasto)) / 100;
    return { ...x, resultado, porPlanta: x.plantas > 0 ? resultado / x.plantas : null, porHa: x.area > 0 ? resultado / x.area : null };
  }).sort((a, b) => b.resultado - a.resultado);
}
