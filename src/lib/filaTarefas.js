/**
 * Fila do Início ("uma tarefa por vez"): ordem das tarefas e texto do prazo.
 * Pular só muda a ordem na tela — nada é gravado.
 */

/**
 * Tarefas na ordem da fila: a `primeira` (acabou de ser desfeita) na frente; as
 * puladas no fim, na ordem em que foram puladas.
 */
export function ordenarFila(tarefas = [], pulados = [], primeira = null) {
  const posicao = new Map(pulados.map((id, i) => [id, i]));
  const naFrente = (t) => t.id === primeira;
  const soltas = tarefas.filter(t => !posicao.has(t.id));
  return [
    ...soltas.filter(naFrente),
    ...soltas.filter(t => !naFrente(t)),
    ...tarefas.filter(t => posicao.has(t.id)).sort((a, b) => posicao.get(a.id) - posicao.get(b.id)),
  ];
}

/** Manda a tarefa para o fim da fila (pular de novo a leva de novo ao fim). */
export const pular = (pulados, id) => [...pulados.filter(x => x !== id), id];

const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const meioDia = (iso) => Date.parse(`${iso}T12:00:00Z`);

/** Prazo em linguagem simples. `tom`: 'atrasada' | 'hoje' | 'futura'. */
export function rotuloPrazo(dataISO, hojeISO) {
  const dias = Math.round((meioDia(dataISO) - meioDia(hojeISO)) / 86400000);
  if (!Number.isFinite(dias)) return { texto: 'Sem data', tom: 'futura' };
  const [, m, d] = dataISO.split('-');
  if (dias < 0) return { texto: `Atrasada ${-dias} ${dias === -1 ? 'dia' : 'dias'} · era ${d}/${m}`, tom: 'atrasada' };
  if (dias === 0) return { texto: 'Para hoje', tom: 'hoje' };
  if (dias === 1) return { texto: `Amanhã · ${d}/${m}`, tom: 'futura' };
  return { texto: `${DIAS[new Date(meioDia(dataISO)).getUTCDay()]} · ${d}/${m}`, tom: 'futura' };
}
