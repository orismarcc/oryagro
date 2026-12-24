import { describe, it, expect } from 'vitest';
import { CULTURAS } from '../data/culturas';
import { etapasDoLote } from './etapasLote';
import { gerarRecomendacao } from './recomendacao';
import { resolveLifecycle } from './lifecycle';
import { diaColheitaGuia } from './projecaoMix';
import { mudarEtapa, soTrocas, voltarEtapa, partesDoTexto, trocarDoseNoTexto, podePular, podeMudarData, diasColheitaDoLote } from './guiaLote';

const abacaxi = { id: 'a', nome: 'Abacaxi', cultura_id: 'abacaxi', data_plantio: '2026-12-16', metodo_propagacao: 'direto', total_plantas: 3500, area_ha: 0.1 };
const marac = { id: 'm', nome: 'Maracujá', cultura_id: 'maracuja', data_plantio: '2026-08-10', metodo_propagacao: 'semente', total_plantas: 440, area_ha: 0.44 };
const transplante = { id: 't', etapa: 'Transplante ao campo', produto: 'Mudas', categoria: 'plantio', status: 'feito', data_execucao: '2026-11-17' };
const recDe = (lote, atividades = [], hoje = '2026-12-24') => gerarRecomendacao({ lote, cultura: CULTURAS[lote.cultura_id], atividades, hoje });
const itens = (lote, ...r) => recDe(lote, ...r).itens.map(i => ({ ...i, data: i.prevista }));
const com = (lote, guia_ajustes) => ({ ...lote, guia_ajustes });

const CROP = 'Foliar — Crop Set (bioestimulante)';
const trocaCrop = { _trocas: { [CROP]: { etapa: 'Foliar — Super Amino (bioestimulante)', produto: 'Super Amino', dose: '100 mL / 20 L de água' } } };

describe('troca de produto no guia do lote', () => {
  it('todas as aplicações trocam de nome, produto e dose, e as datas e chaves não mudam', () => {
    const antes = itens(marac, [transplante]);
    const depois = itens(com(marac, trocaCrop), [transplante]);
    expect(depois.filter(i => /crop set/i.test(`${i.etapa} ${i.produto}`))).toEqual([]);
    expect(depois.filter(i => i.produto === 'Super Amino').length).toBe(antes.filter(i => /crop set/i.test(i.etapa)).length);
    const porChave = Object.fromEntries(antes.map(i => [i.chave, i.prevista]));
    depois.forEach(i => expect(porChave[i.chave]).toBe(i.prevista));
  });
  it('reconhece a nº 1 já feita e a nº 2 da Agenda com o nome novo', () => {
    const r = (n, x) => ({ id: `sa${n}`, etapa: `Foliar — Super Amino (bioestimulante) nº ${n}`, produto: 'Super Amino', categoria: 'adubacao_foliar', ...x });
    const l = itens(com(marac, trocaCrop), [transplante, r(1, { status: 'feito', data_execucao: '2026-12-05' }), r(2, { status: 'agendado', data_prevista: '2026-12-10' })]);
    const de = (n) => l.find(i => i.etapa === `Foliar — Super Amino (bioestimulante) (nº ${n})`);
    expect(de(1).estado).toBe('feita');
    expect(de(2).registro?.id ?? de(2).registroId).toBe('sa2');
  });
  it('dose mudada por cima da troca vale, e desfazer tudo mantém o produto', () => {
    const e = itens(com(marac, trocaCrop), [transplante]).find(i => i.produto === 'Super Amino');
    const aj = mudarEtapa({ ajustes: trocaCrop, etapa: e, novo: { dose: '50 mL / 20 L de água' }, dataPlantio: marac.data_plantio });
    expect(itens(com(marac, aj), [transplante]).find(i => i.chave === e.chave)).toMatchObject({ produto: 'Super Amino', dose: '50 mL / 20 L de água' });
    expect(soTrocas(aj)).toEqual(trocaCrop);
    expect(soTrocas({})).toEqual({});
  });
});

describe('guia por lote', () => {
  it('toda etapa de toda cultura tem chave única e sem mudança fica igual', () => {
    Object.values(CULTURAS).forEach(c => (c.metodosPropagacao?.length ? c.metodosPropagacao : [{}]).forEach(m => {
      const l = etapasDoLote(c, { data_plantio: '2026-01-01', metodo_propagacao: m.key }).lista;
      expect(new Set(l.map(e => e.chave)).size).toBe(l.length);
      expect(l.some(e => e.alterada)).toBe(false);
    }));
  });

  it('mudar a dose vale na recomendação e refaz o total; voltar limpa', () => {
    const e = itens(marac, [transplante]).find(i => /g\/planta$/.test(i.dose) && i.categoria === 'adubacao_solo');
    const aj = mudarEtapa({ ajustes: null, etapa: e, novo: { dose: '7 g/planta' }, dataPlantio: marac.data_plantio });
    const d = itens(com(marac, aj), [transplante]).find(i => i.chave === e.chave);
    expect(d.dose).toBe('7 g/planta');
    expect(d.total).toBe('3,1 kg');
    expect(d.doseGuia).toBe(e.dose);
    expect(mudarEtapa({ ajustes: aj, etapa: d, novo: { dose: e.dose } })).toEqual({});
    expect(voltarEtapa(aj, e.chave)).toEqual({});
  });

  it('mudar o dia cai na data escolhida mesmo com o transplante atrasado', () => {
    const e = itens(marac, [transplante]).find(i => i.fase === 'campo' && i.prevista > '2027-01-15');
    const aj = mudarEtapa({ ajustes: {}, etapa: e, novo: { data: '2027-03-01' }, dataPlantio: marac.data_plantio });
    expect(itens(com(marac, aj), [transplante]).find(i => i.chave === e.chave).prevista).toBe('2027-03-01');
    // o transplante anda mais 10 dias: a etapa mudada acompanha a planta
    const tarde = { ...transplante, data_execucao: '2026-11-27' };
    expect(itens(com(marac, aj), [tarde]).find(i => i.chave === e.chave).prevista).toBe('2027-03-11');
  });

  it('a data escolhida parte da que está na Agenda, não da prevista', () => {
    const e = { ...itens(marac, [transplante]).find(i => i.prevista > '2027-01-15'), data: '2027-02-10' };
    const prox = itens(marac, [transplante]).find(i => i.prevista > '2027-04-01');
    const aj = mudarEtapa({ ajustes: {}, etapa: e, novo: { data: '2027-02-20' }, seguintes: [prox], dataPlantio: marac.data_plantio });
    const novas = itens(com(marac, aj), [transplante]);
    expect(novas.find(i => i.chave === e.chave).prevista).toBe('2027-02-20');
    expect(aj[prox.chave].dias).toBe(10);
  });

  it('colheita do abacaxi em 18 meses muda a previsão do lote e só dele', () => {
    const c = itens(abacaxi).find(i => i.tipo === 'colheita');
    const aj = mudarEtapa({ ajustes: {}, etapa: c, novo: { data: '2028-06-16' }, dataPlantio: abacaxi.data_plantio });
    const l = com(abacaxi, aj);
    expect(diaColheitaGuia(CULTURAS.abacaxi, l)).toBe(548);
    expect(resolveLifecycle(l, CULTURAS.abacaxi).diasPrimeiraProducao).toBe(548);
    expect(diaColheitaGuia(CULTURAS.abacaxi, abacaxi)).toBe(450);
    expect(diasColheitaDoLote(abacaxi)).toBe(null);
    const volta = mudarEtapa({ ajustes: aj, etapa: { ...c, prevista: '2028-06-16', data: '2028-06-16' }, novo: { data: c.prevista }, dataPlantio: abacaxi.data_plantio });
    expect(volta).toEqual({});
  });

  it('fases esticam junto com a colheita e seguem em ordem', () => {
    const base = resolveLifecycle(marac, CULTURAS.maracuja);
    const lc = resolveLifecycle(com(marac, { x: { colheita: base.diasPrimeiraProducao + 60 } }), CULTURAS.maracuja);
    expect(lc.diasPrimeiraProducao).toBe(base.diasPrimeiraProducao + 60);
    expect(lc.diasProducaoPlena).toBeGreaterThan(base.diasProducaoPlena);
    expect([...lc.faseLimites].sort((a, b) => a - b)).toEqual(lc.faseLimites);
    expect(lc.faseLimites.filter(d => d <= lc.diasViveiro)).toEqual(base.faseLimites.filter(d => d <= base.diasViveiro));
  });

  it('etapa pulada sai da recomendação e continua no guia para voltar', () => {
    const e = itens(abacaxi).find(i => podePular(i) && i.estado !== 'feita');
    const l = com(abacaxi, mudarEtapa({ ajustes: {}, etapa: e, novo: { pular: true } }));
    expect(itens(l).some(i => i.chave === e.chave)).toBe(false);
    expect(etapasDoLote(CULTURAS.abacaxi, l).lista.find(i => i.chave === e.chave).pulada).toBe(true);
    expect(mudarEtapa({ ajustes: l.guia_ajustes, etapa: e, novo: { pular: false } })).toEqual({});
  });

  it('plantio e colheita não se pulam; o dia do plantio é o do lote', () => {
    expect(podePular({ tipo: 'colheita' })).toBe(false);
    expect(podeMudarData({ tipo: 'plantio', dia: 0 })).toBe(false);
    expect(podeMudarData({ tipo: 'adubo', dia: 0 })).toBe(true);
  });

  it('separa o número da dose quando há um só', () => {
    expect(partesDoTexto('30 g/planta')).toEqual({ antes: '', numero: '30', depois: ' g/planta' });
    expect(partesDoTexto('2,5 kg/ha').numero).toBe('2,5');
    expect(partesDoTexto('150 a 300 g/cova')).toBe(null);
    expect(partesDoTexto('—')).toBe(null);
  });

  it('atualiza a dose escrita no agendamento', () => {
    expect(trocarDoseNoTexto('Dose: 30 g/planta · Total no lote: 13,2 kg · em volta', { de: '30 g/planta', para: '20 g/planta', totalDe: '13,2 kg', totalPara: '8,8 kg' }))
      .toBe('Dose: 20 g/planta · Total no lote: 8,8 kg · em volta');
  });
});
