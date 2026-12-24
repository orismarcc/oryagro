/** Trocar a senha: confere a de agora entrando de novo e só então grava a nova. */
import React, { useState } from 'react';
import { supabase } from '../../lib/supabase';
import Campo from '../Campo';
import Recado from '../Recado';
import Pressable from '../movimento/Pressable';

export default function TrocarSenha({ email, onTrocada }) {
  const [agora, setAgora] = useState('');
  const [nova, setNova] = useState('');
  const [repetir, setRepetir] = useState('');
  const [erro, setErro] = useState('');
  const [indo, setIndo] = useState(false);
  const mudar = (set) => (v) => { set(v); setErro(''); };

  const trocar = async (e) => {
    e.preventDefault();
    if (nova.length < 8) { setErro('A senha nova precisa de pelo menos 8 letras ou números.'); return; }
    if (nova !== repetir) { setErro('As duas senhas novas estão diferentes.'); return; }
    setIndo(true);
    try {
      const { error: naoConfere } = await supabase.auth.signInWithPassword({ email, password: agora });
      if (naoConfere) { setErro(naoConfere.message === 'Invalid login credentials' ? 'A senha de agora não confere.' : 'Não consegui conferir a senha. Veja o sinal e tente de novo.'); return; }
      const { error } = await supabase.auth.updateUser({ password: nova });
      if (error) { setErro(error.code === 'same_password' ? 'Essa já é a sua senha. Escolha outra.' : 'Não consegui trocar. Tente de novo.'); return; }
      onTrocada();
    } catch { setErro('Sem sinal. Confira a internet e tente de novo.'); } finally { setIndo(false); }
  };

  return (
    <form onSubmit={trocar} className="flex flex-col gap-4 pb-2">
      <Campo rotulo="Senha de agora" tipo="password" valor={agora} onMudar={mudar(setAgora)} autoComplete="current-password" />
      <Campo rotulo="Senha nova" tipo="password" valor={nova} onMudar={mudar(setNova)} nota="Pelo menos 8 letras ou números" autoComplete="new-password" />
      <Campo rotulo="Repita a senha nova" tipo="password" valor={repetir} onMudar={mudar(setRepetir)} autoComplete="new-password" />
      <Recado texto={erro} erro />
      <Pressable tecla tamanho="grande" type="submit" disabled={indo || !email || !agora || !nova || !repetir}
        className="w-full rounded-2xl text-[16px] font-bold text-white disabled:opacity-55" style={{ background: 'var(--color-accent-700)' }}>
        {indo ? 'Trocando…' : 'Trocar senha'}
      </Pressable>
    </form>
  );
}
