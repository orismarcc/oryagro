/**
 * parcelamento.js — compra a prazo / parcelada (regras puras, sem banco).
 *
 * - O valor da despesa passa a ser o TOTAL das parcelas (com juros); o preço à
 *   vista fica em `valor_a_vista`. Juros = valor − valor_a_vista. A despesa
 *   conta no Dinheiro na data da compra (competência).
 * - Compra com vários itens: o total (com juros) e cada parcela são repartidos
 *   entre os itens na proporção do preço à vista; somas fecham nos dois
 *   sentidos (por item e por parcela) — `ratearItens`.
 * - Sócios: a parte de cada um é dividida por parcela; cada pedaço tem
 *   `vence_em` = vencimento da parcela e só é DEVIDO a partir dele. Quem pagou
 *   a parte dele (status pago) fica pago em todas as parcelas.
 * Tudo em centavos inteiros. Gravação: RPC `salvar_parcelamento` (useParcelamento).
 */
import { ratearItens } from './notaCompra';
import { numero } from './rateio';

const cents = (v) => Math.round((Number(v) || 0) * 100);
const pad = (n) => String(n).padStart(2, '0');

/** n vencimentos mensais a partir de `primeiro` (YYYY-MM-DD); dia 31 vira o último dia do mês. */
export function gerarVencimentos(primeiro, n) {
  const [y, m, d] = String(primeiro || '').split('-').map(Number);
  if (!y || !m || !d || !(n > 0)) return [];
  return Array.from({ length: n }, (_, i) => {
    const base = new Date(Date.UTC(y, m - 1 + i, 1));
    const ultimo = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)).getUTCDate();
    return `${base.getUTCFullYear()}-${pad(base.getUTCMonth() + 1)}-${pad(Math.min(d, ultimo))}`;
  });
}

/** Divide `total` na proporção de `pesos` (maiores restos ficam com os centavos). */
export function dividirProporcional(total, pesos = []) {
  const t = cents(total);
  const ps = pesos.map(p => Math.max(0, cents(p)));
  const soma = ps.reduce((s, p) => s + p, 0);
  if (!ps.length) return [];
  if (soma <= 0) return ps.map(() => 0);
  const brutos = ps.map(p => (t * p) / soma);
  const base = brutos.map(Math.floor);
  let resto = t - base.reduce((s, v) => s + v, 0);
  const ordem = brutos.map((b, i) => [b - Math.floor(b), i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0; resto > 0 && k < ordem.length; k++, resto--) base[ordem[k][1]] += 1;
  return base.map(v => v / 100);
}

/** Parcelas iguais (centavos que sobram vão nas primeiras). */
export function gerarParcelas(total, n, primeiroVencimento) {
  const venc = gerarVencimentos(primeiroVencimento, n);
  if (!venc.length) return [];
  const t = cents(total);
  const base = Math.floor(t / n);
  const resto = t - base * n;
  return venc.map((v, i) => ({ numero_parcela: i + 1, data_vencimento: v, valor: (base + (i < resto ? 1 : 0)) / 100 }));
}

/**
 * Partes gravadas (uma por sócio, ou uma por sócio POR PARCELA) → uma linha por
 * sócio, no formato do RateioEditor. Pendente se qualquer pedaço está pendente.
 */
export function colapsarRateio(rows = []) {
  const m = new Map();
  for (const r of rows) {
    if (!m.has(r.membro_id)) {
      m.set(r.membro_id, { membroId: r.membro_id, nome: r.membro?.nome || '—', valor: 0, status: 'pago', cobertoPor: r.coberto_por || [] });
    }
    const x = m.get(r.membro_id);
    x.valor += cents(r.valor);
    if (r.status === 'pendente') x.status = 'pendente';
  }
  return [...m.values()].map(x => ({ ...x, valor: x.valor / 100 }));
}

/**
 * Divide as linhas por sócio (somam o valor da despesa) entre as parcelas da
 * despesa. `anteriores` = partes gravadas antes: um pedaço já quitado (mesmo
 * sócio e parcela) continua quitado.
 * @returns linhas para gravar: [{ membro_id, valor, status, quitado_em, coberto_por, parcela, vence_em }]
 */
export function expandirRateio(linhas = [], parcelas = [], { anteriores = [], hoje } = {}) {
  if (!parcelas.length) {
    return linhas.filter(l => cents(l.valor) > 0).map(l => {
      const ant = anteriores.find(a => a.membro_id === l.membroId);
      return {
        membro_id: l.membroId, valor: l.valor, status: l.status === 'pendente' ? 'pendente' : 'pago',
        quitado_em: l.status === 'pendente' ? null : (ant?.quitado_em || hoje || null),
        coberto_por: l.status === 'pendente' && l.cobertoPor?.length ? l.cobertoPor : null,
        parcela: null, vence_em: null,
      };
    });
  }
  const porParcela = ratearItens(linhas, parcelas.map(p => p.valor));
  const out = [];
  parcelas.forEach((p, i) => {
    for (const l of porParcela[i]) {
      const ant = anteriores.find(a => a.membro_id === l.membroId && a.parcela === p.numero_parcela);
      // despesa que ainda não era parcelada: a parte única da pessoa guarda a data em que quitou
      const antUnica = anteriores.find(a => a.membro_id === l.membroId && a.parcela == null && a.status === 'pago');
      const pago = l.status !== 'pendente' || ant?.status === 'pago';
      out.push({
        membro_id: l.membroId, valor: l.valor, status: pago ? 'pago' : 'pendente',
        quitado_em: pago ? (ant?.quitado_em || antUnica?.quitado_em || hoje || null) : null,
        coberto_por: !pago && l.cobertoPor?.length ? l.cobertoPor : null,
        parcela: p.numero_parcela, vence_em: p.data_vencimento,
      });
    }
  });
  return out;
}

/**
 * Monta o parcelamento de uma compra (1 ou vários itens da mesma nota).
 * itens = [{ id, valor, valor_a_vista, rateio: partes gravadas, parcelas: parcelas gravadas }]
 * total = quanto será pago no total (com juros); n = nº de parcelas.
 * @returns payload da RPC: [{ despesa_id, valor, valor_a_vista, parcelas, rateios }]
 */
export function montarParcelamento({ itens = [], total, n, primeiroVencimento, hoje }) {
  const bases = itens.map(it => Number(it.valor_a_vista ?? it.valor) || 0);
  const totais = dividirProporcional(total, bases);
  const parcelasCompra = gerarParcelas(total, n, primeiroVencimento);
  if (!parcelasCompra.length || !itens.length) return [];
  // matriz parcela × item (fecha por item e por parcela)
  const matriz = ratearItens(itens.map((it, i) => ({ membroId: it.id, valor: totais[i], status: 'pago' })), parcelasCompra.map(p => p.valor));
  return itens.map((it, i) => {
    const parcelas = parcelasCompra.map((p, k) => {
      const ant = (it.parcelas || []).find(x => x.numero_parcela === p.numero_parcela);
      const valor = matriz[k].find(x => x.membroId === it.id)?.valor || 0;
      return {
        numero_parcela: p.numero_parcela, data_vencimento: p.data_vencimento, valor,
        status: ant?.status === 'pago' ? 'pago' : 'pendente',
        data_pagamento: ant?.status === 'pago' ? ant.data_pagamento : null,
      };
    }).filter(p => p.valor > 0);
    const linhas = colapsarRateio(it.rateio || []);
    const novos = dividirProporcional(totais[i], linhas.map(l => l.valor));
    const escaladas = linhas.map((l, k) => ({ ...l, valor: novos[k] }));
    return {
      despesa_id: it.id, valor: totais[i], valor_a_vista: bases[i], parcelas,
      rateios: expandirRateio(escaladas, parcelas, { anteriores: it.rateio || [], hoje }),
    };
  });
}

/**
 * Volta a compra para à vista: valor = preço à vista, sem parcelas, uma parte
 * por sócio (paga só se ele já tinha quitado todas as parcelas).
 */
export function desfazerParcelamento(itens = [], hoje) {
  return itens.map(it => {
    const base = Number(it.valor_a_vista ?? it.valor) || 0;
    const linhas = colapsarRateio(it.rateio || []);
    const novos = dividirProporcional(base, linhas.map(l => l.valor));
    return {
      despesa_id: it.id, valor: base, valor_a_vista: null, parcelas: [],
      rateios: expandirRateio(linhas.map((l, k) => ({ ...l, valor: novos[k] })), [], { anteriores: [], hoje }),
    };
  });
}

/**
 * Resumo para o card: { n, valorParcela, total, aVista, juros, pagas, proxima }
 * de uma ou várias despesas (mesma nota). null = não é parcelada.
 */
export function resumoParcelamento(despesas = [], parcelasPorDespesa = {}) {
  const todas = despesas.flatMap(d => parcelasPorDespesa[d.id] || []);
  if (!todas.length) return null;
  const porNumero = new Map();
  for (const p of todas) {
    const x = porNumero.get(p.numero_parcela) || { numero: p.numero_parcela, vencimento: p.data_vencimento, valor: 0, pago: true };
    x.valor += cents(p.valor);
    if (p.status !== 'pago') x.pago = false;
    porNumero.set(p.numero_parcela, x);
  }
  const lista = [...porNumero.values()].sort((a, b) => a.numero - b.numero).map(x => ({ ...x, valor: x.valor / 100 }));
  const total = despesas.reduce((s, d) => s + cents(d.valor), 0);
  const aVista = despesas.reduce((s, d) => s + cents(d.valor_a_vista ?? d.valor), 0);
  return {
    n: lista.length,
    valorParcela: lista[0].valor,
    total: total / 100,
    aVista: aVista / 100,
    juros: Math.max(0, total - aVista) / 100,
    pagas: lista.filter(x => x.pago).length,
    proxima: lista.find(x => !x.pago) || null,
    parcelas: lista,
  };
}

/** Pedaço da parte de um sócio que ainda não venceu (não é devido hoje). */
export const aVencer = (r, hoje) => !!(r?.vence_em && hoje && r.vence_em > hoje);

/** Mês que vem, mesmo dia (sugestão do 1º vencimento). */
export function proximoMes(hojeISO) {
  return gerarVencimentos(hojeISO, 2)[1] || '';
}

/** Campos do formulário { total, n, primeiro } → números, ou null se incompleto. */
export function lerParcelamento(value) {
  const total = numero(value?.total);
  const n = parseInt(value?.n, 10);
  if (!Number.isFinite(total) || total <= 0 || !(n >= 1 && n <= 120) || !value?.primeiro) return null;
  return { total, n, primeiro: value.primeiro };
}
