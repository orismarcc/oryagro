/**
 * alternativas.js — outras formas de cumprir uma etapa de adubação/aplicação.
 *
 * Regra de ouro: NENHUMA dose é inventada.
 *  - Adubos sólidos/solúveis: a alternativa entrega a MESMA quantidade do
 *    nutriente principal da dose do guia (equivalência pelo teor garantido:
 *    N, P₂O₅, K₂O). Ex.: 30 g de sulfato de amônio (21% N) = 6,3 g de N
 *    = 14 g de ureia (45% N).
 *  - Foliares: só concentrações de referência técnica consagradas (Malavolta;
 *    Embrapa) ou "dose do rótulo" — sempre com aviso para testar antes.
 *  - Defensivos: nunca dose; só a orientação de produto registrado (Agrofit)
 *    e rotação de modo de ação.
 * A análise de solo do lote, quando existe, muda a ordem e os avisos
 * (ex.: solo ácido → ureia sai do topo, sulfato de amônio entra).
 */

// ── Catálogo de fontes (teores garantidos usuais no Brasil) ──────────────────
export const FONTES = {
  sulfato_amonio:  { nome: 'Sulfato de amônio (21% N + 24% S)', N: 21, S: 24, soluvel: true,
    re: /sulfato\s+de\s+am[oô]ni[ao]/i },
  ureia:           { nome: 'Ureia (45% N)', N: 45, soluvel: true, re: /\bur[eé]ia\b/i },
  nitrato_calcio:  { nome: 'Nitrato de cálcio (15,5% N + 19% Ca)', N: 15.5, Ca: 19, soluvel: true,
    re: /nitrato\s+de\s+c[aá]lcio/i },
  nitrato_potassio:{ nome: 'Nitrato de potássio (13% N + 44% K₂O)', N: 13, K: 44, soluvel: true,
    re: /nitrato\s+de\s+pot[aá]ssio/i },
  map:             { nome: 'MAP 11-52 (fosfato monoamônico)', N: 11, P: 52, soluvel: true,
    re: /\bmap\b(?!\s*purific)|fosfato\s+monoam/i },
  map_purificado:  { nome: 'MAP purificado 12-61 (próprio p/ fertirrigação)', N: 12, P: 61, soluvel: true,
    re: /12-61/ },
  mkp:             { nome: 'Fosfato monopotássico — MKP (0-52-34)', P: 52, K: 34, soluvel: true,
    re: /monopot[aá]ssico|\bmkp\b/i },
  ssp:             { nome: 'Superfosfato simples (18% P₂O₅ + 18% Ca + 10% S)', P: 18, Ca: 18, S: 10, soluvel: false,
    re: /superfosfato\s+simples|\bssp\b/i },
  tsp:             { nome: 'Superfosfato triplo (41% P₂O₅)', P: 41, Ca: 12, soluvel: false,
    re: /superfosfato\s+triplo|\btsp\b/i },
  kcl:             { nome: 'Cloreto de potássio (60% K₂O)', K: 60, soluvel: true,
    re: /cloreto\s+de\s+pot[aá]ssio|\bkcl\b/i },
  sop:             { nome: 'Sulfato de potássio (50% K₂O + 17% S)', K: 50, S: 17, soluvel: true,
    re: /sulfato\s+de\s+pot[aá]ssio/i },
  sulfato_mg:      { nome: 'Sulfato de magnésio (9% Mg + 12% S)', Mg: 9, S: 12, soluvel: true,
    re: /sulfato\s+de\s+magn[eé]sio/i },
  gesso:           { nome: 'Gesso agrícola (17% Ca + 14% S)', Ca: 17, S: 14, soluvel: false,
    re: /gesso/i },
};

const NOME_NUTRIENTE = { N: 'N', P: 'P₂O₅', K: 'K₂O', Ca: 'cálcio', S: 'enxofre', Mg: 'magnésio' };

const num = (v) => {
  const n = typeof v === 'string' ? parseFloat(v.replace(',', '.')) : v;
  return Number.isFinite(n) ? n : null;
};

/** Arredondamento de leitura: <10 com 1 casa; senão inteiro. */
export function arred(v) {
  if (!Number.isFinite(v)) return '—';
  const r = v < 10 ? Math.round(v * 10) / 10 : Math.round(v);
  return r.toLocaleString('pt-BR');
}

function fmtMassa(g) {
  if (g >= 1000) return `${arred(g / 1000)} kg`;
  return `${arred(g)} g`;
}

/** Total no lote para uma dose em g/planta ou kg/ha. */
function totalTexto(qtd, base, { plantas = 0, areaHa = 0 } = {}) {
  if (base === 'planta' && plantas > 0) return fmtMassa(qtd * plantas);
  if (base === 'ha' && areaHa > 0) return `${arred(qtd * areaHa)} kg`;
  return null;
}

/** Fórmula NPK "20-00-20" → {N,P,K}. */
export function parseFormula(txt) {
  const m = String(txt || '').match(/\b(\d{1,2})-(\d{1,2})-(\d{1,2})\b/);
  if (!m) return null;
  const [N, P, K] = [m[1], m[2], m[3]].map(Number);
  if (N + P + K === 0 || N + P + K > 80) return null;
  return { nome: `Formulado ${m[1]}-${m[2]}-${m[3]}`, N, P, K, soluvel: false, formula: true };
}

/** Fontes citadas num texto de produto, na ordem em que aparecem. */
export function fontesNoTexto(txt) {
  const s = String(txt || '');
  const achadas = [];
  for (const [id, f] of Object.entries(FONTES)) {
    const m = s.match(f.re);
    if (m) achadas.push({ id, pos: m.index, ...f });
  }
  const formula = parseFormula(s);
  if (formula && !achadas.some(a => a.id === 'map' || a.id === 'map_purificado' || a.id === 'mkp')) {
    achadas.push({ id: 'formula', pos: s.search(/\d{1,2}-\d{1,2}-\d{1,2}/), ...formula });
  }
  // MAP purificado contém "MAP": fica só o mais específico
  const ids = new Set(achadas.map(a => a.id));
  return achadas
    .filter(a => !(a.id === 'map' && ids.has('map_purificado')))
    .sort((a, b) => a.pos - b.pos);
}

/**
 * Doses de massa de uma etapa: "30 g/planta", "30 g + 20 g por planta",
 * "60 kg/ha", "13,2 kg". Retorna { base: 'planta'|'ha', valores: [g ou kg] }.
 * Faixas "100–200 g" usam o valor médio só para a equivalência (avisado).
 */
export function parseDoseMassa(dose) {
  const s = String(dose || '');
  const porPlanta = /planta|cova|p[eé]\b/i.test(s);
  const porHa = /\/\s*ha\b|por\s+hectare/i.test(s);
  if (!porPlanta && !porHa) return null;
  if (/\/\s*(\d+\s*)?l\b|ml|\/\s*m[²2³3]|recipiente|saquinho/i.test(s)) return null; // calda/substrato
  const re = /(\d+(?:[.,]\d+)?)(?:\s*(?:[–-]|a)\s*(\d+(?:[.,]\d+)?))?\s*(kg|g)\b/gi;
  const valores = [];
  let faixa = false, m;
  while ((m = re.exec(s)) !== null) {
    const a = num(m[1]); const b = m[2] ? num(m[2]) : null;
    if (a == null) continue;
    if (b != null) faixa = true;
    let v = b != null ? (a + b) / 2 : a;
    const un = m[3].toLowerCase();
    if (porPlanta && un === 'kg') v *= 1000;     // por planta trabalhamos em g
    if (porHa && un === 'g') v /= 1000;          // por ha trabalhamos em kg
    valores.push(v);
  }
  if (!valores.length) return null;
  return { base: porPlanta ? 'planta' : 'ha', valores, faixa };
}

/** Nutriente principal de uma fonte (o de maior teor entre N, P, K). */
function principal(f) {
  const c = [['N', f.N || 0], ['P', f.P || 0], ['K', f.K || 0]].sort((a, b) => b[1] - a[1]);
  return c[0][1] > 0 ? c[0][0] : null;
}

const MODO = {
  solo: 'a lanço na projeção da copa (sem encostar no caule) e irrigar em seguida',
  fertirrigacao: 'dissolvido em água, na fertirrigação ou na rega de cada planta',
  incorporado: 'enterrado/incorporado perto das raízes (pouco solúvel — não funciona só jogado por cima)',
};

/** Contexto do solo para avisos e ordem das opções. */
function contextoSolo(analise) {
  if (!analise) return null;
  const ph = num(analise.ph);
  const k = num(analise.k);
  const mg = num(analise.mg);
  const zn = num(analise.zn);
  return {
    ph,
    acido: ph != null && ph < 5.5,
    kBaixo: k != null && k <= 40,
    mgBaixo: mg != null && mg <= 0.5,
    znBaixo: zn != null && zn <= 0.6,
  };
}

/**
 * Equivalência de uma fonte para outra pelo nutriente `nut`.
 * Retorna a dose da alternativa na mesma base (g/planta ou kg/ha).
 */
const equivale = (qtd, de, para, nut) => (de[nut] && para[nut] ? (qtd * de[nut]) / para[nut] : null);

function opcao({ titulo, linhas, modo, notas = [], recomendada = false }) {
  return { titulo, linhas, modo, notas: notas.filter(Boolean), recomendada };
}

function linhaDose(fonteNome, qtd, base, ctx) {
  const unid = base === 'planta' ? 'g/planta' : 'kg/ha';
  const tot = totalTexto(qtd, base, ctx);
  return `${fonteNome}: ${arred(qtd)} ${unid}${tot ? ` (total ${tot})` : ''}`;
}

/** Alternativas para UMA fonte com dose conhecida. */
function alternativasDaFonte(fonte, qtd, base, ctx, { solo, intervalo, fundacao }) {
  const out = [];
  const nut = fonte.formula ? null : principal(fonte);
  const parcelado = (q) => {
    if (!fonte.soluvel && !fonte.formula) return null;
    const meia = q / 2;
    const quando = intervalo ? `a cada ${Math.round(intervalo / 2)} dias` : 'com 10 a 15 dias entre as duas';
    return `ou dividir em 2 aplicações de ${arred(meia)} ${base === 'planta' ? 'g/planta' : 'kg/ha'} ${quando} (mesmo total, menos perda em solo arenoso)`;
  };

  // ── Formulado NPK → fontes simples (mesmos N, P₂O₅ e K₂O) ──────────────────
  if (fonte.formula) {
    const n = (qtd * fonte.N) / 100, p = (qtd * fonte.P) / 100, k = (qtd * fonte.K) / 100;
    const fN = solo?.acido ? FONTES.sulfato_amonio : FONTES.ureia;
    const linhasSolo = [];
    if (n > 0) linhasSolo.push(linhaDose(fN.nome, (n * 100) / fN.N, base, ctx));
    if (p > 0) linhasSolo.push(linhaDose(FONTES.ssp.nome, (p * 100) / FONTES.ssp.P, base, ctx));
    if (k > 0) linhasSolo.push(linhaDose(FONTES.kcl.nome, (k * 100) / FONTES.kcl.K, base, ctx));
    out.push(opcao({
      titulo: 'Mesmos nutrientes com adubos simples (misturar na hora)',
      linhas: linhasSolo,
      modo: p > 0 ? `${MODO.solo}; o fósforo (superfosfato) rende mais se for enterrado` : MODO.solo,
      notas: [
        solo?.acido ? `Solo ácido (pH ${String(solo.ph).replace('.', ',')}): o N vai como sulfato de amônio, que perde menos que a ureia e ainda traz enxofre.` : 'Ureia perde N para o ar se ficar seca na superfície: irrigar logo depois.',
      ],
    }));
    if (k > 0 && p === 0) {
      // fertirrigação: K pelo nitrato de potássio, o N que faltar pela ureia/nitrato de cálcio
      const qKNO3 = (k * 100) / FONTES.nitrato_potassio.K;
      const nDoKNO3 = (qKNO3 * FONTES.nitrato_potassio.N) / 100;
      const nFalta = Math.max(0, n - nDoKNO3);
      const fN2 = FONTES.nitrato_calcio;
      const linhasF = [linhaDose(FONTES.nitrato_potassio.nome, qKNO3, base, ctx)];
      if (nFalta > 0.05) linhasF.push(linhaDose(fN2.nome, (nFalta * 100) / fN2.N, base, ctx));
      out.push(opcao({
        titulo: 'Via fertirrigação (tudo solúvel)',
        linhas: linhasF,
        modo: `${MODO.fertirrigacao}; ${parcelado(qtd) ? 'pode dividir em 2 vezes no mesmo intervalo' : ''}`.replace(/; $/, ''),
        notas: ['Dissolva cada adubo separado e só depois junte na caixa (o nitrato de cálcio não vai junto com sulfatos ou fosfatos).',
          'O nitrato de cálcio ainda traz cálcio — bom para firmeza do fruto.'],
      }));
    }
    return out;
  }

  if (!nut) return out;

  // ── Nitrato de cálcio: o papel dele é o cálcio — a 1ª opção mantém o Ca ──
  if (fonte.id === 'nitrato_calcio') {
    const ca = (qtd * fonte.Ca) / 100;
    const n = (qtd * fonte.N) / 100;
    const fN = solo?.acido ? FONTES.sulfato_amonio : FONTES.ureia;
    out.push(opcao({
      titulo: 'Mesmo cálcio e mesmo N com gesso + adubo nitrogenado',
      linhas: [linhaDose(FONTES.gesso.nome, (ca * 100) / FONTES.gesso.Ca, base, ctx), linhaDose(fN.nome, (n * 100) / fN.N, base, ctx)],
      modo: `${MODO.solo} (o gesso é pouco solúvel: chega à raiz com a água da irrigação/chuva, mais devagar)`,
      notas: ['Efeito do cálcio mais lento que o do nitrato; para resposta rápida no fruto, complemente com cálcio foliar.'],
      recomendada: true,
    }));
  }

  // ── Nitrogênio ─────────────────────────────────────────────────────────────
  if (nut === 'N') {
    const candidatas = ['sulfato_amonio', 'ureia', 'nitrato_calcio'].filter(id => FONTES[id] !== FONTES[fonte.id]);
    for (const id of candidatas) {
      const alt = FONTES[id];
      const q = equivale(qtd, fonte, alt, 'N');
      if (!q) continue;
      const perde = ['S', 'Ca'].filter(x => fonte[x] && !alt[x]).map(x => NOME_NUTRIENTE[x]);
      const ganha = ['S', 'Ca'].filter(x => alt[x] && !fonte[x]).map(x => NOME_NUTRIENTE[x]);
      const notas = [];
      if (id === 'ureia') notas.push(solo?.acido
        ? `Seu solo é ácido (pH ${String(solo.ph).replace('.', ',')}): a ureia perde mais N; prefira o sulfato de amônio.`
        : 'Ureia perde N para o ar se ficar na superfície seca: incorporar ou irrigar logo depois.');
      if (id === 'sulfato_amonio') notas.push('Acidifica o solo com o tempo: acompanhe o pH na próxima análise.');
      if (id === 'nitrato_calcio') notas.push('Não misture no mesmo tanque com sulfatos ou fosfatos.');
      if (perde.length) notas.push(`Não traz o ${perde.join(' e ')} que o adubo do guia trazia.`);
      if (ganha.length) notas.push(`Traz ${ganha.join(' e ')} a mais.`);
      out.push(opcao({
        titulo: `Trocar por ${alt.nome.split(' (')[0].toLowerCase()} — mesma quantidade de N`,
        linhas: [linhaDose(alt.nome, q, base, ctx)],
        modo: alt.soluvel ? `${MODO.solo}, ou ${MODO.fertirrigacao}` : MODO.solo,
        notas: [...notas, parcelado(q)],
        recomendada: id === 'sulfato_amonio' && solo?.acido,
      }));
    }
  }

  // ── Fósforo ────────────────────────────────────────────────────────────────
  if (nut === 'P') {
    const candidatas = fundacao ? ['ssp', 'tsp', 'map'] : ['map_purificado', 'mkp', 'map'];
    for (const id of candidatas) {
      const alt = FONTES[id];
      if (alt === FONTES[fonte.id]) continue;
      const q = equivale(qtd, fonte, alt, 'P');
      if (!q) continue;
      const notas = [];
      if (!alt.soluvel && !fundacao) notas.push('Pouco solúvel: em cobertura rende pouco — só vale se for enterrado perto da raiz.');
      if (alt.K && !fonte.K) notas.push('Traz também potássio: desconte da próxima adubação potássica.');
      if (alt.Ca && !fonte.Ca) notas.push('Traz cálcio e enxofre a mais.');
      out.push(opcao({
        titulo: `Trocar por ${alt.nome.split(' (')[0]} — mesma quantidade de P₂O₅`,
        linhas: [linhaDose(alt.nome, q, base, ctx)],
        modo: alt.soluvel ? MODO.fertirrigacao : MODO.incorporado,
        notas,
      }));
    }
  }

  // ── Potássio ───────────────────────────────────────────────────────────────
  if (nut === 'K') {
    for (const id of ['kcl', 'sop', 'nitrato_potassio']) {
      const alt = FONTES[id];
      if (alt === FONTES[fonte.id]) continue;
      const q = equivale(qtd, fonte, alt, 'K');
      if (!q) continue;
      const notas = [];
      if (id === 'kcl') notas.push('Muito salino: não encostar no caule e parcelar em solo arenoso.');
      if (id === 'sop') notas.push('Menos salino que o cloreto e traz enxofre — bom para fruto.');
      if (id === 'nitrato_potassio') notas.push('Traz também N: desconte da adubação nitrogenada.');
      if (solo?.kBaixo) notas.push('Seu potássio está baixo na análise: não reduza a dose.');
      out.push(opcao({
        titulo: `Trocar por ${alt.nome.split(' (')[0].toLowerCase()} — mesma quantidade de K₂O`,
        linhas: [linhaDose(alt.nome, q, base, ctx)],
        modo: id === 'nitrato_potassio' ? MODO.fertirrigacao : `${MODO.solo}, ou ${MODO.fertirrigacao}`,
        notas: [...notas, parcelado(q)],
      }));
    }
  }
  return out;
}

// ── Foliares (concentração de calda) ─────────────────────────────────────────
const REF_FOLIAR = 'Concentração de referência técnica (Malavolta; Embrapa). Teste em poucas plantas antes e pulverize nas horas frescas.';

function alternativasFoliar(e, solo) {
  const txt = `${e.etapa} ${e.produto || ''}`.toLowerCase();
  const out = [];
  const bio = /bioestimul|crop set|amino|alga/.test(txt);
  const caB = /c[aá]lcio|boro|liqui plex|complexad/.test(txt);
  const mg = /magn[eé]sio/.test(txt);
  if (bio) {
    out.push(opcao({ titulo: 'Extrato de algas (Ascophyllum nodosum)', linhas: ['Dose do rótulo do produto escolhido'],
      modo: 'Pulverização foliar, de manhã cedo ou no fim da tarde', notas: ['Mesmo papel do bioestimulante: pegamento de flor e fruto e tolerância a estresse.'] }));
    out.push(opcao({ titulo: 'Bioestimulante à base de aminoácidos livres', linhas: ['Dose do rótulo do produto escolhido'],
      modo: 'Pulverização foliar, nas horas frescas', notas: ['Pode ir junto com o foliar de nutrientes se o rótulo permitir (faça o teste da calda num copo antes).'] }));
  }
  if (caB) {
    out.push(opcao({ titulo: 'Cálcio + boro com sais simples',
      linhas: ['Cloreto de cálcio a 0,3%: 60 g em 20 L de água', 'Ácido bórico a 0,1%: 20 g em 20 L de água'],
      modo: 'Pulverização foliar; dissolva o ácido bórico em água morna antes',
      notas: [REF_FOLIAR, 'Não aplique boro durante a florada (prejudica o pólen).'] }));
    out.push(opcao({ titulo: 'Cálcio via nitrato de cálcio na folha',
      linhas: ['Nitrato de cálcio a 0,5%: 100 g em 20 L de água'],
      modo: 'Pulverização foliar, sem misturar com produtos à base de sulfato ou fosfato',
      notas: [REF_FOLIAR] }));
  }
  if (mg || (caB && solo?.mgBaixo)) {
    out.push(opcao({ titulo: 'Magnésio via sulfato de magnésio',
      linhas: ['Sulfato de magnésio a 0,5%: 100 g em 20 L de água'],
      modo: 'Pulverização foliar',
      notas: [REF_FOLIAR, solo?.mgBaixo ? 'Seu magnésio está baixo na análise: a correção de verdade é o calcário dolomítico no solo.' : null] }));
  }
  if (solo?.znBaixo) {
    out.push(opcao({ titulo: 'Zinco (seu solo está baixo em zinco)',
      linhas: ['Sulfato de zinco a 0,3%: 60 g em 20 L de água'],
      modo: 'Pulverização foliar',
      notas: [REF_FOLIAR] }));
  }
  if (!out.length) {
    out.push(opcao({ titulo: 'Outro foliar com a mesma composição', linhas: ['Compare a garantia (nutrientes e %) no rótulo e use a dose dele'],
      modo: 'Pulverização foliar nas horas frescas', notas: [] }));
  }
  return out;
}

function alternativasDefensivo() {
  return [
    opcao({ titulo: 'Outro produto registrado para a cultura',
      linhas: ['Consulte o Agrofit (MAPA) e escolha um ingrediente ativo de OUTRO grupo químico'],
      modo: 'Dose, intervalo e carência do rótulo e do receituário agronômico',
      notas: ['Alternar o modo de ação evita que a praga ou a doença fique resistente.'] }),
    opcao({ titulo: 'Manejo integrado (MIP)',
      linhas: ['Controle biológico registrado, armadilhas e catação/eliminação de partes atacadas'],
      modo: 'Monitorar toda semana e só aplicar quando atingir o nível de controle',
      notas: [] }),
  ];
}

/**
 * Alternativas para uma etapa do guia (já com tipo/categoria).
 * ctx = { plantas, areaHa, analise, intervalo? }
 * Retorna [] quando não há alternativa segura para oferecer.
 */
export function alternativasDaEtapa(e, { plantas = 0, areaHa = 0, analise = null, intervalo = null } = {}) {
  if (!e) return [];
  const solo = contextoSolo(analise);
  const tipo = e.tipo;
  const txt = `${e.etapa} ${e.produto || ''}`;
  if (tipo === 'aplicacao' || /fungicid|inseticid|acaricid|defensiv|calda bordal/i.test(txt)) return alternativasDefensivo();
  const ehFoliar = tipo === 'foliar' || e.categoria === 'adubacao_foliar'
    || (tipo !== 'adubo' && /foliar|pulveriz/i.test(`${e.etapa} ${e.forma || ''}`));
  if (ehFoliar) return alternativasFoliar(e, solo);
  if (tipo !== 'adubo' && !/aduba|cobertura|fertirriga/i.test(txt)) return [];

  const fontes = fontesNoTexto(e.produto || e.etapa);
  const dose = parseDoseMassa(e.dose);
  if (!fontes.length || !dose) return [];
  const fundacao = /cova|funda[cç][aã]o|base|plantio/i.test(e.etapa) && !/cobertura/i.test(e.etapa);
  const ctx = { plantas, areaHa };
  const out = [];
  // Doses "30 g + 20 g" casam com as fontes na ordem; dose única com 1 fonte.
  if (dose.valores.length === fontes.length) {
    fontes.forEach((f, i) => {
      const alts = alternativasDaFonte(f, dose.valores[i], dose.base, ctx, { solo, intervalo, fundacao });
      if (fontes.length > 1) {
        const curto = f.nome.split(' (')[0].toLowerCase();
        alts.forEach(a => { a.titulo = `No lugar do ${curto}: ${a.titulo.charAt(0).toLowerCase()}${a.titulo.slice(1)}`; });
      }
      out.push(...alts);
    });
  } else if (fontes.length === 1) {
    out.push(...alternativasDaFonte(fontes[0], dose.valores[0], dose.base, ctx, { solo, intervalo, fundacao }));
  }
  if (dose.faixa) out.forEach(o => o.notas.push('A dose do guia é uma faixa: a conta usou o valor do meio.'));
  // A opção indicada pelo solo vem primeiro
  return out.sort((a, b) => Number(b.recomendada) - Number(a.recomendada));
}
