/**
 * LoginPage — entrada do app: paisagem com a logo e um formulário só.
 * Modos: entrar · criar conta · esqueci a senha (manda um link por e-mail).
 * Com convite, já abre em "criar" com o nome da pessoa.
 */
import React, { useState } from 'react';
import { useVoltar } from '../hooks/useVoltar';
import { AnimatePresence, motion } from 'framer-motion';
import { supabase } from '../lib/supabase';
import { enderecoNovaSenha } from '../lib/linkSenha';
import { enderecoConvite, juntar, motivoConvite, voltouDoEmail } from '../lib/convite';
import { DUR } from '../lib/movimento';
import Campo from './Campo';
import Logo from './Logo';
import PaisagemEntrada from './PaisagemEntrada';
import Pressable from './movimento/Pressable';
import Recado from './Recado';

const MODOS = {
  entrar: { titulo: 'Que bom te ver', botao: 'Entrar', indo: 'Entrando…' },
  criar: { titulo: 'Criar conta', botao: 'Criar conta', indo: 'Criando…' },
  esqueci: { titulo: 'Esqueceu a senha?', sub: 'Escreva seu e-mail. Mandamos um link para você criar outra.', botao: 'Mandar o link', indo: 'Mandando…' },
};

function emPortugues(err) {
  const m = err?.message || '';
  const c = err?.code || '';
  if (m === 'Invalid login credentials') return 'E-mail ou senha não conferem.';
  if (m === 'Email not confirmed') return 'Falta confirmar seu e-mail. Procure a mensagem na sua caixa de entrada.';
  if (/already registered/i.test(m)) return 'Este e-mail já tem conta. Toque em Entrar.';
  if (c === 'email_address_not_authorized' || /not authorized/i.test(m)) return 'O link ainda não pode ser enviado para este e-mail. Fale com quem cuida do sítio.';
  if (/rate limit|security purposes/i.test(m)) return 'Já mandamos um link agora há pouco. Espere um pouco e tente de novo.';
  if (/fetch|network/i.test(m)) return 'Sem sinal. Confira a internet e tente de novo.';
  return 'Não deu certo. Tente de novo em instantes.';
}

function recadoInicial(linkFalhou, convite, convidado) {
  if (linkFalhou) return { erro: true, texto: 'O link venceu ou foi aberto em outro aparelho. Peça outro e abra neste mesmo aparelho.' };
  if (convite && !convidado) return { erro: true, texto: motivoConvite(convite.situacao) };
  if (convidado && voltouDoEmail) return { texto: 'E-mail confirmado. Agora entre com o seu e-mail e a sua senha.' };
  return null;
}

export default function LoginPage({ linkFalhou = false, codigo = null, convite = null }) {
  const convidado = convite?.situacao === 'ok' ? convite : null;
  const [modo, setModo] = useState(linkFalhou ? 'esqueci' : convidado && !voltouDoEmail ? 'criar' : 'entrar');
  const [nome, setNome] = useState(convidado?.nome || '');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [repetir, setRepetir] = useState('');
  const [indo, setIndo] = useState(false);
  const [recado, setRecado] = useState(() => recadoInicial(linkFalhou, convite, convidado));

  const trocar = (m) => { setModo(m); setRecado(null); setSenha(''); setRepetir(''); };
  useVoltar(modo !== 'entrar', () => trocar('entrar'), { tipo: 'secao' });
  const mudar = (set) => (v) => { set(v); if (recado?.erro) setRecado(null); };
  const falta = !email.trim() || (modo !== 'esqueci' && !senha) || (modo === 'criar' && (!repetir || nome.trim().length < 2));

  const enviar = async (e) => {
    e.preventDefault();
    if (indo || falta) return;
    setRecado(null);
    if (modo === 'criar' && senha.length < 6) { setRecado({ erro: true, texto: 'A senha precisa de pelo menos 6 letras ou números.' }); return; }
    if (modo === 'criar' && senha !== repetir) { setRecado({ erro: true, texto: 'As duas senhas estão diferentes.' }); return; }
    setIndo(true);
    const quem = email.trim();
    try {
      const { data, error } = modo === 'entrar'
        ? await supabase.auth.signInWithPassword({ email: quem, password: senha })
        : modo === 'criar'
          ? await supabase.auth.signUp({ email: quem, password: senha, options: { data: { display_name: nome.trim() }, ...(convidado ? { emailRedirectTo: enderecoConvite(codigo) } : {}) } })
          : await supabase.auth.resetPasswordForEmail(quem, { redirectTo: enderecoNovaSenha() });
      if (error) setRecado({ erro: true, texto: emPortugues(error) });
      // O Supabase não diz que o e-mail já existe: devolve um usuário sem identidade
      else if (modo === 'criar' && data?.user?.identities?.length === 0) { trocar('entrar'); setRecado({ erro: true, texto: 'Este e-mail já tem conta. Entre com a sua senha.' }); }
      // Sem confirmação por e-mail no Supabase, a conta já volta aberta: o app troca de tela sozinho
      else if (modo === 'criar' && data?.session) return;
      else if (modo === 'criar') { trocar('entrar'); setRecado({ texto: 'Conta criada! Abra o e-mail que mandamos para confirmar e depois entre aqui.' }); }
      else if (modo === 'esqueci') setRecado({ texto: 'Se este e-mail tem conta, o link chega em alguns minutos. Abra neste mesmo aparelho e veja também o lixo eletrônico.' });
    } catch (err) {
      setRecado({ erro: true, texto: emPortugues(err) });
    } finally { setIndo(false); }
  };

  const m = MODOS[modo];
  return (
    <div className="h-dvh overflow-y-auto bg-background">
      <div className="relative overflow-hidden" style={{ height: 'calc(var(--safe-top) + clamp(190px, 31vh, 290px))', background: 'linear-gradient(#c6ddcf, #e2ecd9)' }}>
        <PaisagemEntrada />
        <div className="relative flex items-center gap-2.5 max-w-md mx-auto px-5" style={{ paddingTop: 'calc(var(--safe-top) + 22px)' }}>
          <Logo size={50} animada />
          <h1 className="text-[26px] font-bold leading-none tracking-tight" style={{ color: 'var(--color-accent-900)' }}>OryAgro</h1>
        </div>
      </div>

      <div className="max-w-md mx-auto px-5 pt-1" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 28px)' }}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.form key={modo} onSubmit={enviar} className="flex flex-col gap-4"
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: DUR.rapida }}>
            <div>
              <h2 className="text-[23px] font-bold text-foreground leading-tight">{convidado && modo !== 'esqueci' ? `Olá, ${convidado.nome}` : m.titulo}</h2>
              {convidado && modo !== 'esqueci' && (
                <p className="text-[14.5px] text-foreground leading-snug mt-1.5">
                  {convidado.de ? `${convidado.de} te convidou para` : 'Este convite é para'} <strong>{juntar(convidado.lotes)}</strong>.{' '}
                  {modo === 'criar' ? 'Crie sua conta com o seu e-mail.' : 'Entre com o seu e-mail.'}
                </p>
              )}
              {m.sub && <p className="text-[14.5px] text-muted-foreground leading-snug mt-1.5">{m.sub}</p>}
            </div>
            {modo === 'criar' && !convidado && <Campo rotulo="Seu nome" valor={nome} onMudar={mudar(setNome)} autoComplete="name" />}
            <Campo rotulo="E-mail" tipo="email" valor={email} onMudar={mudar(setEmail)} autoComplete="email" inputMode="email" autoCapitalize="none" placeholder="voce@email.com" />
            {modo !== 'esqueci' && (
              <Campo rotulo="Senha" tipo="password" valor={senha} onMudar={mudar(setSenha)} nota={modo === 'criar' ? 'Pelo menos 6 letras ou números' : undefined}
                autoComplete={modo === 'criar' ? 'new-password' : 'current-password'} />
            )}
            {modo === 'criar' && <Campo rotulo="Repita a senha" tipo="password" valor={repetir} onMudar={mudar(setRepetir)} autoComplete="new-password" />}
            {modo === 'entrar' && (
              <button type="button" onClick={() => trocar('esqueci')} className="self-start -my-2 min-h-11 text-[14.5px] font-semibold text-accent-700">Esqueci a senha</button>
            )}
            <Recado texto={recado?.texto} erro={recado?.erro} />
            <Pressable tecla tamanho="grande" type="submit" disabled={indo || falta}
              className="w-full min-h-14 rounded-2xl text-[17px] font-bold text-white disabled:opacity-55" style={{ background: 'var(--color-accent-700)' }}>
              {indo ? m.indo : m.botao}
            </Pressable>
            <p className="text-center text-[14.5px] text-muted-foreground">
              {modo === 'entrar' ? 'Primeira vez?' : modo === 'criar' ? 'Já tem conta?' : 'Lembrou?'}{' '}
              <button type="button" onClick={() => trocar(modo === 'entrar' ? 'criar' : 'entrar')} className="min-h-11 px-1 font-semibold text-accent-700">
                {modo === 'entrar' ? 'Criar conta' : 'Entrar'}
              </button>
            </p>
          </motion.form>
        </AnimatePresence>
      </div>
    </div>
  );
}
