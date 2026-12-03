/**
 * projecaoMix.js — projeção de receita juntando IN NATURA + POLPA da mesma fruta.
 *
 * O produtor decide o destino da colheita: parte vendida fresca (in natura) e
 * parte processada em polpa. Cada fruta tem um "mix":
 *   pctPolpa      % da fruta colhida que vira polpa (0 = tudo in natura, 100 = tudo polpa)
 *   rendimento    % de polpa obtida por kg de fruta (kg polpa ÷ kg fruta)
 *   precoInNatura R$ por kg da fruta fresca
 *   precoPolpa    R$ por kg da polpa
 *
 * Funções puras (sem React/Supabase) — testadas em projecaoMix.test.js.
 */

/** Frutas que costumam ir para polpa (as demais culturas ficam só in natura). */
export const FRUTAS_POLPA = new Set([
  'maracuja', 'acerola', 'cupuacu', 'abacaxi', 'uva', 'mamao_tainung', 'banana_ana',
]);

/**
 * Rendimento de polpa de REFERÊNCIA (aproximado, fruta inteira → polpa).
 * Só as frutas com referência conhecida; as outras pedem o valor do produtor.
 */
export const RENDIMENTO_REF = {
  maracuja: { pct: 35, fonte: 'referência: 30–40% (suco/polpa do maracujá-amarelo)' },
  cupuacu: { pct: 38, fonte: 'referência: 35–40% (polpa do cupuaçu)' },
  acerola: { pct: 70, fonte: 'referência: 65–80% (polpa da acerola)' },
};
export const RENDIMENTO_PADRAO = 50;

const num = (v, d = 0) => { const x = Number(v); return Number.isFinite(x) ? x : d; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function podePolpa(culturaId) {
  return FRUTAS_POLPA.has(culturaId);
}

/** Mix completo da fruta, preenchendo o que o produtor não informou. */
export function mixPadrao(cultura, salvo = {}) {
  const precoInNatura = num(salvo.precoInNatura, num(cultura?.venda?.precoUnitario, 0));
  const ref = RENDIMENTO_REF[cultura?.id];
  return {
    pctPolpa: podePolpa(cultura?.id) ? clamp(num(salvo.pctPolpa, 0), 0, 100) : 0,
    rendimento: clamp(num(salvo.rendimento, ref?.pct ?? RENDIMENTO_PADRAO), 1, 100),
    precoInNatura: Math.max(0, precoInNatura),
    // Sem preço de polpa informado: 0 (o produtor precisa dizer quanto recebe).
    precoPolpa: Math.max(0, num(salvo.precoPolpa, 0)),
    rendimentoInformado: salvo.rendimento != null,
    precoPolpaInformado: salvo.precoPolpa != null && num(salvo.precoPolpa, 0) > 0,
  };
}

/** Divide os kg colhidos entre in natura e polpa e calcula a receita de cada parte. */
export function dividirColheita(kg, mix) {
  const total = Math.max(0, num(kg));
  const fracPolpa = clamp(num(mix?.pctPolpa), 0, 100) / 100;
  const kgFrutaPolpa = total * fracPolpa;
  const kgInNatura = total - kgFrutaPolpa;
  const kgPolpa = kgFrutaPolpa * (clamp(num(mix?.rendimento, RENDIMENTO_PADRAO), 0, 100) / 100);
  const receitaInNatura = kgInNatura * num(mix?.precoInNatura);
  const receitaPolpa = kgPolpa * num(mix?.precoPolpa);
  return {
    kg: total, kgInNatura, kgFrutaPolpa, kgPolpa,
    receitaInNatura, receitaPolpa, receita: receitaInNatura + receitaPolpa,
  };
}

/**
 * Quanto 1 kg de fruta rende em cada destino e o preço da polpa a partir do
 * qual processar compensa (sem contar custo de processamento/embalagem).
 */
export function comparativoKg(mix) {
  const rend = clamp(num(mix?.rendimento, RENDIMENTO_PADRAO), 1, 100) / 100;
  const porKgInNatura = num(mix?.precoInNatura);
  const porKgPolpa = rend * num(mix?.precoPolpa);
  const precoEmpate = porKgInNatura / rend;
  let melhor = 'empate';
  if (porKgPolpa > porKgInNatura + 1e-9) melhor = 'polpa';
  else if (porKgPolpa < porKgInNatura - 1e-9) melhor = 'inNatura';
  return { porKgInNatura, porKgPolpa, precoEmpate, melhor };
}

/**
 * Projeção por ano juntando in natura + polpa.
 *
 * @param {object}   p
 * @param {Array}    p.lotes        lotes ativos (com cultura_id e data_plantio)
 * @param {number[]} p.anos         anos a projetar
 * @param {Function} p.getCultura   (culturaId) → cultura
 * @param {Function} p.kgDoAno      (lote, cultura, ano) → kg de fruta colhida naquele ano
 * @param {Function} p.mixDe        (cultura) → mix (ver mixPadrao)
 * @returns {Array<{ano, kg, kgInNatura, kgFrutaPolpa, kgPolpa, receitaInNatura, receitaPolpa, receita, porCultura}>}
 */
export function projetarAnosMix({ lotes = [], anos = [], getCultura, kgDoAno, mixDe }) {
  return anos.map((ano) => {
    const linha = {
      ano, kg: 0, kgInNatura: 0, kgFrutaPolpa: 0, kgPolpa: 0,
      receitaInNatura: 0, receitaPolpa: 0, receita: 0, porCultura: {},
    };
    for (const lote of lotes) {
      const cultura = getCultura(lote.cultura_id);
      if (!cultura) continue;
      const kg = num(kgDoAno(lote, cultura, ano));
      if (kg <= 0) continue;
      const d = dividirColheita(kg, mixDe(cultura));
      for (const k of ['kg', 'kgInNatura', 'kgFrutaPolpa', 'kgPolpa', 'receitaInNatura', 'receitaPolpa', 'receita']) {
        linha[k] += d[k];
      }
      const pc = linha.porCultura[cultura.id] || (linha.porCultura[cultura.id] = {
        cultura, kg: 0, kgInNatura: 0, kgPolpa: 0, receitaInNatura: 0, receitaPolpa: 0, receita: 0,
      });
      pc.kg += d.kg; pc.kgInNatura += d.kgInNatura; pc.kgPolpa += d.kgPolpa;
      pc.receitaInNatura += d.receitaInNatura; pc.receitaPolpa += d.receitaPolpa; pc.receita += d.receita;
    }
    return linha;
  });
}

/** Soma de várias linhas de projeção (o total do período). */
export function somarPeriodo(linhas = []) {
  const t = { kg: 0, kgInNatura: 0, kgFrutaPolpa: 0, kgPolpa: 0, receitaInNatura: 0, receitaPolpa: 0, receita: 0 };
  for (const l of linhas) for (const k of Object.keys(t)) t[k] += num(l[k]);
  return t;
}

/* ─── Guardar o mix no aparelho ─────────────────────────────── */

export const CHAVE_MIX = 'oryagro.projecoes.mix.v1';

export function lerMixSalvo(storage = globalThis.localStorage) {
  try {
    const obj = JSON.parse(storage?.getItem(CHAVE_MIX) || '{}');
    return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {};
  } catch {
    return {};
  }
}

export function salvarMix(todos, storage = globalThis.localStorage) {
  try { storage?.setItem(CHAVE_MIX, JSON.stringify(todos || {})); } catch { /* cota/privado */ }
}
