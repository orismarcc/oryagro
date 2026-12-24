/**
 * Quanto tempo cada cultura ocupa a terra (puro). Fica fora do planejar.js porque a
 * conta (hooks/useSimulador) também precisa: a mão de obra é um valor por mês do ciclo.
 */
export const DIAS_MES = 365 / 12;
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

/** Custo padrão da mão de obra: valor fixo por mês de ciclo, igual em toda cultura e em qualquer tamanho. */
export const MAO_OBRA_MES = 1000;

/** Meses que a mão de obra é paga: o ciclo inteiro na anual, 12 (um ano) na perene. O preparo não entra. */
export function mesesDeCiclo(cultura, cicloTempo) {
  const t = tempoPadrao(cultura);
  if (t.perene) return 12;
  const n = Number(cicloTempo) > 0 ? Number(cicloTempo) : t.n;
  return t.un === 'meses' ? n : n / DIAS_MES;
}
