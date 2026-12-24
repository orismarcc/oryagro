/**
 * produtosIndicados.js — o PRODUTO específico indicado para cada etapa, com o
 * motivo do custo-benefício.
 *
 * Critério (sem preço inventado — preço muda por região e safra):
 *  - Nutriente na folha: sal simples solúvel (ácido bórico, nitrato de cálcio,
 *    sulfato de magnésio, sulfato de zinco) entrega o mesmo nutriente por uma
 *    fração do preço de um foliar formulado. Concentrações de referência
 *    técnica (Malavolta; Embrapa) — as mesmas de alternativas.js.
 *  - Adubo de solo: comprar pela GARANTIA (% do nutriente) e comparar o preço
 *    por kg de nutriente; marca não muda o nutriente.
 *  - Bioestimulante/aminoácido: produto citado como exemplo, dose do rótulo;
 *    a comparação certa é o custo por hectare (preço do litro × dose do rótulo).
 *  - Defensivo: NUNCA indicamos marca — exige receituário agronômico e produto
 *    registrado para a cultura (Agrofit).
 */
import { fontesNoTexto } from './alternativas';

const REF = 'Concentração de referência técnica (Malavolta; Embrapa): teste em poucas plantas antes e pulverize nas horas frescas.';
const PRECO_POR_NUTRIENTE = 'Compare pelo preço por kg de nutriente: preço do saco ÷ (peso do saco × % do nutriente).';

const p = (nome, { preparo = [], porque, notas = [] } = {}) => ({ nome, preparo, porque, notas: notas.filter(Boolean) });

function ctxSolo(analise) {
  if (!analise) return {};
  const n = (v) => { const x = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(x) ? x : null; };
  const ph = n(analise.ph), mg = n(analise.mg), zn = n(analise.zn);
  return { acido: ph != null && ph < 5.5, mgBaixo: mg != null && mg <= 0.5, znBaixo: zn != null && zn <= 0.6 };
}

const CALCIO_BORO = [
  'Nitrato de cálcio a 0,5%: 100 g em 20 L de água (ex.: YaraLiva Calcinit ou outra marca com 15,5% N + 19% Ca)',
  'Ácido bórico a 0,1%: 20 g em 20 L (dissolva antes em água morna)',
];
const BORO_ZINCO = [
  'Ácido bórico a 0,1%: 20 g em 20 L de água (dissolva antes em água morna)',
  'Sulfato de zinco a 0,3%: 60 g em 20 L de água',
];

function foliar(e, solo) {
  const txt = `${e.etapa} ${e.produto || ''}`.toLowerCase();
  if (/enraiz|root/.test(txt)) return null; // produto do guia já é específico
  // Produtos do dono (tabela do fabricante, Araguaia: 1 a 2 L/ha para os dois)
  if (/super ?cab/.test(txt)) {
    return p('Super CaB (cálcio 10% + boro 1%)', {
      preparo: ['1 a 2 L por hectare, por aplicação (tabela do fabricante)'],
      porque: 'O cálcio e o boro ajudam a flor a pegar e o fruto a se formar.',
      notas: ['O fabricante indica na pré-florada e no começo dos frutos.', 'Não aplique boro em plena florada (atrapalha o pólen).'],
    });
  }
  if (/super ?amino/.test(txt)) {
    return p('Super Amino', {
      preparo: ['1 a 2 L por hectare, por aplicação (tabela do fabricante)'],
      porque: 'Aminoácidos com nutrientes: ajudam a planta a se recuperar de calor, seca e outros estresses.',
    });
  }
  if (/fte/.test(txt)) {
    return p('Ácido bórico + sulfato de zinco (no lugar do FTE na folha)', {
      preparo: [...BORO_ZINCO, ...(/amino/.test(txt) ? ['+ aminoácido na dose do rótulo (ex.: linha Ajifol, da Ajinomoto)'] : [])],
      porque: 'O FTE BR-12 é feito para o SOLO (vidro moído, pouco solúvel): na folha quase não é absorvido. Sais solúveis entregam o boro e o zinco — os micronutrientes que mais faltam no Cerrado — e custam pouco.',
      notas: [REF],
    });
  }
  if (/bioestimul|crop set/.test(txt) && !/amino/.test(txt)) {
    return p('Crop Set (o do guia) — ou aminoácidos (ex.: linha Ajifol, da Ajinomoto)', {
      preparo: ['Dose do rótulo do produto escolhido'],
      porque: 'Para bioestimulante não há "sal barato" equivalente: escolha pelo custo por hectare (preço do litro × dose do rótulo por hectare) e mantenha o mesmo produto na série inteira.',
      notas: ['Pode ir no mesmo tanque do foliar de nutrientes se o rótulo permitir — faça o teste da calda num copo antes.'],
    });
  }
  if (/amino/.test(txt)) {
    return p('Aminoácidos (ex.: linha Ajifol, da Ajinomoto)', {
      preparo: ['Dose do rótulo'],
      porque: 'Escolha pelo custo por hectare (preço do litro × dose do rótulo por hectare), não pelo preço do frasco.',
    });
  }
  if (/liqui plex|complexad|micronutri/.test(txt)) {
    return p('Ácido bórico + sulfato de zinco', {
      preparo: [...BORO_ZINCO],
      porque: 'Boro e zinco são os micronutrientes que mais faltam em fruteiras no Cerrado; em sal simples custam uma fração de um foliar complexado. O complexado continua valendo se você já tem.',
      notas: [REF, 'Não aplique boro em plena florada (atrapalha o pólen).'],
    });
  }
  if (/c[aá]lcio|boro/.test(txt)) {
    const mg = /magn[eé]sio/.test(txt) || solo.mgBaixo;
    return p(`Nitrato de cálcio + ácido bórico${mg ? ' (magnésio à parte)' : ''}`, {
      preparo: [...CALCIO_BORO, ...(mg ? ['Magnésio: sulfato de magnésio a 0,5% (100 g em 20 L) em OUTRA pulverização, 3 dias depois'] : [])],
      porque: 'Nitrato de cálcio e ácido bórico são sais baratos, e o nitrato de cálcio provavelmente já está no seu estoque para o solo.',
      notas: [REF, mg ? 'Sulfato de magnésio não vai no mesmo tanque do nitrato de cálcio (forma gesso e entope o bico).' : null],
    });
  }
  if (/ureia|uréia/.test(txt)) {
    return p('Ureia comum 46% (de preferência "baixo biureto")', {
      preparo: ['Dose do guia'],
      porque: 'É a fonte de nitrogênio mais barata; na folha, a de baixo biureto queima menos.',
    });
  }
  if (solo.znBaixo) {
    return p('Sulfato de zinco', { preparo: ['Sulfato de zinco a 0,3%: 60 g em 20 L de água'], porque: 'Seu solo está baixo em zinco.', notas: [REF] });
  }
  return null;
}

const SOLO = {
  ureia: (s) => p('Ureia 46% (qualquer marca)', {
    porque: s.acido
      ? 'É o N mais barato por kg, mas seu solo é ácido: o sulfato de amônio perde menos e traz enxofre — compare os dois pelo preço por kg de N.'
      : 'É a fonte de nitrogênio mais barata por kg de N. Irrigue logo depois para não perder N para o ar.',
    notas: [PRECO_POR_NUTRIENTE] }),
  sulfato_amonio: () => p('Sulfato de amônio 21% N (qualquer marca)', {
    porque: 'Mais caro por kg de N que a ureia, mas traz 24% de enxofre e perde menos N na superfície — por isso o guia usa.',
    notas: [PRECO_POR_NUTRIENTE] }),
  nitrato_calcio: () => p('Nitrato de cálcio (ex.: YaraLiva Calcinit ou outra marca com 15,5% N + 19% Ca)', {
    porque: 'A garantia é a mesma entre marcas: compre o mais barato com 15,5% N e 19% Ca.',
    notas: ['Sempre sozinho ou só com nitratos/potássio no tanque — nunca com fosfato ou sulfato.'] }),
  map: () => p('MAP 11-52', {
    porque: 'É a fonte solúvel de fósforo mais barata para cobertura. Na fertirrigação por gotejo, prefira o MAP purificado (12-61): o MAP comum deixa resíduo que entope.',
    notas: [PRECO_POR_NUTRIENTE] }),
  kcl: () => p('Cloreto de potássio 60% K₂O (qualquer marca)', {
    porque: 'É o potássio mais barato por kg de K₂O. Muito salino: parcele em solo arenoso e não encoste no caule.',
    notas: [PRECO_POR_NUTRIENTE] }),
  sop: () => p('Sulfato de potássio 50% K₂O', {
    porque: 'Custa mais por kg de K₂O que o cloreto, mas é menos salino e traz enxofre — vale na fase de fruto.',
    notas: [PRECO_POR_NUTRIENTE] }),
  ssp: () => p('Superfosfato simples 18% P₂O₅', {
    porque: 'Fósforo barato que ainda traz cálcio e enxofre; só funciona enterrado (cova/sulco).',
    notas: [PRECO_POR_NUTRIENTE] }),
  formula: (f) => p(`${f.nome} — ou a mistura de adubos simples`, {
    porque: `Formulado é prático, mas ureia + cloreto de potássio${f.P ? ' + superfosfato' : ''} com os mesmos N, P₂O₅ e K₂O costuma sair mais barato (veja "Outras opções").`,
    notas: [PRECO_POR_NUTRIENTE] }),
};

/**
 * Produto indicado para a etapa (ou null quando o guia já é específico ou não
 * cabe indicar, como nos defensivos).
 */
export function produtoIndicado(e, { analise = null } = {}) {
  if (!e) return null;
  const txt = `${e.etapa} ${e.produto || ''}`;
  const solo = ctxSolo(analise);
  if (e.tipo === 'aplicacao' || /fungicid|inseticid|acaricid|defensiv|calda bordal|bacillus|nim\b/i.test(txt)) {
    return p('Produto registrado para a cultura (com receituário)', {
      porque: 'Defensivo não se indica por marca: precisa de receituário agronômico e de registro para a cultura no Agrofit (MAPA). Entre os registrados, compare o custo por hectare e alterne o modo de ação.',
    });
  }
  const ehFoliar = e.tipo === 'foliar' || e.categoria === 'adubacao_foliar';
  if (ehFoliar) return foliar(e, solo);
  if (e.tipo !== 'adubo') return null;
  if (/calc[aá]rio/i.test(txt)) {
    return p('Calcário dolomítico da região (o de maior PRNT pelo menor preço)', {
      porque: 'Compare preço ÷ PRNT (frete pesa muito: o da região geralmente vence). Dolomítico traz também magnésio.',
    });
  }
  const fontes = fontesNoTexto(e.produto || e.etapa);
  if (!fontes.length) return null;
  const f = fontes[0];
  const fn = SOLO[f.id] || (f.formula ? SOLO.formula : null);
  if (!fn) return null;
  const ind = fn(f.formula ? f : solo);
  if (fontes.length > 1) {
    const resto = fontes.slice(1).map(x => (SOLO[x.id] ? SOLO[x.id](solo).nome : x.nome));
    ind.nome = [ind.nome, ...resto].join(' + ');
  }
  return ind;
}
