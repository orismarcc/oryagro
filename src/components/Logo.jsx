import React, { useId } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { MOLA } from '../lib/movimento';

/**
 * Logo OryAgro "Semente de lotes" (dez/2026): uma semente dividida em três
 * talhões — a propriedade dividida em lotes. Mesmo desenho de `public/logo.svg`
 * (ícones PNG gerados por `scripts/gerar-icones.mjs`).
 *
 * @param {object} props
 * @param {number} [props.size=40]
 * @param {boolean} [props.animada=false] talhões encaixam um a um (abertura)
 * @param {boolean} [props.comNome=false] mostra "OryAgro" ao lado
 * @param {string} [props.className]
 * @param {object} [props.style]
 * @param {string} [props.alt='OryAgro']
 */
const SEMENTE = 'M55 11 Q60 5 65 11 C80 28 101 54 101 76 A41 41 0 0 1 19 76 C19 54 40 28 55 11 Z';
// Os talhões compartilham as curvas das divisas, então não sobra fresta entre eles.
const TALHOES = [
  { d: 'M10 0 L10 74 C40 74 72 66 112 44 L112 0 Z', cor: '#97C459' },
  { d: 'M10 74 C25 74 40.5 72 57.25 67.25 C63 84 64 104 56 124 L10 124 Z', cor: '#1D9E75' },
  { d: 'M112 44 C92 55 74 62.5 57.25 67.25 C63 84 64 104 56 124 L112 124 Z', cor: '#0F6E56' },
];
const DIVISAS = ['M10 74 C40 74 72 66 112 44', 'M57.25 67.25 C63 84 64 104 56 124'];

export default function Logo({ size = 40, animada = false, comNome = false, className = '', style = {}, alt = 'OryAgro' }) {
  const id = useId().replace(/:/g, '');
  const reduzir = useReducedMotion();
  const anima = animada && !reduzir;

  const desenho = (
    <svg
      viewBox="0 0 120 120"
      width={size}
      height={size}
      role="img"
      aria-label={alt}
      className={comNome ? 'flex-shrink-0' : `select-none ${className}`}
      style={comNome ? undefined : { display: 'block', ...style }}
    >
      <defs>
        <clipPath id={`oa-semente-${id}`}><path d={SEMENTE} /></clipPath>
      </defs>
      <g clipPath={`url(#oa-semente-${id})`}>
        {TALHOES.map((t, i) => (
          <motion.path
            key={i}
            d={t.d} fill={t.cor}
            style={{ transformBox: 'fill-box', transformOrigin: '50% 50%' }}
            initial={anima ? { scale: 0.4, opacity: 0 } : false}
            animate={{ scale: 1, opacity: 1 }}
            transition={anima ? { ...MOLA.entrada, delay: 0.12 * i } : { duration: 0 }}
          />
        ))}
        <motion.g
          initial={anima ? { opacity: 0 } : false}
          animate={{ opacity: 1 }}
          transition={anima ? { delay: 0.4, duration: 0.3 } : { duration: 0 }}
        >
          {DIVISAS.map((d) => (
            <path key={d} d={d} fill="none" stroke="#EAF3DE" strokeWidth="7" />
          ))}
        </motion.g>
      </g>
    </svg>
  );

  if (!comNome) return desenho;

  return (
    <span className={`inline-flex items-center gap-2 select-none ${className}`} style={style}>
      {desenho}
      <span className="font-semibold leading-none tracking-tight" style={{ fontSize: Math.round(size * 0.55) }}>
        <span style={{ color: 'var(--color-accent-800)' }}>Ory</span>
        <span style={{ color: 'var(--color-accent-600)' }}>Agro</span>
      </span>
    </span>
  );
}
