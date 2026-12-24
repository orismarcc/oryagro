import { describe, it, expect } from 'vitest';
import {
  numero, dividirIgual, valorProporcional, somar, diferenca, rateioInicial, redistribuir, alternarMembro, pendenciasPorPessoa, resumoPorSocio, credoresDaParte, pessoasDosLotes, ratearEntrePessoas, somarPartesAVencer,
} from './rateio';

describe('numero', () => {
  it('aceita vírgula e milhar', () => {
    expect(numero('1.234,56')).toBe(1234.56);
    expect(numero('146,67')).toBe(146.67);
    expect(numero('7.5')).toBe(7.5);
    expect(Number.isNaN(numero(''))).toBe(true);
  });
});

describe('dividirIgual', () => {
  it('fecha exatamente com o total', () => {
    expect(dividirIgual(440, 3)).toEqual([146.67, 146.67, 146.66]);
    expect(dividirIgual(450, 3)).toEqual([150, 150, 150]);
    expect(somar(dividirIgual(100, 3))).toBe(100);
  });
  it('sem membros → vazio', () => {
    expect(dividirIgual(100, 0)).toEqual([]);
  });
});

describe('valorProporcional', () => {
  it('2 t de 15 t a R$ 1.800', () => {
    expect(valorProporcional('2', 15, 1800)).toBe(240);
    expect(valorProporcional('7,5', 15, 1800)).toBe(900);
  });
  it('dados inválidos → null', () => {
    expect(valorProporcional('', 15, 1800)).toBeNull();
    expect(valorProporcional(2, 0, 1800)).toBeNull();
  });
});

describe('diferenca', () => {
  it('0 quando as partes fecham', () => {
    expect(diferenca(900, [600, 300])).toBe(0);
    expect(diferenca(900, [600, 250])).toBe(50);
  });
});

describe('rateioInicial', () => {
  const membros = [{ id: 'h', nome: 'Heriel' }, { id: 'o', nome: 'Ori' }, { id: 'p', nome: 'Orismar' }];
  it('sem pagador: todos pagaram a sua parte', () => {
    const r = rateioInicial(membros, 450);
    expect(r.map(l => l.valor)).toEqual([150, 150, 150]);
    expect(r.every(l => l.status === 'pago')).toBe(true);
  });
  it('com pagador: os outros ficam pendentes', () => {
    const r = rateioInicial(membros, 450, 'h');
    expect(r.map(l => l.status)).toEqual(['pago', 'pendente', 'pendente']);
  });
});

describe('redistribuir', () => {
  it('mantém a parte editada e divide o resto', () => {
    const linhas = [{ membroId: 'h', valor: 600 }, { membroId: 'p', valor: 0 }, { membroId: 'o', valor: 0 }];
    const r = redistribuir(linhas, 900, new Set(['h']));
    expect(r.map(l => l.valor)).toEqual([600, 150, 150]);
  });
});

describe('fora da divisão', () => {
  const linhas = [
    { membroId: 'h', valor: 150, status: 'pago' },
    { membroId: 'm', valor: 150, status: 'pago' },
    { membroId: 'o', valor: 150, status: 'pago' },
  ];
  it('quem sai fica com 0 e os outros dividem o total', () => {
    const { linhas: r } = alternarMembro(linhas, 'm', 450);
    expect(r.map(l => l.valor)).toEqual([225, 0, 225]);
    expect(r[1].incluido).toBe(false);
  });
  it('quem volta divide de novo; fica pendente se outro pagou tudo', () => {
    const fora = alternarMembro(linhas, 'm', 450, new Set(), 'h').linhas;
    const { linhas: r } = alternarMembro(fora, 'm', 450, new Set(), 'h');
    expect(r.map(l => l.valor)).toEqual([150, 150, 150]);
    expect(r[1].status).toBe('pendente');
  });
  it('mantém parte editada à mão de quem ficou', () => {
    const { linhas: r } = alternarMembro([{ ...linhas[0], valor: 300 }, linhas[1], linhas[2]], 'm', 450, new Set(['h']));
    expect(r.map(l => l.valor)).toEqual([300, 0, 150]);
  });
  it('se só restam partes editadas, volta a dividir igual', () => {
    const { linhas: r, editadas } = alternarMembro(linhas, 'o', 450, new Set(['h', 'm']));
    expect(r.map(l => l.valor)).toEqual([225, 225, 0]);
    expect(editadas.size).toBe(0);
  });
  it('todos fora: tudo zera', () => {
    const r = redistribuir(linhas.map(l => ({ ...l, incluido: false })), 450);
    expect(r.map(l => l.valor)).toEqual([0, 0, 0]);
  });
});

describe('pendenciasPorPessoa', () => {
  it('soma só as pendentes, por pessoa', () => {
    const r = pendenciasPorPessoa([
      { membro_id: 'a', valor: 146.67, status: 'pendente', membro: { nome: 'Ori' } },
      { membro_id: 'a', valor: 150, status: 'pendente', membro: { nome: 'Ori' } },
      { membro_id: 'b', valor: 150, status: 'pago', membro: { nome: 'Heriel' } },
    ]);
    expect(r).toEqual([{ membroId: 'a', nome: 'Ori', total: 296.67, itens: 2 }]);
  });
});

describe('resumoPorSocio', () => {
  const membros = [{ id: 'h', nome: 'Heriel' }, { id: 'm', nome: 'Ori' }, { id: 'o', nome: 'Orismar' },
    { id: 'x', nome: 'Técnico', participa_rateio: false }];
  const despesas = [{ id: 'cal', valor: 900 }, { id: 'mo', valor: 450 }, { id: 'velha', valor: 100 }];
  const rateios = {
    cal: [{ membro_id: 'h', valor: 600, status: 'pago' }, { membro_id: 'o', valor: 300, status: 'pago' }],
    mo: [{ membro_id: 'h', valor: 150, status: 'pago' }, { membro_id: 'm', valor: 150, status: 'pendente' }, { membro_id: 'o', valor: 150, status: 'pago' }],
  };
  it('soma parte, pago, pendente, % e diferença para a média', () => {
    const r = resumoPorSocio(despesas, rateios, membros);
    expect(r.totalDividido).toBe(1350);
    expect(r.semDivisao).toBe(100);
    expect(r.socios.map(s => s.nome)).toEqual(['Heriel', 'Ori', 'Orismar']);
    const [h, m, o] = r.socios;
    expect(h).toMatchObject({ parte: 750, pago: 750, pendente: 0, percentual: 55.6, diferenca: 300 });
    expect(m).toMatchObject({ parte: 150, pago: 0, pendente: 150, percentual: 11.1, diferenca: -300 });
    expect(o).toMatchObject({ parte: 450, percentual: 33.3, diferenca: 0 });
  });
  it('sem sócios nem rateio', () => {
    expect(resumoPorSocio([{ id: 'a', valor: 10 }], {}, [])).toEqual({ totalDividido: 0, semDivisao: 10, socios: [] });
  });
});

describe('parte paga por outro sócio', () => {
  const membros = [{ id: 'h', nome: 'Heriel' }, { id: 'm', nome: 'Ori' }, { id: 'o', nome: 'Orismar' }];
  it('credoresDaParte: marcados > pagador > ninguém; parte paga não tem credor', () => {
    expect(credoresDaParte({ membro_id: 'm', status: 'pendente', coberto_por: ['o'] }, 'h')).toEqual(['o']);
    expect(credoresDaParte({ membro_id: 'm', status: 'pendente' }, 'h')).toEqual(['h']);
    expect(credoresDaParte({ membro_id: 'm', status: 'pendente' }, null)).toEqual([]);
    expect(credoresDaParte({ membro_id: 'm', status: 'pago', coberto_por: ['o'] }, null)).toEqual([]);
  });
  it('Orismar paga a parte do Ori: desembolso dele = 1/3 próprio + 1/3 do Ori; Ori deve a ele', () => {
    const despesas = [{ id: 'ssp', valor: 440 }];
    const rateios = { ssp: [
      { membro_id: 'h', valor: 146.67, status: 'pago' },
      { membro_id: 'm', valor: 146.67, status: 'pendente', coberto_por: ['o'] },
      { membro_id: 'o', valor: 146.66, status: 'pago' },
    ] };
    const [h, m, o] = resumoPorSocio(despesas, rateios, membros).socios;
    expect(h).toMatchObject({ desembolso: 146.67, cobriu: 0 });
    expect(o).toMatchObject({ pago: 146.66, cobriu: 146.67, desembolso: 293.33 });
    expect(o.cobriuDe).toEqual([{ membroId: 'm', nome: 'Ori', valor: 146.67 }]);
    expect(m).toMatchObject({ pendente: 146.67, desembolso: 0 });
    expect(m.deve).toEqual([{ membroId: 'o', nome: 'Orismar', valor: 146.67 }]);
  });
  it('os outros dividiram igual a parte de quem não pôde pagar', () => {
    const rateios = { a: [{ membro_id: 'm', valor: 100, status: 'pendente', coberto_por: ['h', 'o'] }] };
    const r = resumoPorSocio([{ id: 'a', valor: 100 }], rateios, membros).socios;
    expect(r.find(s => s.membroId === 'h').cobriu).toBe(50);
    expect(r.find(s => s.membroId === 'o').cobriu).toBe(50);
    expect(r.find(s => s.membroId === 'm').deve.map(d => d.valor)).toEqual([50, 50]);
  });
  it('sem marcar ninguém, quem pagou a despesa toda cobriu os pendentes', () => {
    const rateios = { a: [{ membro_id: 'h', valor: 50, status: 'pago' }, { membro_id: 'm', valor: 50, status: 'pendente' }] };
    const r = resumoPorSocio([{ id: 'a', valor: 100, pagador_membro_id: 'h' }], rateios, membros).socios;
    expect(r.find(s => s.membroId === 'h').desembolso).toBe(100);
  });
});

describe('compra da propriedade dividida entre pessoas', () => {
  const membros = {
    A: [{ id: 'a-ori', nome: 'Orismar', email: 'orismar@x.com' }, { id: 'a-sam', nome: 'Samuel', email: 'samuel@x.com' }],
    B: [
      { id: 'b-ori', nome: 'Orismar', email: 'ORISMAR@x.com' }, { id: 'b-her', nome: 'Heriel', email: 'heriel@x.com' },
      { id: 'b-om', nome: 'Ori Medeiros', email: 'om@x.com' }, { id: 'b-func', nome: 'Func', email: 'f@x.com', participa_rateio: false },
    ],
  };

  it('junta a mesma pessoa de lotes diferentes e ignora quem só tem acesso', () => {
    const ps = pessoasDosLotes(['A', 'B'], membros);
    expect(ps.map(p => p.nome)).toEqual(['Orismar', 'Samuel', 'Heriel', 'Ori Medeiros']);
    expect(ps[0].membros).toEqual({ A: 'a-ori', B: 'b-ori' });
  });

  it('divide igual entre as pessoas e leva cada parte para os lotes dela', () => {
    const ps = pessoasDosLotes(['A', 'B'], membros);
    const r = ratearEntrePessoas({ total: 1000, pessoas: ps });
    expect(r.porPessoa.map(p => p.valor)).toEqual([250, 250, 250, 250]);
    expect(r.porLote.A.valor).toBe(375); // Samuel 250 + metade do Orismar
    expect(r.porLote.B.valor).toBe(625); // Heriel 250 + Ori M. 250 + metade do Orismar
    expect(r.porLote.A.valor + r.porLote.B.valor).toBe(1000);
    expect(r.porLote.A.linhas.every(l => l.status === 'pago')).toBe(true);
  });

  it('quem pagou fica pago e é o credor também no lote em que não é sócio', () => {
    const ps = pessoasDosLotes(['A', 'B'], membros);
    const r = ratearEntrePessoas({ total: 100, pessoas: ps, pagadorChave: 'samuel@x.com' });
    expect(r.porLote.A.pagadorMembroId).toBe('a-sam');
    expect(r.porLote.B.pagadorMembroId).toBe('a-sam');
    expect(r.porLote.A.linhas.find(l => l.membroId === 'a-sam').status).toBe('pago');
    expect(r.porLote.B.linhas.every(l => l.status === 'pendente')).toBe(true);
  });

  it('centavos fecham com o total', () => {
    const ps = pessoasDosLotes(['A', 'B'], membros);
    const r = ratearEntrePessoas({ total: 100, pessoas: ps.slice(0, 3) });
    const soma = Object.values(r.porLote).reduce((s, l) => s + Math.round(l.valor * 100), 0);
    expect(soma).toBe(10000);
  });
});

describe('somarPartesAVencer', () => {
  it('junta a mesma pessoa de lotes diferentes e guarda o vencimento mais próximo', () => {
    const p = (nome, email, valor, vence_em, membro_id) => ({ membro_id, valor, vence_em, membro: { nome, email } });
    expect(somarPartesAVencer([
      p('Ori', 'o@x.com', 399.97, '2027-02-16', 1), p('Ori', 'O@x.com', '399.97', '2027-01-16', 2), p('Samuel', null, 10, '2027-01-16', 3),
    ])).toEqual([{ nome: 'Ori', total: 799.94, proxima: '2027-01-16' }, { nome: 'Samuel', total: 10, proxima: '2027-01-16' }]);
  });
});
