// src/lib/movimento.js
/**
 * Regras de movimento "Campo vivo" — fonte única de molas e tempos do app.
 * Nenhum componente define mola "na mão": importe daqui.
 */

export const MOLA = {
  toque:   { type: 'spring', stiffness: 600, damping: 32 },
  entrada: { type: 'spring', stiffness: 260, damping: 28 },
  janela:  { type: 'spring', stiffness: 380, damping: 38 },
};

export const DUR = { rapida: 0.15, media: 0.25, lenta: 0.4 };

export const ESCALONAR = { passo: 0.04, maxItens: 8 };

/** Ordem das abas da barra inferior (o botão Anotar não é tela). */
export const ORDEM_ABAS = ['dashboard', 'calendario', 'estoque', 'mais'];

/** Atraso de entrada do item `indice` numa lista (para no 8º item). */
export function atrasoItem(indice) {
  const i = Number.isFinite(indice) && indice > 0 ? Math.floor(indice) : 0;
  const limitado = Math.min(i, ESCALONAR.maxItens - 1);
  return Math.round(limitado * ESCALONAR.passo * 1000) / 1000;
}

/**
 * Sentido da troca de tela: 1 = nova tela vem da direita, -1 = da esquerda, 0 = mesma.
 * Entre abas segue a ordem da barra; entrar em tela interna = 1; voltar para aba = -1.
 */
export function direcaoTela(de, para, ordem = ORDEM_ABAS) {
  if (de === para) return 0;
  const a = ordem.indexOf(de);
  const b = ordem.indexOf(para);
  if (a >= 0 && b >= 0) return b > a ? 1 : -1;
  if (b < 0) return 1;
  return -1;
}

/** Variantes framer-motion para conteúdo que entra ("oculto" → "visivel"). */
export function variantesEntrada(reduzir) {
  if (reduzir) {
    return {
      oculto: { opacity: 0 },
      visivel: () => ({ opacity: 1, transition: { duration: DUR.rapida, delay: 0 } }),
    };
  }
  return {
    oculto: { opacity: 0, y: 8 },
    visivel: (i = 0) => ({ opacity: 1, y: 0, transition: { ...MOLA.entrada, delay: atrasoItem(i) } }),
  };
}

/** A folha de baixo fecha se foi arrastada >120 px ou solta rápido (>600 px/s) para baixo. */
export function deveFecharArrasto(deslocY, velY) {
  return deslocY > 120 || velY > 600;
}
