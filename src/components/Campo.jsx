/** Campo de texto padrão: rótulo em cima, 48 px de altura, e "olho" quando é senha. */
import React, { useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export default function Campo({ rotulo, valor, onMudar, tipo = 'text', nota, area = false, ...resto }) {
  const id = useId();
  const [ver, setVer] = useState(false);
  const senha = tipo === 'password';
  const Tag = area ? 'textarea' : 'input';
  return (
    <div>
      <label htmlFor={id} className="block text-[14px] font-semibold text-foreground mb-1.5">{rotulo}</label>
      <div className="relative">
        <Tag id={id} type={area ? undefined : senha && ver ? 'text' : tipo} rows={area ? 2 : undefined}
          value={valor} onChange={e => onMudar(e.target.value)} aria-describedby={nota ? `${id}-n` : undefined}
          className={`w-full rounded-xl px-3.5 py-3 text-[16px] text-foreground outline-none ${senha ? 'pr-12' : ''} ${area ? 'resize-none' : 'min-h-12'}`}
          style={{ background: 'var(--color-background-primary-default)', border: '1px solid var(--color-border-button-default)' }} {...resto} />
        {senha && (
          <button type="button" onClick={() => setVer(v => !v)} aria-label={ver ? 'Esconder a senha' : 'Mostrar a senha'}
            className="absolute right-0.5 top-0 w-12 h-12 flex items-center justify-center text-accent-700">
            {ver ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
          </button>
        )}
      </div>
      {nota && <p id={`${id}-n`} className="text-[12.5px] text-muted-foreground mt-1">{nota}</p>}
    </div>
  );
}
