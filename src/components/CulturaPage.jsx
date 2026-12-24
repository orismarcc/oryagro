import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Plus, FlaskConical, CalendarDays, Droplets, Clock } from 'lucide-react';
import LotesPage from './LotesPage';
import ManejoAdubacao from './ManejoAdubacao';
import GuiaCultura from './GuiaCultura';
import { loadLotes } from '../hooks/useSupabaseSync';
import IconeCultura from './IconeCultura';

const TABS = [
  { value: 'lotes',      label: 'Novo lote',  Icon: Plus },
  { value: 'manejo',     label: 'Manejo',      Icon: FlaskConical },
  // Guia = cronograma de REFERÊNCIA da cultura (o que o guia técnico recomenda).
  // O cronograma do lote é registro do produtor (LotePage → aba Cronograma).
  { value: 'cronograma', label: 'Guia',        Icon: CalendarDays },
];

const GLASS_STATS = (c) => [
  { Icon: FlaskConical, label: 'Solo',  value: c.soloTipo },
  { Icon: Clock,        label: 'Ciclo', value: c.ciclo },
  { Icon: Droplets,     label: 'Água',  value: c.necessidadeHidrica },
];

export default function CulturaPage({ cultura, onBack, autoOpenLoteForm = false, propriedadeId = null, initialTab = 'lotes', onLoteCriado = null, medidas = null, loteInicial = null, onLoteAtualizado = null }) {
  const [tab, setTab] = useState(initialTab);
  const [sobre, setSobre] = useState(!loteInicial); // vindo do lote, o guia fica logo à mão
  // "Novo lote" só aparece quando a tela foi aberta para cadastrar; pelo lote abre só o guia.
  const abas = autoOpenLoteForm ? TABS : TABS.filter(t => t.value !== 'lotes');
  const isCampo = cultura.tipo === 'campo';

  // ── Shared calculator state (used by LotesPage and ManejoAdubacao) ──
  // `medidas` (do Planejar) já traz a área e os espaçamentos da conta.
  const [calc, setCalc] = useState(
    medidas?.calc ?? (isCampo
      ? { area: 1, linhas: cultura.espacamento.linhas, plantas: cultura.espacamento.plantas,
          // fileira dupla (ex.: abacaxi): distância entre as 2 linhas da dupla; '0' = simples
          dupla: cultura.fileiraDupla?.entreLinhas ?? '' }
      : {
          comprimento: cultura.canteiro.comprimento,
          largura: cultura.canteiro.largura,
          linhas: cultura.canteiro.espacamentoLinhas,
          plantas: cultura.canteiro.espacamentoPlantas,
        })
  );

  // ── Shared lotes state (used by LotesPage and CronogramaTimeline) ──
  const [lotes, setLotes] = useState([]);

  useEffect(() => {
    loadLotes(cultura.id).then(data => setLotes(data));
  }, [cultura.id]);

  // Lote criado → abre direto nele (menos um passo para começar a anotar).
  const handleLoteAdded = (novoLote) => {
    setLotes(prev => [novoLote, ...prev]);
    onLoteCriado?.(novoLote);
  };

  return (
    <div className="min-h-screen bg-background">

      {/* ── Hero ── */}
      <div className="gradient-hero relative overflow-hidden">
        <div className="absolute pointer-events-none" style={{ top: '-30%', right: '-15%', width: '55%', height: '65%', background: `radial-gradient(circle, color-mix(in srgb, ${cultura.cor} 21%, transparent) 0%, transparent 70%)` }} />
        <div className="absolute pointer-events-none" style={{ bottom: '-20%', left: '-10%', width: '40%', height: '50%', background: `radial-gradient(circle, color-mix(in srgb, ${cultura.cor} 9%, transparent) 0%, transparent 70%)` }} />
        <div className="absolute right-0 bottom-0 select-none pointer-events-none font-display font-black leading-none overflow-hidden"
          style={{ fontSize: 'clamp(80px, 16vw, 160px)', color: cultura.cor, opacity: 0.035, letterSpacing: '-0.06em', right: '-2%', bottom: '-10%' }}>
          {cultura.nome}
        </div>

        <div className="relative z-10 px-5 pb-5" style={{ paddingTop: 'var(--hero-pad-top-no-btns)' }}>
          <button onClick={onBack} className="flex items-center gap-1.5 text-white/60 text-[14px] font-medium mb-2 min-h-11 hover:text-white transition-colors">
            <ArrowLeft size={16} aria-hidden="true" /> Voltar
          </button>

          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}
            className="flex items-start justify-between mb-3">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-2xl flex items-center justify-center border flex-shrink-0"
                style={{ background: 'rgba(255,255,255,0.15)', borderColor: 'rgba(255,255,255,0.25)', fontSize: 27 }}>
                <IconeCultura id={cultura.id} />
              </div>
              <div>
                <p className="text-white/50 text-xs italic leading-none mb-1">{cultura.nomesCientifico}</p>
                <h1 className="font-display text-white font-extrabold leading-tight" style={{ fontSize: 'clamp(20px, 5vw, 30px)' }}>
                  {cultura.nome}
                </h1>
              </div>
            </div>
            {isCampo && (
              <span className="text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full flex-shrink-0 mt-1"
                style={{ background: 'rgba(255,255,255,0.15)', color: 'rgba(255,255,255,0.8)', border: '1px solid rgba(255,255,255,0.2)' }}>
                campo · ha
              </span>
            )}
          </motion.div>

          {/* Cadastrando um lote: o formulário vem logo, sem o texto do guia na frente */}
          {!autoOpenLoteForm && !sobre && (
            <button onClick={() => setSobre(true)} className="text-left block w-full min-h-11 text-white/60 text-[13px] leading-relaxed">
              <span className="line-clamp-2">{cultura.descricao}</span>
              <span className="block font-bold text-white mt-0.5">Ler mais</span>
            </button>
          )}
          {!autoOpenLoteForm && sobre && (<>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35, delay: 0.07 }}
            className="text-white/60 text-[13px] leading-relaxed mb-4 max-w-lg">
            {cultura.descricao}
          </motion.p>

          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: 0.12 }}
            className="grid grid-cols-3 gap-2">
            {GLASS_STATS(cultura).map(({ Icon, label, value }) => (
              <div key={label} className="glass rounded-xl p-3" style={{ borderColor: 'rgba(255,255,255,0.18)' }}>
                <div className="flex items-center gap-1.5 mb-1.5">
                  <Icon size={10} className="text-white/55" />
                  <span className="text-white/50 text-[9px] font-bold uppercase tracking-widest">{label}</span>
                </div>
                <p className="text-white font-display text-[11px] font-bold leading-tight">{value}</p>
              </div>
            ))}
          </motion.div>
          </>)}
        </div>
      </div>

      {/* ── Sticky tab bar ── */}
      <div
        className="sticky top-0 z-20 px-4 py-2.5"
        style={{
          background: 'var(--color-background-full)',
          borderBottom: '1px solid var(--color-neutral-200)',
          transform: 'translateZ(0)',
        }}
      >
        <div className="inline-flex gap-0.5 p-0.5 rounded-xl" style={{ background: 'var(--color-neutral-200)' }}>
          {abas.map(({ value, label, Icon }) => {
            const isActive = tab === value;
            return (
              <button
                key={value}
                onClick={() => setTab(value)}
                className="relative flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] text-[12px] font-semibold outline-none transition-colors duration-150"
                style={{ color: isActive ? '#fff' : 'var(--color-neutral-500)' }}
              >
                {isActive && (
                  <motion.div
                    layoutId="cultura-tab-pill"
                    className="absolute inset-0 rounded-[10px]"
                    style={{ background: cultura.cor }}
                    transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                  />
                )}
                <span className="relative z-10 flex items-center gap-1.5">
                  <Icon size={12} />
                  <span className="hidden sm:inline">{label}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Tab content ── */}
      <AnimatePresence mode="wait">
        <motion.div
          key={`${cultura.id}-${tab}`}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        >
          {tab === 'lotes' && (
            <LotesPage
              cultura={cultura}
              calc={calc}
              onCalcChange={setCalc}
              onLoteAdded={handleLoteAdded}
              autoOpenForm={autoOpenLoteForm}
              espEstacaInicial={medidas?.espEstaca ?? ''}
              geoInicial={medidas?.geo ?? null}
              propriedadeId={propriedadeId}
            />
          )}
          {tab === 'manejo'     && <ManejoAdubacao  cultura={cultura} calc={calc} />}
          {tab === 'cronograma' && <GuiaCultura key={lotes.length ? 'lotes' : 'vazio'} cultura={cultura} lotes={lotes} loteInicial={loteInicial}
            onLoteAtualizado={(l) => { setLotes(ls => ls.map(x => (x.id === l.id ? { ...x, ...l } : x))); onLoteAtualizado?.(l); }} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
