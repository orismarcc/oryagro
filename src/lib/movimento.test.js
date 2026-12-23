// src/lib/movimento.test.js
import { describe, it, expect } from 'vitest';
import {
  MOLA, DUR, ESCALONAR, ORDEM_ABAS,
  atrasoItem, direcaoTela, variantesEntrada, deveFecharArrasto,
} from './movimento';

describe('movimento — constantes', () => {
  it('molas são springs com rigidez e amortecimento', () => {
    for (const m of [MOLA.toque, MOLA.entrada, MOLA.janela]) {
      expect(m.type).toBe('spring');
      expect(m.stiffness).toBeGreaterThan(0);
      expect(m.damping).toBeGreaterThan(0);
    }
    expect(DUR.rapida).toBeLessThan(DUR.media);
    expect(DUR.media).toBeLessThan(DUR.lenta);
    expect(ESCALONAR.maxItens).toBe(8);
    expect(ORDEM_ABAS).toEqual(['dashboard', 'calendario', 'estoque', 'mais']);
  });
});

describe('atrasoItem', () => {
  it('cresce 0,04 s por item', () => {
    expect(atrasoItem(0)).toBe(0);
    expect(atrasoItem(1)).toBe(0.04);
    expect(atrasoItem(3)).toBe(0.12);
  });
  it('para no 8º item (índice 7)', () => {
    expect(atrasoItem(7)).toBe(0.28);
    expect(atrasoItem(20)).toBe(0.28);
  });
  it('trata índice inválido como 0', () => {
    expect(atrasoItem(-3)).toBe(0);
    expect(atrasoItem(NaN)).toBe(0);
    expect(atrasoItem(undefined)).toBe(0);
  });
});

describe('direcaoTela', () => {
  it('entre abas segue a ordem da barra', () => {
    expect(direcaoTela('dashboard', 'estoque')).toBe(1);
    expect(direcaoTela('mais', 'calendario')).toBe(-1);
    expect(direcaoTela('estoque', 'estoque')).toBe(0);
  });
  it('entrar numa tela interna vem da direita', () => {
    expect(direcaoTela('dashboard', 'lote')).toBe(1);
    expect(direcaoTela('lote', 'cultura')).toBe(1);
  });
  it('voltar de tela interna para aba vem da esquerda', () => {
    expect(direcaoTela('lote', 'dashboard')).toBe(-1);
  });
});

describe('variantesEntrada', () => {
  it('normal: sobe 8 px e usa a mola de entrada com atraso do item', () => {
    const v = variantesEntrada(false);
    expect(v.oculto).toEqual({ opacity: 0, y: 8 });
    const vis = v.visivel(20);
    expect(vis.opacity).toBe(1);
    expect(vis.y).toBe(0);
    expect(vis.transition.delay).toBe(0.28);
    expect(vis.transition.type).toBe('spring');
  });
  it('menos movimento: só opacidade, sem atraso', () => {
    const v = variantesEntrada(true);
    expect(v.oculto).toEqual({ opacity: 0 });
    const vis = v.visivel(5);
    expect(vis).not.toHaveProperty('y');
    expect(vis.transition.delay).toBe(0);
  });
});

describe('deveFecharArrasto', () => {
  it('fecha ao arrastar mais de 120 px ou rápido para baixo', () => {
    expect(deveFecharArrasto(121, 0)).toBe(true);
    expect(deveFecharArrasto(30, 700)).toBe(true);
    expect(deveFecharArrasto(80, 200)).toBe(false);
    expect(deveFecharArrasto(-200, -900)).toBe(false);
  });
});
