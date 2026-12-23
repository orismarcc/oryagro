// src/components/movimento/NumeroAnimado.jsx
import React, { useEffect, useRef } from 'react';
import { animate, useReducedMotion } from 'framer-motion';

/**
 * Número que "conta" até o valor (efeito de contagem), reanimando a cada
 * mudança. `formatar` recebe o número e devolve o texto.
 */
export default function NumeroAnimado({ valor, formatar = (v) => String(Math.round(v)), duracao = 0.9, className, style }) {
  const ref = useRef(null);
  const anterior = useRef(0);
  const reduzir = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const alvo = Number.isFinite(valor) ? valor : 0;
    if (reduzir) {
      el.textContent = formatar(alvo);
      anterior.current = alvo;
      return undefined;
    }
    const ctrl = animate(anterior.current, alvo, {
      duration: duracao,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => { el.textContent = formatar(v); },
    });
    anterior.current = alvo;
    return () => ctrl.stop();
  }, [valor, formatar, duracao, reduzir]);

  return <span ref={ref} className={className} style={style}>{formatar(Number.isFinite(valor) ? valor : 0)}</span>;
}
