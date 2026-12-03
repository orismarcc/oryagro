import { describe, it, expect } from 'vitest';
import { ehPerene, inicioSafra, daSafraAtual, proximaSafra } from './safra';

describe('ehPerene', () => {
  it('usa o tipo_cultura do lote', () => {
    expect(ehPerene({ tipo_cultura: 'perene', cultura_id: 'alface' })).toBe(true);
  });
  it('cai para a cultura quando o banco diz anual (maracujá antigo)', () => {
    expect(ehPerene({ tipo_cultura: 'anual', cultura_id: 'maracuja' })).toBe(true);
    expect(ehPerene({ cultura_id: 'acerola' })).toBe(true);
  });
  it('anual continua anual', () => {
    expect(ehPerene({ tipo_cultura: 'anual', cultura_id: 'alface' })).toBe(false);
    expect(ehPerene(null)).toBe(false);
  });
});

describe('inicioSafra', () => {
  it('prefere safra_inicio e cai para data_plantio', () => {
    expect(inicioSafra({ safra_inicio: '2027-01-10', data_plantio: '2026-04-18' })).toBe('2027-01-10');
    expect(inicioSafra({ data_plantio: '2026-04-18' })).toBe('2026-04-18');
  });
});

describe('daSafraAtual', () => {
  const regs = [{ data: '2026-05-01' }, { data: '2027-02-01' }, { data: null }];
  it('anual: todos os registros', () => {
    expect(daSafraAtual(regs, { cultura_id: 'alface', tipo_cultura: 'anual' })).toHaveLength(3);
  });
  it('perene: só a partir do início da safra (sem data entra)', () => {
    const lote = { cultura_id: 'acerola', tipo_cultura: 'perene', safra_inicio: '2027-01-01' };
    expect(daSafraAtual(regs, lote)).toEqual([{ data: '2027-02-01' }, { data: null }]);
  });
  it('aceita outro campo de data e timestamps', () => {
    const lote = { cultura_id: 'acerola', safra_inicio: '2027-01-01' };
    const mo = [{ data_inicio: '2026-12-31T10:00:00Z' }, { data_inicio: '2027-01-01T08:00:00Z' }];
    expect(daSafraAtual(mo, lote, 'data_inicio')).toHaveLength(1);
  });
});

describe('proximaSafra', () => {
  it('soma 1 e começa hoje', () => {
    expect(proximaSafra({ safra_numero: 1 }, '2027-03-01')).toEqual({ safra_numero: 2, safra_inicio: '2027-03-01' });
    expect(proximaSafra({}, '2027-03-01')).toEqual({ safra_numero: 2, safra_inicio: '2027-03-01' });
  });
});
