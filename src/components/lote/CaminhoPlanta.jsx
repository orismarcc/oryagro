/**
 * CaminhoPlanta — o caminho do lote, do plantio à 1ª colheita, com a planta
 * andando até onde está hoje. `mini` = versão do cartão na lista (só a linha).
 */
import React, { useEffect } from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion';
import { criarCurva } from '../../lib/caminhoLote';
import { DUR } from '../../lib/movimento';
import IconeCultura from '../IconeCultura';

const GRANDE = { largura: 340, altura: 86, margem: 21 };
const MINI = { largura: 300, altura: 30, margem: 9 };
const CURVA = { grande: criarCurva(GRANDE), mini: criarCurva(MINI) };

export default function CaminhoPlanta({ caminho, cor, culturaId, mini = false }) {
  const reduzir = useReducedMotion();
  const medida = mini ? MINI : GRANDE;
  const curva = mini ? CURVA.mini : CURVA.grande;
  const pos = useMotionValue(reduzir ? caminho.pos : 0);
  const x = useTransform(pos, v => curva.ponto(v).x);
  const y = useTransform(pos, v => curva.ponto(v).y);

  useEffect(() => {
    if (reduzir) { pos.set(caminho.pos); return undefined; }
    const a = animate(pos, caminho.pos, { duration: DUR.lenta * 2, ease: [0.16, 1, 0.3, 1] });
    return () => a.stop();
  }, [caminho.pos, reduzir, pos]);

  const grosso = mini ? 4 : 7;
  const fim = curva.ponto(1);
  return (
    <svg viewBox={`0 0 ${medida.largura} ${medida.altura}`} className="block w-full overflow-visible" role="img"
      aria-label={`${caminho.fase}. ${caminho.falta || ''}`}>
      <path d={curva.d} fill="none" strokeWidth={grosso} strokeLinecap="round" style={{ stroke: 'var(--color-neutral-300)' }} />
      <motion.path d={curva.d} fill="none" strokeWidth={grosso} strokeLinecap="round" stroke={cor} style={{ pathLength: pos }} />
      {!mini && caminho.paradas.map(p => {
        const c = curva.ponto(p.pos);
        return <circle key={p.pos} cx={c.x} cy={c.y} r="5.5" strokeWidth="3" stroke={p.passada ? cor : undefined}
          style={{ fill: 'var(--color-card)', ...(p.passada ? {} : { stroke: 'var(--color-neutral-300)' }) }} />;
      })}
      {caminho.pos < 1 && (
        <circle cx={fim.x} cy={fim.y} r={mini ? 5 : 9} strokeWidth={mini ? 2 : 3}
          style={{ fill: 'var(--color-card)', stroke: 'var(--color-neutral-300)' }} />
      )}
      <motion.g style={{ x, y }}>
        <circle r={mini ? 8 : 18} strokeWidth={mini ? 2 : 3} stroke={cor} style={{ fill: 'var(--color-card)' }} />
        <IconeCultura id={culturaId} tamanho={mini ? 11.5 : 26} x={mini ? -5.75 : -13} y={mini ? -5.75 : -13} />
      </motion.g>
    </svg>
  );
}
