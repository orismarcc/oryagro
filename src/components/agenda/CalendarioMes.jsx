/**
 * CalendarioMes — grade mensal compartilhada pela Agenda e pelo cronograma do
 * lote. Cada dia mostra pontos por estado (atrasado, agendado, a receber,
 * feito); tocar no dia seleciona (tocar de novo limpa). Contas em lib/calendario.
 */
import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  DIAS_CURTOS, MESES_LONGOS, COR_ESTADO, ROTULO_ESTADO, gradeDoMes, estadosDoDia, somarMeses, inicioDoMes, chaveMes, deIso,
} from '../../lib/calendario';


export default function CalendarioMes({
  mes, onMudarMes, porDia, hoje, diaSelecionado, onSelecionarDia,
  cor = 'var(--color-accent-700)', legenda = ['atrasado', 'agendado', 'feito'],
}) {
  const celulas = gradeDoMes(mes);
  const noMesAtual = chaveMes(mes) === hoje.slice(0, 7);
  // Atrasados de meses anteriores ao visível: não podem sumir de vista
  const diasAtrasadosAntes = Object.keys(porDia)
    .filter(d => d < `${chaveMes(mes)}-01` && porDia[d].some(e => e.estado === 'atrasado'))
    .sort();
  const qtdAtrasadosAntes = diasAtrasadosAntes
    .reduce((n, d) => n + porDia[d].filter(e => e.estado === 'atrasado').length, 0);

  return (
    <div className="card p-3">
      {/* Cabeçalho: mês e navegação */}
      <div className="flex items-center gap-2 mb-2">
        <button type="button" onClick={() => onMudarMes(somarMeses(mes, -1))} aria-label="Mês anterior"
          className="w-11 h-11 rounded-xl flex items-center justify-center active:scale-95 transition-transform"
          style={{ background: 'var(--color-neutral-100)' }}>
          <ChevronLeft size={18} color="var(--color-neutral-600)" />
        </button>
        <p className="flex-1 text-center text-[15px] font-extrabold text-foreground">
          {MESES_LONGOS[mes.getMonth()]} <span className="font-semibold text-muted-foreground">{mes.getFullYear()}</span>
        </p>
        <button type="button" onClick={() => onMudarMes(somarMeses(mes, 1))} aria-label="Próximo mês"
          className="w-11 h-11 rounded-xl flex items-center justify-center active:scale-95 transition-transform"
          style={{ background: 'var(--color-neutral-100)' }}>
          <ChevronRight size={18} color="var(--color-neutral-600)" />
        </button>
      </div>
      {!noMesAtual && (
        <div className="flex justify-center -mt-1 mb-2">
          <button type="button" onClick={() => { onMudarMes(inicioDoMes(new Date())); onSelecionarDia(hoje); }}
            className="px-4 min-h-11 rounded-full text-[13px] font-bold"
            style={{ background: `color-mix(in srgb, ${cor} 10%, var(--color-card))`, color: cor }}>
            Voltar para hoje
          </button>
        </div>
      )}

      {/* Dias da semana */}
      <div className="grid grid-cols-7">
        {DIAS_CURTOS.map(d => (
          <div key={d} className="text-center text-[12px] font-bold text-muted-foreground py-1">{d}</div>
        ))}
      </div>

      {/* Grade */}
      <div className="grid grid-cols-7 gap-1">
        {celulas.map(c => {
          const evs = porDia[c.iso] || [];
          const estados = estadosDoDia(evs);
          const eHoje = c.iso === hoje;
          const sel = c.iso === diaSelecionado;
          return (
            <button key={c.iso} type="button"
              onClick={() => onSelecionarDia(sel ? null : c.iso)}
              aria-label={`${c.dia}${evs.length ? `, ${evs.length} ${evs.length === 1 ? 'item' : 'itens'}` : ''}`}
              aria-pressed={sel}
              className="relative flex flex-col items-center justify-start pt-1.5 pb-1 rounded-xl min-h-[52px] transition-colors"
              style={{
                background: sel ? `color-mix(in srgb, ${cor} 12%, var(--color-card))` : 'transparent',
                boxShadow: sel ? `inset 0 0 0 1.5px ${cor}` : 'none',
                opacity: c.doMes ? 1 : 0.35,
              }}>
              <span className="w-7 h-7 flex items-center justify-center rounded-full text-[13px] font-bold leading-none"
                style={eHoje
                  ? { background: cor, color: '#fff' }
                  : { color: c.doMes ? 'var(--color-neutral-800)' : 'var(--color-neutral-400)' }}>
                {c.dia}
              </span>
              {estados.length > 0 && (
                <span className="flex items-center gap-[3px] mt-1">
                  {estados.slice(0, 3).map(e => (
                    <span key={e} className="w-[6px] h-[6px] rounded-full" style={{ background: COR_ESTADO[e] }} />
                  ))}
                </span>
              )}
              {evs.length > 1 && (
                <span className="absolute top-0.5 right-1 text-[10px] font-extrabold text-muted-foreground">{evs.length}</span>
              )}
            </button>
          );
        })}
      </div>

      {qtdAtrasadosAntes > 0 && (
        <button type="button"
          onClick={() => { onMudarMes(inicioDoMes(deIso(diasAtrasadosAntes[0]))); onSelecionarDia(null); }}
          className="w-full mt-2 min-h-11 rounded-xl text-[13px] font-bold"
          style={{ background: 'var(--color-red-100)', color: COR_ESTADO.atrasado }}>
          {qtdAtrasadosAntes} atrasado{qtdAtrasadosAntes !== 1 ? 's' : ''} em meses anteriores · ver
        </button>
      )}

      {/* Legenda */}
      <div className="flex items-center justify-center gap-3 mt-2.5 pt-2.5 flex-wrap" style={{ borderTop: '1px solid var(--color-neutral-200)' }}>
        {legenda.map(e => (
          <span key={e} className="flex items-center gap-1 text-[12px] font-semibold text-muted-foreground">
            <span className="w-2 h-2 rounded-full" style={{ background: COR_ESTADO[e] }} />
            {ROTULO_ESTADO[e]}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * Cabeçalho de dia para as listas agrupadas (recuo à esquerda com a linha do
 * tempo): "Qui, 3 dez · Hoje" + contagem.
 */
export function CabecalhoDia({ rotulo, eHoje, passado, total, cor = 'var(--color-accent-700)' }) {
  return (
    <div className="flex items-center gap-2 mb-1.5">
      <span className="w-2.5 h-2.5 rounded-full flex-shrink-0 -ml-[5px]"
        style={{ background: eHoje ? cor : passado ? 'var(--color-neutral-400)' : 'var(--color-blue-600)', boxShadow: '0 0 0 3px var(--color-neutral-100)' }} />
      <p className="text-[12px] font-extrabold" style={{ color: eHoje ? cor : 'var(--color-neutral-700)' }}>
        {rotulo}{eHoje ? ' · Hoje' : ''}
      </p>
      <span className="text-[12px] font-semibold text-muted-foreground">{total}</span>
    </div>
  );
}
