/**
 * PlanejarPage — três perguntas: Vale a pena plantar? · O que dá mais? · Quanto usar?
 * As duas primeiras usam a MESMA conta (`calcularSimulacao`), com os ajustes da pessoa
 * e os preços que ela já pagou; a terceira lê o guia do lote.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useVoltar } from '../hooks/useVoltar';
import { ArrowLeft, ChevronRight, CircleDollarSign, Droplet, Scale } from 'lucide-react';
import { CULTURAS } from '../data/culturas';
import { usePlanejar } from '../hooks/usePlanejar';
import { linhaComparar, mudarAjuste } from '../lib/planejar';
import { centroid, geojsonToPoints } from '../lib/geo';
import BarraCultura from './planejar/BarraCultura';
import OQueDaMais from './planejar/OQueDaMais';
import QuantoUsar from './planejar/QuantoUsar';
import ValePena from './planejar/ValePena';
import ListaEscalonada, { ListaItem } from './movimento/ListaEscalonada';
import Pressable from './movimento/Pressable';

const TELAS = {
  vale: { titulo: 'Vale a pena plantar?', sub: 'Quanto gasta e quanto sobra', Icon: CircleDollarSign },
  mais: { titulo: 'O que dá mais?', sub: 'Suas culturas lado a lado, em 1 ha', Icon: Scale },
  usar: { titulo: 'Quanto usar?', sub: 'Dose por planta e total do lote', Icon: Droplet },
};

export default function PlanejarPage({ onBack, lotes = [], inicial = null, onCriarLote }) {
  const { ajustes, pagos, guardarAjustes } = usePlanejar();
  const ativos = useMemo(() => lotes.filter(l => l.status !== 'concluido' && CULTURAS[l.cultura_id]), [lotes]);
  const minhas = useMemo(() => [...new Set(ativos.map(l => l.cultura_id))], [ativos]);
  const [tela, setTela] = useState(inicial ? 'vale' : null);
  const [veioDe, setVeioDe] = useState(null);
  const [escolhida, setEscolhida] = useState(inicial);
  const culturaId = escolhida || minhas[0] || 'maracuja';
  const topo = useRef(null);

  useEffect(() => { topo.current?.closest('main')?.scrollTo?.(0, 0); }, [tela]);

  const centro = useMemo(() => {
    const c = centroid(ativos.flatMap(l => geojsonToPoints(l.geojson)));
    if (c) return c;
    const l = ativos.find(x => x.latitude != null && x.longitude != null);
    return l ? { lat: Number(l.latitude), lng: Number(l.longitude) } : null;
  }, [ativos]);

  const voltar = () => { if (!tela) onBack(); else { setTela(veioDe); setVeioDe(null); } };
  const abrir = (t) => { setVeioDe(null); setTela(t); };
  useVoltar(!!tela, voltar, { tipo: 'secao', niveis: veioDe ? 2 : 1 });
  const previa = minhas.map(id => linhaComparar(CULTURAS[id], { ajustes: ajustes[id], pagos: pagos[id] })).sort((a, b) => b.porMes - a.porMes).slice(0, 3);
  const maior = Math.max(1, ...previa.map(l => Math.abs(l.porMes)));

  return (
    <div ref={topo} className="min-h-screen bg-background">
      <div className="gradient-hero px-4 pb-3" style={{ paddingTop: 'var(--hero-pad-top)' }}>
        <div className="max-w-2xl mx-auto flex items-center gap-1.5">
          <Pressable onClick={voltar} aria-label="Voltar" className="-ml-2 w-11 h-11 flex-shrink-0 flex items-center justify-center rounded-full text-white"><ArrowLeft size={21} aria-hidden="true" /></Pressable>
          <div className="flex-1 min-w-0">
            <h1 className="text-white text-[20px] font-bold leading-tight truncate">{tela ? TELAS[tela].titulo : 'Planejar'}</h1>
            <p className="text-white/65 text-[13px] truncate">{tela ? 'Planejar' : 'Antes de plantar e de adubar'}</p>
          </div>
        </div>
      </div>

      <div className="px-4 pt-4 max-w-2xl mx-auto" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 110px)' }}>
        {!tela && (
          <ListaEscalonada className="flex flex-col gap-3">
            {Object.entries(TELAS).map(([id, { titulo, sub, Icon }], i) => (
              <ListaItem key={id} indice={i}>
                <Pressable onClick={() => abrir(id)} className="card tecla-cartao w-full p-4 text-left">
                  <span className="flex items-center gap-3">
                    <span className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: 'var(--color-accent-50)', color: 'var(--color-accent-700)' }}><Icon size={23} aria-hidden="true" /></span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[17px] font-bold text-foreground leading-tight">{titulo}</span>
                      <span className="block text-[13px] text-muted-foreground mt-0.5">{id === 'mais' && !minhas.length ? 'As culturas lado a lado' : sub}</span>
                    </span>
                    <ChevronRight size={18} aria-hidden="true" className="flex-shrink-0 text-muted-foreground" />
                  </span>
                  {id === 'mais' && previa.length > 0 && <span className="flex flex-col gap-3 mt-4">{previa.map(l => <BarraCultura key={l.cultura.id} linha={l} maior={maior} />)}</span>}
                </Pressable>
              </ListaItem>
            ))}
          </ListaEscalonada>
        )}
        {tela === 'vale' && (
          <ValePena culturaId={culturaId} minhas={minhas} ajustes={ajustes} pagos={pagos} guardarAjustes={guardarAjustes} centro={centro} onEscolher={setEscolhida} onCriarLote={onCriarLote} />
        )}
        {tela === 'mais' && (
          <OQueDaMais minhas={minhas} ajustes={ajustes} pagos={pagos}
            onAbrirConta={(id, tamanho) => {
              const [[k, v]] = Object.entries(tamanho);
              guardarAjustes(id, mudarAjuste(ajustes[id], k, v)); // a conta abre no tamanho comparado
              setEscolhida(id); setVeioDe('mais'); setTela('vale');
            }} />
        )}
        {tela === 'usar' && <QuantoUsar lotes={ativos} />}
      </div>
    </div>
  );
}
