/** Botão que abre o telefone já com o número. Sem número completo não aparece. */
import React from 'react';
import { Phone } from 'lucide-react';
import { linkLigar } from '../../lib/compradores';

export default function Ligar({ telefone, nome, className = '' }) {
  const href = linkLigar(telefone);
  if (!href) return null;
  return (
    <a href={href} aria-label={`Ligar para ${nome}`} className={`card tecla-cartao min-h-12 flex items-center justify-center gap-2 text-[15px] font-bold text-foreground ${className}`}>
      <Phone size={17} aria-hidden="true" /> Ligar
    </a>
  );
}
