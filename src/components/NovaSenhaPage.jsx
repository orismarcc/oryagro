/** NovaSenhaPage — aberta pelo link "Esqueci a senha": escolhe a senha nova e já entra. */
import React, { useState } from 'react';
import { supabase } from '../lib/supabase';
import Campo from './Campo';
import Logo from './Logo';
import Pressable from './movimento/Pressable';
import Recado from './Recado';

export default function NovaSenhaPage({ onPronto }) {
  const [senha, setSenha] = useState('');
  const [repetir, setRepetir] = useState('');
  const [erro, setErro] = useState('');
  const [indo, setIndo] = useState(false);

  const salvar = async (e) => {
    e.preventDefault();
    if (senha.length < 8) { setErro('A senha precisa de pelo menos 8 letras ou números.'); return; }
    if (senha !== repetir) { setErro('As duas senhas estão diferentes.'); return; }
    setIndo(true);
    const { error } = await supabase.auth.updateUser({ password: senha }).catch(err => ({ error: err }));
    setIndo(false);
    if (!error) { onPronto(); return; }
    setErro(error.code === 'same_password' ? 'Essa já é a sua senha. Escolha outra.' : 'Não consegui salvar. Confira o sinal e tente de novo.');
  };

  return (
    <div className="h-dvh overflow-y-auto bg-background">
      <form onSubmit={salvar} className="max-w-md mx-auto px-5 flex flex-col gap-4" style={{ paddingTop: 'calc(var(--safe-top) + 40px)', paddingBottom: 32 }}>
        <Logo size={56} animada />
        <div>
          <h1 className="text-[23px] font-bold text-foreground leading-tight">Crie sua senha nova</h1>
          <p className="text-[14.5px] text-muted-foreground mt-1.5">Depois de salvar você já entra.</p>
        </div>
        <Campo rotulo="Senha nova" tipo="password" valor={senha} onMudar={v => { setSenha(v); setErro(''); }} nota="Pelo menos 8 letras ou números" autoComplete="new-password" />
        <Campo rotulo="Repita a senha" tipo="password" valor={repetir} onMudar={v => { setRepetir(v); setErro(''); }} autoComplete="new-password" />
        <Recado texto={erro} erro />
        <Pressable tecla tamanho="grande" type="submit" disabled={indo || !senha || !repetir}
          className="w-full min-h-14 rounded-2xl text-[17px] font-bold text-white disabled:opacity-55" style={{ background: 'var(--color-accent-700)' }}>
          {indo ? 'Salvando…' : 'Salvar e entrar'}
        </Pressable>
        <button type="button" onClick={onPronto} className="min-h-11 text-[14.5px] font-semibold text-muted-foreground">Agora não</button>
      </form>
    </div>
  );
}
