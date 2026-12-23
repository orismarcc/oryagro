/**
 * "Igual à última vez" (Anotar): os últimos registros feitos, sem repetir a
 * mesma coisa, prontos para preencher o formulário com a data de hoje.
 */

const dataDe = (a) => a?.data_execucao || a?.data_prevista || '';

/** Colheita e plantio mudam de quantidade toda vez: ela fica em branco. */
const QTD_VARIA = ['colheita', 'plantio'];

/** Título numerado ou com data ("Foliar nº 2", "1ª cobertura", "até 18/11") não serve para repetir. */
const tituloReaproveitavel = (t) => (t && !/\d+\s*[ªºa°]|n[ºo°.]\s*\d+|\d{1,2}\/\d{1,2}/i.test(t) ? t : '');

/**
 * @returns [{ id, titulo, data, plantioIds, preencher }] — o mais recente primeiro.
 * O mesmo registro feito em vários lotes no mesmo dia vira uma linha só.
 */
export function ultimosParaRepetir(atividades = [], max = 3) {
  const feitos = atividades
    .filter(a => a?.status === 'feito' && a.plantio_id && a.categoria && dataDe(a))
    .sort((a, b) => dataDe(b).localeCompare(dataDe(a)) || String(b.created_at || '').localeCompare(String(a.created_at || '')));

  const grupos = [];
  const vistos = new Set();   // o quê + lote: só o mais recente conta
  for (const a of feitos) {
    const varia = QTD_VARIA.includes(a.categoria);
    const etapa = tituloReaproveitavel(a.etapa);
    const oque = [a.categoria, a.insumo_id || a.produto || etapa || ''].join('|');
    const chaveLote = `${oque}|${a.plantio_id}`;
    if (vistos.has(chaveLote)) continue;
    vistos.add(chaveLote);
    const quantidade = varia || a.quantidade == null ? '' : String(a.quantidade);
    const unidade = a.unidade || (a.categoria === 'colheita' ? 'kg' : 'g');
    const igual = grupos.find(g => g.oque === oque && g.data === dataDe(a)
      && g.preencher.quantidade === quantidade && g.preencher.unidade === unidade);
    if (igual) { igual.plantioIds.push(a.plantio_id); continue; }
    grupos.push({
      id: a.id, oque, data: dataDe(a), titulo: a.produto || a.etapa, plantioIds: [a.plantio_id],
      preencher: {
        categoria: a.categoria, etapa, produto: a.produto || '', insumoId: a.insumo_id || '', quantidade, unidade,
      },
    });
  }
  return grupos.slice(0, max);
}
