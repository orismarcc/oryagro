import { describe, it, expect } from 'vitest';
import {
  gradeDoMes, estadoDoLancamento, agruparPorDia, contarEstados, estadosDoDia,
  diasDoMesComEventos, rotuloDia, deIso, somarMeses, chaveMes,
  rotuloDiaLongo, semanaDe, somarDias, separarAgenda, prazoAgenda,
} from './calendario';

describe('gradeDoMes', () => {
  it('dezembro/2026 começa na terça e usa 5 semanas', () => {
    const g = gradeDoMes(deIso('2026-12-15'));
    expect(g).toHaveLength(35);
    expect(g[0]).toEqual({ iso: '2026-11-29', dia: 29, doMes: false });
    expect(g[2]).toEqual({ iso: '2026-12-01', dia: 1, doMes: true });
    expect(g.filter(c => c.doMes)).toHaveLength(31);
  });
  it('fevereiro/2026 cabe em 4 semanas', () => {
    expect(gradeDoMes(deIso('2026-02-10'))).toHaveLength(28);
  });
  it('agosto/2026 precisa de 6 semanas', () => {
    expect(gradeDoMes(deIso('2026-08-10'))).toHaveLength(42);
  });
});

describe('estados', () => {
  const hoje = '2026-12-03';
  it('feito / agendado / atrasado', () => {
    expect(estadoDoLancamento({ agendado: false, data: '2026-11-01' }, hoje)).toBe('feito');
    expect(estadoDoLancamento({ agendado: true, data: '2026-12-10' }, hoje)).toBe('agendado');
    expect(estadoDoLancamento({ agendado: true, data: '2026-12-03' }, hoje)).toBe('agendado');
    expect(estadoDoLancamento({ agendado: true, data: '2026-12-02' }, hoje)).toBe('atrasado');
  });

  const evs = [
    { id: 1, data: '2026-12-03', estado: 'feito' },
    { id: 2, data: '2026-12-03', estado: 'atrasado' },
    { id: 3, data: '2026-12-05', estado: 'agendado' },
    { id: 4, data: '2027-01-02', estado: 'agendado' },
    { id: 5, data: null, estado: 'feito' },
  ];

  it('agrupa por dia com atrasado primeiro', () => {
    const g = agruparPorDia(evs);
    expect(Object.keys(g).sort()).toEqual(['2026-12-03', '2026-12-05', '2027-01-02']);
    expect(g['2026-12-03'].map(e => e.id)).toEqual([2, 1]);
  });

  it('conta e lista estados do dia', () => {
    expect(contarEstados(evs.slice(0, 3))).toEqual({ feito: 1, agendado: 1, atrasado: 1, financeiro: 0, pagar: 0, total: 3 });
    expect(estadosDoDia(agruparPorDia(evs)['2026-12-03'])).toEqual(['atrasado', 'feito']);
  });

  it('dias do mês com eventos, em ordem', () => {
    const dias = diasDoMesComEventos(agruparPorDia(evs), deIso('2026-12-20'));
    expect(dias.map(d => d.iso)).toEqual(['2026-12-03', '2026-12-05']);
  });
});

describe('datas', () => {
  it('rótulo e navegação de mês', () => {
    expect(rotuloDia('2026-12-03')).toBe('Qui, 3 dez');
    expect(chaveMes(somarMeses(deIso('2026-12-31'), 1))).toBe('2027-01');
    expect(chaveMes(somarMeses(deIso('2026-01-31'), -1))).toBe('2025-12');
  });
});

describe('Agenda em blocos', () => {
  const hoje = '2026-12-24';
  it('semana de domingo a sábado, atravessando o ano', () => {
    expect(semanaDe(hoje)).toEqual(['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26']);
    expect(semanaDe('2027-01-01')[0]).toBe('2026-12-27');
    expect(semanaDe('2026-12-20')[0]).toBe('2026-12-20');
    expect(somarDias('2026-12-31', 1)).toBe('2027-01-01');
    expect(rotuloDiaLongo('2026-12-19')).toBe('Sábado, 19 de dezembro');
  });
  it('separa atrasado, hoje, 30 dias, depois e feitos do mês', () => {
    const e = (id, data, estado) => ({ id, data, estado });
    const b = separarAgenda([
      e('a', '2026-12-10', 'atrasado'), e('p', '2026-12-01', 'pagar'), e('h', hoje, 'agendado'),
      e('lim', '2027-01-23', 'agendado'), e('par', '2027-01-16', 'pagar'), e('dep', '2027-01-24', 'agendado'),
      e('f1', '2026-12-03', 'feito'), e('f2', '2026-12-19', 'feito'), e('nov', '2026-11-17', 'feito'), e('x', null, 'agendado'),
    ], hoje);
    const ids = Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.map(i => i.id)]));
    expect(ids).toEqual({ atrasados: ['p', 'a'], hoje: ['h'], proximos: ['par', 'lim'], depois: ['dep'], feitos: ['f2', 'f1'] });
  });
});

describe('prazo na Agenda', () => {
  it('fala como gente', () => {
    const p = (d) => prazoAgenda(d, '2026-12-24');
    expect(p('2026-12-24')).toBe('Hoje');
    expect(p('2026-12-25')).toBe('Amanhã, 25/12');
    expect(p('2026-12-10')).toBe('Era 10/12, há 14 dias');
    expect(p('2026-12-23')).toBe('Era 23/12, há 1 dia');
    expect(p('2027-01-16')).toBe('16/01');
    expect(p('2027-11-16')).toBe('16/11/2027');
  });
});
