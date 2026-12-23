/** Recipiente — saco, frasco ou caixote que mostra quanto sobrou do produto. */
import React, { useId } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { nivelDe, recipienteDe, situacaoDe, textoSaldo } from '../../lib/prateleira';
import { MOLA } from '../../lib/movimento';

const FORMA = {
  saco:    { d: 'M20 9h32l-5 11c9 9 14 24 12 47q-1 9-10 9H23q-9 0-10-9c-2-23 3-38 12-47z', topo: 20, base: 76 },
  frasco:  { d: 'M27 5h18v10h-3v5c9 2 13 7 13 15v33q0 8-8 8H25q-8 0-8-8V35c0-8 4-13 13-15v-5h-3z', topo: 20, base: 76 },
  caixote: { d: 'M10 30h52q3 0 3 3v40q0 3-3 3H10q-3 0-3-3V33q0-3 3-3z', topo: 30, base: 76 },
};
const COR = { tem: 'var(--color-accent-500)', acabando: 'var(--color-amber-500)', acabou: 'var(--color-red-600)' };

export default function Recipiente({ insumo, tamanho = 84 }) {
  const id = useId();
  const reduzir = useReducedMotion();
  const tipo = recipienteDe(insumo.unidade);
  const { d, topo, base } = FORMA[tipo];
  const situacao = situacaoDe(insumo);
  const nivel = nivelDe(insumo);
  // um restinho sempre aparece: 1% não pode parecer vazio
  const altura = nivel > 0 ? Math.max(4, (base - topo) * nivel) : 0;
  const cor = situacao === 'tem' && tipo === 'frasco' ? 'var(--color-blue-500)' : COR[situacao];

  return (
    <svg viewBox="0 0 72 80" width={tamanho * 0.9} height={tamanho} className="block" role="img" aria-label={textoSaldo(insumo)}>
      <clipPath id={id}><path d={d} /></clipPath>
      <path d={d} style={{ fill: 'var(--color-neutral-100)' }} />
      <g clipPath={`url(#${id})`}>
        <motion.rect x="0" width="72" height="80" style={{ fill: cor }}
          initial={reduzir ? false : { y: 80 }} animate={{ y: base - altura }} transition={reduzir ? { duration: 0 } : MOLA.entrada} />
        {tipo === 'caixote' && <path d="M0 45h72M0 60h72" fill="none" strokeWidth="2.5" style={{ stroke: 'var(--color-background)' }} opacity="0.55" />}
      </g>
      <path d={d} fill="none" strokeWidth="2.5" strokeLinejoin="round"
        style={{ stroke: situacao === 'tem' ? 'var(--color-neutral-400)' : COR[situacao] }} />
      {tipo === 'saco' && <path d="M25 20h22" fill="none" strokeWidth="2.5" strokeLinecap="round" style={{ stroke: situacao === 'tem' ? 'var(--color-neutral-400)' : COR[situacao] }} />}
      {tipo === 'caixote' && (
        <g fill="none" strokeWidth="3" strokeLinecap="round" style={{ stroke: situacao === 'acabou' ? 'var(--color-neutral-400)' : 'var(--color-accent-600)' }}>
          <path d="M22 28V17M22 21q-7 0-8-7M22 19q7 0 8-7M50 28V17M50 21q-7 0-8-7M50 19q7 0 8-7" />
        </g>
      )}
    </svg>
  );
}
