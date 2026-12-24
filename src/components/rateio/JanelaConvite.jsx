/** Convite de uma pessoa: cria o link e ajuda a mandar pelo WhatsApp. `pessoa`: { id, nome, conviteAte } */
import React, { useState } from 'react';
import { Check, Copy, Loader2, Send } from 'lucide-react';
import { cancelarConvite, criarConvite } from '../../hooks/useConvites';
import { enderecoConvite, mensagemConvite } from '../../lib/convite';
import { fmtBR } from '../../lib/recomendacao';
import JanelaBaixo from '../movimento/JanelaBaixo';
import Pressable from '../movimento/Pressable';
import Recado from '../Recado';

export default function JanelaConvite({ pessoa, lotes, onFechar, onMudou }) {
  return (
    <JanelaBaixo aberta={!!pessoa} onFechar={onFechar} titulo={pessoa ? `Convidar ${pessoa.nome}` : ''}>
      {pessoa && <Convite key={pessoa.id} pessoa={pessoa} lotes={lotes} onFechar={onFechar} onMudou={onMudou} />}
    </JanelaBaixo>
  );
}

const dia = (iso) => fmtBR(new Date(iso).toLocaleDateString('sv-SE'));

function Convite({ pessoa, lotes, onFechar, onMudou }) {
  const [link, setLink] = useState(null);
  const [indo, setIndo] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [erro, setErro] = useState('');

  const criar = async () => {
    setIndo(true); setErro('');
    const { data, erro: e } = await criarConvite(pessoa.id);
    setIndo(false);
    if (e || !data) { setErro(/ja_entrou/.test(e) ? `${pessoa.nome} já entrou no app. Não precisa de convite.` : 'Não consegui criar o convite. Confira o sinal e tente de novo.'); return; }
    setLink(enderecoConvite(data));
    onMudou?.();
  };
  const cancelar = async () => {
    setIndo(true); setErro('');
    const { erro: e } = await cancelarConvite(pessoa.id);
    setIndo(false);
    if (e) { setErro('Não consegui cancelar. Confira o sinal e tente de novo.'); return; }
    onMudou?.(); onFechar();
  };
  const copiar = async () => {
    try { await navigator.clipboard.writeText(link); setCopiado(true); setTimeout(() => setCopiado(false), 2500); }
    catch { setErro('Não consegui copiar. Segure o dedo no link acima e copie.'); }
  };

  return (
    <div className="flex flex-col gap-4 pt-1 pb-2">
      <p className="text-[14.5px] text-foreground leading-snug">
        Quem abrir o link entra como <strong>{pessoa.nome}</strong> e já vê {lotes || 'os lotes que participa'}, com as despesas e o que falta pagar. Mande só para essa pessoa.
      </p>
      {link ? (
        <>
          <p className="rounded-xl px-3.5 py-3 text-[13px] break-all select-all text-foreground" style={{ background: 'var(--color-neutral-100)', border: '1px solid var(--color-border-button-default)' }}>{link}</p>
          <Pressable tecla tamanho="grande" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(mensagemConvite(pessoa.nome, link))}`, '_blank', 'noopener')}
            className="w-full min-h-14 rounded-2xl text-[16px] font-bold text-white flex items-center justify-center gap-2" style={{ background: 'var(--color-accent-700)' }}>
            <Send size={19} aria-hidden="true" /> Mandar pelo WhatsApp
          </Pressable>
          <Pressable tamanho="grande" onClick={copiar} className="card tecla-cartao w-full min-h-12 text-[15px] font-bold text-accent-700 flex items-center justify-center gap-2">
            {copiado ? <><Check size={18} aria-hidden="true" /> Copiado</> : <><Copy size={18} aria-hidden="true" /> Copiar o link</>}
          </Pressable>
          <p className="text-[13px] text-muted-foreground text-center">Vale por 7 dias e para uma pessoa só.</p>
        </>
      ) : (
        <>
          {pessoa.conviteAte && <p className="text-[14px] text-muted-foreground">Já tem um convite aberto até {dia(pessoa.conviteAte)}. Se criar outro, o link antigo para de valer.</p>}
          <Pressable tecla tamanho="grande" onClick={criar} disabled={indo}
            className="w-full min-h-14 rounded-2xl text-[16px] font-bold text-white flex items-center justify-center gap-2 disabled:opacity-55" style={{ background: 'var(--color-accent-700)' }}>
            {indo && <Loader2 size={18} className="animate-spin" aria-hidden="true" />} {pessoa.conviteAte ? 'Criar outro link' : 'Criar o link'}
          </Pressable>
          {pessoa.conviteAte && <button type="button" onClick={cancelar} disabled={indo} className="min-h-11 text-[14.5px] font-semibold" style={{ color: 'var(--color-red-700)' }}>Cancelar o convite</button>}
        </>
      )}
      <Recado texto={erro} erro />
    </div>
  );
}
