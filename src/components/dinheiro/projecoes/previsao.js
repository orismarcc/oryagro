/** previsao.js — quanto cada lote deve colher por ano (usado nas projeções e no painel do Dinheiro). */
import { estimateKgAnual } from '../../../constants/cropYields';
import { getCultura, safeResolveLifecycle, getRampFactor } from '../../analyse/utils';
import {
  mixPadrao, projetarAnosMix, vendePorFruto, frutosNoAno, diaColheitaGuia, colheitaUnica, producaoCicloNoAno,
} from '../../../lib/projecaoMix';

/**
 * Colheita do lote no ano.
 *  - Perene: kg pela curva de produção (idade do lote).
 *  - Colheita única (anual: abacaxi, mandioca, melancia…): a produção do ciclo
 *    entra UMA vez, no ano da colheita do guia, e acaba — sem continuidade.
 *    Por fruto (abacaxi): 1 fruto por planta × pegamento.
 */
/**
 * Produção plena do lote (kg por ano, ou por ciclo nas anuais). Usa a tabela de
 * rendimentos (cropYields); se a cultura não estiver lá (melancia, quiabo,
 * cupuaçu…), usa o rendimento por hectare do cadastro da cultura × área × pegamento.
 */
export function kgPlenoLote(lote, cultura) {
  const kg = estimateKgAnual(lote, cultura.id, 1).kg;
  if (kg > 0) return kg;
  const porHa = Number(cultura.venda?.producaoKgPorHa) || 0;
  const area = parseFloat(lote.area_ha) || 0;
  return Math.round(porHa * area * ((cultura.venda?.sobrevivencia ?? 90) / 100));
}

export function kgDoAno(lote, cultura, ano) {
  if (!lote.data_plantio) return 0;
  if (colheitaUnica(cultura)) {
    const diasColheita = diaColheitaGuia(cultura, lote) ?? safeResolveLifecycle(lote, cultura)?.diasPrimeiraProducao;
    if (vendePorFruto(cultura)) {
      return frutosNoAno({
        plantas: parseFloat(lote.total_plantas) || 0,
        sobrevivencia: cultura.venda?.sobrevivencia ?? 90,
        dataPlantio: lote.data_plantio, diasColheita, ano,
      });
    }
    return producaoCicloNoAno({
      quantidadeCiclo: kgPlenoLote(lote, cultura),
      dataPlantio: lote.data_plantio, diasColheita, ano,
    });
  }
  const anoPlantio = new Date(lote.data_plantio + 'T12:00:00').getFullYear();
  return Math.round(kgPlenoLote(lote, cultura) * getRampFactor(cultura.id, ano - anoPlantio));
}

/**
 * 1º ano com colheita, de hoje até 3 anos à frente (o abacaxi plantado no fim
 * do ano só colhe no 2º ano). `linhaDo(ano)` = linha de `projetarAnosMix`.
 */
export function primeiroAnoComColheita(linhaDo, anoHoje) {
  for (let a = anoHoje; a <= anoHoje + 3; a++) {
    const l = linhaDo(a);
    if (l.kg + l.frutos > 0) return a;
  }
  return null;
}

/** Previsão curta do painel: { ano, linhas } a partir do 1º ano com colheita, ou null. */
export function previsaoCurta({ lotes = [], mixSalvo = {}, anoHoje, anos = 3 }) {
  const ativos = lotes.filter((l) => l.status === 'ativo');
  const projetar = (lista) => projetarAnosMix({
    lotes: ativos, anos: lista, getCultura, kgDoAno, mixDe: (c) => mixPadrao(c, mixSalvo[c.id]),
  });
  const ano = primeiroAnoComColheita((a) => projetar([a])[0], anoHoje);
  if (ano == null) return null;
  return { ano, linhas: projetar(Array.from({ length: anos }, (_, i) => ano + i)) };
}
