/**
 * AcessoPorLote — dar acesso a uma pessoa só a ALGUNS lotes da
 * propriedade (em vez da propriedade inteira). Basta o nome: a pessoa entra
 * pelo link do convite (JanelaConvite) ou, se tiver e-mail aqui, por ele.
 *  - AcessoLotesForm: escolhe os lotes, se é sócio (divide despesas) e admin.
 *  - AcessoLotesLista: quem tem acesso por lote, com remoção por lote.
 */
import React, { useEffect, useState } from 'react';
import { Loader2, Send, X, ShieldCheck } from 'lucide-react';
import Pressable from '../movimento/Pressable';
import { emailVisivel, juntar } from '../../lib/convite';
import { loadSituacaoMembros } from '../../hooks/useConvites';
import { fmtBR } from '../../lib/recomendacao';
import JanelaConvite from './JanelaConvite';
import { addMembro, removeMembro, loadMembrosPorLotes } from '../../hooks/useRateio';
import { CULTURAS } from '../../data/culturas';
import IconeCultura from '../IconeCultura';

const BRAND = 'var(--color-accent-700)';
const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const inputStyle = { background: 'var(--color-neutral-100)', border: '1.5px solid var(--color-neutral-200)', color: 'var(--color-neutral-800)' };

const nomeLote = (l) => {
  const c = CULTURAS[l?.cultura_id];
  return l?.nome || c?.nome || 'Lote';
};
const ativos = (lotes) => lotes.filter(l => !l.status || l.status === 'ativo');

export function AcessoLotesForm({ lotes = [], onAdded }) {
  const [form, setForm] = useState({ nome: '', email: '', socio: true, admin: false });
  const [marcados, setMarcados] = useState(new Set());
  const [salvando, setSalvando] = useState(false);
  const [msg, setMsg] = useState(null);

  const toggle = (id) => setMarcados(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const enviar = async (e) => {
    e.preventDefault();
    setMsg(null);
    if (!form.nome.trim()) { setMsg({ erro: true, t: 'Escreva o nome da pessoa.' }); return; }
    if (form.email.trim() && !EMAIL_OK.test(form.email.trim())) { setMsg({ erro: true, t: 'Esse e-mail não parece certo. Corrija ou deixe em branco.' }); return; }
    if (!marcados.size) { setMsg({ erro: true, t: 'Marque pelo menos um lote.' }); return; }
    setSalvando(true);
    let ok = 0, dup = 0, falha = 0;
    for (const id of marcados) {
      const r = await addMembro(id, { nome: form.nome, email: form.email, papel: form.admin ? 'admin' : 'membro', participaRateio: form.socio });
      if (r.ok) ok += 1; else if (r.duplicado) dup += 1; else falha += 1;
    }
    setSalvando(false);
    if (ok) {
      setMsg({ t: `${form.nome.trim()} foi incluído em ${ok === 1 ? '1 lote' : `${ok} lotes`}.${dup ? ` Em ${dup} já estava.` : ''} Agora toque em Convidar, na lista abaixo.` });
      setForm({ nome: '', email: '', socio: true, admin: false });
      setMarcados(new Set());
      onAdded?.();
    } else {
      setMsg({ erro: true, t: dup ? 'Essa pessoa já tem acesso aos lotes marcados.' : 'Não foi possível dar o acesso.' });
    }
    if (falha) setMsg({ erro: true, t: `${falha} lote(s) falharam. Tente de novo.` });
  };

  return (
    <form onSubmit={enviar} className="flex flex-col gap-2">
      <input value={form.nome} onChange={e => setForm(f => ({ ...f, nome: e.target.value }))} placeholder="Nome (ex.: Samuel)"
        className="w-full px-3 py-3 rounded-xl text-[16px] outline-none" style={inputStyle} />
      <input type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} placeholder="E-mail (não precisa)"
        className="w-full px-3 py-3 rounded-xl text-[16px] outline-none" style={inputStyle} />

      <p className="text-[13px] font-semibold text-foreground mt-1">Quais lotes</p>
      {ativos(lotes).length === 0 && <p className="text-[12.5px] text-muted-foreground">Nenhum lote ativo nesta propriedade.</p>}
      <div className="flex flex-col gap-1.5">
        {ativos(lotes).map(l => (
          <label key={l.id} className="flex items-center gap-2 px-3 min-h-11 rounded-xl text-[14px] font-semibold cursor-pointer"
            style={{ background: marcados.has(l.id) ? 'var(--color-accent-100)' : 'var(--color-neutral-100)', border: `1.5px solid ${marcados.has(l.id) ? BRAND : 'var(--color-neutral-200)'}` }}>
            <input type="checkbox" checked={marcados.has(l.id)} onChange={() => toggle(l.id)} />
            <span className="truncate"><IconeCultura id={l.cultura_id} /> {nomeLote(l)}</span>
          </label>
        ))}
      </div>

      <label className="flex items-start gap-2 text-[12.5px] font-semibold mt-1">
        <input type="checkbox" className="mt-0.5" checked={form.socio} onChange={e => setForm(f => ({ ...f, socio: e.target.checked }))} />
        <span>Sócio — divide as despesas desses lotes <span className="block text-[12.5px] font-normal text-muted-foreground">Desmarque para quem só vê e anota (ex.: funcionário).</span></span>
      </label>
      <label className="flex items-start gap-2 text-[12.5px] font-semibold">
        <input type="checkbox" className="mt-0.5" checked={form.admin} onChange={e => setForm(f => ({ ...f, admin: e.target.checked }))} />
        <span>Administrador do lote <span className="block text-[12.5px] font-normal text-muted-foreground">Pode lançar e editar as despesas desses lotes.</span></span>
      </label>

      <button type="submit" disabled={salvando}
        className="min-h-12 rounded-2xl text-[15px] font-bold text-white disabled:opacity-50 flex items-center justify-center gap-1.5"
        style={{ background: BRAND }}>
        {salvando && <Loader2 size={14} className="animate-spin" />} Dar acesso
      </button>
      {msg && <p className="text-[12.5px] font-medium px-1" style={{ color: msg.erro ? 'var(--color-red-600)' : 'var(--color-accent-600)' }}>{msg.t}</p>}
      <p className="text-[12.5px] text-muted-foreground">
        Só o nome já basta: depois você manda o convite e a pessoa cria a conta com o e-mail dela.
      </p>
    </form>
  );
}

/** Entrou (mostra o e-mail), convite aberto ou ainda não entrou. */
const situacaoTexto = (p) => {
  if (p.entrou) return emailVisivel(p.email) || 'Já entrou';
  if (!p.sabe) return emailVisivel(p.email);
  return p.conviteAte ? `Convite aberto até ${fmtBR(new Date(p.conviteAte).toLocaleDateString('sv-SE'))}` : 'Ainda não entrou';
};

export function AcessoLotesLista({ lotes = [], versao = 0 }) {
  const [pessoas, setPessoas] = useState([]);
  const [recarga, setRecarga] = useState(0);
  const [convidar, setConvidar] = useState(null);
  const loteIds = lotes.map(l => l.id).join(',');

  useEffect(() => {
    let cancel = false;
    const ids = loteIds ? loteIds.split(',') : [];
    Promise.all([loadMembrosPorLotes(ids), loadSituacaoMembros(ids)]).then(([porLote, situacao]) => {
      if (cancel) return;
      const m = new Map();
      Object.values(porLote).flat().forEach(x => {
        const k = x.email.toLowerCase();
        const p = m.get(k) || { email: x.email, nome: x.nome, entrou: false, itens: [] };
        const s = situacao?.[x.id];
        p.sabe = p.sabe || !!s; // sem resposta do banco, não diz se entrou
        p.entrou = p.entrou || !!s?.entrou;
        p.conviteAte = p.conviteAte || s?.conviteAte || null;
        p.itens.push(x);
        m.set(k, p);
      });
      setPessoas([...m.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')));
    });
    return () => { cancel = true; };
  }, [loteIds, versao, recarga]);

  const lotePorId = Object.fromEntries(lotes.map(l => [l.id, l]));

  const tirar = async (x) => {
    if (!window.confirm(`Tirar ${x.nome} de ${nomeLote(lotePorId[x.plantio_id])}? As divisões de despesa dessa pessoa nesse lote também saem.`)) return;
    if (await removeMembro(x.id)) setRecarga(n => n + 1);
  };

  if (!pessoas.length) return null;
  return (
    <div>
      <h2 className="text-[14.5px] font-bold text-foreground mb-2 px-0.5">Por lote</h2>
      <div className="card divide-y divide-border-button-default">
        {pessoas.map(p => (
          <div key={p.email} className="px-4 py-3">
            <div className="flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-[14.5px] font-bold truncate">{p.nome}</p>
                <p className="text-[12.5px] text-muted-foreground truncate">{situacaoTexto(p)}</p>
              </div>
              {p.sabe && !p.entrou && (
                <Pressable onClick={() => setConvidar({ id: p.itens[0].id, nome: p.nome, conviteAte: p.conviteAte, lotes: juntar(p.itens.map(x => nomeLote(lotePorId[x.plantio_id]))) })}
                  aria-label={`Convidar ${p.nome}`} className="card tecla-cartao min-h-11 px-3.5 flex items-center gap-1.5 text-[14px] font-bold text-accent-700 flex-shrink-0">
                  <Send size={16} aria-hidden="true" /> {p.conviteAte ? 'Convite' : 'Convidar'}
                </Pressable>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {p.itens.map(x => (
                <span key={x.id} className="inline-flex items-center gap-1 text-[12.5px] font-semibold pl-2.5 rounded-xl"
                  style={{ background: 'var(--color-accent-50)', color: BRAND }}>
                  <IconeCultura id={lotePorId[x.plantio_id]?.cultura_id} /> {nomeLote(lotePorId[x.plantio_id])}
                  <span className="text-[12.5px] font-bold opacity-80">· {x.participa_rateio === false ? 'acesso' : 'sócio'}</span>
                  {x.papel === 'admin' && <ShieldCheck size={14} aria-label="administra" />}
                  <button onClick={() => tirar(x)} aria-label={`Tirar ${p.nome} deste lote`}
                    className="w-11 h-11 flex items-center justify-center"><X size={16} style={{ color: 'var(--color-red-700)' }} aria-hidden="true" /></button>
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
      <JanelaConvite pessoa={convidar} lotes={convidar?.lotes} onFechar={() => setConvidar(null)} onMudou={() => setRecarga(n => n + 1)} />
    </div>
  );
}
