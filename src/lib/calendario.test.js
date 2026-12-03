import { describe, it, expect } from 'vitest';
import {
  gradeDoMes, estadoDoLancamento, agruparPorDia, contarEstados, estadosDoDia,
  diasDoMesComEventos, rotuloDia, deIso, somarMeses, chaveMes,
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
    expect(contarEstados(evs.slice(0, 3))).toEqual({ feito: 1, agendado: 1, atrasado: 1, financeiro: 0, total: 3 });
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
