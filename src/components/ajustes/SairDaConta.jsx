/** Botão "Sair da conta" com a confirmação (Mais e Ajustes). */
import React, { useState } from 'react';
import { LogOut } from 'lucide-react';
import JanelaBaixo from '../movimento/JanelaBaixo';
import Pressable from '../movimento/Pressable';

export default function SairDaConta({ onSignOut }) {
  const [aberta, setAberta] = useState(false);
  return (
    <>
      <Pressable tamanho="grande" onClick={() => setAberta(true)}
        className="w-full mt-5 flex items-center justify-center gap-2 text-[14.5px] font-bold" style={{ color: 'var(--color-red-700)' }}>
        <LogOut size={17} aria-hidden="true" /> Sair da conta
      </Pressable>
      <JanelaBaixo aberta={aberta} onFechar={() => setAberta(false)} titulo="Sair da conta?">
        <p className="text-[14px] text-muted-foreground mb-4">Para entrar de novo você vai precisar do e-mail e da senha.</p>
        <div className="flex gap-2.5 mb-2">
          <Pressable tamanho="grande" onClick={() => setAberta(false)} className="card tecla-cartao flex-1 text-[15px] font-bold text-foreground">Ficar</Pressable>
          <Pressable tamanho="grande" onClick={onSignOut} className="flex-1 rounded-2xl text-[15px] font-bold text-white" style={{ background: 'var(--color-red-700)' }}>Sair</Pressable>
        </div>
      </JanelaBaixo>
    </>
  );
}
