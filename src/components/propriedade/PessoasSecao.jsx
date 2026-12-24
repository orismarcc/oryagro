/**
 * PessoasSecao — quem participa: por lote (sócio ou só acesso) e quem vê a
 * propriedade inteira. Dar acesso fica recolhido, porque é raro. O app não cria contas.
 */
import React, { useEffect, useState } from 'react';
import { Loader2, Trash2, UserPlus } from 'lucide-react';
import { loadFarmMembers, addFarmMember, removeFarmMember, updateFarmMemberRole } from '../../hooks/useFarmMembers';
import { supabase } from '../../lib/supabase';
import { useToast } from '../../context/ToastContext';
import { AcessoLotesForm, AcessoLotesLista } from '../rateio/AcessoPorLote';
import LinhaInicio from '../inicio/LinhaInicio';
import Recolher from '../inicio/Recolher';
import JanelaBaixo from '../movimento/JanelaBaixo';
import Pressable from '../movimento/Pressable';

const PAPEIS = [['technician', 'Só vê e anota'], ['admin', 'Administra tudo']];
const campo = 'w-full mt-1 px-3 py-3 rounded-xl text-[16px] font-normal';

function Alguns({ opcoes, valor, onMudar }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {opcoes.map(([v, lbl]) => (
        <Pressable key={v} onClick={() => onMudar(v)} aria-pressed={valor === v} className="min-h-11 px-2 rounded-xl text-[13px] font-bold"
          style={valor === v
            ? { background: 'var(--color-accent-100)', color: 'var(--color-accent-800)', border: '1.5px solid var(--color-accent-700)' }
            : { background: 'var(--color-neutral-100)', color: 'var(--color-neutral-700)', border: '1.5px solid var(--color-neutral-200)' }}>
          {lbl}
        </Pressable>
      ))}
    </div>
  );
}

export default function PessoasSecao({ propriedade, lotes = [] }) {
  const toast = useToast();
  const [adicionar, setAdicionar] = useState(false);
  const [modo, setModo] = useState('lotes'); // 'lotes' = só alguns lotes · 'fazenda' = propriedade inteira
  const [versaoLotes, setVersaoLotes] = useState(0);
  const [membros, setMembros] = useState(null);
  const [euId, setEuId] = useState(null);
  const [email, setEmail] = useState('');
  const [papel, setPapel] = useState('technician');
  const [salvando, setSalvando] = useState(false);
  const [msg, setMsg] = useState(null);
  const [tirar, setTirar] = useState(null);

  useEffect(() => {
    let cancel = false;
    supabase.auth.getUser().then(({ data: { user } }) => { if (!cancel) setEuId(user?.id ?? null); });
    loadFarmMembers(propriedade.id).then(ms => { if (!cancel) setMembros(ms); });
    return () => { cancel = true; };
  }, [propriedade.id]);

  const enviar = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSalvando(true);
    setMsg(null);
    const r = await addFarmMember(propriedade.id, email.trim(), papel, euId);
    setSalvando(false);
    if (r.success) {
      setMembros(ms => [...(ms || []), r.member]);
      setEmail('');
      setMsg({ texto: 'Pronto, a pessoa já tem acesso.' });
    } else setMsg({ erro: true, texto: r.error });
  };

  const confirmarTirar = async () => {
    setSalvando(true);
    const ok = await removeFarmMember(tirar.id);
    setSalvando(false);
    if (!ok) { toast.error('Não consegui tirar o acesso.'); return; }
    setMembros(ms => ms.filter(m => m.id !== tirar.id));
    setTirar(null);
  };

  const mudarPapel = async (id, novo) => {
    if (await updateFarmMemberRole(id, novo)) setMembros(ms => ms.map(m => (m.id === id ? { ...m, role: novo } : m)));
    else toast.error('Não consegui mudar.');
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="card overflow-hidden">
        <LinhaInicio Icon={UserPlus} titulo="Dar acesso a alguém" sub="A alguns lotes ou à propriedade inteira"
          aberto={adicionar} onClick={() => setAdicionar(v => !v)} />
        <Recolher aberto={adicionar}>
          <div className="px-3.5 pb-4 flex flex-col gap-3">
            <Alguns opcoes={[['lotes', 'Só alguns lotes'], ['fazenda', 'Propriedade inteira']]} valor={modo} onMudar={v => { setModo(v); setMsg(null); }} />
            {modo === 'lotes' ? <AcessoLotesForm lotes={lotes} onAdded={() => setVersaoLotes(n => n + 1)} /> : (
              <form onSubmit={enviar} className="flex flex-col gap-3">
                <p className="text-[12.5px] text-muted-foreground">Vê <strong>todos</strong> os lotes, o estoque e os gastos. A pessoa precisa já ter conta no app.</p>
                <label className="text-[13px] font-semibold text-foreground">E-mail da pessoa
                  <input type="email" value={email} onChange={e => setEmail(e.target.value)} required className={campo} />
                </label>
                <Alguns opcoes={PAPEIS} valor={papel} onMudar={setPapel} />
                <Pressable tecla tamanho="grande" type="submit" disabled={salvando || !email.trim()}
                  className="rounded-2xl text-[15px] font-bold text-white disabled:opacity-50" style={{ background: 'var(--color-accent-700)' }}>
                  {salvando ? 'Salvando…' : 'Dar acesso'}
                </Pressable>
                {msg && <p className="text-[13px] font-semibold" style={{ color: msg.erro ? 'var(--color-red-700)' : 'var(--color-accent-700)' }}>{msg.texto}</p>}
              </form>
            )}
          </div>
        </Recolher>
      </div>

      <AcessoLotesLista lotes={lotes} versao={versaoLotes} />

      <section>
        <h2 className="text-[14.5px] font-bold text-foreground mb-2 px-0.5">Vê a propriedade inteira</h2>
        {!membros ? <div className="h-16 rounded-2xl bg-muted animate-pulse" /> : membros.length === 0 ? (
          <p className="card p-4 text-[13px] text-muted-foreground">Ninguém por enquanto.</p>
        ) : (
          <div className="card px-3.5">
            {membros.map((m, i) => {
              const dono = m.user_id === propriedade.user_id;
              return (
                <div key={m.id} className={`flex items-center gap-3 py-3 ${i ? 'border-t border-border-button-default' : ''}`}>
                  <span className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 text-[13px] font-bold"
                    style={{ background: 'var(--color-accent-100)', color: 'var(--color-accent-800)' }} aria-hidden="true">
                    {(m.displayName || m.email || '?').slice(0, 2).toUpperCase()}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-[14.5px] font-bold text-foreground truncate">{m.displayName || m.email}{m.user_id === euId ? ' (você)' : ''}</p>
                    <p className="text-[12.5px] text-muted-foreground truncate">{m.email}</p>
                    {!dono && (
                      <select value={m.role} onChange={e => mudarPapel(m.id, e.target.value)} aria-label={`O que ${m.displayName || m.email} pode fazer`}
                        className="mt-1.5 min-h-11 px-2 rounded-xl text-[13px] font-semibold">
                        {PAPEIS.map(([v, lbl]) => <option key={v} value={v}>{lbl}</option>)}
                      </select>
                    )}
                  </div>
                  {dono ? <span className="text-[12.5px] font-bold flex-shrink-0" style={{ color: 'var(--color-accent-700)' }}>Dono da conta</span> : (
                    <Pressable onClick={() => setTirar(m)} aria-label={`Tirar o acesso de ${m.displayName || m.email}`}
                      className="w-11 h-11 -mr-2 flex items-center justify-center flex-shrink-0" style={{ color: 'var(--color-red-700)' }}>
                      <Trash2 size={18} aria-hidden="true" />
                    </Pressable>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <JanelaBaixo aberta={!!tirar} onFechar={() => { if (!salvando) setTirar(null); }} titulo="Tirar o acesso?">
        <p className="text-[14px] text-foreground"><strong>{tirar?.displayName || tirar?.email}</strong> deixa de ver a propriedade inteira. O que já foi anotado continua.</p>
        <div className="grid grid-cols-2 gap-2.5 mt-5 mb-2">
          <Pressable tamanho="grande" onClick={() => setTirar(null)} disabled={salvando}
            className="rounded-2xl text-[14px] font-bold text-foreground" style={{ background: 'var(--color-neutral-200)' }}>Voltar</Pressable>
          <Pressable tamanho="grande" onClick={confirmarTirar} disabled={salvando}
            className="rounded-2xl text-[14px] font-bold flex items-center justify-center gap-2" style={{ background: 'var(--color-red-100)', color: 'var(--color-red-700)' }}>
            {salvando && <Loader2 size={17} className="animate-spin" />} Tirar acesso
          </Pressable>
        </div>
      </JanelaBaixo>
    </div>
  );
}
