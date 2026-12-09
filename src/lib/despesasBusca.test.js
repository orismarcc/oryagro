import { describe, it, expect } from 'vitest';
import { despesaBate, buscarGrupos, normalizar } from './despesasBusca';

const d = (id, extra) => ({ id, data: '2026-12-07', valor: 10, categoria: 'Irrigação', ...extra });

describe('despesasBusca', () => {
  it('ignora acento e maiúsculas', () => {
    expect(normalizar('  Sulfato de AMÔNIA ')).toBe('sulfato de amonia');
    expect(despesaBate(d('1', { produto: 'Sulfato de amônia' }), 'AMONIA')).toBe(true);
  });

  it('procura em produto, descrição, observação, fornecedor, valor e data', () => {
    const x = d('1', { produto: 'Tubo 40 mm', descricao: 'Rateio entre 4', observacao: 'Adubadeiras', prestador: 'Constrular', valor: 82.8 });
    expect(despesaBate(x, 'adubadeira')).toBe(true);
    expect(despesaBate(x, 'constrular')).toBe(true);
    expect(despesaBate(x, '82,80')).toBe(true);
    expect(despesaBate(x, '07/12')).toBe(true);
    expect(despesaBate(x, 'irrigacao')).toBe(true);
    expect(despesaBate(x, 'calcario')).toBe(false);
  });

  it('todas as palavras precisam aparecer, em qualquer campo', () => {
    const x = d('1', { produto: 'Tubo esgoto 50 mm', prestador: 'Constrular' });
    expect(despesaBate(x, 'tubo constrular')).toBe(true);
    expect(despesaBate(x, 'tubo calcario')).toBe(false);
  });

  it('termo vazio devolve tudo; nota aparece inteira se um item bate', () => {
    const ds = [
      d('a', { produto: 'Cola PVC', nota_id: 'n1' }),
      d('b', { produto: 'Tubo 20 mm', nota_id: 'n1' }),
      d('c', { produto: 'Calcário' }),
    ];
    expect(buscarGrupos(ds, '  ')).toHaveLength(2);
    const r = buscarGrupos(ds, 'cola');
    expect(r).toHaveLength(1);
    expect(r[0].itens.map(i => i.id)).toEqual(['a', 'b']);
    expect(buscarGrupos(ds, 'calcario')[0].itens[0].id).toBe('c');
  });
});
