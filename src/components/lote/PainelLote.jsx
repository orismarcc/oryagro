/**
 * PainelLote — a entrada do lote: próxima tarefa, quatro botões grandes
 * (O que fiz · Colheita · Dinheiro · O lote), Anotar/Agendar, recomendação e clima.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarClock, ClipboardList, Info, PencilLine, Sparkles, TrendingUp, Wallet } from 'lucide-react';
import { useAnotar } from '../../context/AnotarContext';
import { STATUS, dataDoLancamento, hojeLocalISO, loadAtividades } from '../../hooks/useAtividades';
import { useConcluirTarefa } from '../../hooks/useConcluirTarefa';
import { useProducaoRegistros } from '../../hooks/useProducaoRegistros';
import { loadDespesasByLote } from '../../hooks/useDespesas';
import { loadVendas } from '../../hooks/useGestao';
import TarefaDestaque from '../inicio/TarefaDestaque';
import LinhaInicio from '../inicio/LinhaInicio';
import Pressable from '../movimento/Pressable';
import ListaEscalonada, { ListaItem } from '../movimento/ListaEscalonada';
import { fmtBRL, fmtNumber } from './shared';

const BRAND = 'var(--color-accent-700)';
const soma = (rows, f) => (rows || []).reduce((s, r) => s + (Number(f(r)) || 0), 0);

function quando(iso, hoje) {
  if (!iso) return '';
  const dias = Math.round((Date.parse(`${hoje}T12:00:00Z`) - Date.parse(`${iso}T12:00:00Z`)) / 86400000);
  if (dias === 0) return 'hoje';
  if (dias === 1) return 'ontem';
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
}

export default function PainelLote({ lote, concluido, onAbrir, onRecomendacao, clima }) {
  const { anotar, versao } = useAnotar();
  const [itens, setItens] = useState(null);
  const [dinheiro, setDinheiro] = useState(null);
  const { totalKg, loading: lendoColheita, reload: relerColheita } = useProducaoRegistros(lote.id);
  const hoje = hojeLocalISO();

  useEffect(() => {
    let cancel = false;
    loadAtividades(lote.id).then(rows => { if (!cancel) setItens(v => rows || v || []); });
    Promise.all([loadDespesasByLote(lote.id), loadVendas(lote.id)]).then(([d, v]) => {
      if (!cancel) setDinheiro({ gasto: soma(d, r => r.valor), venda: soma(v, r => (r.quantidade ?? 0) * (r.preco_unitario ?? 0)) });
    }).catch(() => { /* sem sinal: o botão fica com o texto fixo */ });
    return () => { cancel = true; };
  }, [lote.id, versao]);

  // a colheita anotada agora entra no total do botão
  const relerRef = useRef(relerColheita);
  useEffect(() => { relerRef.current = relerColheita; });
  useEffect(() => { if (versao > 0) relerRef.current?.(); }, [versao]);

  const trocar = (row) => setItens(as => (as || []).map(x => (x.id === row.id ? { ...x, ...row } : x)));
  const { concluir, desfazer, concluindo, ultimaFeita } = useConcluirTarefa(trocar);

  const tarefas = useMemo(() => (itens || [])
    .filter(a => a.status === STATUS.AGENDADO && a.data_prevista)
    .sort((a, b) => a.data_prevista.localeCompare(b.data_prevista)), [itens]);
  const feitos = (itens || []).filter(a => a.status !== STATUS.AGENDADO);
  const ultimo = feitos.map(a => dataDoLancamento(a) || '').sort().pop();

  const botoes = [
    { v: 'registros', lbl: 'O que fiz', Icon: ClipboardList, tom: 'accent',
      sub: !itens ? 'Registros e calendário' : !feitos.length ? 'Nada anotado ainda' : `${feitos.length} ${feitos.length === 1 ? 'registro' : 'registros'} · ${quando(ultimo, hoje)}` },
    { v: 'colheita', lbl: 'Colheita', Icon: TrendingUp, tom: 'amber',
      sub: lendoColheita ? 'Quanto já colheu' : totalKg > 0 ? `${fmtNumber(totalKg)} kg colhidos` : 'Nada colhido ainda' },
    { v: 'financas', lbl: 'Dinheiro', Icon: Wallet, tom: 'blue',
      sub: !dinheiro || (!dinheiro.gasto && !dinheiro.venda) ? 'Gastos e vendas'
        : dinheiro.venda > 0 ? `${fmtBRL(dinheiro.venda)} vendidos` : `${fmtBRL(dinheiro.gasto)} gastos` },
    { v: 'lote', lbl: 'O lote', Icon: Info, tom: 'purple', sub: 'Dados, sócios e mapa' },
  ];

  return (
    <div className="px-4 pt-4 max-w-2xl mx-auto" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 110px)' }}>
      {!itens ? (
        <div className="card h-[170px] mb-3 animate-pulse" role="status" aria-label="Carregando" />
      ) : (!concluido || tarefas.length > 0) && (
        <TarefaDestaque tarefas={tarefas} lotePorId={{ [lote.id]: lote }} hoje={hoje} concluindo={concluindo} noLote
          onFeito={concluir} onEditar={(a) => anotar({ editar: a })} onAgenda={() => onAbrir('registros')}
          onAgendar={() => anotar({ loteId: lote.id, agendado: true })} ultimaFeita={ultimaFeita} onDesfazer={desfazer} />
      )}

      <ListaEscalonada>
        <div className="grid grid-cols-2 gap-2.5 mb-3">
          {botoes.map(({ v, lbl, sub, Icon, tom }, i) => (
            <ListaItem key={v} indice={i} className="flex">
              <Pressable onClick={() => onAbrir(v)} className="card tecla-cartao flex-1 min-w-0 min-h-[104px] p-3 flex flex-col items-start text-left">
                <span className="w-10 h-10 rounded-xl flex items-center justify-center mb-2"
                  style={{ background: `var(--color-${tom}-50)`, color: `var(--color-${tom}-700)` }}>
                  <Icon size={22} aria-hidden="true" />
                </span>
                <span className="block text-[15.5px] font-bold text-foreground leading-tight">{lbl}</span>
                <span className="block w-full text-[12px] text-muted-foreground leading-snug mt-0.5">{sub}</span>
              </Pressable>
            </ListaItem>
          ))}
        </div>

        {!concluido && (
          <ListaItem indice={4}>
            <div className="grid grid-cols-2 gap-2.5 mb-3">
              <Pressable tamanho="grande" onClick={() => anotar({ loteId: lote.id })}
                className="card flex items-center justify-center gap-2 text-[14px] font-bold" style={{ color: BRAND }}>
                <PencilLine size={18} aria-hidden="true" /> Anotar aqui
              </Pressable>
              <Pressable tamanho="grande" onClick={() => anotar({ loteId: lote.id, agendado: true })}
                className="card flex items-center justify-center gap-2 text-[14px] font-bold" style={{ color: BRAND }}>
                <CalendarClock size={18} aria-hidden="true" /> Agendar
              </Pressable>
            </div>
            <LinhaInicio Icon={Sparkles} className="card mb-3" onClick={onRecomendacao}
              titulo="Recomendação técnica" sub="O que fazer agora neste lote" />
          </ListaItem>
        )}
      </ListaEscalonada>
      {clima}
    </div>
  );
}
