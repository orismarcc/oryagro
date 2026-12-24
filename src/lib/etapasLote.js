/**
 * etapasLote.js — etapas do guia técnico aplicadas a um lote (ou a um método
 * de propagação, quando não há lote). Usado pelo Guia da cultura e pela
 * Recomendação técnica, para que os dois mostrem exatamente o mesmo plano.
 *
 * Cada etapa sai com `dia` contado a partir da data de plantio do lote
 * (dia 0 = data_plantio; no maracujá de semente, dia 0 = semeadura e o
 * transplante cai no dia 70) e `fase`: 'viveiro' (preparo/viveiro) ou 'campo'.
 */
import { montarPlanoAdubacao } from './analiseSolo';
import { aplicarAjustes } from './guiaLote';

export function metodoDoLote(cultura, lote, metodoKey = null) {
  const metodos = cultura?.metodosPropagacao || [];
  return metodos.find(m => m.key === (lote ? lote.metodo_propagacao : metodoKey)) || null;
}

export function etapasDoLote(cultura, lote = null, metodoKey = null) {
  const metodo = metodoDoLote(cultura, lote, metodoKey);
  const diasViveiro = metodo?.diasViveiro || 0;
  const primeiraProducao = metodo?.lifecycle?.diasPrimeiraProducao ?? null;
  const cronograma = cultura?.cronograma || [];
  const maxDia = Math.max(0, ...cronograma.map(e => e.dia));
  // Culturas com guia completo (ex.: maracujá) mantêm os intervalos exatos;
  // nas demais o ciclo do guia é ajustado ao ciclo do método de propagação.
  const diaNoLote = (d) => (!primeiraProducao || !maxDia || cultura.cronogramaGuiaCompleto
    ? d + diasViveiro
    : Math.round(diasViveiro + (d / maxDia) * (primeiraProducao - diasViveiro)));

  const plano = lote?.analise_solo && !cultura.cronogramaGuiaCompleto
    ? montarPlanoAdubacao({ analise: lote.analise_solo, cultura, lote })
    : null;
  const viveiro = metodo?.etapasViveiro || [];
  const temTransplante = viveiro.some(e => e.tipo === 'especial');

  const lista = [
    ...viveiro.filter(e => !plano || e.tipo !== 'adubo').map(e => ({ ...e, fase: 'viveiro' })),
    ...(plano?.etapas || []).map(e => ({ ...e, dia: diasViveiro + e.offset, fase: 'campo', soloLote: true })),
    ...cronograma
      .filter(e => !(temTransplante && e.dia === 0 && e.tipo === 'plantio'))
      .filter(e => !plano || e.tipo !== 'adubo')
      .map(e => ({ ...e, dia: diaNoLote(e.dia), fase: 'campo' })),
  ].sort((a, b) => a.dia - b.dia);

  // `lista` já traz o que a pessoa mudou no guia deste lote (e as etapas puladas marcadas)
  return { lista: aplicarAjustes(lista, lote), plano, metodo, diasViveiro };
}
