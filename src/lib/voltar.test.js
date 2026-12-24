import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { criarVoltar, passosAteOInicio, PRIORIDADE } from './voltar';

// Navegador de mentira: histórico em lista, popstate assíncrono como no real.
function navegador(inicial = [null]) {
  const pilha = [...inicial];
  let i = pilha.length - 1;
  const ouvintes = [];
  const win = {
    saiu: false,
    setTimeout: (...a) => setTimeout(...a),
    clearTimeout: (...a) => clearTimeout(...a),
    addEventListener: (_, f) => ouvintes.push(f),
    history: {
      get state() { return pilha[i]; },
      pushState(s) { pilha.splice(i + 1); pilha.push(s); i++; },
      replaceState(s) { pilha[i] = s; },
      go(n) { setTimeout(() => { if (i + n < 0) { win.saiu = true; return; } i += n; ouvintes.forEach(f => f()); }, 5); },
    },
    passos: () => i,
  };
  return win;
}
const espera = (ms = 600) => vi.advanceTimersByTime(ms);

describe('botão voltar', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const montar = (w = navegador()) => {
    const v = criarVoltar(w);
    const abrir = (nome, log, opc = {}) => {
      const c = v.entrar({ fn: () => { log.push(nome); c.sair(); }, ...opc });
      return c;
    };
    return { w, v, abrir };
  };

  it('fecha uma camada por vez, de cima para baixo, e depois sai do app', () => {
    const { w, abrir } = montar(); const log = [];
    abrir('tela', log, { prioridade: PRIORIDADE.tela }); espera();
    abrir('janela', log); espera();
    expect(w.passos()).toBe(2);
    w.history.go(-1); espera();
    expect(log).toEqual(['janela']);
    w.history.go(-1); espera();
    expect(log).toEqual(['janela', 'tela']);
    expect(w.passos()).toBe(0);
    w.history.go(-1); espera();
    expect(w.saiu).toBe(true);
  });

  it('a janela fecha antes da tela mesmo registrada primeiro', () => {
    const { w, abrir } = montar(); const log = [];
    abrir('secao', log, { prioridade: PRIORIDADE.secao });
    abrir('tela', log, { prioridade: PRIORIDADE.tela }); espera();
    w.history.go(-1); espera();
    expect(log).toEqual(['secao']);
  });

  it('fechar pelo X recolhe o passo sem chamar mais ninguém', () => {
    const { w, abrir } = montar(); const log = [];
    abrir('tela', log, { prioridade: PRIORIDADE.tela });
    const j = abrir('janela', log); espera();
    j.sair(); espera();
    expect(w.passos()).toBe(1);
    expect(log).toEqual([]);
  });

  it('trocar uma janela por outra no mesmo toque não mexe no histórico', () => {
    const { w, abrir } = montar(); const log = [];
    const a = abrir('a', log); espera();
    const empurra = vi.spyOn(w.history, 'pushState'); const anda = vi.spyOn(w.history, 'go');
    a.sair(); abrir('b', log); espera();
    expect(empurra).not.toHaveBeenCalled();
    expect(anda).not.toHaveBeenCalled();
    w.history.go(-1); espera();
    expect(log).toEqual(['b']);
  });

  it('passos do Anotar: cada voltar desce um, sem empurrar de novo', () => {
    const { w, v } = montar(); let n = 3;
    const c = v.entrar({ niveis: 3, fn: () => { n--; if (n) c.mudar({ niveis: n }); else c.sair(); } }); espera();
    expect(w.passos()).toBe(3);
    const empurra = vi.spyOn(w.history, 'pushState');
    w.history.go(-1); espera();
    w.history.go(-1); espera();
    expect([n, w.passos()]).toEqual([1, 1]);
    expect(empurra).not.toHaveBeenCalled();
  });

  it('quem não pode fechar agora (salvando) continua aberto e o app não sai', () => {
    const { w, v } = montar();
    v.entrar({ fn: () => {} }); espera();
    w.history.go(-1); espera();
    expect(w.passos()).toBe(1);
  });

  it('página recarregada com passos sobrando: recolhe até o Início', () => {
    const { w } = montar(navegador([null, { oryVoltar: 1 }, { oryVoltar: 2 }])); espera();
    expect(w.passos()).toBe(0);
  });
});

describe('passosAteOInicio', () => {
  const o = { mais: 'dashboard', propriedades: 'mais', propriedade: 'propriedades', lote: 'propriedade', cultura: 'lote' };
  it('conta o caminho até o Início', () => {
    expect(passosAteOInicio('dashboard', o)).toBe(0);
    expect(passosAteOInicio('mais', o)).toBe(1);
    expect(passosAteOInicio('cultura', o)).toBe(5);
  });
  it('não trava se duas telas apontarem uma para a outra', () => {
    expect(passosAteOInicio('a', { a: 'b', b: 'a' })).toBe(2);
  });
});
