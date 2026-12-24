/**
 * recomendacao.js — Recomendação técnica do lote a partir do estado real.
 *
 * Mesma lógica usada à mão no maracujá (dez/2026):
 *  1. Compara o guia da cultura com o que o produtor REGISTROU no lote
 *     (feito / agendado).
 *  2. Se o marco que inicia o campo (transplante) aconteceu depois do previsto,
 *     tudo o que vem depois dele é recontado a partir da data REAL — as fases
 *     da planta seguem a idade real dela, não o calendário antigo.
 *  3. O que ficou para trás é recuperado logo, sem empilhar: numa série
 *     (ex.: Crop Set a cada 15 dias) só a última perdida é recuperada; as
 *     anteriores não acumulam dose, e se a próxima da série já está perto, a
 *     perdida é pulada.
 *  4. TODA a recomendação (recuperadas, próximas, ciclo e agendados) respeita
 *     o intervalo mínimo: pulverizações com pelo menos 3 dias entre si e
 *     adubações de solo/fertirrigação com pelo menos 3 dias entre si. Quando
 *     duas caem perto, a de depois é afastada para frente (no máximo
 *     MAX_AFASTAR dias — a planta não muda de fase nisso), e o cálcio vai por
 *     último (nunca no mesmo dia que fosfato ou sulfato: precipitam juntos).
 *     Fora isso, as etapas futuras ficam na data do guia. A data que o produtor
 *     marcou na Agenda não muda por causa de uma sugestão, e a próxima da série
 *     é pulada se cair a menos de meio intervalo da anterior.
 *  5. Cada etapa traz alternativas (outro adubo/foliar, outro modo de aplicar)
 *     com dose equivalente — ver alternativas.js — e a análise de solo do lote,
 *     quando existe, entra nos avisos e na ordem das opções.
 *
 * Tudo puro (sem banco): recebe lote, cultura, registros e a data de hoje.
 */
import { etapasDoLote } from './etapasLote';
import { somaDias, totalNoLote, categoriaDaEtapa } from './guia';
import { alternativasDaEtapa } from './alternativas';
import { produtoIndicado } from './produtosIndicados';
import { interpretarSolo, calcularCalagem } from './analiseSolo';

// ── Datas ────────────────────────────────────────────────────────────────────
const dt = (iso) => new Date(`${String(iso).slice(0, 10)}T12:00:00`);
export const diffDias = (a, b) => Math.round((dt(a) - dt(b)) / 86_400_000);

// ── Texto → tokens para casar etapa do guia com registro do produtor ─────────
const PARADAS = new Set([
  'para', 'com', 'sem', 'via', 'das', 'dos', 'de', 'da', 'do', 'na', 'no', 'em', 'por', 'ate', 'fase',
  'adubacao', 'aplicacao', 'cobertura', 'foliar', 'solo', 'planta', 'plantas', 'agua', 'rega', 'inicial',
  'equivalente', 'ou', 'etapa', 'producao', 'manejo', 'dias', 'dia', 'substrato', 'mais', 'ultima', 'muda',
  'campo', 'lote', 'guia',
]);

export function tokens(txt) {
  return new Set(
    String(txt || '')
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/\(?n[ºo°]\s*\d+\)?/g, ' ')
      .replace(/\d+[ªº]/g, ' ')
      .replace(/[^a-z0-9]+/g, ' ')
      .split(' ')
      .filter(w => w.length >= 3 && !PARADAS.has(w) && !/^\d+$/.test(w)),
  );
}

export function semelhanca(a, b) {
  if (!a.size || !b.size) return 0;
  let comum = 0;
  for (const t of a) if (b.has(t)) comum += 1;
  return comum / Math.min(a.size, b.size);
}

const textoEtapa = (e) => `${e.etapa} ${e.produto && e.produto !== '—' ? e.produto : ''}`;
const textoRegistro = (r) => `${r.etapa || ''} ${r.produto || ''}`;

/** Série recorrente: "Foliar — Crop Set (bioestimulante) (nº 3)" → chave + nº. */
export function serieDaEtapa(e) {
  const m = String(e.etapa).match(/^(.*?)\s*\(n[ºo°]\s*(\d+)\)\s*$/i);
  return m ? { chave: m[1].trim(), n: Number(m[2]) } : null;
}

/** Grupo para espaçar aplicações no mesmo lote. */
export function grupoDaCategoria(cat) {
  if (cat === 'adubacao_foliar' || cat === 'defensivo') return 'pulverizacao';
  if (cat === 'adubacao_solo' || cat === 'fertirrigacao') return 'solo';
  return 'manejo';
}
export const INTERVALO_MIN = { pulverizacao: 3, solo: 3, manejo: 0 };
const MAX_AFASTAR = 15;
/** Cálcio solúvel: não pode ir no mesmo dia/tanque que fosfato ou sulfato. */
const TEM_CALCIO = /c[aá]lcio|calcinit|gesso/i;

const compativel = (catEtapa, catReg) => !catReg || catReg === catEtapa
  || catReg === 'outros' || catEtapa === 'outros'
  || grupoDaCategoria(catReg) === grupoDaCategoria(catEtapa);

const LIMIAR = 0.5;

/** Nº de série escrito no registro do produtor ("Crop Set nº 2"). */
const numeroNoTexto = (txt) => {
  const m = String(txt || '').match(/n[ºo°]\s*(\d+)/i);
  return m ? Number(m[1]) : null;
};

/**
 * Casa etapas e registros 1-para-1. Primeiro monta todos os pares possíveis
 * (texto parecido, categoria compatível, data plausível e mesmo nº de série
 * quando os dois têm), depois escolhe do melhor para o pior: mais parecido e,
 * no empate, data mais perto da prevista.
 *   janela(e, r) → true se a data do registro é plausível para a etapa.
 */
function casar(etapas, registros, janela = () => true) {
  const pares = [];
  for (const e of etapas) {
    for (const r of registros) {
      if (!compativel(e.categoria, r.categoria)) continue;
      const nr = numeroNoTexto(r.etapa);
      if (e.serie && nr != null && nr !== e.serie.n) continue;
      const s = semelhanca(e._tok, r._tok) + (e.serie && nr === e.serie.n ? 0.2 : 0);
      if (s < LIMIAR) continue;
      if (r._data && !janela(e, r)) continue;
      const d = r._data ? Math.abs(diffDias(r._data, e.prevista)) : 9999;
      pares.push({ e, r, s: Math.min(s, 1.2), d });
    }
  }
  pares.sort((a, b) => (Math.abs(b.s - a.s) > 0.15 ? b.s - a.s : a.d - b.d));
  const usadosE = new Set(), usadosR = new Set(), par = new Map();
  for (const { e, r } of pares) {
    if (usadosE.has(e) || usadosR.has(r.id)) continue;
    usadosE.add(e); usadosR.add(r.id); par.set(e, r);
  }
  return par;
}

/** Atividades de pré-plantio que perdem o sentido depois que a área já foi plantada. */
const VALE_SEMPRE = /an[aá]lise\s+de\s+solo/i;

/**
 * Gera a recomendação.
 * @param {object} p
 * @param {object} p.lote      — linha de plantios
 * @param {object} p.cultura   — CULTURAS[id]
 * @param {Array}  p.atividades — cronograma_atividades do lote (feito/agendado)
 * @param {string} p.hoje      — AAAA-MM-DD
 * @param {number} [p.horizonte=30] — dias à frente para "próximas"
 */
export function gerarRecomendacao({ lote, cultura, atividades = [], hoje, horizonte = 30 }) {
  if (!lote || !cultura || !lote.data_plantio) return null;
  const { lista, plano, metodo, diasViveiro } = etapasDoLote(cultura, lote);
  const plantas = Number(lote.total_plantas) || 0;
  const areaHa = cultura.tipo === 'campo' ? (parseFloat(lote.area_ha) || 0) : 0;
  const analise = lote.analise_solo || null;

  const regs = atividades
    .filter(a => a && (a.status === 'feito' || a.status === 'agendado'))
    .map(a => ({ ...a, _tok: tokens(textoRegistro(a)), _data: a.data_execucao || a.data_prevista || null }));
  const feitos = regs.filter(r => r.status === 'feito');
  const agendados = regs.filter(r => r.status === 'agendado');

  let etapas = lista.filter(e => !e.pulada).map((e, i) => ({
    ...e,
    _i: i,
    categoria: categoriaDaEtapa(e),
    serie: serieDaEtapa(e),
    previstaGuia: somaDias(lote.data_plantio, e.dia),
    _tok: tokens(textoEtapa(e)),
  }));
  etapas.forEach(e => { e.prevista = e.previstaGuia; });

  // ── 1) Marco do campo (transplante) e atraso ──────────────────────────────
  const ancora = etapas.find(e => e.fase === 'viveiro' && (e.tipo === 'especial' || /transplant/i.test(e.etapa))
    && /transplant|plantio/i.test(e.etapa)) || null;
  let marco = null;
  if (ancora) {
    const feitoAncora = casar([ancora], feitos).get(ancora);
    if (feitoAncora) {
      const atraso = diffDias(feitoAncora._data, ancora.previstaGuia);
      marco = { etapa: ancora.etapa, previsto: ancora.previstaGuia, real: feitoAncora._data, atraso, feito: true };
    } else if (ancora.previstaGuia < hoje) {
      // ainda não transplantou: o campo é projetado a partir de hoje
      marco = { etapa: ancora.etapa, previsto: ancora.previstaGuia, real: null, atraso: diffDias(hoje, ancora.previstaGuia), feito: false };
    }
    if (marco && marco.atraso !== 0) {
      etapas.forEach(e => {
        if (e === ancora) return;
        if (e.fase === 'campo' && (e.diaGuia ?? e.dia) >= (ancora.diaGuia ?? ancora.dia)) e.prevista = somaDias(e.previstaGuia, marco.atraso);
      });
    }
  }
  const campoComecou = ancora ? Boolean(marco?.feito) : lote.data_plantio <= hoje;
  const diaDoCampo = ancora ? (marco?.real ? diffDias(hoje, marco.real) : null) : diffDias(hoje, lote.data_plantio);

  // ── 2) Casar etapas com o que foi feito e com o que está agendado ─────────
  const ordem = [...etapas].sort((a, b) => a.prevista.localeCompare(b.prevista));
  // próximo da mesma série (para não empilhar dose)
  const proximaDaSerie = (e) => e.serie
    ? ordem.find(x => x !== e && x.serie?.chave === e.serie.chave && x.serie.n > e.serie.n)
    : null;
  const intervaloSerie = (e) => {
    const p = proximaDaSerie(e);
    return p ? diffDias(p.prevista, e.prevista) : null;
  };
  // Data plausível: registro antes do transplante só vale para etapa de viveiro
  // e vice-versa; no mais, até 60 dias da prevista (série: até 1 intervalo).
  const janela = (e, r) => {
    if (r.status === 'agendado') return true; // agendado com data velha é justamente o que se remaneja
    if (marco?.feito && ancora && e !== ancora) {
      const doCampo = e.fase === 'campo' && e.dia >= ancora.dia;
      if (doCampo && diffDias(r._data, marco.real) < -3) return false;
      if (!doCampo && diffDias(r._data, marco.real) > 3) return false;
    }
    const lim = e.serie ? Math.max(20, intervaloSerie(e) || 20) : 60;
    return Math.abs(diffDias(r._data, e.prevista)) <= lim;
  };
  const parFeito = casar(ordem, feitos, janela);
  const restantes = ordem.filter(e => !parFeito.has(e));
  const parAgend = casar(restantes, agendados, janela);


  // ── 3) Classificar ─────────────────────────────────────────────────────────
  const itens = ordem.map(e => {
    const feito = parFeito.get(e) || null;
    const agend = parAgend.get(e) || null;
    const base = {
      chave: e.chave, alterada: Boolean(e.alterada), doseGuia: e.doseGuia ?? e.dose, diaGuia: e.diaGuia ?? e.dia, primeiraColheita: Boolean(e.primeiraColheita), etapa: e.etapa, produto: e.produto, dose: e.dose, forma: e.forma, descricao: e.descricao,
      tipo: e.tipo, fase: e.fase, categoria: e.categoria, serie: e.serie, dia: e.dia,
      previstaGuia: e.previstaGuia, prevista: e.prevista, soloLote: Boolean(e.soloLote),
      total: totalNoLote(e.dose, { plantas, areaHa }),
      registroId: agend?.id || null, registroData: feito?._data || agend?.data_prevista || null,
      _e: e,
    };
    if (feito) return { ...base, estado: 'feita' };
    // Agendado com data velha, mas a fase da planta ainda não chegou:
    // só troca a data para a que a idade real da planta pede.
    if (agend && agend.data_prevista < hoje && e.prevista >= hoje) {
      return { ...base, estado: 'remanejar', novaData: e.prevista,
        motivo: `Estava agendado para ${fmtBR(agend.data_prevista)}; pela idade real da planta a data certa é ${fmtBR(e.prevista)}.` };
    }
    // Remarcada pelo produtor para hoje ou depois: vale a data dele, mesmo com a do guia já vencida.
    if (agend && agend.data_prevista >= hoje) return { ...base, estado: 'agendada' };
    const passou = e.prevista < hoje || (agend && agend.data_prevista < hoje);
    if (!passou) {
      return { ...base, estado: diffDias(e.prevista, hoje) <= horizonte ? 'proxima' : 'futura' };
    }
    // ── atrasada: recuperar, pular (já coberta) ou fase que passou ──────────
    if (e.tipo === 'colheita') return { ...base, estado: 'fase_passada', motivo: 'Colheita: acompanhe em Colheita, dentro do lote.' };
    const antesDoCampo = e.fase === 'viveiro' || e.dia < (ancora ? ancora.dia : 0);
    if (antesDoCampo && campoComecou && e !== ancora && !VALE_SEMPRE.test(e.etapa)) {
      if (e.fase !== 'viveiro' && /calag|calc[aá]rio|fosfatagem|corre[cç][aã]o/i.test(`${e.etapa} ${e.produto || ''}`)) {
        return { ...base, estado: 'verificar', motivo: 'Correção de solo do pré-plantio sem registro. Se não foi feita, converse com o agrônomo sobre aplicar o calcário em superfície nas entrelinhas (efeito mais lento, sem incorporar).' };
      }
      return { ...base, estado: 'fase_passada', motivo: 'Etapa de preparo/viveiro: a planta já está no campo.' };
    }
    const prox = proximaDaSerie(e);
    if (prox && diffDias(prox.prevista, hoje) <= Math.max(3, Math.round((intervaloSerie(e) || 0) / 3))) {
      return { ...base, estado: 'pulada', motivo: `A próxima desta série (${fmtBR(prox.prevista)}) já cobre — não aplique as duas.` };
    }
    if (diffDias(hoje, e.prevista) > 60 && !e.serie) {
      return { ...base, estado: 'verificar', motivo: 'Passou há mais de 60 dias e não há registro: confira se foi feito; se não, avalie antes de aplicar.' };
    }
    return { ...base, estado: 'recuperar' };
  });

  // Numa série, só a última atrasada é recuperada; as anteriores não acumulam.
  const ultimaPorSerie = new Map();
  itens.filter(i => i.estado === 'recuperar' && i.serie).forEach(i => ultimaPorSerie.set(i.serie.chave, i));
  itens.forEach(i => {
    if (i.estado === 'recuperar' && i.serie && ultimaPorSerie.get(i.serie.chave) !== i) {
      i.estado = 'pulada';
      i.motivo = 'Perdida — não acumule com a seguinte desta série.';
    }
  });

  // ── 4) Datas: recuperar + espaçar TUDO o que ainda vai ser feito ────────
  // Ocupações fixas: o que foi feito nos últimos dias e agendados do produtor
  // que não correspondem a etapa do guia (não mexemos neles).
  const fixos = [];
  agendados.filter(a => a.data_prevista >= hoje && ![...parAgend.values()].includes(a))
    .forEach(a => fixos.push({ data: a.data_prevista, grupo: grupoDaCategoria(a.categoria), nome: a.etapa }));
  feitos.filter(f => f._data && diffDias(hoje, f._data) >= 0 && diffDias(hoje, f._data) < 3)
    .forEach(f => fixos.push({ data: f._data, grupo: grupoDaCategoria(f.categoria), nome: f.etapa }));

  const candidata = (i) => {
    if (i.estado === 'recuperar') return i.prevista > hoje ? i.prevista : hoje; // nunca antes da data da fase
    if (i.estado === 'remanejar') return i.novaData;
    if (i.estado === 'agendada') return i.registroData;
    return i.prevista; // proxima / futura
  };
  const aPosicionar = itens
    .filter(i => ['recuperar', 'remanejar', 'agendada', 'proxima', 'futura'].includes(i.estado))
    .map(i => ({ i, d: candidata(i), ca: TEM_CALCIO.test(`${i.etapa} ${i.produto || ''}`) }))
    // a data que o produtor marcou vem primeiro: são as sugestões que se afastam dela
    .sort((a, b) => Number(b.i.estado === 'agendada') - Number(a.i.estado === 'agendada')
      || a.d.localeCompare(b.d) || Number(a.ca) - Number(b.ca) || a.i._e._i - b.i._e._i);

  const postos = [...fixos];
  const perto = (data, grupo) => postos.find(o => o.grupo === grupo && Math.abs(diffDias(o.data, data)) < INTERVALO_MIN[grupo]);

  // Última vez de cada série (feita ou já posicionada), para não repetir a dose cedo demais
  const daSerie = itens.filter(i => i.serie && i.estado === 'feita' && i.registroData)
    .map(i => ({ chave: i.serie.chave, n: i.serie.n, data: i.registroData }));

  for (const { i, d: d0 } of aPosicionar) {
    const grupo = grupoDaCategoria(i.categoria);
    if (i.serie && (i.estado === 'proxima' || i.estado === 'futura')) {
      const passo = intervaloSerie(i._e) || 0;
      const colada = daSerie.find(x => x.chave === i.serie.chave && x.n < i.serie.n && diffDias(d0, x.data) < passo / 2);
      if (colada) {
        i.estado = 'pulada';
        i.motivo = `Muito perto da nº ${colada.n} (${fmtBR(colada.data)}): siga com a próxima desta série.`;
        continue;
      }
    }
    let d = d0;
    let motivoConflito = null;
    if (INTERVALO_MIN[grupo] > 0) {
      for (let k = 0; k <= MAX_AFASTAR; k += 1) {
        const c = perto(d, grupo);
        if (!c) break;
        motivoConflito = motivoConflito || c.nome;
        d = somaDias(d, 1);
      }
    }
    // Recuperação que encostaria na próxima da mesma série: segue com a próxima.
    if (i.estado === 'recuperar') {
      const prox = proximaDaSerie(i._e);
      if (prox && diffDias(prox.prevista, d) < Math.max(3, INTERVALO_MIN[grupo] + 1)) {
        i.estado = 'pulada';
        i.motivo = `Não cabe antes da próxima desta série (${fmtBR(prox.prevista)}): siga com ela.`;
        continue;
      }
      i.novaData = d;
      i.atrasoDias = Math.max(0, diffDias(hoje, i.prevista));
    } else if (d !== d0) {
      const quanto = diffDias(d, d0);
      const porque = `Afastada ${quanto} dia(s) de "${motivoConflito}": mínimo de ${INTERVALO_MIN[grupo]} dias entre ${grupo === 'solo' ? 'adubações de solo' : 'pulverizações'}`
        + (grupo === 'solo' ? ' (menos sal de uma vez na raiz; cálcio nunca junto com fosfato/sulfato).' : '.');
      i.novaData = d;
      if (i.estado === 'agendada') {
        i.estado = 'remanejar';
        i.motivo = `Estava agendado para ${fmtBR(d0)}. ${porque}`;
      } else {
        i.motivo = i.motivo ? `${i.motivo} ${porque}` : porque;
        if (i.estado === 'remanejar') i.motivo = `${porque}`;
      }
    }
    if (i.serie) daSerie.push({ chave: i.serie.chave, n: i.serie.n, data: i.novaData || d });
    postos.push({ data: i.novaData || d, grupo, nome: i.etapa.replace(/\s*\(n[ºo°]\s*\d+\)\s*$/i, '') });
  }
  // Próximas × ciclo pela data final (já espaçada)
  itens.forEach(i => {
    if (i.estado === 'proxima' || i.estado === 'futura') {
      i.estado = diffDias(i.novaData || i.prevista, hoje) <= horizonte ? 'proxima' : 'futura';
    }
  });

  // ── 5) Alternativas ────────────────────────────────────────────────────────
  itens.forEach(i => {
    if (['recuperar', 'remanejar', 'proxima', 'agendada', 'futura'].includes(i.estado)) {
      i.alternativas = alternativasDaEtapa(i, { plantas, areaHa, analise, intervalo: intervaloSerie(i._e) });
      i.indicado = produtoIndicado(i, { analise });
    }
    delete i._e;
  });

  // ── 6) Solo ────────────────────────────────────────────────────────────────
  let solo = null;
  if (analise) {
    const interp = interpretarSolo(analise, cultura);
    const prnt = parseFloat(analise.prnt) || 80;
    const cal = calcularCalagem({ ctc: interp.indices.ctc, v: interp.indices.v, v2: interp.meta.v2, prnt });
    solo = {
      diagnostico: interp.diagnostico,
      classes: interp.classes,
      v: interp.indices.v, v2: interp.meta.v2, phIdeal: interp.meta.phIdeal,
      calagemTHa: cal.adotada,
      calagemTotal: cal.adotada && areaHa ? `${(cal.adotada * areaHa).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} t` : null,
    };
  }

  const por = (estado) => itens.filter(i => i.estado === estado);
  const avisos = [];
  if (!analise) avisos.push('Sem análise de solo no lote: as doses seguem o guia. Com a análise (editar lote), a recomendação ajusta calagem e fontes ao seu solo.');
  if (marco && !marco.feito) avisos.push(`O ${marco.etapa.toLowerCase()} estava previsto para ${fmtBR(marco.previsto)} e ainda não foi registrado. As datas do campo foram projetadas como se fosse hoje; registre o dia real para recalcular.`);
  const maxDiaGuia = Math.max(0, ...etapas.map(e => e.dia));
  if (diaDoCampo != null && diaDoCampo > maxDiaGuia + (ancora ? -ancora.dia : 0) + 30) {
    avisos.push('O lote já passou do período coberto pelo guia: use o guia como referência do ciclo seguinte e a análise de solo anual para a manutenção.');
  }

  return {
    hoje,
    itens,
    lote: { id: lote.id, nome: lote.nome, plantas, areaHa },
    metodo: metodo?.label || null,
    diasViveiro,
    marco,
    diaDoCampo,
    // atrasadas a recuperar + agendadas com data velha (ambas ganham nova data)
    recuperar: [...por('recuperar'), ...por('remanejar')].sort((a, b) => a.novaData.localeCompare(b.novaData)),
    proximas: [...por('proxima'), ...por('agendada').filter(i => diffDias(i.registroData, hoje) <= horizonte)]
      .sort((a, b) => dataDoItem(a).localeCompare(dataDoItem(b))),
    puladas: por('pulada'),
    verificar: por('verificar'),
    fasePassada: por('fase_passada'),
    feitas: por('feita'),
    futuras: por('futura'),
    // ciclo inteiro depois dos próximos dias: futuras + agendadas mais adiante
    ciclo: [...por('futura'), ...por('agendada').filter(i => diffDias(i.registroData, hoje) > horizonte)]
      .sort((a, b) => dataDoItem(a).localeCompare(dataDoItem(b))),
    solo,
    avisos,
    planoSolo: Boolean(plano),
  };
}

/** Data em que o item cai: a do agendado (se já agendado) ou a prevista. */
export function dataDoItem(i) {
  return (i.estado === 'agendada' && i.registroData) || i.novaData || i.prevista;
}

export function fmtBR(iso) {
  return iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '';
}
