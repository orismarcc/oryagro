// src/components/movimento/ListaEscalonada.jsx
import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { variantesEntrada } from '../../lib/movimento';

/** Lista cujos itens entram em sequência. Use `<ListaItem indice={i}>` dentro. */
export default function ListaEscalonada({ className = '', children, ...resto }) {
  return (
    <motion.div className={className} initial="oculto" animate="visivel" {...resto}>
      {children}
    </motion.div>
  );
}

// O item anima sozinho (initial/animate próprios): se dependesse do pai, um item que
// chega depois, dentro de outro `motion` novo, ficaria invisível.
export function ListaItem({ indice = 0, className = '', children, ...resto }) {
  const reduzir = useReducedMotion();
  return (
    <motion.div
      className={className}
      variants={variantesEntrada(reduzir)}
      custom={indice}
      initial="oculto"
      animate="visivel"
      {...resto}
    >
      {children}
    </motion.div>
  );
}
