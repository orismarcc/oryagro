// src/components/movimento/CardVivo.jsx
import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { MOLA } from '../../lib/movimento';

/**
 * Card do Campo vivo (sombra verde em duas camadas — `.card-vivo` no index.css).
 * Com `onClick` vira interativo: role button, Enter/Espaço, cede 0,98 ao toque.
 */
export default function CardVivo({ onClick, className = '', children, ...resto }) {
  const reduzir = useReducedMotion();
  const interativo = typeof onClick === 'function';
  const teclado = interativo
    ? {
        role: 'button',
        tabIndex: 0,
        onKeyDown: (e) => {
          if (e.target !== e.currentTarget) return; // tecla num botão de dentro é dele, não do card
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(e); }
        },
      }
    : {};

  return (
    <motion.div
      data-mov=""
      className={`card card-vivo ${interativo ? 'cursor-pointer' : ''} ${className}`}
      onClick={onClick}
      whileTap={interativo && !reduzir ? { scale: 0.98 } : undefined}
      transition={MOLA.toque}
      {...teclado}
      {...resto}
    >
      {children}
    </motion.div>
  );
}
