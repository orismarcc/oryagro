/**
 * PropriedadesPage — lista para escolher a propriedade. Com uma só, o Mais abre
 * direto nela (App.navegarMais) e esta tela nem aparece. Editar e excluir ficam
 * dentro da propriedade, nos três pontos.
 */
import React, { useEffect, useState } from 'react';
import { ArrowLeft, Map as MapIcon, Plus } from 'lucide-react';
import { loadPropriedades, loadTodosLotes } from '../hooks/useSupabaseSync';
import { useFarm } from '../context/FarmContext';
import PropriedadeResumoCard from './PropriedadeResumoCard';
import FormPropriedade from './propriedade/FormPropriedade';
import { ListaItem } from './movimento/ListaEscalonada';
import Pressable from './movimento/Pressable';

export default function PropriedadesPage({ onBack, onSelectPropriedade, onCriada }) {
  const { refreshMemberships } = useFarm();
  const [propriedades, setPropriedades] = useState(null);
  const [lotes, setLotes] = useState([]);
  const [nova, setNova] = useState(false);

  useEffect(() => {
    let cancel = false;
    Promise.all([loadPropriedades(), loadTodosLotes(300).catch(() => [])]).then(([ps, ls]) => {
      if (cancel) return;
      setLotes(ls || []);
      setPropriedades(ps);
    });
    return () => { cancel = true; };
  }, []);

  const n = propriedades?.length ?? 0;
  return (
    <div className="min-h-screen bg-background">
      <div className="gradient-hero px-4 pb-3" style={{ paddingTop: 'var(--hero-pad-top)' }}>
        <div className="max-w-2xl mx-auto flex items-center gap-1.5">
          <Pressable onClick={onBack} aria-label="Voltar" className="-ml-2 w-11 h-11 flex-shrink-0 flex items-center justify-center rounded-full text-white">
            <ArrowLeft size={21} aria-hidden="true" />
          </Pressable>
          <h1 className="text-white text-[20px] font-bold leading-tight">Propriedades</h1>
        </div>
      </div>

      <div className="px-4 pt-4 max-w-2xl mx-auto flex flex-col gap-3" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 110px)' }}>
        {!propriedades ? [1, 2].map(i => <div key={i} className="h-16 rounded-2xl bg-muted animate-pulse" />)
          : n === 0 ? (
            <Pressable onClick={() => setNova(true)} className="card tecla-cartao w-full p-6 flex flex-col items-center gap-2 text-center">
              <MapIcon size={30} aria-hidden="true" style={{ color: 'var(--color-accent-700)' }} />
              <span className="text-[16px] font-bold text-foreground">Criar a primeira propriedade</span>
              <span className="text-[13px] text-muted-foreground">É nela que ficam os seus lotes, o estoque e os gastos.</span>
            </Pressable>
          ) : (<>
            {propriedades.map((p, i) => (
              <ListaItem key={p.id} indice={i}>
                <PropriedadeResumoCard propriedade={p} lotes={lotes.filter(l => l.propriedade_id === p.id)} onClick={() => onSelectPropriedade(p)} />
              </ListaItem>
            ))}
            <Pressable tamanho="grande" onClick={() => setNova(true)} className="flex items-center justify-center gap-1.5 text-[14.5px] font-bold" style={{ color: 'var(--color-accent-700)' }}>
              <Plus size={18} aria-hidden="true" /> Nova propriedade
            </Pressable>
          </>)}
      </div>

      <FormPropriedade aberta={nova} onFechar={() => setNova(false)}
        onSalvo={async (p) => { setNova(false); await refreshMemberships(); onCriada(p); }} />
    </div>
  );
}
