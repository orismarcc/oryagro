/**
 * IconeCultura — desenho da cultura (fruta, folha ou raiz). Acompanha o tamanho
 * da letra em volta; `tamanho` fixa outro. Dentro de um <svg>, use x e y.
 */
import React, { useId } from 'react';
import { ICONES_CULTURAS } from '../data/iconesCulturas';

const BROTO = '<path d="M32 58V30" stroke="#3f8f4b" stroke-width="5" stroke-linecap="round"/><path d="M32 36C32 20 44 12 58 13C58 28 47 37 32 36Z" fill="#5fb35f"/><path d="M32 42C32 28 20 21 6 23C7 36 18 44 32 42Z" fill="#3f8f4b"/>';

export default function IconeCultura({ id, tamanho = '1.3em', x, y, className = '' }) {
  const prefixo = useId().replace(/[^\w-]/g, '');
  const html = (ICONES_CULTURAS[id] || BROTO).replaceAll('~', prefixo);
  return (
    <svg viewBox="0 0 64 64" width={tamanho} height={tamanho} x={x} y={y} fill="none" aria-hidden="true" focusable="false"
      className={`inline-block flex-shrink-0 ${className}`} style={{ verticalAlign: '-0.28em' }}
      dangerouslySetInnerHTML={{ __html: html }} />
  );
}
