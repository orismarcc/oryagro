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
import { diasColheitaDoLote } from './guiaLote';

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

/** Cultura vendida por FRUTO (ex.: abacaxi): conta em frutos e R$/fruto. */
export function vendePorFruto(cultura) {
  return cultura?.venda?.unidade === 'fruto';
}

/**
 * Cultura de COLHEITA ÚNICA: colhe uma vez e o ciclo acaba (anuais — abacaxi,
 * mandioca, melancia, quiabo, folhosas). Não tem continuidade nos anos seguintes:
 * a produção do ciclo entra só no ano da colheita. Perenes seguem a curva anual.
 */
export function colheitaUnica(cultura) {
  return cultura?.tipoCultura === 'anual' || vendePorFruto(cultura);
}

/** Ano da colheita do ciclo (plantio + diasColheita), ou null. */
export function anoDaColheita(dataPlantio, diasColheita) {
  if (!dataPlantio || !(num(diasColheita) > 0)) return null;
  const d = new Date(`${String(dataPlantio).slice(0, 10)}T12:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  d.setDate(d.getDate() + num(diasColheita));
  return d.getFullYear();
}

/** Produção de um ciclo de colheita única: tudo no ano da colheita, 0 nos outros. */
export function producaoCicloNoAno({ quantidadeCiclo, dataPlantio, diasColheita, ano }) {
  return anoDaColheita(dataPlantio, diasColheita) === ano ? Math.max(0, num(quantidadeCiclo)) : 0;
}

/**
 * Frutos colhidos no ano por cultura vendida POR FRUTO (abacaxi): 1 fruto por
 * planta por ciclo, colhido na data da colheita do guia (plantio + diasColheita).
 * Soca (2ª safra da mesma planta) não entra — depende de manejo e é opcional.
 */
export function frutosNoAno({ plantas, sobrevivencia = 90, dataPlantio, diasColheita, ano }) {
  const frutos = Math.round(Math.max(0, num(plantas)) * clamp(num(sobrevivencia, 90), 0, 100) / 100);
  return producaoCicloNoAno({ quantidadeCiclo: frutos, dataPlantio, diasColheita, ano });
}

/** Dia da colheita: a data que a pessoa marcou no guia do lote ou a do guia da cultura; ou null. */
export function diaColheitaGuia(cultura, lote = null) {
  const doLote = diasColheitaDoLote(lote);
  if (doLote) return doLote;
  const e = (cultura?.cronograma || []).find((x) => x.tipo === 'colheita');
  return e && num(e.dia) > 0 ? num(e.dia) : null;
}

/** Fator "polpa por unidade colhida": kg polpa/kg fruta, ou kg polpa/fruto. */
function fatorPolpa(mix) {
  if (mix?.porFruto) return Math.max(0, num(mix?.kgPolpaPorFruto));
  return clamp(num(mix?.rendimento, RENDIMENTO_PADRAO), 0, 100) / 100;
}

/** Mix completo da fruta, preenchendo o que o produtor não informou. */
export function mixPadrao(cultura, salvo = {}) {
  const precoInNatura = num(salvo.precoInNatura, num(cultura?.venda?.precoUnitario, 0));
  const ref = RENDIMENTO_REF[cultura?.id];
  const porFruto = vendePorFruto(cultura);
  return {
    porFruto,
    // Por fruto: kg de polpa que sai de 1 fruto — sem referência, o produtor informa.
    kgPolpaPorFruto: Math.max(0, num(salvo.kgPolpaPorFruto, 0)),
    kgPolpaPorFrutoInformado: num(salvo.kgPolpaPorFruto, 0) > 0,
    pctPolpa: podePolpa(cultura?.id) ? clamp(num(salvo.pctPolpa, 0), 0, 100) : 0,
    rendimento: clamp(num(salvo.rendimento, ref?.pct ?? RENDIMENTO_PADRAO), 1, 100),
    precoInNatura: Math.max(0, precoInNatura),
    // Sem preço de polpa informado: 0 (o produtor precisa dizer quanto recebe).
    precoPolpa: Math.max(0, num(salvo.precoPolpa, 0)),
    rendimentoInformado: salvo.rendimento != null,
    precoPolpaInformado: salvo.precoPolpa != null && num(salvo.precoPolpa, 0) > 0,
  };
}

/**
 * Divide a colheita entre in natura e polpa e calcula a receita de cada parte.
 * `qtd` é kg de fruta — ou nº de frutos quando mix.porFruto (aí os campos
 * kgInNatura/kgFrutaPolpa contam FRUTOS e precoInNatura é R$/fruto).
 */
export function dividirColheita(qtd, mix) {
  const total = Math.max(0, num(qtd));
  const fracPolpa = clamp(num(mix?.pctPolpa), 0, 100) / 100;
  const kgFrutaPolpa = total * fracPolpa;
  const kgInNatura = total - kgFrutaPolpa;
  const kgPolpa = kgFrutaPolpa * fatorPolpa(mix);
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
  // Por fruto: compara 1 fruto vendido inteiro × a polpa que sai dele.
  const rend = fatorPolpa(mix);
  const porKgInNatura = num(mix?.precoInNatura);
  const porKgPolpa = rend * num(mix?.precoPolpa);
  const precoEmpate = rend > 0 ? porKgInNatura / rend : 0;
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
 * @param {Function} p.kgDoAno      (lote, cultura, ano) → colheita do ano: kg (ou frutos, se a cultura vende por fruto)
 * @param {Function} p.mixDe        (cultura) → mix (ver mixPadrao)
 * @returns {Array<{ano, kg, frutos, kgInNatura, kgFrutaPolpa, kgPolpa, receitaInNatura, receitaPolpa, receita, porCultura}>}
 *   kg/kgInNatura/kgFrutaPolpa somam só culturas por kg; `frutos` soma as vendidas por fruto.
 */
export function projetarAnosMix({ lotes = [], anos = [], getCultura, kgDoAno, mixDe }) {
  return anos.map((ano) => {
    const linha = {
      ano, kg: 0, frutos: 0, kgInNatura: 0, kgFrutaPolpa: 0, kgPolpa: 0,
      receitaInNatura: 0, receitaPolpa: 0, receita: 0, porCultura: {},
    };
    for (const lote of lotes) {
      const cultura = getCultura(lote.cultura_id);
      if (!cultura) continue;
      const kg = num(kgDoAno(lote, cultura, ano));
      if (kg <= 0) continue;
      const mix = mixDe(cultura);
      const d = dividirColheita(kg, mix);
      const chaves = mix.porFruto
        ? ['kgPolpa', 'receitaInNatura', 'receitaPolpa', 'receita']
        : ['kg', 'kgInNatura', 'kgFrutaPolpa', 'kgPolpa', 'receitaInNatura', 'receitaPolpa', 'receita'];
      for (const k of chaves) linha[k] += d[k];
      if (mix.porFruto) linha.frutos += d.kg;
      const pc = linha.porCultura[cultura.id] || (linha.porCultura[cultura.id] = {
        cultura, porFruto: mix.porFruto, kg: 0, kgInNatura: 0, kgPolpa: 0, receitaInNatura: 0, receitaPolpa: 0, receita: 0,
      });
      pc.kg += d.kg; pc.kgInNatura += d.kgInNatura; pc.kgPolpa += d.kgPolpa;
      pc.receitaInNatura += d.receitaInNatura; pc.receitaPolpa += d.receitaPolpa; pc.receita += d.receita;
    }
    return linha;
  });
}

/** Soma de várias linhas de projeção (o total do período). */
export function somarPeriodo(linhas = []) {
  const t = { kg: 0, frutos: 0, kgInNatura: 0, kgFrutaPolpa: 0, kgPolpa: 0, receitaInNatura: 0, receitaPolpa: 0, receita: 0 };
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

/* ─── Fase da produção e consolidação ───────────────────────── */

const PLENA = 0.999;

/**
 * Fase da produção no ano, pelo fator da curva (0 = nada, 1 = pleno).
 * `fatorAnterior` é o fator do ano anterior (0 → este é o 1º ano de colheita).
 */
export function faseProducao(fator, fatorAnterior = 0) {
  const f = clamp(num(fator), 0, 1.5);
  const p = Math.round(Math.min(f, 1) * 100);
  if (f <= 0) return { chave: 'sem', pct: 0, rotulo: 'Sem colheita' };
  if (f >= PLENA) return { chave: 'plena', pct: 100, rotulo: num(fatorAnterior) <= 0 ? '1º ano · já em produção plena' : 'Produção plena' };
  if (num(fatorAnterior) <= 0) return { chave: 'inicio', pct: p, rotulo: `1º ano de colheita · ${p}% do pleno` };
  return { chave: 'crescendo', pct: p, rotulo: `Crescendo · ${p}% do pleno` };
}

/**
 * Fator da cultura no ano juntando os lotes dela: média ponderada pela
 * produção plena de cada lote (lote maior pesa mais).
 *
 * @param {Array<{fator:number, peso:number}>} partes
 */
export function fatorPonderado(partes = []) {
  let soma = 0, pesos = 0;
  for (const { fator, peso } of partes) {
    const w = Math.max(0, num(peso)) || 1;
    soma += clamp(num(fator), 0, 1.5) * w;
    pesos += w;
  }
  return pesos > 0 ? soma / pesos : 0;
}

/**
 * 1º ano (a partir de `anoInicio`, até `limite` anos à frente) em que TODOS os
 * lotes estão em produção plena — daí em diante a receita é a "de cruzeiro",
 * a expectativa realista. Lotes de colheita única (anuais) ficam de fora
 * (`ignorar`): colhem uma vez e acabam. Devolve null se não houver lote aplicável ou se não
 * consolidar dentro do limite.
 *
 * @param {object}   p
 * @param {Array}    p.lotes
 * @param {Function} p.fatorDe   (lote, ano) → fator da curva
 * @param {Function} [p.ignorar] (lote) → true para deixar de fora
 */
export function anoConsolidacao({ lotes = [], fatorDe, ignorar = () => false, anoInicio, limite = 10 }) {
  const alvo = lotes.filter((l) => !ignorar(l));
  if (!alvo.length) return null;
  for (let ano = anoInicio; ano <= anoInicio + limite; ano++) {
    if (alvo.every((l) => num(fatorDe(l, ano)) >= PLENA)) return ano;
  }
  return null;
}
