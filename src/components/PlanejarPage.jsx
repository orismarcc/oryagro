/**
 * PlanejarPage — "Planejar cultura": Simulador, Comparar culturas e a
 * Calculadora de doses numa tela só, trocadas pelas abas do topo.
 */
import React, { lazy, Suspense, useState } from 'react';
import { ChevronLeft, TrendingUp, Scale, Calculator, Loader2 } from 'lucide-react';

const SimuladorPage      = lazy(() => import('./SimuladorPage'));
const ComparacaoCulturas = lazy(() => import('./ComparacaoCulturas'));
const CalculadoraPage    = lazy(() => import('./CalculadoraPage'));

const ABAS = [
  { v: 'simular',  lbl: 'Simular',  Icon: TrendingUp },
  { v: 'comparar', lbl: 'Comparar', Icon: Scale },
  { v: 'doses',    lbl: 'Doses',    Icon: Calculator },
];

// Mesma cor do início do .gradient-hero: a faixa emenda com o topo de cada aba.
const TOPO = 'var(--color-accent-950)';

export default function PlanejarPage({ onBack, abaInicial = 'simular' }) {
  const [aba, setAba] = useState(abaInicial);
  return (
    <div className="min-h-screen bg-background">
      <div className="px-5 pb-2" style={{ background: TOPO, paddingTop: 'var(--hero-pad-top)' }}>
        <div className="flex items-center justify-between">
          {onBack ? (
            <button onClick={onBack} className="flex items-center gap-1 text-white/70 hover:text-white -ml-1">
              <ChevronLeft size={18} />
              <span className="text-[12px] font-semibold">Voltar</span>
            </button>
          ) : <span />}
          <p className="text-white/60 text-[11px] font-bold uppercase tracking-widest">Planejar cultura</p>
        </div>
        <div className="flex gap-1 rounded-xl p-1 mt-3" style={{ background: 'rgba(255,255,255,0.10)' }}>
          {ABAS.map(({ v, lbl, Icon }) => (
            <button key={v} onClick={() => setAba(v)}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-[12px] font-bold transition-colors"
              style={aba === v ? { background: 'rgba(255,255,255,0.95)', color: 'var(--color-accent-700)' } : { color: 'rgba(255,255,255,0.75)' }}>
              <Icon size={13} /> {lbl}
            </button>
          ))}
        </div>
      </div>

      <Suspense fallback={<div className="flex justify-center py-16"><Loader2 size={24} className="animate-spin text-muted-foreground" /></div>}>
        {aba === 'simular'  && <SimuladorPage />}
        {aba === 'comparar' && <ComparacaoCulturas />}
        {aba === 'doses'    && <CalculadoraPage />}
      </Suspense>
    </div>
  );
}
