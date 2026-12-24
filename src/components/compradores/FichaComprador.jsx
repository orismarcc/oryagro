/** Ficha do comprador: contato, o que já comprou, mudar dados e excluir. */
import React, { useEffect, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { deleteComprador, loadComprasDoComprador } from '../../hooks/useCompradores';
import { formatarDocumento, formatarTelefone, nomeTipo } from '../../lib/compradores';
import { fmtBRL, fmtDate, fmtNumber } from '../../lib/format';
import Pressable from '../movimento/Pressable';
import Recado from '../Recado';
import Ligar from './Ligar';

function Compra({ v }) {
  const total = v.parcelas.length ? v.parcelas.reduce((s, p) => s + Number(p.valor || 0), 0) : Number(v.quantidade || 0) * Number(v.preco_unitario || 0);
  const pagas = v.parcelas.filter(p => p.status === 'pago').length;
  const estado = !v.parcelas.length ? '' : pagas === v.parcelas.length ? 'Pago' : v.parcelas.length === 1 ? 'Falta pagar' : `${pagas} de ${v.parcelas.length} parcelas pagas`;
  return (
    <div className="card p-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[15px] font-bold text-foreground">{fmtDate(v.data)}</p>
          <p className="text-[13px] text-muted-foreground leading-snug mt-0.5">{[v.lote, `${fmtNumber(v.quantidade)} ${v.unidade || ''}`.trim()].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="text-right flex-shrink-0">
          <p className="text-[15.5px] font-bold text-foreground">{fmtBRL(total)}</p>
          <p className="text-[13px] font-semibold" style={{ color: pagas < v.parcelas.length ? 'var(--color-orange-800)' : 'var(--color-accent-700)' }}>{estado}</p>
        </div>
      </div>
      {v.parcelas.length > 1 && (
        <ul className="border-t border-border mt-2.5 pt-2 flex flex-col gap-1 text-[13px] text-muted-foreground">
          {v.parcelas.map(p => <li key={p.id} className="flex justify-between gap-2"><span>{p.numero_parcela}ª · {fmtDate(p.data_vencimento)}</span><span>{fmtBRL(p.valor)} · {p.status === 'pago' ? 'paga' : 'falta'}</span></li>)}
        </ul>
      )}
    </div>
  );
}

export default function FichaComprador({ comprador: c, deve, onMudar, onExcluido }) {
  const [compras, setCompras] = useState(null); // null = lendo · 'erro'
  const [excluir, setExcluir] = useState(false);
  const [indo, setIndo] = useState(false);
  const [erro, setErro] = useState('');
  useEffect(() => {
    let cancel = false;
    loadComprasDoComprador(c.id).then(l => { if (!cancel) setCompras(l); }).catch(() => { if (!cancel) setCompras('erro'); });
    return () => { cancel = true; };
  }, [c.id]);

  const apagar = async () => {
    setIndo(true);
    const ok = await deleteComprador(c.id).catch(() => false);
    setIndo(false);
    if (ok) onExcluido(c); else setErro('Não consegui excluir. Confira o sinal e tente de novo.');
  };

  const dados = [nomeTipo(c.tipo), c.cidade, formatarTelefone(c.telefone), c.documento && formatarDocumento(c.documento, c.tipo_documento)].filter(Boolean);
  return (
    <div className="flex flex-col gap-4 pb-2">
      <div className="text-[14.5px] text-muted-foreground leading-relaxed">
        <p>{dados.join(' · ')}</p>
        {c.observacao && <p className="text-foreground mt-1">{c.observacao}</p>}
        {deve > 0 && <p className="font-bold mt-1" style={{ color: 'var(--color-orange-800)' }}>Falta pagar {fmtBRL(deve)}</p>}
      </div>
      <div className="flex gap-2.5">
        <Ligar telefone={c.telefone} nome={c.nome} className="flex-1" />
        <Pressable tamanho="grande" onClick={onMudar} className="card tecla-cartao flex-1 flex items-center justify-center gap-2 text-[15px] font-bold text-foreground"><Pencil size={16} aria-hidden="true" /> Mudar dados</Pressable>
      </div>
      <div>
        <p className="text-[14px] font-semibold text-muted-foreground mb-2">O que já comprou</p>
        {!compras ? <div className="h-16 rounded-2xl bg-muted animate-pulse" />
          : compras === 'erro' ? <p className="text-[14.5px] text-muted-foreground">Não consegui carregar as compras. Confira o sinal.</p>
            : !compras.length ? <p className="text-[14.5px] text-muted-foreground">Nenhuma venda anotada para este comprador.</p>
              : <div className="flex flex-col gap-2">{compras.map(v => <Compra key={v.id} v={v} />)}</div>}
      </div>
      <Recado texto={erro} erro />
      {!excluir ? (
        <button type="button" onClick={() => setExcluir(true)} className="min-h-12 flex items-center justify-center gap-2 text-[14.5px] font-semibold" style={{ color: 'var(--color-red-700)' }}><Trash2 size={16} aria-hidden="true" /> Excluir comprador</button>
      ) : (
        <div className="rounded-2xl p-3.5" style={{ background: 'var(--color-red-50)', border: '1px solid var(--color-red-200)' }}>
          <p className="text-[14.5px] text-foreground leading-snug">Excluir <b>{c.nome}</b>? As vendas continuam, mas sem o nome do comprador. Não dá para desfazer.</p>
          <div className="flex gap-2.5 mt-3">
            <Pressable tamanho="grande" onClick={() => setExcluir(false)} className="card tecla-cartao flex-1 text-[15px] font-bold text-foreground">Ficar</Pressable>
            <Pressable tamanho="grande" onClick={apagar} disabled={indo} className="flex-1 rounded-2xl text-[15px] font-bold text-white" style={{ background: 'var(--color-red-700)' }}>{indo ? 'Excluindo…' : 'Excluir'}</Pressable>
          </div>
        </div>
      )}
    </div>
  );
}
