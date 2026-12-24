/**
 * guiaLote.js — o que a pessoa mudou no guia DE UM LOTE (puro).
 *
 * Fica em `plantios.guia_ajustes`: { [chave da etapa]: { dose?, dias?, colheita?, pular? } }.
 * Só guarda a diferença: o guia da cultura não muda e outro lote não é afetado.
 * `dias` = quantos dias a etapa anda em relação ao guia (não é data fixa: se o
 * transplante atrasar, ela continua acompanhando a idade da planta).
 * `colheita` = dias do plantio à 1ª colheita, para as previsões do app.
 * A chave especial `_trocas` põe outro produto numa etapa que se repete:
 *   { _trocas: { "Foliar — Crop Set (bioestimulante)": { etapa, produto, dose } } }
 * (o nome sem o "(nº 3)", que continua). A chave da etapa segue a do guia.
 */
import { somaDias } from './guia';

const dt = (iso) => new Date(`${String(iso).slice(0, 10)}T12:00:00`).getTime();
const dias = (a, b) => Math.round((dt(a) - dt(b)) / 86_400_000);
const ehData = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && Number.isFinite(dt(s));

const ajustesDoLote = (lote) => (lote?.guia_ajustes && typeof lote.guia_ajustes === 'object' ? lote.guia_ajustes : {});

/** Plantio, transplante e colheita existem sempre: não dá para pular. */
export const podePular = (e) => !['plantio', 'especial', 'colheita'].includes(e.tipo);
/** O dia do plantio é o do próprio lote (Editar lote). */
export const podeMudarData = (e) => !(e.tipo === 'plantio' && (e.diaGuia ?? e.dia) === 0);
/** Mudar o transplante leva o campo junto: a planta só cresce lá depois dele. */
export const levaSeguintes = (e) => e.fase === 'viveiro' && e.tipo === 'especial' && /transplant|plantio/i.test(e.etapa);

/** Dá a cada etapa uma chave que não depende do dia, e aplica o que foi mudado no lote. */
export function aplicarAjustes(lista, lote) {
  const ajustes = ajustesDoLote(lote);
  const trocas = ajustes._trocas || {};
  const vistas = new Map();
  const colheita = lista.find(e => e.tipo === 'colheita');
  return lista.map(e => {
    const nome = `${e.fase}|${e.etapa}`;
    const n = (vistas.get(nome) || 0) + 1;
    vistas.set(nome, n);
    const chave = n > 1 ? `${nome}#${n}` : nome;
    const [, serie, numero] = String(e.etapa).match(/^(.*?)(\s*\(n[ºo°]\s*\d+\))?$/i) || [];
    const t = trocas[serie];
    if (t) e = { ...e, etapa: `${t.etapa}${numero || ''}`, produto: t.produto, dose: t.dose, descricao: t.descricao || '', trocada: serie };
    const base = { ...e, chave, ...(e === colheita ? { primeiraColheita: true } : {}) };
    const a = ajustes[chave];
    if (!a) return base;
    return {
      ...base, alterada: true, doseGuia: e.dose, diaGuia: e.dia,
      dose: a.dose || e.dose, dia: e.dia + (Number(a.dias) || 0),
      pulada: Boolean(a.pular) && podePular(e),
    };
  }).sort((a, b) => a.dia - b.dia);
}

/** Dias do plantio à 1ª colheita que a pessoa marcou neste lote, ou null. */
export function diasColheitaDoLote(lote) {
  const d = Object.values(ajustesDoLote(lote)).map(a => Number(a?.colheita)).find(n => n > 0);
  return d ?? null;
}

/**
 * Ajustes depois de uma mudança. `etapa`, `seguintes` e `serie` são etapas com
 * `prevista` (data do guia neste lote) e `data` (a que a pessoa vê, que pode ser a da Agenda).
 * `seguintes` andam o mesmo tanto; `serie` recebe a mesma dose.
 */
export function mudarEtapa({ ajustes, etapa, novo, dataPlantio, seguintes = [], serie = [] }) {
  const out = { ...(ajustes || {}) };
  const por = (e, patch) => {
    const a = { ...(out[e.chave] || {}), ...patch };
    Object.keys(a).forEach(k => { if (!a[k]) delete a[k]; });
    if (Object.keys(a).length) out[e.chave] = a; else delete out[e.chave];
  };
  const andar = (e, n) => {
    if (!n) return;
    const total = (Number(out[e.chave]?.dias) || 0) + n;
    por(e, { dias: total, ...(e.primeiraColheita ? { colheita: total ? dias(somaDias(e.prevista, n), dataPlantio) : 0 } : {}) });
  };
  const doseDe = (e) => { const d = String(novo.dose || '').trim(); return d && d !== (e.doseGuia ?? e.dose) ? d : null; };

  if (novo.pular !== undefined) por(etapa, { pular: novo.pular });
  if (novo.dose !== undefined) [etapa, ...serie].forEach(e => por(e, { dose: doseDe(e) }));
  if (ehData(novo.data) && novo.data !== etapa.data) {
    andar(etapa, dias(novo.data, etapa.prevista));
    seguintes.forEach(e => andar(e, dias(novo.data, etapa.data)));
  }
  return out;
}

/** Uma etapa volta a ser como no guia. */
export function voltarEtapa(ajustes, chave) {
  const out = { ...(ajustes || {}) };
  delete out[chave];
  return out;
}

/** Desfazer doses e dias não desfaz a troca de produto (é decisão de compra, não de data). */
export const soTrocas = (ajustes) => (ajustes?._trocas ? { _trocas: ajustes._trocas } : {});

/** "30 g/planta" → { antes: '', numero: '30', depois: ' g/planta' }; null se houver mais de um número. */
export function partesDoTexto(dose) {
  const m = String(dose || '').match(/^(\D*)(\d[\d.,]*)(\D*)$/);
  return m ? { antes: m[1], numero: m[2].replace(/[.,]$/, ''), depois: m[3] } : null;
}

/** Texto do agendamento já criado, com a dose e o total novos. */
export function trocarDoseNoTexto(texto, { de, para, totalDe, totalPara }) {
  let t = String(texto || '');
  if (de && para) t = t.replace(`Dose: ${de}`, `Dose: ${para}`);
  if (totalDe && totalPara) t = t.replace(`Total no lote: ${totalDe}`, `Total no lote: ${totalPara}`);
  return t;
}
