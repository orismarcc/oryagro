import { describe, it, expect } from 'vitest';
import { calcularPlantas, plantasPorHectare, larguraPorLinha, densidadePadrao, textoEspacamento } from './useSimulador';
import { CULTURAS } from '../data/culturas';

const abacaxi = CULTURAS.abacaxi;

describe('fileira dupla', () => {
  it('plantas/ha = 2 × 10.000 / ((rua + entre linhas) × entre plantas)', () => {
    expect(plantasPorHectare(0.9, 0.35, 0.4)).toBe(43956);   // 0,90 × 0,40 × 0,35
    expect(plantasPorHectare(1.2, 0.3, 0.4)).toBe(41666);    // 1,20 × 0,40 × 0,30
    expect(plantasPorHectare(0.9, 0.3, 0)).toBe(37037);      // simples
    expect(larguraPorLinha(0.9, 0.4)).toBeCloseTo(0.65);
  });

  it('abacaxi usa fileira dupla por padrão (~44.000 plantas/ha)', () => {
    const d = calcularPlantas(abacaxi, { areaHa: 1 });
    expect(d.fileiraDupla).toBe(true);
    expect(d.plantasPorHa).toBe(43956);
    expect(d.totalPlantas).toBe(43956);
    expect(d.numLinhas % 2).toBe(0);
    expect(d.numFileirasDuplas).toBe(d.numLinhas / 2);
    expect(densidadePadrao(abacaxi)).toBe(43956);
  });

  it('"0" no campo entre linhas da dupla vira fileira simples', () => {
    const d = calcularPlantas(abacaxi, { areaHa: 1, entreLinhasDupla: '0' });
    expect(d.fileiraDupla).toBe(false);
    expect(d.plantasPorHa).toBe(Math.floor(10000 / (0.9 * 0.35)));
  });

  it('valores informados mandam e a área multiplica', () => {
    const d = calcularPlantas(abacaxi, { areaHa: 0.5, espacamentoLinhas: 1.2, espacamentoPlantas: 0.3, entreLinhasDupla: 0.4 });
    expect(d.plantasPorHa).toBe(41666);
    expect(d.totalPlantas).toBe(20833);
  });

  it('culturas sem fileira dupla não mudam', () => {
    const c = Object.values(CULTURAS).find(x => x.tipo === 'campo' && !x.fileiraDupla);
    const d = calcularPlantas(c, { areaHa: 1 });
    expect(d.fileiraDupla).toBe(false);
    expect(d.plantasPorHa).toBe(Math.floor(10000 / (c.espacamento.linhas * c.espacamento.plantas)));
  });

  it('texto do espaçamento', () => {
    expect(textoEspacamento(0.9, 0.35, 0.4)).toBe('0,9 × 0,4 × 0,35 m (fileira dupla)');
    expect(textoEspacamento(3, 2, null)).toBe('3 × 2 m');
  });
});
