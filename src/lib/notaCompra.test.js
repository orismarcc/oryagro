import { describe, it, expect } from 'vitest';
import { ratearItens, agruparPorNota, rateioDaNota, agruparPendencias } from './notaCompra';

const soma = (xs) => Math.round(xs.reduce((s, x) => s + x, 0) * 100) / 100;

describe('ratearItens', () => {
  const linhas = [
    { membroId: 'a', nome: 'Ana', valor: 50, status: 'pago' },
    { membroId: 'b', nome: 'Beto', valor: 30, status: 'pendente', cobertoPor: ['a'] },
    { membroId: 'c', nome: 'Caio', valor: 20, status: 'pendente' },
    { membroId: 'd', nome: 'Davi', valor: 0, status: 'pago', incluido: false },
  ];

  it('cada item fecha o seu valor e cada sócio fecha a sua parte', () => {
    const r = ratearItens(linhas, [33.33, 33.33, 33.34]);
    r.forEach((item, i) => expect(soma(item.map((l) => l.valor))).toBe([33.33, 33.33, 33.34][i]));
    expect(soma(r.map((it) => it.find((l) => l.membroId === 'a').valor))).toBe(50);
    expect(soma(r.map((it) => it.find((l) => l.membroId === 'b').valor))).toBe(30);
    expect(soma(r.map((it) => it.find((l) => l.membroId === 'c').valor))).toBe(20);
  });
  it('quem está fora não entra; status e "pago por" são mantidos', () => {
    const [item] = ratearItens(linhas, [100]);
    expect(item.map((l) => l.membroId)).toEqual(['a', 'b', 'c']);
    expect(item[1]).toMatchObject({ status: 'pendente', cobertoPor: ['a'] });
  });
  it('proporcional ao valor do item', () => {
    const [caro, barato] = ratearItens([{ membroId: 'a', valor: 60 }, { membroId: 'b', valor: 40 }], [90, 10]);
    expect(caro.map((l) => l.valor)).toEqual([54, 36]);
    expect(barato.map((l) => l.valor)).toEqual([6, 4]);
  });
  it('sem divisão ou sem valor: listas vazias', () => {
    expect(ratearItens([], [10, 20])).toEqual([[], []]);
    expect(ratearItens(linhas, [0])).toEqual([[]]);
  });
});

describe('agruparPorNota', () => {
  it('itens da mesma nota num grupo, na posição do primeiro; avulsas sozinhas', () => {
    const g = agruparPorNota([
      { id: 1, nota_id: 'n1', valor: 10 },
      { id: 2, valor: 5 },
      { id: 3, nota_id: 'n1', valor: 20 },
    ]);
    expect(g.map((x) => x.chave)).toEqual(['nota:n1', 'd:2']);
    expect(g[0].itens.map((i) => i.id)).toEqual([1, 3]);
    expect(g[0].total).toBe(30);
  });
});

describe('rateioDaNota', () => {
  it('soma por sócio e o que falta quitar', () => {
    const r = rateioDaNota([{ id: 'x' }, { id: 'y' }], {
      x: [{ id: 'r1', membro_id: 'a', valor: 10, status: 'pago', membro: { nome: 'Ana' } },
        { id: 'r2', membro_id: 'b', valor: 10.1, status: 'pendente', membro: { nome: 'Beto' } }],
      y: [{ id: 'r3', membro_id: 'b', valor: 5.2, status: 'pendente', membro: { nome: 'Beto' } }],
    });
    expect(r).toEqual([
      { membroId: 'a', nome: 'Ana', valor: 10, pendente: 0, aVencer: 0, idsPendentes: [], parcelas: 0, pagas: 0 },
      { membroId: 'b', nome: 'Beto', valor: 15.3, pendente: 15.3, aVencer: 0, idsPendentes: ['r2', 'r3'], parcelas: 0, pagas: 0 },
    ]);
  });

  it('parcelada: o que ainda não venceu fica em aVencer e fora do Quitar', () => {
    const r = rateioDaNota([{ id: 'x' }], {
      x: [
        { id: 'p1', membro_id: 'b', valor: 425, status: 'pago', parcela: 1, vence_em: '2026-11-10' },
        { id: 'p2', membro_id: 'b', valor: 425, status: 'pendente', parcela: 2, vence_em: '2026-12-10' },
        { id: 'p3', membro_id: 'b', valor: 425, status: 'pendente', parcela: 3, vence_em: '2027-01-10' },
      ],
    }, '2026-12-10');
    expect(r[0]).toMatchObject({ valor: 1275, pendente: 425, aVencer: 425, idsPendentes: ['p2'], parcelas: 3, pagas: 1 });
  });
});

describe('agruparPendencias', () => {
  it('parcelas vencidas da mesma despesa viram uma linha', () => {
    const g = agruparPendencias([
      { id: 'p1', despesa_id: 'd', membro_id: 'b', valor: 425, parcela: 1, despesa: {} },
      { id: 'p2', despesa_id: 'd', membro_id: 'b', valor: 425, parcela: 2, despesa: {} },
    ]);
    expect(g).toHaveLength(1);
    expect(g[0]).toMatchObject({ ids: ['p1', 'p2'], valor: 850, nItens: 1, nParcelas: 2 });
  });

  it('mesma pessoa na mesma nota vira uma linha; avulsas ficam', () => {
    const rows = [
      { id: 'r1', membro_id: 'b', valor: 10.1, despesa: { nota_id: 'n1' }, credores: [{ id: 'a', nome: 'Ana' }] },
      { id: 'r2', membro_id: 'b', valor: 5.2, despesa: { nota_id: 'n1' }, credores: [{ id: 'a', nome: 'Ana' }] },
      { id: 'r3', membro_id: 'c', valor: 3, despesa: { nota_id: 'n1' } },
      { id: 'r4', membro_id: 'b', valor: 7, despesa: {} },
    ];
    const g = agruparPendencias(rows);
    expect(g).toHaveLength(3);
    expect(g[0]).toMatchObject({ ids: ['r1', 'r2'], nItens: 2, valor: 15.3, credores: [{ id: 'a', nome: 'Ana' }] });
    expect(g[2]).toMatchObject({ id: 'r4', ids: ['r4'], nItens: 1 });
  });
});
