/**
 * AgendaMes — "Ver o mês": o calendário inteiro, o que tem no dia tocado (ou no
 * mês todo) e o resumo do mês, com os quilos colhidos.
 */
import React from 'react';
import { CULTURAS } from '../../data/culturas';
import { MESES_LONGOS, chaveMes, contarEstados, diasDoMesComEventos, rotuloDiaLongo } from '../../lib/calendario';
import CalendarioMes from './CalendarioMes';
import ItemAgenda from './ItemAgenda';
import { BotaoMarcar } from './AgendaLista';

const fmtN = (n) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const fmtBRL = (n) => Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

function Resumo({ mes, eventos, colheitas, lotePorId }) {
  const c = contarEstados(eventos.filter(e => e.kind === 'tarefa'));
  const doMes = colheitas.filter(ev => String(ev.data || '').startsWith(chaveMes(mes)));
  const kg = doMes.reduce((s, ev) => s + (Number(ev.quantidade_kg) || 0), 0);
  const valor = doMes.reduce((s, ev) => {
    const preco = Number(CULTURAS[lotePorId[ev.plantio_id]?.cultura_id]?.venda?.precoUnitario) || 0;
    return s + (Number(ev.quantidade_kg) || 0) * preco;
  }, 0);
  if (!c.total && !kg) return null;
  const nums = [
    [c.feito, c.feito === 1 ? 'feito' : 'feitos', 'accent'],
    c.agendado ? [c.agendado, 'a fazer', 'blue'] : null,
    c.atrasado ? [c.atrasado, c.atrasado === 1 ? 'atrasado' : 'atrasados', 'red'] : null,
    kg ? [fmtN(kg), 'kg colhidos', 'purple'] : null,
  ].filter(Boolean);
  return (
    <section className="mt-6">
      <h2 className="text-[13.5px] font-bold mb-2" style={{ color: 'var(--color-neutral-600)' }}>Resumo de {MESES_LONGOS[mes.getMonth()].toLowerCase()}</h2>
      <div className="card p-4">
        <div className="grid grid-cols-2 gap-3">
          {nums.map(([n, lbl, tom]) => (
            <p key={lbl} className="text-[13px] text-muted-foreground">
              <strong className="block text-[22px] leading-tight tabular-nums" style={{ color: `var(--color-${tom}-700)` }}>{n}</strong>{lbl}
            </p>
          ))}
        </div>
        {valor > 0 && <p className="mt-3 pt-3 border-t border-border-button-default text-[13px] text-muted-foreground">Essa colheita vale cerca de <strong className="text-foreground">{fmtBRL(valor)}</strong>, pelo preço de referência.</p>}
      </div>
    </section>
  );
}

export default function AgendaMes({ mes, onMudarMes, dia, onDia, hoje, porDia, colheitas, lotePorId, temDinheiro, onAbrir, onMarcar }) {
  const dias = diasDoMesComEventos(porDia, mes);
  const lista = dia ? [{ iso: dia, eventos: porDia[dia] || [] }] : dias;
  return (
    <div className="page-body pt-4" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 110px)' }}>
      <CalendarioMes mes={mes} onMudarMes={onMudarMes} porDia={porDia} hoje={hoje} diaSelecionado={dia} onSelecionarDia={onDia}
        legenda={['atrasado', 'agendado', ...temDinheiro, 'feito']} />

      {!lista.length && <p className="mt-5 text-center text-[14px] text-muted-foreground">Nada neste mês.</p>}
      {lista.map(d => (
        <section key={d.iso} className="mt-5">
          <div className="flex items-center justify-between min-h-6 mb-2">
            <h2 className="text-[13.5px] font-bold" style={{ color: d.iso === hoje ? 'var(--color-accent-700)' : 'var(--color-neutral-600)' }}>
              {rotuloDiaLongo(d.iso)}{d.iso === hoje ? ' · hoje' : ''}
            </h2>
            {dia && <BotaoMarcar dia={d.iso} hoje={hoje} onMarcar={onMarcar} />}
          </div>
          <div className="flex flex-col gap-2">
            {d.eventos.map(e => <ItemAgenda key={e.id} e={e} hoje={hoje} mostrarData={e.estado !== 'feito' && e.data < hoje} onAbrir={onAbrir} />)}
            {!d.eventos.length && <p className="card px-3.5 py-3.5 text-[14.5px] text-foreground">{d.iso < hoje ? 'Nada anotado' : 'Nada marcado'}</p>}
          </div>
        </section>
      ))}
      {dia && dias.length > 0 && (
        <button type="button" onClick={() => onDia(null)} className="w-full min-h-11 mt-2 text-[14px] font-bold text-accent-700">Ver tudo do mês</button>
      )}

      <Resumo mes={mes} eventos={dias.flatMap(d => d.eventos)} colheitas={colheitas} lotePorId={lotePorId} />
    </div>
  );
}
