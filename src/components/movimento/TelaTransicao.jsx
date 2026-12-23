// src/components/movimento/TelaTransicao.jsx
import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { MOLA, DUR } from '../../lib/movimento';

const DESLOCA = 24;

const variantes = {
  entra: (d) => ({ opacity: 0, x: d * DESLOCA }),
  centro: { opacity: 1, x: 0 },
  // sai rápido: com mode="wait" a tela nova só entra quando esta termina
  sai: (d) => ({ opacity: 0, x: d * -DESLOCA, transition: { duration: DUR.rapida } }),
};
const variantesSimples = { entra: { opacity: 0 }, centro: { opacity: 1 }, sai: { opacity: 0 } };

/**
 * Troca de tela com direção (1 = nova vem da direita, -1 = da esquerda).
 * Usar dentro de `<AnimatePresence mode="wait" custom={direcao}>` com `key` própria.
 */
export default function TelaTransicao({ direcao = 0, children }) {
  const reduzir = useReducedMotion();
  return (
    <motion.div
      custom={direcao}
      variants={reduzir ? variantesSimples : variantes}
      initial="entra"
      animate="centro"
      exit="sai"
      transition={reduzir ? { duration: DUR.rapida } : { x: MOLA.janela, opacity: { duration: DUR.media } }}
    >
      {children}
    </motion.div>
  );
}
