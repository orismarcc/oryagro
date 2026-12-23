import { describe, it, expect } from 'vitest';
import { ordenarFila, pular, rotuloPrazo } from './filaTarefas';

const t = (...ids) => ids.map(id => ({ id }));
const ids = (l) => l.map(x => x.id);

describe('fila do Início', () => {
  it('sem pular, mantém a ordem', () => {
    expect(ids(ordenarFila(t('a', 'b', 'c')))).toEqual(['a', 'b', 'c']);
  });
  it('pulada vai para o fim e a fila dá a volta', () => {
    let p = pular([], 'a');
    expect(ids(ordenarFila(t('a', 'b', 'c'), p))).toEqual(['b', 'c', 'a']);
    p = pular(pular(p, 'b'), 'c');
    expect(ids(ordenarFila(t('a', 'b', 'c'), p))).toEqual(['a', 'b', 'c']);
    expect(ids(ordenarFila(t('a', 'b', 'c'), pular(p, 'a')))).toEqual(['b', 'c', 'a']);
  });
  it('desfeita volta para a frente, mas pular ainda a manda para o fim', () => {
    expect(ids(ordenarFila(t('a', 'b', 'c'), ['a'], 'c'))).toEqual(['c', 'b', 'a']);
    expect(ids(ordenarFila(t('a', 'b', 'c'), ['c'], 'c'))).toEqual(['a', 'b', 'c']);
  });
  it('ignora pulada que já saiu da lista', () => {
    expect(ids(ordenarFila(t('b'), ['a']))).toEqual(['b']);
  });
});

describe('rotuloPrazo', () => {
  const hoje = '2026-12-23';
  it('atrasada, inclusive virando o mês', () => {
    expect(rotuloPrazo('2026-12-22', hoje)).toEqual({ texto: 'Atrasada 1 dia · era 22/12', tom: 'atrasada' });
    expect(rotuloPrazo('2026-11-30', hoje).texto).toBe('Atrasada 23 dias · era 30/11');
  });
  it('hoje, amanhã e dia da semana', () => {
    expect(rotuloPrazo(hoje, hoje)).toEqual({ texto: 'Para hoje', tom: 'hoje' });
    expect(rotuloPrazo('2026-12-24', hoje).texto).toBe('Amanhã · 24/12');
    expect(rotuloPrazo('2026-12-25', hoje)).toEqual({ texto: 'Sexta · 25/12', tom: 'futura' });
  });
  it('data inválida não quebra', () => {
    expect(rotuloPrazo(null, hoje).texto).toBe('Sem data');
  });
});
