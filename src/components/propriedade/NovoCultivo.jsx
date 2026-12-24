/**
 * NovoCultivo — escolher o que vai plantar. Entrada única: na cultura que dura
 * anos as safras ficam dentro do mesmo lote; na de ciclo único, planta e encerra.
 */
import React from 'react';
import { CULTURAS_LIST } from '../../data/culturas';
import JanelaBaixo from '../movimento/JanelaBaixo';
import Pressable from '../movimento/Pressable';
import IconeCultura from '../IconeCultura';

const GRUPOS = [
  { tipo: 'perene', titulo: 'Dura vários anos', sub: 'As safras ficam dentro do mesmo lote.' },
  { tipo: 'anual', titulo: 'Planta, colhe e encerra', sub: 'Um ciclo só.' },
];

export default function NovoCultivo({ aberta, onFechar, onEscolher }) {
  return (
    <JanelaBaixo aberta={aberta} onFechar={onFechar} titulo="O que você vai plantar?">
      <div className="flex flex-col gap-5 pt-1 pb-2">
        {GRUPOS.map(g => (
          <section key={g.tipo}>
            <h3 className="text-[14.5px] font-bold text-foreground">{g.titulo}</h3>
            <p className="text-[12.5px] text-muted-foreground mb-2">{g.sub}</p>
            <div className="grid grid-cols-2 gap-2">
              {CULTURAS_LIST.filter(c => c.tipoCultura === g.tipo).map(c => (
                <Pressable key={c.id} tamanho="grande" onClick={() => onEscolher(c.id)}
                  className="flex items-center gap-2.5 px-3 rounded-2xl text-left"
                  style={{ background: `color-mix(in srgb, ${c.cor} 10%, transparent)`, border: `1px solid color-mix(in srgb, ${c.cor} 25%, transparent)` }}>
                  <span className="text-[20px]" aria-hidden="true"><IconeCultura id={c.id} /></span>
                  <span className="text-[14px] font-semibold text-foreground leading-tight">{c.nome}</span>
                </Pressable>
              ))}
            </div>
          </section>
        ))}
      </div>
    </JanelaBaixo>
  );
}
