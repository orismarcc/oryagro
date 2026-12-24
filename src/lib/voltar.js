/**
 * Botão "voltar" do celular (e o gesto de arrastar a borda).
 *
 * Cada coisa que o voltar desfaz — tela, seção, janela, passo do Anotar — é uma
 * "camada". O histórico do navegador fica sempre com UM passo por camada: abrir
 * empurra, fechar pela própria tela recolhe. Assim o voltar fecha só a de cima e,
 * sem camada nenhuma (Início), sai do app como em qualquer outro.
 *
 * Os passos precisam ser empurrados quando a pessoa toca para abrir: o Chrome pula
 * passos criados sem toque, então reempurrar a cada "voltar" faria o app fechar.
 *
 * Nas telas, use o hook `useVoltar`.
 */
const CHAVE = 'oryVoltar';

export const PRIORIDADE = { tela: 0, secao: 1, janela: 2 };

export function criarVoltar(win) {
  const camadas = [];
  let ordem = 0;
  let marcado = null;    // acerto já agendado
  let recolhendo = null; // esperando o popstate que nós mesmos pedimos

  const altura = () => Number(win.history.state?.[CHAVE]) || 0;
  const total = () => camadas.reduce((s, c) => s + c.niveis, 0);
  const topo = () => camadas.reduce((a, c) =>
    (!a || c.prioridade > a.prioridade || (c.prioridade === a.prioridade && c.ordem > a.ordem) ? c : a), null);
  const estado = (n) => ({ ...win.history.state, [CHAVE]: n });

  const acertar = () => {
    marcado = null;
    if (recolhendo) return;
    const h = altura();
    const falta = total() - h;
    for (let i = 1; i <= falta; i++) win.history.pushState(estado(h + i), '');
    if (falta < 0) {
      // Se o navegador não tiver para onde voltar, não fica esperando para sempre.
      recolhendo = win.setTimeout(() => { recolhendo = null; win.history.replaceState(estado(total()), ''); }, 1000);
      win.history.go(falta);
    }
  };
  // Espera a tela terminar de trocar: fechar uma janela e abrir outra no mesmo toque dá zero.
  const agendar = () => { if (marcado == null) marcado = win.setTimeout(acertar, 0); };

  const aoVoltar = () => {
    if (recolhendo) { win.clearTimeout(recolhendo); recolhendo = null; agendar(); return; }
    if (altura() < total()) topo()?.fn();
    // Quem não pôde fechar (salvando) devolve o passo; quem fechou já acertou antes.
    win.setTimeout(agendar, 350);
  };
  win.addEventListener('popstate', aoVoltar);
  if (altura() > 0) agendar(); // recarregou no meio: recolhe os passos que sobraram

  return {
    /** @returns {{ mudar: Function, sair: Function }} */
    entrar({ fn, niveis = 1, prioridade = PRIORIDADE.janela }) {
      const c = { fn, niveis, prioridade, ordem: ++ordem };
      camadas.push(c);
      agendar();
      return {
        mudar(novo) {
          const mudou = novo.niveis != null && novo.niveis !== c.niveis;
          Object.assign(c, novo);
          if (mudou) agendar();
        },
        sair() {
          const i = camadas.indexOf(c);
          if (i >= 0) { camadas.splice(i, 1); agendar(); }
        },
      };
    },
  };
}

/** Quantas telas há entre esta e o Início, seguindo de onde cada uma foi aberta. */
export function passosAteOInicio(tela, origens, inicio = 'dashboard') {
  const vistas = new Set();
  let t = tela;
  while (t && t !== inicio && !vistas.has(t)) { vistas.add(t); t = origens[t]; }
  return vistas.size;
}

let unico = null;
export const voltar = () => (unico ??= criarVoltar(window));
