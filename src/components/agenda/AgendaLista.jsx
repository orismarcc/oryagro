/**
 * AgendaLista — a Agenda ao abrir: os 7 dias da semana no topo e o que falta
 * fazer, do atrasado aos próximos 30 dias. Tocar num dia mostra só ele.
 */
import React, { useState } from 'react';
import { CheckCircle2, Clock3, Undo2 } from 'lucide-react';
import { motion } from 'framer-motion';
import { COR_ESTADO, DIAS_CURTOS, estadosDoDia, prazoAgenda, rotuloDiaLongo, semanaDe } from '../../lib/calendario';
import { MOLA } from '../../lib/movimento';
import LinhaInicio from '../inicio/LinhaInicio';
import Recolher from '../inicio/Recolher';
import Pressable from '../movimento/Pressable';
import ListaEscalonada, { ListaItem } from '../movimento/ListaEscalonada';
import ItemAgenda from './ItemAgenda';

export function BotaoMarcar({ dia, hoje, onMarcar }) {
  return (
    <button type="button" onClick={() => onMarcar(dia)} className="min-h-11 px-2 -mr-2 flex-shrink-0 text-[14px] font-bold text-accent-700">
      {dia < hoje ? '+ Anotar' : '+ Marcar tarefa'}
    </button>
  );
}

function Semana({ hoje, dia, porDia, onDia }) {
  return (
    <div className="card p-2 grid grid-cols-7 gap-1" role="group" aria-label="Dias desta semana">
      {semanaDe(hoje).map((d, i) => {
        const sel = d === dia;
        const evs = porDia[d] || [];
        return (
          <Pressable key={d} onClick={() => onDia(d)} aria-pressed={sel}
            aria-label={`${rotuloDiaLongo(d)}${d === hoje ? ', hoje' : ''}${evs.length ? `, ${evs.length} ${evs.length === 1 ? 'item' : 'itens'}` : ''}`}
            className="relative min-h-[62px] rounded-xl flex flex-col items-center pt-2">
            {sel && <motion.span layoutId="agenda-dia" transition={MOLA.entrada} className="absolute inset-0 rounded-xl" style={{ background: 'var(--color-accent-700)' }} />}
            <span className="relative text-[12px]" style={{ color: sel ? '#fff' : 'var(--color-neutral-600)' }}>{DIAS_CURTOS[i]}</span>
            <span className="relative text-[16px] font-bold leading-tight" style={{ color: sel ? '#fff' : d === hoje ? 'var(--color-accent-700)' : 'var(--color-neutral-800)' }}>{Number(d.slice(8))}</span>
            <span className="relative flex gap-[3px] mt-1 h-[6px]" aria-hidden="true">
              {estadosDoDia(evs).slice(0, 3).map(s => <span key={s} className="w-[6px] h-[6px] rounded-full" style={{ background: sel ? '#fff' : COR_ESTADO[s] }} />)}
            </span>
          </Pressable>
        );
      })}
    </div>
  );
}

function Bloco({ titulo, acao, children }) {
  return (
    <section className="mt-5">
      <div className="flex items-center justify-between min-h-6 mb-2">
        <h2 className="text-[13.5px] font-bold" style={{ color: 'var(--color-neutral-600)' }}>{titulo}</h2>
        {acao}
      </div>
      <div className="flex flex-col gap-2">{children}</div>
    </section>
  );
}

export default function AgendaLista({ hoje, mesNome, porDia, blocos, ocupado, desfazer, onAbrir, onResolver, onMudarDia, onMarcar }) {
  const [dia, setDia] = useState(hoje);
  const [verFeitos, setVerFeitos] = useState(false);
  const [verDepois, setVerDepois] = useState(false);

  const item = (cartao, mostrarData = true) => (e, i) => (
    <ListaItem key={e.id} indice={i}>
      <ItemAgenda e={e} hoje={hoje} cartao={cartao && e.estado !== 'feito'} mostrarData={mostrarData} ocupado={ocupado === e.id}
        onAbrir={onAbrir} onResolver={onResolver} onMudarDia={onMudarDia} />
    </ListaItem>
  );
  const vazio = (d) => (
    <div className="card px-3.5 py-1.5 flex items-center justify-between gap-2">
      <p className="text-[14.5px] text-foreground">{d < hoje ? 'Nada anotado' : 'Nada marcado'}</p>
      <BotaoMarcar dia={d} hoje={hoje} onMarcar={onMarcar} />
    </div>
  );
  const doDia = porDia[dia] || [];

  return (
    <div className="page-body pt-4" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 110px)' }}>
      <Semana hoje={hoje} dia={dia} porDia={porDia} onDia={setDia} />

      <Recolher aberto={!!desfazer}>
        <div className="mt-2.5 flex items-center gap-2 pl-3.5 pr-1 rounded-2xl" role="status"
          style={{ background: 'var(--color-accent-100)', color: 'var(--color-accent-800)' }}>
          <CheckCircle2 size={17} className="flex-shrink-0" aria-hidden="true" />
          <p className="flex-1 min-w-0 truncate text-[13px] font-semibold">{desfazer?.texto}</p>
          <button type="button" onClick={desfazer?.fazer} disabled={!!ocupado} className="h-11 px-2.5 flex items-center gap-1 text-[13px] font-bold">
            <Undo2 size={15} aria-hidden="true" /> Desfazer
          </button>
        </div>
      </Recolher>

      {dia !== hoje ? (
        <ListaEscalonada key={dia}>
          <Bloco titulo={rotuloDiaLongo(dia)} acao={doDia.length > 0 && <BotaoMarcar dia={dia} hoje={hoje} onMarcar={onMarcar} />}>
            {doDia.length ? doDia.map(item(true, false)) : vazio(dia)}
          </Bloco>
          <Pressable tamanho="grande" onClick={() => setDia(hoje)} className="w-full mt-3 text-[14px] font-bold text-accent-700">Voltar para hoje</Pressable>
        </ListaEscalonada>
      ) : (
        <ListaEscalonada key="hoje">
          {blocos.atrasados.length > 0 && <Bloco titulo="Atrasado">{blocos.atrasados.map(item(true))}</Bloco>}
          <Bloco titulo="Hoje" acao={blocos.hoje.length > 0 && <BotaoMarcar dia={hoje} hoje={hoje} onMarcar={onMarcar} />}>
            {blocos.hoje.length ? blocos.hoje.map(item(true, false)) : vazio(hoje)}
          </Bloco>
          <Bloco titulo="Próximos 30 dias">
            {blocos.proximos.length ? blocos.proximos.map(item(false))
              : <p className="card px-3.5 py-3.5 text-[14.5px] text-foreground">Nada marcado</p>}
          </Bloco>
          {(blocos.depois.length > 0 || blocos.feitos.length > 0) && (
            <div className="mt-5 flex flex-col gap-2">
              {blocos.depois.length > 0 && (
                <div>
                  <LinhaInicio className="card" tom="blue" Icon={Clock3} aberto={verDepois} onClick={() => setVerDepois(v => !v)}
                    titulo="Mais para frente" sub={`${blocos.depois.length} ${blocos.depois.length === 1 ? 'item' : 'itens'}, a partir de ${prazoAgenda(blocos.depois[0].data, hoje)}`} />
                  <Recolher aberto={verDepois}><div className="pt-2 flex flex-col gap-2">{blocos.depois.map(item(false))}</div></Recolher>
                </div>
              )}
              {blocos.feitos.length > 0 && (
                <div>
                  <LinhaInicio className="card" Icon={CheckCircle2} aberto={verFeitos} onClick={() => setVerFeitos(v => !v)}
                    titulo={`Já feito em ${mesNome}`} sub={`${blocos.feitos.length} ${blocos.feitos.length === 1 ? 'trabalho' : 'trabalhos'}`} />
                  <Recolher aberto={verFeitos}><div className="pt-2 flex flex-col gap-2">{blocos.feitos.map(item(false))}</div></Recolher>
                </div>
              )}
            </div>
          )}
        </ListaEscalonada>
      )}
    </div>
  );
}
