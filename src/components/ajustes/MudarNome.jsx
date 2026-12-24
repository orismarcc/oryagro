/** Mudar o nome que aparece no app e para os sócios (auth + profiles). */
import React, { useState } from 'react';
import { supabase } from '../../lib/supabase';
import Campo from '../Campo';
import Recado from '../Recado';
import Pressable from '../movimento/Pressable';

export default function MudarNome({ atual, onSalvo }) {
  const [nome, setNome] = useState(atual);
  const [indo, setIndo] = useState(false);
  const [erro, setErro] = useState('');
  const novo = nome.trim();

  const salvar = async (e) => {
    e.preventDefault();
    if (indo || novo.length < 2) return;
    setIndo(true);
    setErro('');
    try {
      const { data, error } = await supabase.auth.updateUser({ data: { display_name: novo } });
      if (error) throw error;
      // `profiles` é o que os sócios leem: sem ele, o nome antigo continuaria para os outros
      const { error: erroPerfil } = await supabase.from('profiles').update({ display_name: novo }).eq('id', data.user.id);
      if (erroPerfil) throw erroPerfil;
      onSalvo(novo);
    } catch {
      setErro('Não consegui salvar. Confira o sinal e tente de novo.');
      setIndo(false);
    }
  };

  return (
    <form onSubmit={salvar} className="flex flex-col gap-4 pb-2">
      <Campo rotulo="Seu nome" valor={nome} onMudar={v => { setNome(v); setErro(''); }} nota="É assim que os sócios veem você." autoComplete="name" />
      <Recado texto={erro} erro />
      <Pressable tecla tamanho="grande" type="submit" disabled={indo || novo.length < 2 || novo === atual}
        className="w-full rounded-2xl text-[16px] font-bold text-white disabled:opacity-55" style={{ background: 'var(--color-accent-700)' }}>
        {indo ? 'Salvando…' : 'Salvar nome'}
      </Pressable>
    </form>
  );
}
