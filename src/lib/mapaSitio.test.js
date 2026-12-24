import { describe, it, expect } from 'vitest';
import { areaDiferente, desenharSitio, temDesenho } from './mapaSitio';

const quadrado = (lng, lat, d = 0.001) => [[lng, lat], [lng + d, lat], [lng + d, lat - d], [lng, lat - d]];
const pares = (s) => s.split(' ').map(p => p.split(',').map(Number));

describe('desenharSitio', () => {
  it('não desenha quando nenhum lote tem terreno marcado', () => {
    expect(desenharSitio([])).toBeNull();
    expect(desenharSitio([{ id: 'a', geojson: null }, { id: 'b', geojson: [[1, 1], [2, 2]] }])).toBeNull();
    expect(desenharSitio([{ id: 'a', geojson: [[1, 1], [1, 1], [1, 1]] }])).toBeNull();
  });
  it('mantém tudo dentro da caixa, norte em cima e leste à direita', () => {
    const d = desenharSitio([
      { id: 'norte', geojson: quadrado(-51.560, -10.620) },
      { id: 'sul', geojson: quadrado(-51.558, -10.623) },
      { id: 'sem', geojson: null },
    ]);
    expect(d.lotes.map(l => l.lote.id)).toEqual(['norte', 'sul']);
    const [norte, sul] = d.lotes;
    expect(norte.cy).toBeLessThan(sul.cy);
    expect(norte.cx).toBeLessThan(sul.cx);
    d.lotes.flatMap(l => pares(l.pontos)).forEach(([x, y]) => {
      expect(x).toBeGreaterThanOrEqual(18); expect(x).toBeLessThanOrEqual(d.largura - 18);
      expect(y).toBeGreaterThanOrEqual(17.9); expect(y).toBeLessThanOrEqual(d.altura - 17.9);
    });
  });
  it('sítio comprido na horizontal usa menos altura', () => {
    const d = desenharSitio([{ geojson: quadrado(-51.56, -10.62) }, { geojson: quadrado(-51.55, -10.62) }]);
    expect(d.altura).toBe(150);
    expect(d.lotes[0].cabeTexto).toBe(false);
  });
});

describe('temDesenho e areaDiferente', () => {
  it('pede ao menos 3 cantos', () => {
    expect(temDesenho({ geojson: quadrado(0, 0) })).toBe(true);
    expect(temDesenho({ geojson: null })).toBe(false);
    expect(temDesenho(null)).toBe(false);
  });
  it('só pergunta quando a área muda de verdade', () => {
    expect(areaDiferente({ area_ha: '0.44' }, 0.51)).toBe(true);
    expect(areaDiferente({ area_ha: 1.005 }, 1)).toBe(false);
    expect(areaDiferente({ area_ha: null }, 0.51)).toBe(false);
    expect(areaDiferente({ area_ha: 0.44 }, undefined)).toBe(false);
  });
});
