/** Peças pequenas do Planejar: escolha em botões, campo de número e botões − e +. */
import React, { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { lerNumero, numeroBR } from '../../lib/planejar';
import Pressable from '../movimento/Pressable';
import IconeCultura from '../IconeCultura';

/** Botões de escolha (um marcado). `opcoes`: [{ id, texto, cultura }]. */
export function Escolha({ opcoes, valor, onMudar, rotulo }) {
  return (
    <div role="group" aria-label={rotulo} className="flex flex-wrap gap-2">
      {opcoes.map(o => {
        const on = o.id === valor;
        return (
          <Pressable key={o.id} onClick={() => onMudar(o.id)} aria-pressed={on}
            className="min-h-11 px-3.5 rounded-xl flex items-center gap-1.5 text-[14px] font-semibold max-w-full"
            style={{
              background: on ? 'var(--color-accent-100)' : 'var(--color-card)',
              border: `1.5px solid ${on ? 'var(--color-accent-700)' : 'var(--color-border-button-default)'}`,
              color: on ? 'var(--color-accent-800)' : 'var(--color-text-primary)',
            }}>
            {o.cultura && <IconeCultura id={o.cultura} tamanho="22" />}<span className="truncate">{o.texto}</span>
          </Pressable>
        );
      })}
    </div>
  );
}

/**
 * Campo de número. Vazio mostra em cinza o valor que a conta está usando;
 * apagar volta a ele. `valor` = só o que a pessoa ajustou.
 */
export function CampoNumero({ rotulo, valor, padrao, prefixo, sufixo, nota, alerta, onMudar }) {
  const [texto, setTexto] = useState(null); // null = fora do campo
  const milhar = !(padrao < 100); // "2.000" num campo de quilos é dois mil; em preço ou metro é decimal
  return (
    <label className="block min-w-0">
      <span className="block text-[13px] font-semibold text-foreground mb-1">{rotulo}</span>
      <span className="flex items-center rounded-xl px-3 min-h-12" style={{ background: 'var(--color-neutral-100)', border: '1px solid var(--color-border-button-default)' }}>
        {prefixo && <span className="text-[14px] text-muted-foreground mr-1.5">{prefixo}</span>}
        <input inputMode="decimal" className="border-0 bg-transparent flex-1 min-w-0 w-full text-[16px] font-semibold text-foreground outline-none p-0 placeholder:font-normal placeholder:text-muted-foreground placeholder:opacity-100"
          value={texto ?? numeroBR(valor, 3)} placeholder={numeroBR(padrao, padrao >= 100 ? 0 : 3)}
          onFocus={() => setTexto(numeroBR(valor, 3).replace(/\./g, ''))}
          onChange={e => { setTexto(e.target.value); onMudar(lerNumero(e.target.value, milhar)); }}
          onBlur={() => setTexto(null)} />
        {sufixo && <span className="text-[13px] text-muted-foreground ml-1.5 flex-shrink-0">{sufixo}</span>}
      </span>
      {(alerta || nota) && (
        <span className={`block text-[12px] mt-1 leading-snug ${alerta ? 'font-semibold' : 'text-muted-foreground'}`}
          style={alerta ? { color: 'var(--color-orange-800)' } : undefined}>{alerta || nota}</span>
      )}
    </label>
  );
}

/** Tamanho do plantio: − [número] + e embaixo o que ele representa. */
export function Tamanho({ valor, unidade, sub, onMudar, passo }) {
  const [texto, setTexto] = useState(null);
  const botao = 'w-12 h-12 flex-shrink-0 rounded-2xl flex items-center justify-center card tecla-cartao';
  return (
    <div className="flex items-center justify-between gap-3 mt-2">
      <Pressable onClick={() => onMudar(passo(valor, -1))} aria-label="Diminuir" className={botao} style={{ color: 'var(--color-accent-700)' }}><Minus size={22} aria-hidden="true" /></Pressable>
      <div className="flex-1 min-w-0 text-center">
        <label className="flex items-baseline justify-center gap-1.5">
          <input inputMode="decimal" aria-label={`Quanto vai plantar (${unidade})`}
            className="border-0 bg-transparent text-right text-[28px] font-bold text-foreground outline-none p-0"
            style={{ width: `${Math.max(1, (texto ?? numeroBR(valor)).length) + 0.6}ch`, fontSize: 28 }}
            value={texto ?? numeroBR(valor)}
            onFocus={() => setTexto(numeroBR(valor).replace(/\./g, ''))}
            onChange={e => { setTexto(e.target.value); const n = lerNumero(e.target.value); if (n > 0) onMudar(n); }}
            onBlur={() => setTexto(null)} />
          <span className="text-[20px] font-bold text-foreground">{unidade}</span>
        </label>
        <p className="text-[13.5px] text-muted-foreground">{sub}</p>
      </div>
      <Pressable onClick={() => onMudar(passo(valor, 1))} aria-label="Aumentar" className={botao} style={{ color: 'var(--color-accent-700)' }}><Plus size={22} aria-hidden="true" /></Pressable>
    </div>
  );
}
