import { describe, it, expect } from 'vitest';
import { CULTURAS } from '../data/culturas';
import { gerarRecomendacao, tokens, semelhanca, serieDaEtapa, diffDias, dataDoItem, grupoDaCategoria } from './recomendacao';

let seq = 0;
const R = (etapa, produto, categoria, status, data) => ({
  id: `r${seq++}`, etapa, produto, categoria, status,
  data_execucao: status === 'feito' ? data : null, data_prevista: status === 'agendado' ? data : null,
});

// Maracujá real do Sítio Portuga: semeado 10/08, transplante previsto 19/10, real 17/11.
const marac = {
  id: 'm', nome: 'Maracujá', cultura_id: 'maracuja', data_plantio: '2026-08-10', metodo_propagacao: 'semente',
  total_plantas: 440, area_ha: 0.44, tipo_cultura: 'perene',
  analise_solo: { k: 76.5, p: 6, al: 0.5, ca: 1.1, mg: 0.4, mo: 16, ph: 4.4, zn: 1.5, hAl: 2.7, prnt: 80, argila: 20 },
};
const ativ = () => [
  R('Análise de solo', 'Análise de solo', 'monitoramento', 'feito', '2026-05-12'),
  R('Semeadura no viveiro', 'Sementes', 'plantio', 'feito', '2026-08-10'),
  R('Sulfato de amônia — rega no substrato', 'Sulfato de amônia 21-00-00', 'adubacao_solo', 'feito', '2026-09-09'),
  R('Sulfato de amônia — rega no substrato', 'Sulfato de amônia 21-00-00', 'adubacao_solo', 'feito', '2026-09-16'),
  R('Adubação das covas (fundação)', 'Calcário + Esterco + Yoorin + NPK 10-10-10', 'adubacao_solo', 'feito', '2026-11-03'),
  R('Transplante ao campo', 'Mudas + fitilho', 'plantio', 'feito', '2026-11-17'),
  R('Foliar — Crop Set (bioestimulante) nº 1', 'Crop Set (ou bioestimulante equivalente)', 'adubacao_foliar', 'agendado', '2026-10-27'),
  R('Foliar — Fruit Liqui Plex nº 1', 'Fruit Liqui Plex (ou foliar complexado equivalente)', 'adubacao_foliar', 'agendado', '2026-11-03'),
  R('Foliar — Crop Set (bioestimulante) nº 2', 'Crop Set (ou bioestimulante equivalente)', 'adubacao_foliar', 'agendado', '2026-11-11'),
  R('1ª cobertura — Sulfato de amônia + Nitrato de cálcio', 'Sulfato de amônia 21-00-00', 'adubacao_solo', 'agendado', '2026-11-13'),
];

describe('texto', () => {
  it('ignora acento, nº e palavras genéricas', () => {
    const a = tokens('Foliar — Crop Set (bioestimulante) (nº 3)');
    expect([...a].sort()).toEqual(['bioestimulante', 'crop', 'set']);
    expect(semelhanca(a, tokens('Foliar — Crop Set nº 1'))).toBe(1);
  });
  it('reconhece série', () => {
    expect(serieDaEtapa({ etapa: 'Foliar — Fruit Liqui Plex (nº 2)' })).toEqual({ chave: 'Foliar — Fruit Liqui Plex', n: 2 });
    expect(serieDaEtapa({ etapa: 'Transplante ao campo' })).toBeNull();
  });
  it('diferença de dias sem fuso', () => {
    expect(diffDias('2026-11-17', '2026-10-19')).toBe(29);
  });
});

describe('maracujá — transplante 29 dias atrasado', () => {
  const r = gerarRecomendacao({ lote: marac, cultura: CULTURAS.maracuja, atividades: ativ(), hoje: '2026-12-01' });
  const por = (lista, txt) => lista.find(i => i.etapa.includes(txt));

  it('detecta o atraso pelo transplante real', () => {
    expect(r.marco).toMatchObject({ previsto: '2026-10-19', real: '2026-11-17', atraso: 29, feito: true });
    expect(r.diaDoCampo).toBe(14);
  });

  it('recupera o Crop Set nº 1 sem colar no Fruit Liqui Plex (mín. 3 dias entre pulverizações)', () => {
    const cs1 = por(r.recuperar, 'Crop Set (bioestimulante) (nº 1)');
    const flp1 = por(r.recuperar, 'Fruit Liqui Plex (nº 1)');
    expect(cs1.estado).toBe('recuperar');
    expect(flp1.novaData).toBe('2026-12-04');
    expect(Math.abs(diffDias(cs1.novaData, flp1.novaData))).toBeGreaterThanOrEqual(3);
    expect(cs1.novaData >= '2026-12-01').toBe(true);
  });

  it('agendado com data velha vai para a data da idade real (não antes)', () => {
    const cs2 = por(r.recuperar, 'Crop Set (bioestimulante) (nº 2)');
    const cob = por(r.recuperar, '1ª Cobertura');
    expect(cs2).toMatchObject({ estado: 'remanejar', novaData: '2026-12-10' });
    expect(cob).toMatchObject({ estado: 'remanejar', novaData: '2026-12-12' });
    expect(cob.registroId).toBeTruthy();
  });

  it('as próximas fases não são puxadas nem empurradas', () => {
    const map1 = por(r.proximas, 'MAP 11-52');
    expect(map1.prevista).toBe('2026-12-17');
  });

  it('registros do viveiro não contam como coberturas do campo', () => {
    expect(r.feitas.some(i => i.etapa.startsWith('Cobertura nitrogenada'))).toBe(false);
  });

  it('traz análise de solo e alternativas', () => {
    expect(r.solo.calagemTHa).toBeGreaterThan(0);
    expect(por(r.recuperar, '1ª Cobertura').alternativas.length).toBeGreaterThan(1);
  });
});

describe('série com várias perdidas', () => {
  it('não acumula: recupera só a última e pula as anteriores', () => {
    const lote = { ...marac, analise_solo: null };
    const atv = ativ().filter(a => a.status === 'feito');
    const r = gerarRecomendacao({ lote, cultura: CULTURAS.maracuja, atividades: atv, hoje: '2027-01-20' });
    const cs = [...r.recuperar, ...r.puladas].filter(i => i.etapa.includes('Crop Set'));
    expect(cs.filter(i => i.estado === 'recuperar').length).toBeLessThanOrEqual(1);
    expect(cs.filter(i => i.estado === 'pulada').length).toBeGreaterThan(0);
    expect(r.avisos.some(a => /análise de solo/.test(a))).toBe(true);
  });
});

describe('transplante ainda não registrado', () => {
  it('projeta o campo a partir de hoje e avisa', () => {
    const atv = ativ().filter(a => !/Transplante/.test(a.etapa));
    const r = gerarRecomendacao({ lote: marac, cultura: CULTURAS.maracuja, atividades: atv, hoje: '2026-12-01' });
    expect(r.marco.feito).toBe(false);
    expect(r.avisos.some(a => /ainda não foi registrado/.test(a))).toBe(true);
  });
});

describe('ciclo completo', () => {
  const abx = {
    id: 'a', nome: 'Abacaxi', cultura_id: 'abacaxi', data_plantio: '2026-12-03', area_ha: 1.005,
    total_plantas: 41021, espacamento_linhas: 0.9, espacamento_plantas: 0.35, espacamento_fileira_dupla: 0.5,
  };
  it('abacaxi: lista o plano até a colheita, além dos 30 dias, com alternativas', () => {
    const r = gerarRecomendacao({ lote: abx, cultura: CULTURAS.abacaxi, atividades: [], hoje: '2026-12-03' });
    expect(r.ciclo.length).toBeGreaterThan(0);
    expect(r.ciclo.every(i => diffDias(i.prevista, '2026-12-03') > 30)).toBe(true);
    expect(r.ciclo.at(-1).tipo).toBe('colheita');
    const ordenado = r.ciclo.map(i => i.prevista);
    expect([...ordenado].sort()).toEqual(ordenado);
    const adubos = r.ciclo.filter(i => i.tipo === 'adubo');
    expect(adubos.length).toBeGreaterThan(0);
    expect(adubos.some(i => i.alternativas?.length > 0)).toBe(true);
  });

  it('agendado mais adiante que 30 dias entra no ciclo como já agendado', () => {
    const r0 = gerarRecomendacao({ lote: abx, cultura: CULTURAS.abacaxi, atividades: [], hoje: '2026-12-03' });
    const alvo = r0.ciclo.find(i => i.tipo === 'adubo');
    const atv = [R(alvo.etapa, alvo.produto, alvo.categoria, 'agendado', alvo.prevista)];
    const r = gerarRecomendacao({ lote: abx, cultura: CULTURAS.abacaxi, atividades: atv, hoje: '2026-12-03' });
    const it2 = r.ciclo.find(i => i.etapa === alvo.etapa);
    expect(it2.estado).toBe('agendada');
    expect(r.proximas.some(i => i.etapa === alvo.etapa)).toBe(false);
  });

  it('maracujá: o ciclo cobre as séries de produção do guia', () => {
    const r = gerarRecomendacao({ lote: marac, cultura: CULTURAS.maracuja, atividades: ativ(), hoje: '2026-12-01' });
    expect(r.ciclo.length).toBeGreaterThan(50);
    expect(r.ciclo.some(i => /produção/i.test(i.etapa))).toBe(true);
  });
});


describe('intervalo mínimo em toda a recomendação', () => {
  const lotes = [
    ['maracuja', { ...marac }, ativ(), '2026-12-01'],
    ['abacaxi', { id: 'a', nome: 'A', data_plantio: '2026-12-03', area_ha: 1, total_plantas: 41021 }, [], '2026-12-03'],
    ...['acerola', 'mamao_tainung', 'uva', 'melancia', 'banana_ana', 'cupuacu', 'alface'].map(k => [k,
      { id: k, nome: k, data_plantio: '2026-10-01', area_ha: 1, total_plantas: 1000, metodo_propagacao: CULTURAS[k].metodosPropagacao?.[0]?.key }, [], '2026-12-03']),
  ];
  it.each(lotes)('%s: nenhuma pulverização/adubação a menos de 3 dias de outra do mesmo tipo', (k, lote, atv, hoje) => {
    const r = gerarRecomendacao({ lote, cultura: CULTURAS[k], atividades: atv, hoje });
    const todos = [...r.recuperar, ...r.proximas, ...r.ciclo];
    for (const grupo of ['solo', 'pulverizacao']) {
      const datas = todos.filter(i => grupoDaCategoria(i.categoria) === grupo).map(dataDoItem).sort();
      for (let n = 1; n < datas.length; n += 1) {
        expect(diffDias(datas[n], datas[n - 1]), `${k} ${grupo} ${datas[n - 1]} → ${datas[n]}`).toBeGreaterThanOrEqual(3);
      }
    }
    // afastamento pequeno: a planta não muda de fase
    todos.filter(i => i.estado !== 'recuperar' && i.novaData && i.estado !== 'remanejar')
      .forEach(i => expect(diffDias(i.novaData, i.prevista)).toBeLessThanOrEqual(15));
  });

  it('maracujá 15/02/27: MAP, 20-00-20 e nitrato de cálcio separados, com o cálcio por último', () => {
    const r = gerarRecomendacao({ lote: marac, cultura: CULTURAS.maracuja, atividades: ativ(), hoje: '2026-12-01' });
    const fev = r.ciclo.filter(i => grupoDaCategoria(i.categoria) === 'solo' && i.prevista === '2027-02-15');
    expect(fev.length).toBeGreaterThanOrEqual(3);
    const ca = fev.find(i => /c[aá]lcio/i.test(i.etapa));
    const outros = fev.filter(i => i !== ca);
    outros.forEach(o => expect(dataDoItem(ca) > dataDoItem(o)).toBe(true));
    expect(fev.filter(i => i.novaData).every(i => /Afastada/.test(i.motivo))).toBe(true);
  });
});

describe('data marcada pelo produtor', () => {
  const feitoNo = ativ().filter(a => a.status === 'feito').concat(
    R('Foliar — Crop Set (bioestimulante) nº 1', 'Crop Set', 'adubacao_foliar', 'feito', '2026-12-05'),
    R('Foliar — Crop Set (bioestimulante) nº 2', 'Crop Set', 'adubacao_foliar', 'agendado', '2026-12-26'),
  );
  const r = gerarRecomendacao({ lote: marac, cultura: CULTURAS.maracuja, atividades: feitoNo, hoje: '2026-12-24' });
  const todos = Object.values(r).filter(Array.isArray).flat().filter(i => i?.etapa);
  const de = (t) => todos.find(i => i.etapa.includes(t));

  it('a sugestão se afasta dela, e não o contrário', () => {
    const cs2 = de('Crop Set (bioestimulante) (nº 2)');
    expect(cs2?.novaData ?? '2026-12-26').toBe('2026-12-26');
    const flp = todos.filter(i => /Liqui Plex/.test(i.etapa) && i.estado !== 'pulada');
    flp.forEach(i => expect(Math.abs(diffDias(i.novaData || i.prevista, '2026-12-26'))).toBeGreaterThanOrEqual(3));
  });
  it('a nº 3, que cairia um dia antes ou depois, é pulada; a nº 4 segue', () => {
    expect(r.proximas.some(i => i.etapa.includes('Crop Set (bioestimulante) (nº 3)'))).toBe(false);
    expect(r.proximas.some(i => i.etapa.includes('Crop Set (bioestimulante) (nº 4)'))).toBe(true);
  });
});
