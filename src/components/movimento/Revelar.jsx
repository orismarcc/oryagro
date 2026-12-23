// src/components/movimento/Revelar.jsx
import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { variantesEntrada } from '../../lib/movimento';

/** Bloco que entra (sobe e aparece) quando chega na tela — uma vez só. */
export default function Revelar({ className = '', children, ...resto }) {
  const reduzir = useReducedMotion();
  return (
    <motion.div
      className={className}
      variants={variantesEntrada(reduzir)}
      initial="oculto"
      whileInView="visivel"
      viewport={{ once: true, margin: '0px 0px -40px 0px' }}
      {...resto}
    >
      {children}
    </motion.div>
  );
}
