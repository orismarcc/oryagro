import { describe, it, expect } from 'vitest';
import { compensarPendencias, totalLiquidoPorPessoa } from './compensacao';

// Ori e Orismar em dois lotes (Orismar tem um membro em cada lote)
const ORI = { nome: 'Ori Medeiros', email: 'ori@x.com' };
const ORISMAR_A = { id: 'oA', nome: 'Orismar', email: 'orismar@x.com' };
const ORISMAR_B = { id: 'oB', nome: 'Orismar', email: 'Orismar@x.com ' };
const HERIEL = { id: 'h', nome: 'Heriel', email: 'heriel@x.com' };
const ORI_C = { id: 'ori', ...ORI };

const parte = (id, membro, valor, credores, extra = {}) =>
  ({ id, membro_id: membro.id || id + 'm', valor, status: 'pendente', membro, credores, despesa: {}, ...extra });

describe('compensarPendencias', () => {
  it('abate o que o credor deve e junta a mesma pessoa de lotes diferentes', () => {
    const { pares, outras } = compensarPendencias([
      parte('1', ORI, 56.35, [ORISMAR_A]),
      parte('2', ORI, 10, [ORISMAR_B]),
      parte('3', ORISMAR_B, 30, [ORI_C]),
    ]);
    expect(outras).toHaveLength(0);
    expect(pares).toHaveLength(1);
    const p = pares[0];
    expect(p.devedor.nome).toBe('Ori Medeiros');
    expect(p.credor.nome).toBe('Orismar');
    expect(p.bruto).toBe(66.35);
    expect(p.descontado).toBe(30);
    expect(p.valor).toBe(36.35);
    expect(p.ids.sort()).toEqual(['1', '2', '3']);
    expect(p.partesCredor.map(r => r.id)).toEqual(['3']);
  });

  it('inverte o devedor quando o outro lado deve mais', () => {
    const { pares } = compensarPendencias([
      parte('1', ORI, 20, [ORISMAR_A]),
      parte('2', ORISMAR_A, 50.1, [ORI_C]),
    ]);
    expect(pares[0].devedor.nome).toBe('Orismar');
    expect(pares[0].valor).toBe(30.1);
  });

  it('empate = quites (valor 0), ainda com as partes para acertar', () => {
    const { pares } = compensarPendencias([
      parte('1', ORI, 0.1, [ORISMAR_A]),
      parte('2', ORI, 0.2, [ORISMAR_A]),
      parte('3', ORISMAR_A, 0.3, [ORI_C]),
    ]);
    expect(pares[0].valor).toBe(0);
    expect(pares[0].nPartes).toBe(3);
  });

  it('sem credor, vários credores ou credor = a própria pessoa ficam fora', () => {
    const { pares, outras } = compensarPendencias([
      parte('1', ORI, 10, []),
      parte('2', ORI, 10, [ORISMAR_A, HERIEL]),
      parte('3', ORISMAR_A, 10, [ORISMAR_B]),
      parte('4', HERIEL, 5, [ORISMAR_A]),
    ]);
    expect(outras.map(r => r.id)).toEqual(['1', '2', '3']);
    expect(pares).toHaveLength(1);
    expect(pares[0].devedor.nome).toBe('Heriel');
  });

  it('ignora partes já pagas', () => {
    const { pares } = compensarPendencias([parte('1', ORI, 10, [ORISMAR_A], { status: 'pago' })]);
    expect(pares).toHaveLength(0);
  });
});

describe('totalLiquidoPorPessoa', () => {
  it('soma saldos líquidos e pendências fora da compensação; quites não aparecem', () => {
    const comp = compensarPendencias([
      parte('1', ORI, 56.35, [ORISMAR_A]),
      parte('2', ORISMAR_A, 30, [ORI_C]),
      parte('3', ORI, 5, []),
      parte('4', HERIEL, 7, [ORISMAR_A]),
      parte('5', ORISMAR_A, 7, [HERIEL]),
    ]);
    expect(totalLiquidoPorPessoa(comp)).toEqual([{ nome: 'Ori Medeiros', total: 31.35 }]);
  });
});
