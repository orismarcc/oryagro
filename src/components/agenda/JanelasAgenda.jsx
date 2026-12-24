/**
 * Janelas da Agenda: os detalhes de uma tarefa/parcela e "Mudar o dia".
 * As duas sobem de baixo (JanelaBaixo) e guardam o conteúdo enquanto fecham.
 */
import React, { useState } from 'react';
import { Loader2, PencilLine } from 'lucide-react';
import { rotuloDiaLongo, somarDias } from '../../lib/calendario';
import JanelaBaixo from '../movimento/JanelaBaixo';
import Pressable from '../movimento/Pressable';
import { BotoesItem } from './ItemAgenda';

/** Último valor não vazio: a janela não pisca vazia durante a animação de saída. */
function useUltimo(v) {
  const [ultimo, setUltimo] = useState(v);
  if (v && v !== ultimo) setUltimo(v);
  return v || ultimo;
}

const comAno = (s) => `${rotuloDiaLongo(s)} de ${s.slice(0, 4)}`;

export function JanelaItem({ item, ocupado, onFechar, onResolver, onMudarDia, onEditar }) {
  const e = useUltimo(item);
  if (!e) return null;
  const linhas = [
    e.kind === 'tarefa' ? ['Lote', e.sub] : ['Valor', e.valorTexto],
    e.kind === 'pagar' && e.lote ? ['Lote', e.lote] : null,
    [e.estado === 'feito' ? 'Feito em' : e.kind === 'tarefa' ? 'Marcado para' : 'Vence em', comAno(e.data)],
    e.produto ? ['Produto', e.produto] : null,
    e.quantidade ? ['Quantidade', e.quantidade] : null,
    e.observacao ? ['Observação', e.observacao] : null,
  ].filter(Boolean);
  return (
    <JanelaBaixo aberta={!!item} onFechar={onFechar} titulo={e.titulo}>
      <dl className="mt-1 mb-4">
        {linhas.map(([r, v]) => (
          <div key={r} className="py-2.5 border-b border-border-button-default last:border-0">
            <dt className="text-[12px] text-muted-foreground">{r}</dt>
            <dd className="text-[14.5px] font-semibold text-foreground leading-snug whitespace-pre-line">{v}</dd>
          </div>
        ))}
      </dl>
      {e.estado !== 'feito' && <BotoesItem e={e} ocupado={ocupado} onResolver={onResolver} onMudarDia={onMudarDia} />}
      {e.kind === 'tarefa' && (
        <Pressable tamanho="grande" onClick={() => onEditar(e)}
          className="w-full mt-2 flex items-center justify-center gap-2 text-[14px] font-bold text-accent-700">
          <PencilLine size={17} aria-hidden="true" /> Editar
        </Pressable>
      )}
    </JanelaBaixo>
  );
}

export function JanelaMudarDia({ item, hoje, ocupado, onFechar, onMudar }) {
  const e = useUltimo(item);
  const [data, setData] = useState('');
  const [de, setDe] = useState(null);
  if (item && item.id !== de) { setDe(item.id); setData(''); } // outra tarefa: começa sem data
  if (!e) return null;
  const opcoes = [['Hoje', hoje], ['Amanhã', somarDias(hoje, 1)], ['Daqui a 3 dias', somarDias(hoje, 3)], ['Daqui a 7 dias', somarDias(hoje, 7)]]
    .filter(([, d]) => d !== e.data);
  return (
    <JanelaBaixo aberta={!!item} onFechar={onFechar} titulo="Mudar para que dia?">
      <p className="text-[13px] text-muted-foreground mb-3">{e.titulo} · {e.sub}</p>
      <div className="flex flex-col gap-2.5">
        {opcoes.map(([lbl, d]) => (
          <Pressable key={lbl} tamanho="grande" onClick={() => onMudar(e, d)} disabled={ocupado}
            className="card tecla-cartao w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left disabled:opacity-60">
            <span className="text-[15px] font-bold text-foreground">{lbl}</span>
            <span className="text-[12.5px] text-muted-foreground">{rotuloDiaLongo(d)}</span>
          </Pressable>
        ))}
      </div>
      <label htmlFor="agenda-outro-dia" className="block text-[13px] font-bold text-foreground mt-4 mb-1.5">Outro dia</label>
      <div className="flex gap-2.5 mb-2">
        <input id="agenda-outro-dia" type="date" min={hoje} value={data} onChange={ev => setData(ev.target.value)}
          className="flex-1 min-w-0 h-12 rounded-2xl px-3 text-[16px]" />
        <Pressable tecla tamanho="grande" onClick={() => onMudar(e, data)} disabled={ocupado || !data || data < hoje}
          className="px-5 flex items-center justify-center rounded-2xl text-[15px] font-bold text-white disabled:opacity-50"
          style={{ background: 'var(--color-accent-700)' }}>
          {ocupado ? <Loader2 size={18} className="animate-spin" /> : 'Mudar'}
        </Pressable>
      </div>
    </JanelaBaixo>
  );
}
