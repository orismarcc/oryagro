import { useMemo } from 'react';
import { getPrecosPadrao, getOpCosts } from '../data/precos';
import { MAO_OBRA_MES, mesesDeCiclo } from '../lib/tempoCultura';
import { getProductionFactorSync, temCurvaPropria } from './useCurvasProducao';

/**
 * Fator de produção (0–1) de uma cultura no ano N após o plantio (curva de maturação).
 * Usa a curva CALIBRADA do usuário quando existir (via cache de useCurvasProducao),
 * caindo para a curva padrão do sistema — assim a calibração da colheita real
 * reflete diretamente na projeção multi-ano do simulador.
 */
function fatorProducao(cultura, ano) {
  if (temCurvaPropria(cultura.id)) return getProductionFactorSync(cultura.id, ano);
  // Sem curva própria (cupuaçu): a genérica começa a contar na 1ª colheita do guia.
  const dia = cultura.cronograma?.find(e => e.tipo === 'colheita')?.dia || 0;
  const desde = ano - Math.floor(dia / 365);
  return desde <= 0 ? 0 : getProductionFactorSync(cultura.id, desde);
}

// ── Fileira dupla (ex.: abacaxi) ────────────────────────────────────────────
// Em fileira dupla, cada "rua" (espaçamento entre fileiras duplas, L) é seguida
// de duas linhas próximas (espaçamento entre as linhas da dupla, e). Um par de
// linhas ocupa L + e de largura, então a largura média por linha é (L + e) / 2:
//   plantas/ha = 2 × 10.000 / ((L + e) × P)
// Ex.: 0,90 × 0,40 × 0,35 m → 2 × 10.000 / (1,30 × 0,35) = 43.956 plantas/ha.

/** Distância entre as linhas da dupla: valor informado ('0' = fileira simples) ou o padrão da cultura. */
export function entreLinhasDupla(cultura, valor) {
  const v = parseFloat(valor);
  if (Number.isFinite(v)) return v > 0 ? v : 0;
  return cultura?.fileiraDupla?.entreLinhas || 0;
}

/** Largura média ocupada por linha de plantas (m): L em fileira simples, (L + e)/2 em dupla. */
export function larguraPorLinha(espLinhas, entreDupla = 0) {
  const L = Number(espLinhas) || 0;
  const e = Number(entreDupla) || 0;
  return e > 0 ? (L + e) / 2 : L;
}

/** Plantas por hectare para o espaçamento (simples ou dupla). */
export function plantasPorHectare(espLinhas, espPlantas, entreDupla = 0) {
  const passo = larguraPorLinha(espLinhas, entreDupla);
  const P = Number(espPlantas) || 0;
  return passo > 0 && P > 0 ? Math.floor(10000 / (passo * P)) : 0;
}

/** Densidade no espaçamento PADRÃO da cultura (referência dos insumos por ha). */
export function densidadePadrao(cultura) {
  return plantasPorHectare(cultura?.espacamento?.linhas || 1, cultura?.espacamento?.plantas || 1, cultura?.fileiraDupla?.entreLinhas || 0) || 1;
}

/** Texto do espaçamento: "0,9 × 0,35 m" ou "0,9 × 0,4 × 0,35 m (fileira dupla)". */
export function textoEspacamento(espLinhas, espPlantas, entreDupla = 0) {
  if (!espLinhas || !espPlantas) return '—';
  const f = (n) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  return Number(entreDupla) > 0
    ? `${f(espLinhas)} × ${f(entreDupla)} × ${f(espPlantas)} m (fileira dupla)`
    : `${f(espLinhas)} × ${f(espPlantas)} m`;
}

/** O que a pessoa digitou (zero vale: "não uso esterco"); vazio ou inválido = padrão. */
const digitado = (v) => { const n = parseFloat(v); return Number.isFinite(n) && n >= 0 ? n : null; };

const formatBRL = (v) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);

export function calcularPlantas(cultura, valores) {
  const isCampo = cultura.tipo === 'campo';
  if (isCampo) {
    const areaHa = parseFloat(valores.areaHa) || cultura.area.padrao;
    const areaMq = areaHa * 10000;
    const spacingL = parseFloat(valores.espacamentoLinhas) || cultura.espacamento.linhas;
    const spacingP = parseFloat(valores.espacamentoPlantas) || cultura.espacamento.plantas;
    // Fileira dupla: `passo` é a largura média por linha ((L + e)/2); simples: L.
    const entreDupla = entreLinhasDupla(cultura, valores.entreLinhasDupla);
    const fileiraDupla = entreDupla > 0;
    const passo = larguraPorLinha(spacingL, entreDupla);
    const plantasPorHa = plantasPorHectare(spacingL, spacingP, entreDupla);
    const totalPlantas = Math.round(plantasPorHa * areaHa);

    // ── Layout em linhas ──────────────────────────────────────────────────
    // Prioridade: COMPRIMENTO da linha informado → nº de linhas calculado
    // automaticamente (linhas = área / (comprimento × esp. linhas)). Senão,
    // nº de linhas informado; senão, estimado assumindo talhão ~quadrado.
    const compLinhaInput = parseFloat(valores.comprimentoLinha);
    // Em fileira dupla as linhas vêm em pares: arredonda para número par.
    const par = (n) => (fileiraDupla ? Math.max(2, Math.round(n / 2) * 2) : Math.max(1, Math.round(n)));
    const numLinhasDefault = passo > 0 ? par(Math.sqrt(areaMq) / passo) : 1;
    let numLinhas, comprimentoLinha;
    if (Number.isFinite(compLinhaInput) && compLinhaInput > 0 && passo > 0) {
      comprimentoLinha = compLinhaInput;
      numLinhas = par(areaMq / (comprimentoLinha * passo));
    } else {
      numLinhas = Math.max(1, parseInt(valores.numLinhas, 10) || numLinhasDefault);
      comprimentoLinha = (numLinhas > 0 && passo > 0) ? (areaMq / (numLinhas * passo)) : 0;
    }
    const plantasPorLinha = spacingP > 0 ? Math.floor(comprimentoLinha / spacingP) : 0;

    // ── Estacas/mourões da espaldeira ─────────────────────────────────────
    // Uma linha de mourões por linha de plantas (mesmo esp. de entre-linhas).
    let estacas = 0, espEstaca = 0;
    if (cultura.espaldeira) {
      espEstaca = parseFloat(valores.espEstaca) || cultura.espaldeira.espacamentoMourao || 5;
      const mouroesPorLinha = espEstaca > 0 ? Math.floor(comprimentoLinha / espEstaca) + 1 : 0;
      estacas = numLinhas * mouroesPorLinha;
    }

    return {
      isCampo, areaHa, areaMq, plantasPorHa, totalPlantas,
      numLinhas, numLinhasDefault, comprimentoLinha, plantasPorLinha,
      estacas, espEstaca,
      fileiraDupla, entreDupla, numFileirasDuplas: fileiraDupla ? Math.floor(numLinhas / 2) : 0,
    };
  } else {
    const comp = parseFloat(valores.comprimento) || cultura.canteiro.comprimento;
    const larg = parseFloat(valores.largura) || cultura.canteiro.largura;
    const spacingL = parseFloat(valores.espacamentoLinhas) || cultura.canteiro.espacamentoLinhas;
    const spacingP = parseFloat(valores.espacamentoPlantas) || cultura.canteiro.espacamentoPlantas;
    const area = comp * larg;
    const linhas = spacingL > 0 ? Math.floor(larg / spacingL) : 0;
    const porLinha = spacingP > 0 ? Math.floor(comp / spacingP) : 0;
    const canteiros = Math.max(1, Math.round(parseFloat(valores.canteiros)) || 1);
    const totalPlantas = linhas * porLinha * canteiros;
    return { isCampo, canteiros, area, linhas, porLinha, totalPlantas, comp, larg, spacingL, spacingP };
  }
}

/**
 * A CONTA do plantio — única para Vale a pena, O que dá mais e PDF (puro).
 *
 * `valores` traz só o que a pessoa ajustou; o resto cai no padrão da cultura.
 * Tudo o que se digita é POR HECTARE (campo) ou POR CANTEIRO, nunca o total:
 * a multiplicação pela área acontece só aqui (antes a tela já mandava o total e
 * o adubo era multiplicado duas vezes).
 */
export function calcularSimulacao(cultura, valores = {}) {
  const isCampo = cultura.tipo === 'campo';
  const dim = calcularPlantas(cultura, valores);
  const ins = cultura.insumos;

  // ── Escalas ──────────────────────────────────────────────────────
  // `area`: hectares (campo) ou canteiros. Multiplica o que foi digitado e os
  // gastos que são por hectare/canteiro (frete, embalagem, defensivo, energia).
  // `escala`: só no campo, a área "equivalente em plantas" — o PADRÃO da cultura
  // está no espaçamento padrão, então o adubo acompanha a densidade.
  const densRefCampo = densidadePadrao(cultura);
  const area = isCampo ? (dim.areaHa || 0) : dim.canteiros;
  const tamanhoCanteiro = isCampo ? 1 : (dim.area || 0) / (cultura.canteiro.comprimento * cultura.canteiro.largura);
  const escala = isCampo ? ((dim.totalPlantas || 0) / densRefCampo) : dim.canteiros * tamanhoCanteiro;
  const total = (campo, padrao) => { const d = digitado(valores[campo]); return d != null ? d * area : (padrao || 0) * escala; };
  const operacao = (campo, padrao) => { const d = digitado(valores[campo]); return d != null ? d * area : padrao * (isCampo ? area : escala); };

  // ── Preços por unidade ──
  const pp = getPrecosPadrao(isCampo);
  const preco = (campo, padrao) => digitado(valores[campo]) ?? padrao;
  const precoSementes = preco('precoSementes', ins.sementes.precoUnitario);

  // ── Quantidades no total da área ──
  const emKg = isCampo ? 1 : 1 / 1000; // no canteiro, ureia e nitrato são em gramas
  const quantidades = {
    calcareo:      total('calcareo', ins.calcareo.padrao),
    esterco:       total('esterco', ins.esterco.padrao),
    npk:           total('npk', ins.npk.padrao),
    ureia:         total('ureia', ins.ureia.padrao),
    nitratoCalcio: total('nitratoCalcio', ins.nitratoCalcio?.padrao),
    sementes:      isCampo ? (dim.totalPlantas || 0) : ins.sementes.padrao * escala,
  };
  const custoCalcareo  = quantidades.calcareo * preco('precoCalcareo', pp.precoCalcareo);
  const custoEsterco   = quantidades.esterco * preco('precoEsterco', pp.precoEsterco);
  const custoNPK       = quantidades.npk * preco('precoNPK', pp.precoNPK);
  const custoUreia     = quantidades.ureia * emKg * preco('precoUreia', pp.precoUreia);
  const custoNitratoCa = quantidades.nitratoCalcio * emKg * preco('precoNitratoCa', pp.precoNitratoCa);
  const custoSementes  = quantidades.sementes * precoSementes;

  const custoMulching = (!isCampo && ins.mulching.multiplicador > 0)
    ? (dim.area || 0) * dim.canteiros * ins.mulching.multiplicador * preco('precoMulching', pp.precoMulching)
    : 0;
  // Valor fixo por mês de ciclo, igual para qualquer tamanho de área (decisão do dono, 24/12/2026).
  const custoMOD = (digitado(valores.maoObraMes) ?? MAO_OBRA_MES) * mesesDeCiclo(cultura, digitado(valores.cicloTempo));

  // ── Espaldeira (maracujá, uva…): estacas e arame ──
  const custoEstacas = cultura.espaldeira ? (dim.estacas || 0) * preco('valorEstaca', ins.mouroes?.precoUnitario || 18) : 0;
  const temArame = cultura.espaldeira && ins.arame;
  const arameKg = temArame ? total('arameKg', ins.arame.padrao) : 0;
  const custoArame = temArame ? arameKg * preco('precoArame', ins.arame.precoUnitario || 12) : 0;

  // ── Gastos da produção ──
  const op = getOpCosts(cultura.id, isCampo);
  const custoEmbalagem  = operacao('custoEmbalagem', op.embalagem);
  const custoTransporte = operacao('custoTransporte', op.transporte);
  const custoDefensivos = operacao('custoDefensivos', op.defensivos);
  const custoEnergia    = operacao('custoEnergia', op.energia);

  const custoTotal = custoCalcareo + custoEsterco + custoNPK + custoUreia +
                     custoNitratoCa + custoSementes + custoMulching + custoMOD +
                     custoEstacas + custoArame +
                     custoEmbalagem + custoTransporte + custoDefensivos + custoEnergia;

  const precoVenda    = preco('precoVenda', cultura.venda.precoUnitario);
  // Guarda robusta: `parseFloat(undefined) != null` é TRUE (NaN != null), o que
  // deixava NaN passar quando o campo não vinha preenchido — contaminando
  // produção, receita e lucro. Number.isFinite só aceita número de verdade.
  const sobrevivencia = Number.isFinite(parseFloat(valores.sobrevivencia))
    ? parseFloat(valores.sobrevivencia)
    : cultura.venda.sobrevivencia;
  const plantasViaveis = Math.round(dim.totalPlantas * sobrevivencia / 100);

  // ── Receita — choose production model ──
  // 1) Campo with producaoKgPorHa (quiabo, mandioca, acerola, banana)
  // 2) Canteiro with producaoBase (couve, cebolinha, coentro, rúcula — multi-harvest / area-based)
  // 3) Default: plant count (alface, abacaxi)
  let receita, producaoTotal;
  const v = cultura.venda;

  // Modelo de produção POR CULTURA (venda.producaoModelo):
  //  - 'planta': fruteiras (acerola, maracujá, uva…) — produção = kg/planta ×
  //    nº de plantas. O input editável é kg/planta; o padrão deriva do kg/ha
  //    de referência ÷ densidade padrão. Adensar aumenta a produção.
  //  - 'ha' (default): lavouras onde a área é o limite (mandioca, quiabo) —
  //    produção = kg/ha × área, LITERAL. O que o usuário digita em kg/ha é o
  //    que sai por hectare, independente do espaçamento. (Antes o kg/ha era
  //    reescalado pela densidade — com 3×4 na acerola, 24 t/ha viravam 32 t.)
  const modeloPlanta = isCampo && v.producaoModelo === 'planta';
  const kgPorPlantaPadrao = (modeloPlanta && densRefCampo > 0)
    ? (v.producaoKgPorHa || 0) / densRefCampo
    : 0;
  const kgPorPlantaInput = parseFloat(valores.producaoKgPorPlanta);
  const kgPorPlanta = Number.isFinite(kgPorPlantaInput) && kgPorPlantaInput > 0
    ? kgPorPlantaInput
    : kgPorPlantaPadrao;

  if (modeloPlanta) {
    producaoTotal = kgPorPlanta * dim.totalPlantas * (sobrevivencia / 100);
    receita       = producaoTotal * precoVenda;
  } else if (isCampo && (v.producaoKgPorHa || valores.producaoKgPorHa)) {
    const baseKgHa = parseFloat(valores.producaoKgPorHa) || v.producaoKgPorHa || 0;
    producaoTotal = baseKgHa * (dim.areaHa || 0) * (sobrevivencia / 100);
    receita       = producaoTotal * precoVenda;
  } else if (v.producaoBase != null || valores.producaoBase != null) {
    // producaoBase = total sellable units per canteiro at 100% (before sobrevivência)
    const base = digitado(valores.producaoBase) != null ? digitado(valores.producaoBase) * area : (v.producaoBase || 0) * escala;
    producaoTotal = Math.round(base * (sobrevivencia / 100));
    receita       = producaoTotal * precoVenda;
  } else {
    producaoTotal = plantasViaveis;
    receita       = plantasViaveis * precoVenda;
  }

  const lucro   = receita - custoTotal;
  const margem  = receita > 0 ? (lucro / receita) * 100 : 0;
  const custoPlanta = dim.totalPlantas > 0 ? custoTotal / dim.totalPlantas : 0;

  // ── Período do resultado ──
  // Perenes (produção por ano) → "ano"; anuais → "ciclo/safra".
  const periodo = cultura.tipoCultura === 'perene' ? 'ano' : 'ciclo';

  // ── Ponto de equilíbrio ──
  // Volume de produção (na mesma unidade da 'produção estimada') necessário
  // para cobrir os custos, e a fração da produção que isso representa.
  const unidadeVenda = cultura.venda?.unidade || 'un';
  const pontoEquilibrio = precoVenda > 0 ? Math.ceil(custoTotal / precoVenda) : 0;
  const pontoEquilibrioPct = producaoTotal > 0 ? (pontoEquilibrio / producaoTotal) * 100 : null;

  // ── Base para "meta de lucro" (goal-seek) ──
  // Lucro por hectare-equivalente (por planta), usado para dimensionar quanto
  // seria necessário para atingir uma meta de lucro/ano informada pelo usuário.
  const lucroPorEscala = escala > 0 ? lucro / escala : 0;

  // ── Projeção multi-ano (culturas perenes) ──────────────────────────────
  // Ano 1 = implantação (custo total, produção parcial pela curva de maturação).
  // Anos seguintes = manutenção (subconjunto recorrente dos custos), com a
  // produção subindo pela curva até a plena. Calcula o fluxo acumulado e o
  // ANO DE PAYBACK (quando o acumulado passa a positivo).
  let projecaoMultiAno = null, paybackAno = null, custoImplantacao = null, custoManutencao = null;
  if (cultura.tipoCultura === 'perene') {
    // Anos em produção: o que a pessoa escreveu ou o da cultura (teto de 12)
    const vidaUtil = Math.min(Math.max(1, Math.round(digitado(valores.vidaAnos) || cultura.vidaUtilAnos || 10)), 12);
    const receitaPlena = receita; // 'receita' já é a produção plena anual desta densidade
    custoImplantacao = custoTotal;
    // Recorrente: adubação de cobertura + defensivos + operacionais + manejo/colheita.
    // Exclui itens de implantação (calcário, esterco, mudas, estacas, ~cova/formação).
    custoManutencao = custoUreia + custoNitratoCa + custoDefensivos + custoEmbalagem +
                      custoTransporte + custoEnergia + custoNPK * 0.4 + custoMOD;
    let acumulado = 0;
    projecaoMultiAno = [];
    for (let y = 1; y <= vidaUtil; y++) {
      const pct = digitado(valores[`prod${y}`]); // % da produção cheia, por ano
      const fator = pct != null ? pct / 100 : fatorProducao(cultura, y);
      const receitaY = receitaPlena * fator;
      const custoY = y === 1 ? custoImplantacao : custoManutencao;
      const lucroY = receitaY - custoY;
      acumulado += lucroY;
      if (paybackAno === null && acumulado >= 0) paybackAno = y;
      projecaoMultiAno.push({ ano: y, fator, receita: receitaY, custo: custoY, lucro: lucroY, acumulado });
    }
  }

  const composicaoCustos = [
    { name: 'Calcário',       value: +custoCalcareo.toFixed(2),    fill: '#52b788' },
    { name: 'Esterco',        value: +custoEsterco.toFixed(2),     fill: '#7b4f12' },
    { name: 'NPK',            value: +custoNPK.toFixed(2),         fill: '#1e4d2b' },
    { name: 'Ureia',          value: +custoUreia.toFixed(2),       fill: '#40916c' },
    { name: 'Nitrato de cálcio', value: +custoNitratoCa.toFixed(2), fill: '#74c69d' },
    { name: 'Sementes/Mudas', value: +custoSementes.toFixed(2),    fill: '#d4a017' },
    { name: 'Estacas',        value: +custoEstacas.toFixed(2),     fill: '#7b4f12' },
    { name: 'Arame',          value: +custoArame.toFixed(2),       fill: '#9ca3af' },
    { name: 'Mão de Obra',    value: +custoMOD.toFixed(2),         fill: '#b5451b' },
    { name: 'Mulching',       value: +custoMulching.toFixed(2),    fill: '#8e8e8e' },
    { name: 'Embalagem',      value: +custoEmbalagem.toFixed(2),   fill: '#7c3aed' },
    { name: 'Transporte',     value: +custoTransporte.toFixed(2),  fill: '#2563eb' },
    { name: 'Defensivos',     value: +custoDefensivos.toFixed(2),  fill: '#dc2626' },
    { name: 'Energia',        value: +custoEnergia.toFixed(2),     fill: '#0891b2' },
  ].filter(c => c.value > 0);

  return {
    ...dim,
    plantasViaveis,
    producaoTotal,
    custoTotal, custoPlanta,
    receita, lucro, margem,
    pontoEquilibrio, pontoEquilibrioPct, unidadeVenda,
    periodo, escala, densRef: densRefCampo, lucroPorEscala,
    projecaoMultiAno, paybackAno, custoImplantacao, custoManutencao,
    composicaoCustos, quantidades,
    arameKg: +arameKg.toFixed(1), custoArame: +custoArame.toFixed(2), custoEstacas: +custoEstacas.toFixed(2),
    producaoModelo: modeloPlanta ? 'planta' : 'ha',
    kgPorPlanta: +kgPorPlanta.toFixed(2), kgPorPlantaPadrao: +kgPorPlantaPadrao.toFixed(2),
    formatBRL, isCampo,
  };
}

export function useSimulador(cultura, valores) {
  return useMemo(() => calcularSimulacao(cultura, valores), [cultura, valores]);
}
