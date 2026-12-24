/**
 * QuantoUsar — as próximas aplicações do guia DO LOTE, com a dose por planta e o
 * total, e uma calculadora para qualquer outra quantidade.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, RefreshCw } from 'lucide-react';
import { CULTURAS } from '../../data/culturas';
import { hojeLocalISO, loadAtividadesPorLotes } from '../../hooks/useAtividades';
import { useAnotar } from '../../context/AnotarContext';
import { gerarRecomendacao } from '../../lib/recomendacao';
import { dosesDoLote, textoTotal } from '../../lib/quantoUsar';
import { lerNumero, numeroBR } from '../../lib/planejar';
import LinhaInicio from '../inicio/LinhaInicio';
import Recolher from '../inicio/Recolher';
import { ListaItem } from '../movimento/ListaEscalonada';
import Pressable from '../movimento/Pressable';
import { Escolha } from './pecas';

const diaMes = (iso) => iso.slice(5, 10).split('-').reverse().join('/');

export default function QuantoUsar({ lotes }) {
  const { versao } = useAnotar();
  const [loteId, setLoteId] = useState(lotes[0]?.id ?? null);
  const [lidos, setLidos] = useState({ id: null, linhas: null });
  const [tentativa, setTentativa] = useState(0);
  const [outra, setOutra] = useState(lotes.length === 0);
  const lote = lotes.find(l => l.id === loteId) || lotes[0] || null;
  const id = lote?.id;
  const registros = lidos.id === id ? lidos.linhas : undefined; // undefined = carregando; null = não carregou

  useEffect(() => {
    if (!id) return undefined;
    let cancel = false;
    const guardar = (linhas) => { if (!cancel) setLidos({ id, linhas }); };
    loadAtividadesPorLotes([id]).then(guardar).catch(() => guardar(null));
    return () => { cancel = true; };
  }, [id, versao, tentativa]);

  const hoje = hojeLocalISO();
  const doses = useMemo(() => (lote && registros
    ? dosesDoLote(gerarRecomendacao({ lote, cultura: CULTURAS[lote.cultura_id], atividades: registros, hoje }), registros) : []), [lote, registros, hoje]);
  const plantas = Number(lote?.total_plantas) || 0;

  return (
    <div className="flex flex-col gap-3.5">
      {lotes.length > 1 && <Escolha rotulo="Lote" valor={id} onMudar={setLoteId} opcoes={lotes.map(l => ({ id: l.id, texto: l.nome, emoji: CULTURAS[l.cultura_id].emoji }))} />}
      {!lote && <p className="card p-4 text-[14.5px] text-muted-foreground">Quando você tiver um lote, as doses dele aparecem aqui. Por enquanto, use a conta abaixo.</p>}

      {lote && registros === undefined && [1, 2, 3].map(i => <div key={i} className="h-28 rounded-2xl bg-muted animate-pulse" />)}
      {lote && registros === null && (
        <div className="card p-4">
          <p className="text-[14.5px] text-foreground">Não consegui ver o que já foi feito neste lote. Sem isso, a dose pode sair repetida.</p>
          <Pressable onClick={() => setTentativa(t => t + 1)} className="min-h-11 flex items-center gap-1.5 text-[14px] font-bold" style={{ color: 'var(--color-accent-700)' }}><RefreshCw size={16} aria-hidden="true" /> Tentar de novo</Pressable>
        </div>
      )}
      {lote && registros && (<>
        <p className="text-[14px] text-muted-foreground px-0.5">
          {plantas > 0 ? `${numeroBR(plantas, 0)} plantas. ` : ''}{doses.length ? 'O que o guia pede nos próximos 30 dias:' : 'O guia não pede nenhum produto nos próximos 30 dias.'}
        </p>
        {doses.map((d, i) => <CartaoDose key={d.chave} dose={d} indice={i} hoje={hoje} />)}
      </>)}

      <div className="card overflow-hidden">
        <LinhaInicio Icon={Calculator} tom="blue" titulo="Outra quantidade" sub="Escreva a dose e veja o total" aberto={outra} onClick={() => setOutra(o => !o)} />
        <Recolher aberto={outra}><OutraQuantidade key={id} plantas={plantas} /></Recolher>
      </div>
    </div>
  );
}

function CartaoDose({ dose, indice, hoje }) {
  const dia = dose.data <= hoje ? 'hoje' : `dia ${diaMes(dose.data)}`;
  const quando = dose.atrasada ? `Atrasada, faça ${dia}` : dia.replace(/^./, c => c.toUpperCase());
  return (
    <ListaItem indice={indice} className="card p-4">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-[16px] font-bold text-foreground leading-snug min-w-0">{dose.produto}</h2>
        <span className="text-[13px] font-bold flex-shrink-0 mt-0.5" style={{ color: dose.atrasada ? 'var(--color-orange-800)' : 'var(--color-accent-700)' }}>{quando}</span>
      </div>
      {dose.forma && <p className="text-[13px] text-muted-foreground leading-snug mt-0.5 line-clamp-2">{dose.forma}</p>}
      {dose.partes.map((p, i) => (
        <div key={i} className="flex items-end justify-between gap-3 mt-2.5">
          <div className="min-w-0">
            {p.nome && <p className="text-[13.5px] font-semibold text-foreground">{p.nome}</p>}
            <p className={`${p.onde ? 'text-[27px]' : 'text-[16px]'} font-bold leading-tight text-foreground`}>{p.qtd}</p>
            {p.onde && <p className="text-[13px] text-muted-foreground">{p.onde}</p>}
          </div>
          {p.total && <div className="text-right flex-shrink-0"><p className="text-[18px] font-bold leading-tight text-foreground">{p.total}</p><p className="text-[13px] text-muted-foreground">no lote todo</p></div>}
        </div>
      ))}
      {(dose.ultima || dose.repete.length > 0) && (
        <p className="text-[13px] text-muted-foreground mt-3 pt-2.5 border-t border-border-button-default leading-snug">
          {dose.ultima && <>Da última vez ({diaMes(dose.ultima.data)}) você usou <b className="text-foreground">{dose.ultima.qtd}</b> em cada planta. </>}
          {dose.repete.length > 0 && `Repete em ${dose.repete.map(diaMes).join(', ')}.`}
        </p>
      )}
    </ListaItem>
  );
}

function OutraQuantidade({ plantas }) {
  const [onde, setOnde] = useState('planta');
  const [un, setUn] = useState('g');
  const [dose, setDose] = useState('');
  const [vezes, setVezes] = useState(plantas > 0 ? String(plantas) : '');
  const [bombas, setBombas] = useState('');
  const planta = onde === 'planta';
  const d = lerNumero(dose), n = lerNumero(planta ? vezes : bombas);
  const campo = 'w-full mt-1 px-3 min-h-12 rounded-xl text-[16px] font-semibold';
  return (
    <div className="border-t border-border-button-default p-3.5 flex flex-col gap-3">
      <Escolha rotulo="Onde vai" valor={onde} onMudar={setOnde} opcoes={[{ id: 'planta', texto: 'Em cada planta' }, { id: 'bomba', texto: 'Em cada bomba' }]} />
      <Escolha rotulo="Medida" valor={un} onMudar={setUn} opcoes={[{ id: 'g', texto: 'Gramas' }, { id: 'mL', texto: 'mL' }]} />
      <div className="grid grid-cols-2 gap-2.5">
        <label className="text-[13px] font-semibold text-foreground">{planta ? `${un} por planta` : `${un} por bomba`}
          <input inputMode="decimal" value={dose} onChange={e => setDose(e.target.value)} placeholder="10" className={campo} />
        </label>
        <label className="text-[13px] font-semibold text-foreground">{planta ? 'Quantas plantas' : 'Quantas bombas'}
          <input inputMode="decimal" value={planta ? vezes : bombas} onChange={e => (planta ? setVezes : setBombas)(e.target.value)} placeholder={planta ? '400' : '5'} className={campo} />
        </label>
      </div>
      {d > 0 && n > 0 && (
        <p className="text-[14px] text-muted-foreground" aria-live="polite">Vai precisar de <b className="block text-[27px] leading-tight text-foreground">{textoTotal(d * n, un)}</b></p>
      )}
    </div>
  );
}
