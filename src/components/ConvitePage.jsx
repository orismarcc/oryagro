/** ConvitePage — quem abriu o link do convite e já está na conta: confirma e entra nos lotes. */
import React, { useState } from 'react';
import { aceitarConvite } from '../hooks/useConvites';
import { juntar, motivoConvite } from '../lib/convite';
import Logo from './Logo';
import Pressable from './movimento/Pressable';
import Recado from './Recado';

export default function ConvitePage({ codigo, convite, email, onPronto, onDepois, onOutraConta }) {
  const [indo, setIndo] = useState(false);
  const [erro, setErro] = useState(convite.situacao === 'ok' ? '' : motivoConvite(convite.situacao));
  const pode = convite.situacao === 'ok';

  const entrar = async () => {
    setIndo(true); setErro('');
    const { data } = await aceitarConvite(codigo);
    setIndo(false);
    if (data === 'ok') onPronto(); else setErro(motivoConvite(data));
  };

  return (
    <div className="h-dvh overflow-y-auto bg-background">
      <div className="max-w-md mx-auto px-5 flex flex-col gap-4" style={{ paddingTop: 'calc(var(--safe-top) + 40px)', paddingBottom: 32 }}>
        <Logo size={56} animada />
        <div>
          <h1 className="text-[23px] font-bold text-foreground leading-tight">{pode ? `Olá, ${convite.nome}` : 'Convite'}</h1>
          {pode && <p className="text-[15px] text-foreground leading-snug mt-2">{convite.de ? `${convite.de} te convidou para` : 'Este convite é para'} <strong>{juntar(convite.lotes)}</strong>.</p>}
          {pode && <p className="text-[14px] text-muted-foreground leading-snug mt-2">Esses lotes ficam ligados à conta <span className="break-all">{email}</span>.</p>}
        </div>
        <Recado texto={erro} erro />
        {pode && (
          <Pressable tecla tamanho="grande" onClick={entrar} disabled={indo}
            className="w-full min-h-14 rounded-2xl text-[17px] font-bold text-white disabled:opacity-55" style={{ background: 'var(--color-accent-700)' }}>
            {indo ? 'Entrando…' : 'Entrar nos meus lotes'}
          </Pressable>
        )}
        {pode && <button type="button" onClick={onOutraConta} disabled={indo} className="min-h-11 text-[14.5px] font-semibold text-accent-700">Usar outra conta</button>}
        <button type="button" onClick={onDepois} disabled={indo} className="min-h-11 text-[14.5px] font-semibold text-muted-foreground">{pode ? 'Agora não' : 'Ir para o app'}</button>
      </div>
    </div>
  );
}
