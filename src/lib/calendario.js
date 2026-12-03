/**
 * calendario.js — contas puras do calendário mensal (Agenda e cronograma do lote).
 *
 * Um "evento" do calendário é { id, data: 'AAAA-MM-DD', estado, ... } onde
 * estado ∈ 'feito' | 'agendado' | 'atrasado' | 'financeiro'.
 */

export const DIAS_CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const MESES_LONGOS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** Cor e rótulo de cada estado (pontos, legenda, etiquetas). */
export const COR_ESTADO = {
  atrasado:   '#dc2626',
  agendado:   '#2563eb',
  financeiro: '#d97706',
  feito:      '#16a34a',
};
export const ROTULO_ESTADO = {
  atrasado: 'Atrasado', agendado: 'Agendado', financeiro: 'A receber', feito: 'Feito',
};

/** Ordem de exibição dos estados (pontos e listas). */
export const ORDEM_ESTADO = { atrasado: 0, agendado: 1, financeiro: 2, feito: 3 };

export function iso(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Data local a partir de 'AAAA-MM-DD' (meio-dia: imune a fuso/horário de verão). */
export function deIso(s) {
  const [y, m, d] = String(s).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12);
}

export function inicioDoMes(d) {
  return new Date(d.getFullYear(), d.getMonth(), 1, 12);
}

export function somarMeses(d, n) {
  return new Date(d.getFullYear(), d.getMonth() + n, 1, 12);
}

/** 'AAAA-MM' do mês da data. */
export function chaveMes(d) {
  return iso(d).slice(0, 7);
}

/**
 * Células do mês (semanas começando no domingo). Só as semanas necessárias
 * (4 a 6 linhas). Cada célula: { iso, dia, doMes }.
 */
export function gradeDoMes(mes) {
  const primeiro = inicioDoMes(mes);
  const inicio = new Date(primeiro);
  inicio.setDate(1 - primeiro.getDay());
  const ultimo = new Date(mes.getFullYear(), mes.getMonth() + 1, 0, 12);
  const totalDias = primeiro.getDay() + ultimo.getDate();
  const semanas = Math.ceil(totalDias / 7);
  return Array.from({ length: semanas * 7 }, (_, i) => {
    const d = new Date(inicio);
    d.setDate(inicio.getDate() + i);
    return { iso: iso(d), dia: d.getDate(), doMes: d.getMonth() === mes.getMonth() };
  });
}

/** Estado de um lançamento do cronograma. */
export function estadoDoLancamento({ agendado, data }, hoje) {
  if (!agendado) return 'feito';
  return data && data < hoje ? 'atrasado' : 'agendado';
}

/** { 'AAAA-MM-DD': evento[] } com cada dia ordenado por estado. */
export function agruparPorDia(eventos = []) {
  const g = {};
  eventos.forEach(e => { if (e?.data) (g[e.data] = g[e.data] || []).push(e); });
  Object.values(g).forEach(arr => arr.sort((a, b) => (ORDEM_ESTADO[a.estado] ?? 9) - (ORDEM_ESTADO[b.estado] ?? 9)));
  return g;
}

/** Contagem por estado: { feito, agendado, atrasado, financeiro, total }. */
export function contarEstados(eventos = []) {
  const c = { feito: 0, agendado: 0, atrasado: 0, financeiro: 0, total: 0 };
  eventos.forEach(e => { if (e.estado in c) c[e.estado] += 1; c.total += 1; });
  return c;
}

/** Estados distintos do dia, na ordem de exibição (para os pontos da célula). */
export function estadosDoDia(eventos = []) {
  return [...new Set(eventos.map(e => e.estado))].sort((a, b) => (ORDEM_ESTADO[a] ?? 9) - (ORDEM_ESTADO[b] ?? 9));
}

/** Dias do mês que têm eventos, em ordem: [{ iso, eventos }]. */
export function diasDoMesComEventos(porDia, mes) {
  const chave = chaveMes(mes);
  return Object.keys(porDia)
    .filter(d => d.startsWith(chave))
    .sort()
    .map(d => ({ iso: d, eventos: porDia[d] }));
}

/** "Qui, 3 dez" */
export function rotuloDia(s) {
  const d = deIso(s);
  return `${DIAS_CURTOS[d.getDay()]}, ${d.getDate()} ${MESES_CURTOS[d.getMonth()]}`;
}
