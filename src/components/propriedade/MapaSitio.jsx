/** MapaSitio — os terrenos dos lotes desenhados juntos; tocar num terreno abre o lote. */
import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { CULTURAS } from '../../data/culturas';
import { DUR, MOLA, atrasoItem } from '../../lib/movimento';
import IconeCultura from '../IconeCultura';

const fmtHa = (v) => `${Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ha`;

export default function MapaSitio({ desenho, onAbrir }) {
  const reduzir = useReducedMotion();
  const { largura, altura, lotes } = desenho;
  return (
    <div className="card overflow-hidden" style={{ background: 'var(--color-neutral-100)' }}>
      <svg viewBox={`0 0 ${largura} ${altura}`} className="block w-full" role="group" aria-label="Mapa do sítio">
        {/* leiras do terreno, só de fundo */}
        <g aria-hidden="true" opacity="0.4" style={{ stroke: 'var(--color-neutral-200)' }} strokeWidth="9">
          {Array.from({ length: Math.ceil((largura + 80) / 44) }, (_, i) => (
            <path key={i} d={`M${i * 44 - 80} ${altura + 5} L${i * 44} -5`} />
          ))}
        </g>
        {lotes.map(({ lote, pontos, cx, cy, cabeTexto }, i) => {
          const cultura = CULTURAS[lote.cultura_id];
          const cor = cultura?.cor || '#009966';
          const area = parseFloat(lote.area_ha) > 0 ? fmtHa(lote.area_ha) : null;
          const abrir = () => onAbrir(lote);
          return (
            <motion.g key={lote.id} role="button" tabIndex={0} className="cursor-pointer outline-offset-2"
              aria-label={`Abrir ${lote.nome}${area ? `, ${area}` : ''}`}
              onClick={abrir}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrir(); } }}
              initial={reduzir ? false : { opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1, transition: { ...MOLA.entrada, delay: reduzir ? 0 : atrasoItem(i) } }}
              whileTap={reduzir ? undefined : { scale: 0.96, transition: { duration: DUR.rapida } }}>
              <polygon points={pontos} fill={cor} fillOpacity="0.38" stroke={cor} strokeWidth="2.5" strokeLinejoin="round" />
              <IconeCultura id={lote.cultura_id} tamanho={cabeTexto ? 27 : 19} x={cx - (cabeTexto ? 13.5 : 9.5)} y={cy - (cabeTexto && area ? 24 : cabeTexto ? 13.5 : 9.5)} />
              {cabeTexto && area && (
                <text x={cx} y={cy + 14} textAnchor="middle" fontSize="12.5" fontWeight="700" aria-hidden="true"
                  style={{ fill: 'var(--color-text-primary)' }}>{area}</text>
              )}
            </motion.g>
          );
        })}
      </svg>
    </div>
  );
}
