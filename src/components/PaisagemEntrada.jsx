/**
 * Morros da entrada: só curvas lisas nos verdes da logo. O morro da frente tem a
 * cor do fundo da página, então o desenho termina sem linha nem corte.
 */
import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { MOLA } from '../lib/movimento';

const MORROS = [
  { d: 'M0 150C80 96 170 104 250 128S350 142 390 122V260H0Z', cor: '#a9cf7a' },
  { d: 'M0 190C70 178 130 150 220 150S340 170 390 160V260H0Z', cor: '#4fae85' },
  { d: 'M0 196C90 186 150 204 230 206S350 186 390 188V260H0Z', cor: '#1b7f62' },
];

export default function PaisagemEntrada() {
  const parado = useReducedMotion();
  return (
    <svg viewBox="0 0 390 240" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 w-full h-full" aria-hidden="true">
      <motion.circle cx="306" cy="78" r="26" fill="#f2d388"
        initial={parado ? false : { cy: 130, opacity: 0 }} animate={{ cy: 78, opacity: 1 }} transition={{ ...MOLA.entrada, delay: 0.15 }} />
      {MORROS.map((m, i) => (
        <motion.path key={m.cor} d={m.d} fill={m.cor}
          initial={parado ? false : { y: 46, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ ...MOLA.entrada, delay: 0.07 * i }} />
      ))}
      <path d="M0 226C110 208 250 234 390 214V260H0Z" fill="var(--color-background)" />
    </svg>
  );
}
