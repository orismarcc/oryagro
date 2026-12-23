/**
 * LinhaInicio — linha curta do Início: ícone colorido, título e um resumo.
 * Sem `aberto` leva a outra tela (seta para o lado); com `aberto` abre/fecha
 * o que vier abaixo dela (seta para baixo que gira). O cartão (`card`) é de quem usa.
 */
import React from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

export default function LinhaInicio({ Icon, tom = 'accent', titulo, sub, onClick, aberto, destaque = false, className = '' }) {
  const abre = typeof aberto === 'boolean';
  return (
    <button type="button" onClick={onClick} aria-expanded={abre ? aberto : undefined}
      className={`w-full flex items-center gap-3 px-3.5 py-3 text-left ${className}`}>
      <span className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
        style={{ background: `var(--color-${tom}-50)`, color: `var(--color-${tom}-700)` }}>
        <Icon size={19} aria-hidden="true" />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-[14.5px] font-bold leading-snug"
          style={{ color: destaque ? `var(--color-${tom}-800)` : 'var(--color-text-primary)' }}>{titulo}</span>
        {sub && <span className="block text-[12px] text-muted-foreground truncate mt-0.5">{sub}</span>}
      </span>
      {abre
        ? <ChevronDown size={17} aria-hidden="true" className={`flex-shrink-0 text-muted-foreground transition-transform duration-300 ${aberto ? 'rotate-180' : ''}`} />
        : <ChevronRight size={17} aria-hidden="true" className="flex-shrink-0 text-muted-foreground" />}
    </button>
  );
}
