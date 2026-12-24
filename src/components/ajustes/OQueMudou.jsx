/** O que mudou: quem mexeu, em quê e quando (últimas alterações registradas pelo banco). */
import React, { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { acaoMeta, loadAuditLog, resumirDiff, tabelaMeta } from '../../hooks/useAuditLog';
import Recolher from '../inicio/Recolher';
import Pressable from '../movimento/Pressable';

const PASSO = 20;

function quando(iso) {
  const min = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  if (min < 1440) return `há ${Math.floor(min / 60)} h`;
  const d = Math.floor(min / 1440);
  return d === 1 ? 'ontem' : d < 30 ? `há ${d} dias` : new Date(iso).toLocaleDateString('pt-BR');
}

function Mudanca({ e }) {
  const [aberto, setAberto] = useState(false);
  const itens = resumirDiff(e.acao, e.diff);
  const t = tabelaMeta(e.tabela);
  const a = acaoMeta(e.acao);
  return (
    <div className="card">
      <button type="button" disabled={!itens.length} onClick={() => setAberto(v => !v)} aria-expanded={itens.length ? aberto : undefined}
        className="w-full min-h-14 flex items-center gap-3 px-3.5 py-2.5 text-left">
        <span className="text-[20px]" aria-hidden="true">{t.emoji}</span>
        <span className="flex-1 min-w-0">
          <span className="block text-[14.5px] text-foreground leading-snug"><b>{e.actorNome}</b> <span className="font-semibold" style={{ color: a.cor }}>{a.label}</span> {t.label.toLowerCase()}</span>
          <span className="block text-[12.5px] text-muted-foreground mt-0.5">{quando(e.created_at)}</span>
        </span>
        {itens.length > 0 && <ChevronDown size={18} aria-hidden="true" className={`flex-shrink-0 text-muted-foreground transition-transform duration-300 ${aberto ? 'rotate-180' : ''}`} />}
      </button>
      <Recolher aberto={aberto}>
        <ul className="px-3.5 pb-3 pt-2.5 border-t border-border flex flex-col gap-1.5 text-[13.5px] break-words">
          {itens.map(i => (
            <li key={i.campo}>
              <b className="text-foreground">{i.campo}:</b>{' '}
              {'old' in i
                ? <span className="text-muted-foreground">era {i.old}, ficou <b className="text-foreground">{i.new}</b></span>
                : <span className="text-muted-foreground">{i.valor}</span>}
            </li>
          ))}
        </ul>
      </Recolher>
    </div>
  );
}

export default function OQueMudou() {
  const [lista, setLista] = useState(null); // null = lendo · 'erro'
  const [vezes, setVezes] = useState(0);
  const [mostrar, setMostrar] = useState(PASSO);
  useEffect(() => {
    let cancel = false;
    loadAuditLog(150).then(l => { if (!cancel) setLista(l); }).catch(() => { if (!cancel) setLista('erro'); });
    return () => { cancel = true; };
  }, [vezes]);

  if (!lista) return <div className="flex flex-col gap-2 pb-2">{[1, 2, 3].map(i => <div key={i} className="h-14 rounded-2xl bg-muted animate-pulse" />)}</div>;
  if (lista === 'erro') {
    return (
      <div className="pb-2 text-center">
        <p className="text-[14.5px] text-muted-foreground mb-3">Não consegui carregar. Confira o sinal.</p>
        <Pressable tamanho="grande" onClick={() => { setLista(null); setVezes(v => v + 1); }} className="card tecla-cartao w-full text-[15px] font-bold text-foreground">Tentar de novo</Pressable>
      </div>
    );
  }
  if (!lista.length) return <p className="text-[14.5px] text-muted-foreground pb-4">Nada mudou ainda. Mudanças em lotes, gastos e vendas aparecem aqui.</p>;
  return (
    <div className="flex flex-col gap-2 pb-2">
      {lista.slice(0, mostrar).map(e => <Mudanca key={e.id} e={e} />)}
      {lista.length > mostrar && (
        <button type="button" onClick={() => setMostrar(m => m + PASSO)} className="min-h-12 text-[14.5px] font-semibold text-accent-700">Ver mais antigas</button>
      )}
    </div>
  );
}
