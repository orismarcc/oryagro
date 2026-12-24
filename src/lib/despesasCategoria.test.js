import { describe, it, expect } from 'vitest';
import { tirarComprasMae, agruparPorCategoria, nomeDaDespesa, serieMensal, SEM_CATEGORIA, SEM_SUBCATEGORIA } from './despesasCategoria';

const despesas = [
  { id: 1, categoria: 'Insumos Agrícolas', subcategoria: 'Adubo', valor: 300, data: '2026-10-05' },
  { id: 2, categoria: 'Insumos Agrícolas', subcategoria: 'Adubo', valor: 100, data: '2026-12-01' },
  { id: 3, categoria: 'Insumos Agrícolas', subcategoria: 'Defensivos', valor: 100, data: '2026-12-02' },
  { id: 4, categoria: 'Máquinas e Equipamentos', subcategoria: 'Aluguel de máquina', valor: 500, data: '2026-12-03' },
];

describe('tirarComprasMae', () => {
  it('compra da propriedade: fica só com as filhas (a mãe repete o dinheiro)', () => {
    const rows = [
      { id: 'mae', plantio_id: null, valor: 400 },
      { id: 'f1', plantio_id: 'a', valor: 200, despesa_origem_id: 'mae' },
      { id: 'f2', plantio_id: 'b', valor: 200, despesa_origem_id: 'mae' },
      { id: 'ind', plantio_id: null, valor: 50 },
    ];
    expect(tirarComprasMae(rows).map((d) => d.id)).toEqual(['f1', 'f2', 'ind']);
  });
});

describe('agruparPorCategoria', () => {
  const r = agruparPorCategoria(despesas);
  it('total, ordem pelo maior gasto e % do total', () => {
    expect(r.total).toBe(1000);
    expect(r.n).toBe(4);
    expect(r.categorias.map((c) => c.nome)).toEqual(['Insumos Agrícolas', 'Máquinas e Equipamentos']);
    expect(r.categorias[0].pct).toBeCloseTo(50);
  });
  it('subcategorias com % da categoria e do total; itens do maior para o menor', () => {
    const [adubo, def] = r.categorias[0].subcategorias;
    expect(adubo).toMatchObject({ nome: 'Adubo', total: 400, n: 2 });
    expect(adubo.pct).toBeCloseTo(80);
    expect(adubo.pctTotal).toBeCloseTo(40);
    expect(adubo.itens.map((i) => i.id)).toEqual([1, 2]);
    expect(def.pct).toBeCloseTo(20);
  });
  it('sem categoria/subcategoria vira rótulo; valor inválido ou zero é ignorado', () => {
    const x = agruparPorCategoria([{ valor: 10 }, { categoria: ' ', valor: 'abc' }, { categoria: 'A', valor: -5 }]);
    expect(x.total).toBe(10);
    expect(x.categorias[0].nome).toBe(SEM_CATEGORIA);
    expect(x.categorias[0].subcategorias[0].nome).toBe(SEM_SUBCATEGORIA);
    expect(agruparPorCategoria([]).categorias).toEqual([]);
  });
});

describe('serieMensal', () => {
  it('meses seguidos (novembro sem gasto aparece com 0) e valor por categoria', () => {
    const s = serieMensal(despesas);
    expect(s.map((m) => m.rotulo)).toEqual(['out/26', 'nov/26', 'dez/26']);
    expect(s[1].total).toBe(0);
    expect(s[2].total).toBe(700);
    expect(s[2].porCategoria['Insumos Agrícolas']).toBe(200);
  });
  it('vira o ano e limita aos meses mais recentes', () => {
    const s = serieMensal([{ valor: 1, data: '2025-11-10' }, { valor: 1, data: '2026-02-01' }], 3);
    expect(s.map((m) => m.mes)).toEqual(['2025-12', '2026-01', '2026-02']);
    expect(serieMensal([{ valor: 5, data: null }])).toEqual([]);
  });
});

describe('nomeDaDespesa', () => {
  it('usa o produto e ignora o texto automático do rateio', () => {
    expect(nomeDaDespesa({ produto: 'Adaptador 1/2', descricao: 'Rateio entre 4 pessoa(s)' })).toBe('Adaptador 1/2');
    expect(nomeDaDespesa({ descricao: 'Rateio entre 4 pessoa(s)', subcategoria: 'Peças' })).toBe('Peças');
    expect(nomeDaDespesa({ descricao: 'Gradagem' })).toBe('Gradagem');
    expect(nomeDaDespesa({})).toBe('Gasto');
  });
});
