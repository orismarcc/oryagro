/**
 * MembrosLoteCard — sócios do lote (botão O lote). Basta o nome: a pessoa entra
 * pelo link do convite (JanelaConvite) e passa a ver este lote.
 * Administrador do lote pode lançar e editar despesas do lote.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Users, Plus, Trash2, Loader2, ShieldCheck, Send } from 'lucide-react';
import { loadMembros, addMembro, removeMembro, updateMembro } from '../../hooks/useRateio';
import { loadSituacaoMembros } from '../../hooks/useConvites';
import { emailVisivel } from '../../lib/convite';
import { useToast } from '../../context/ToastContext';
import JanelaConvite from './JanelaConvite';

const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function MembrosLoteCard({ loteId, cor, podeGerir = true }) {
  const toast = useToast();
  const [membros, setMembros] = useState([]);
  const [loading, setLoading] = useState(true);
  const [aberto, setAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [situacao, setSituacao] = useState(null); // quem já entrou; null = não deu para ler
  const [convidar, setConvidar] = useState(null);
  const [form, setForm] = useState({ nome: '', email: '', papel: 'membro', participaRateio: true });

  const carregar = useCallback(async () => {
    const [ms, sit] = await Promise.all([loadMembros(loteId), loadSituacaoMembros([loteId])]);
    setMembros(ms);
    setSituacao(sit);
    setLoading(false);
  }, [loteId]);

  useEffect(() => {
    let cancel = false;
    Promise.all([loadMembros(loteId), loadSituacaoMembros([loteId])]).then(([ms, sit]) => { if (!cancel) { setMembros(ms); setSituacao(sit); setLoading(false); } });
    return () => { cancel = true; };
  }, [loteId]);

  const adicionar = async () => {
    if (!form.nome.trim() || (form.email.trim() && !EMAIL_OK.test(form.email.trim()))) {
      toast.error(form.nome.trim() ? 'Esse e-mail não parece certo. Corrija ou deixe em branco.' : 'Escreva o nome da pessoa.');
      return;
    }
    setSalvando(true);
    const r = await addMembro(loteId, form);
    setSalvando(false);
    if (!r.ok) { toast.error(r.duplicado ? 'Essa pessoa já está neste lote.' : 'Não foi possível adicionar.'); return; }
    toast.success(`${r.membro.nome} adicionado ✓`);
    setForm({ nome: '', email: '', papel: 'membro', participaRateio: true });
    setAberto(false);
    carregar();
  };

  const remover = async (m) => {
    if (!window.confirm(`Remover ${m.nome} do lote? As divisões de despesa dele também saem.`)) return;
    if (await removeMembro(m.id)) carregar();
    else toast.error('Não foi possível remover.');
  };

  const alternarPapel = async (m) => {
    if (await updateMembro(m.id, { papel: m.papel === 'admin' ? 'membro' : 'admin' })) carregar();
  };

  const alternarSocio = async (m) => {
    if (await updateMembro(m.id, { participa_rateio: m.participa_rateio === false })) carregar();
  };

  const inputStyle = { background: 'var(--color-neutral-100)', borderColor: 'var(--color-neutral-200)', '--tw-ring-color': cor };

  return (
    <div className="card p-4">
      <div className="flex items-center justify-between mb-3">
        <p className="section-label flex items-center gap-1.5"><Users size={13} /> Pessoas do lote</p>
        {podeGerir && !aberto && (
          <button onClick={() => setAberto(true)} className="text-[12px] font-bold flex items-center gap-1" style={{ color: cor }}>
            <Plus size={14} /> Adicionar
          </button>
        )}
      </div>

      {loading ? (
        <Loader2 size={18} className="animate-spin text-muted-foreground mx-auto" />
      ) : membros.length === 0 ? (
        <p className="text-[12px] text-muted-foreground">
          Ninguém além de você. Adicione quem divide os gastos (sócio) ou quem só precisa ver e anotar neste lote.
        </p>
      ) : (
        <div className="flex flex-col divide-y divide-border">
          {membros.map(m => (
            <div key={m.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-2">
              <div className="flex-1 min-w-[180px]">
                <p className="text-[13px] font-bold truncate flex items-center gap-1.5">
                  {m.nome}
                  {m.papel === 'admin' && (
                    <span className="text-[12px] font-bold px-1.5 py-0.5 rounded-full inline-flex items-center gap-0.5"
                      style={{ background: `color-mix(in srgb, ${cor} 9%, transparent)`, color: cor }}><ShieldCheck size={10} /> Admin</span>
                  )}
                  <span className="text-[12px] font-bold px-1.5 py-0.5 rounded-full"
                    style={m.participa_rateio === false
                      ? { background: 'var(--color-blue-100)', color: 'var(--color-blue-700)' }
                      : { background: 'var(--color-accent-100)', color: 'var(--color-accent-700)' }}>
                    {m.participa_rateio === false ? 'Só acesso' : 'Sócio'}
                  </span>
                </p>
                <p className="text-[12px] text-muted-foreground truncate flex items-center gap-1">
                  {situacao?.[m.id]?.entrou === false ? (situacao[m.id].conviteAte ? 'Convite aberto' : 'Ainda não entrou') : emailVisivel(m.email)}
                </p>
              </div>
              {podeGerir && (
                <div className="flex flex-wrap items-center gap-1.5 ml-auto">
                  {situacao?.[m.id]?.entrou === false && (
                    <button onClick={() => setConvidar({ id: m.id, nome: m.nome, conviteAte: situacao[m.id].conviteAte })} className="min-h-11 text-[13px] font-bold px-3 rounded-xl text-white flex items-center gap-1.5" style={{ background: 'var(--color-accent-700)' }}>
                      <Send size={14} aria-hidden="true" /> Convidar
                    </button>
                  )}
                  <button onClick={() => alternarSocio(m)} className="text-[12px] font-bold px-2 py-1 rounded-lg"
                    style={{ background: 'var(--color-neutral-200)', color: 'var(--color-neutral-500)' }}>
                    {m.participa_rateio === false ? 'Tornar sócio' : 'Só acesso'}
                  </button>
                  <button onClick={() => alternarPapel(m)} className="text-[12px] font-bold px-2 py-1 rounded-lg"
                    style={{ background: 'var(--color-neutral-200)', color: 'var(--color-neutral-500)' }}>
                    {m.papel === 'admin' ? 'Tirar admin' : 'Tornar admin'}
                  </button>
                  <button onClick={() => remover(m)} aria-label={`Remover ${m.nome}`}
                    className="min-w-[36px] min-h-[36px] flex items-center justify-center text-muted-foreground hover:text-red-500">
                    <Trash2 size={14} />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <JanelaConvite pessoa={convidar} onFechar={() => setConvidar(null)} onMudou={carregar} />

      {aberto && (
        <div className="mt-3 p-3 rounded-xl flex flex-col gap-2" style={{ background: `color-mix(in srgb, ${cor} 3%, transparent)`, border: `1px solid color-mix(in srgb, ${cor} 15%, transparent)` }}>
          <input placeholder="Nome (ex.: Samuel)" value={form.nome} onChange={e => setForm(f => ({ ...f, nome: e.target.value }))}
            className="w-full rounded-xl border px-3 py-2.5 text-[13px] focus:outline-none focus:ring-2" style={inputStyle} />
          <input type="email" placeholder="E-mail (não precisa)" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
            className="w-full rounded-xl border px-3 py-2.5 text-[13px] focus:outline-none focus:ring-2" style={inputStyle} />
          <label className="flex items-center gap-2 text-[12.5px] font-semibold">
            <input type="checkbox" checked={form.papel === 'admin'} onChange={e => setForm(f => ({ ...f, papel: e.target.checked ? 'admin' : 'membro' }))} />
            Administrador do lote (pode lançar e editar despesas)
          </label>
          <label className="flex items-center gap-2 text-[12.5px] font-semibold">
            <input type="checkbox" checked={form.participaRateio} onChange={e => setForm(f => ({ ...f, participaRateio: e.target.checked }))} />
            Sócio — divide as despesas deste lote
          </label>
          <div className="flex gap-2">
            <button onClick={adicionar} disabled={salvando}
              className="flex-1 py-2.5 rounded-xl text-[13px] font-bold text-white flex items-center justify-center gap-1.5 disabled:opacity-50"
              style={{ background: cor }}>
              {salvando ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Adicionar sócio
            </button>
            <button onClick={() => setAberto(false)} className="px-4 py-2.5 rounded-xl text-[13px] font-bold"
              style={{ background: 'var(--color-neutral-200)', color: 'var(--color-neutral-500)' }}>Cancelar</button>
          </div>
        </div>
      )}
    </div>
  );
}
