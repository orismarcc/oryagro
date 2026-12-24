/** FiltroDinheiro — um botão só com o que está sendo mostrado; tocar abre as escolhas. */
import React, { useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import JanelaBaixo from '../movimento/JanelaBaixo';
import Pressable from '../movimento/Pressable';
import { FILTRO_VAZIO } from '../../lib/contaLote';

const BRAND = 'var(--color-accent-700)';

function Grupo({ titulo, opcoes, valor, onEscolher }) {
  return (
    <fieldset className="mb-4">
      <legend className="text-[13px] font-bold text-foreground mb-2">{titulo}</legend>
      <div className="flex flex-wrap gap-2">
        {opcoes.map((o) => {
          const ativo = String(valor) === String(o.v);
          return (
            <Pressable key={o.v} aria-pressed={ativo} onClick={() => onEscolher(o.v)}
              className="min-h-11 px-4 rounded-full text-[13.5px] font-semibold"
              style={ativo ? { background: 'var(--color-accent-50)', color: BRAND, boxShadow: `inset 0 0 0 2px ${BRAND}` }
                : { background: 'var(--color-neutral-100)', color: 'var(--color-neutral-700)' }}>
              {o.lbl}
            </Pressable>
          );
        })}
      </div>
    </fieldset>
  );
}

export default function FiltroDinheiro({ filtro, onMudar, periodos = [], propriedades = [], culturas = [] }) {
  const [aberta, setAberta] = useState(false);
  const mudar = (patch) => onMudar({ ...filtro, ...patch });
  const nome = (lista, v) => lista.find((x) => String(x.v) === String(v))?.lbl;
  const escolhas = [
    filtro.periodo && (filtro.modo === 'safra' ? `Safra ${filtro.periodo}` : filtro.periodo),
    filtro.propriedade && nome(propriedades, filtro.propriedade),
    filtro.cultura && nome(culturas, filtro.cultura),
  ].filter(Boolean);
  const todos = (lbl, lista) => [{ v: '', lbl }, ...lista];

  return (
    <>
      <div className="flex items-center gap-1">
        <Pressable onClick={() => setAberta(true)} aria-haspopup="dialog"
          className="card min-h-11 max-w-full px-4 flex items-center gap-2 text-[13px] font-semibold text-foreground">
          <SlidersHorizontal size={16} aria-hidden="true" className="flex-shrink-0" style={{ color: BRAND }} />
          <span className="truncate">{escolhas.length ? escolhas.join(' · ') : 'Mostrando tudo'}</span>
        </Pressable>
        {escolhas.length > 0 && (
          <Pressable onClick={() => onMudar({ ...FILTRO_VAZIO, modo: filtro.modo })} aria-label="Mostrar tudo de novo"
            className="w-11 h-11 flex-shrink-0 flex items-center justify-center rounded-full text-muted-foreground">
            <X size={18} aria-hidden="true" />
          </Pressable>
        )}
      </div>

      <JanelaBaixo aberta={aberta} onFechar={() => setAberta(false)} titulo="O que mostrar">
        <div className="pt-2">
          <Grupo titulo="Contar por" valor={filtro.modo} onEscolher={(modo) => mudar({ modo, periodo: '' })}
            opcoes={[{ v: 'ano', lbl: 'Ano (jan a dez)' }, { v: 'safra', lbl: 'Safra (jul a jun)' }]} />
          <Grupo titulo="Período" valor={filtro.periodo} onEscolher={(periodo) => mudar({ periodo })}
            opcoes={todos('Tudo', periodos.map((p) => ({ v: p, lbl: filtro.modo === 'safra' ? `Safra ${p}` : p })))} />
          {propriedades.length > 1 && (
            <Grupo titulo="Propriedade" valor={filtro.propriedade} onEscolher={(propriedade) => mudar({ propriedade })}
              opcoes={todos('Todas', propriedades)} />
          )}
          {culturas.length > 1 && (
            <Grupo titulo="Cultura" valor={filtro.cultura} onEscolher={(cultura) => mudar({ cultura })}
              opcoes={todos('Todas', culturas)} />
          )}
          <Pressable tecla tamanho="grande" onClick={() => setAberta(false)}
            className="w-full rounded-xl text-[15px] font-bold text-white" style={{ background: BRAND }}>
            Ver
          </Pressable>
        </div>
      </JanelaBaixo>
    </>
  );
}
