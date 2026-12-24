/**
 * SettingsPage (Ajustes) — quem é você e quatro botões grandes: nome, senha,
 * cópia dos dados e o que mudou. Os dois últimos só para quem administra.
 */
import React, { useEffect, useState } from 'react';
import { ArrowLeft, DatabaseBackup, History, KeyRound, UserRound } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { iniciais } from '../lib/compradores';
import { useToast } from '../context/ToastContext';
import GuardarCopia from './ajustes/GuardarCopia';
import MudarNome from './ajustes/MudarNome';
import OQueMudou from './ajustes/OQueMudou';
import SairDaConta from './ajustes/SairDaConta';
import TrocarSenha from './ajustes/TrocarSenha';
import JanelaBaixo from './movimento/JanelaBaixo';
import ListaEscalonada, { ListaItem } from './movimento/ListaEscalonada';
import Pressable from './movimento/Pressable';

export default function SettingsPage({ onBack, onSignOut, propriedadesAdmin = [] }) {
  const toast = useToast();
  const [eu, setEu] = useState({ email: '', nome: '' });
  const [janela, setJanela] = useState(null);

  useEffect(() => {
    let cancel = false;
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      const u = session?.user;
      if (!u) return;
      const { data } = await supabase.from('profiles').select('display_name').eq('id', u.id).maybeSingle();
      if (!cancel) setEu({ email: u.email || '', nome: data?.display_name?.trim() || u.user_metadata?.display_name?.trim() || u.email?.split('@')[0] || '' });
    }).catch(() => { /* sem sinal: a tela abre sem o nome */ });
    return () => { cancel = true; };
  }, []);

  const fechar = () => setJanela(null);
  const admin = propriedadesAdmin.length > 0;
  const botoes = [
    { id: 'nome', lbl: 'Mudar nome', sub: 'Como os sócios veem você', Icon: UserRound, tom: 'accent' },
    { id: 'senha', lbl: 'Trocar senha', sub: 'Pede a senha de agora', Icon: KeyRound, tom: 'amber' },
    admin && { id: 'copia', lbl: 'Guardar cópia', sub: 'Seus dados num arquivo', Icon: DatabaseBackup, tom: 'blue' },
    admin && { id: 'mudou', lbl: 'O que mudou', sub: 'Quem mexeu e quando', Icon: History, tom: 'purple' },
  ].filter(Boolean);

  return (
    <div className="min-h-screen bg-background">
      <div className="gradient-hero px-2 pb-4" style={{ paddingTop: 'var(--hero-pad-top)' }}>
        <div className="max-w-2xl mx-auto flex items-center gap-1">
          <button type="button" onClick={onBack} aria-label="Voltar" className="w-11 h-11 flex items-center justify-center flex-shrink-0 text-foreground"><ArrowLeft size={21} aria-hidden="true" /></button>
          <div className="min-w-0">
            <h1 className="text-white text-[21px] font-bold leading-tight">Ajustes</h1>
            <p className="text-[13px] text-muted-foreground">Sua conta e seus dados</p>
          </div>
        </div>
      </div>

      <div className="px-4 pt-6 max-w-2xl mx-auto" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 110px)' }}>
        <div className="flex flex-col items-center text-center mb-6">
          <span className="w-[76px] h-[76px] rounded-full flex items-center justify-center text-[27px] font-bold" aria-hidden="true"
            style={{ background: 'var(--color-accent-100)', color: 'var(--color-accent-800)', border: '3px solid var(--color-card)' }}>{eu.nome ? iniciais(eu.nome) : ''}</span>
          <p className="text-[20px] font-bold text-foreground leading-tight mt-2.5 min-h-6">{eu.nome}</p>
          <p className="text-[13.5px] text-muted-foreground mt-0.5 break-all min-h-5">{eu.email}</p>
        </div>

        <ListaEscalonada className="grid grid-cols-2 gap-3">
          {botoes.map(({ id, lbl, sub, Icon, tom }, i) => (
            <ListaItem key={id} indice={i} className="flex">
              <Pressable onClick={() => setJanela(id)} className="card tecla-cartao flex-1 min-w-0 min-h-[132px] p-3.5 flex flex-col items-start text-left">
                <span className="w-11 h-11 rounded-xl flex items-center justify-center mb-3" style={{ background: `var(--color-${tom}-50)`, color: `var(--color-${tom}-700)` }}>
                  <Icon size={23} aria-hidden="true" />
                </span>
                <span className="block text-[16px] font-bold text-foreground leading-tight">{lbl}</span>
                <span className="block w-full text-[13px] text-muted-foreground leading-snug mt-1">{sub}</span>
              </Pressable>
            </ListaItem>
          ))}
        </ListaEscalonada>
        {onSignOut && <SairDaConta onSignOut={onSignOut} />}
      </div>

      <JanelaBaixo aberta={janela === 'nome'} onFechar={fechar} titulo="Mudar nome">
        <MudarNome atual={eu.nome} onSalvo={(nome) => { setEu(e => ({ ...e, nome })); fechar(); toast.success('Nome mudado.'); }} />
      </JanelaBaixo>
      <JanelaBaixo aberta={janela === 'senha'} onFechar={fechar} titulo="Trocar senha">
        <TrocarSenha email={eu.email} onTrocada={() => { fechar(); toast.success('Senha trocada.'); }} />
      </JanelaBaixo>
      <JanelaBaixo aberta={janela === 'copia'} onFechar={fechar} titulo="Cópia dos dados"><GuardarCopia propriedades={propriedadesAdmin} /></JanelaBaixo>
      <JanelaBaixo aberta={janela === 'mudou'} onFechar={fechar} titulo="O que mudou"><OQueMudou /></JanelaBaixo>
    </div>
  );
}
