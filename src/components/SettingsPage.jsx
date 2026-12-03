import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, User, Lock, CheckCircle2, AlertCircle, Eye, EyeOff, Database, History, ChevronRight } from 'lucide-react';
import { supabase } from '../lib/supabase';
import BackupModal from './BackupModal';
import AuditLogModal from './AuditLogModal';

// ── Toggle (disabled placeholder) ────────────────────────────────────────────

function Toggle({ label, description }) {
  return (
    <div className="flex items-center justify-between py-3.5">
      <div className="flex-1 min-w-0 pr-4">
        <p className="text-[13px] font-semibold text-foreground opacity-50">{label}</p>
        {description && (
          <p className="text-[11px] text-muted-foreground mt-0.5 opacity-50">{description}</p>
        )}
      </div>
      <div
        className="w-10 h-6 rounded-full flex-shrink-0 relative opacity-40 cursor-not-allowed"
        style={{ background: 'var(--color-neutral-200)' }}
      >
        <div
          className="absolute top-1 left-1 w-4 h-4 rounded-full"
          style={{ background: 'white', boxShadow: '0 1px 3px rgb(0 0 0 / 0.15)' }}
        />
      </div>
    </div>
  );
}

// ── Inline message ────────────────────────────────────────────────────────────

function InlineMsg({ msg }) {
  if (!msg) return null;
  const isSuccess = msg.type === 'success';
  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={{ opacity: 0, height: 0 }}
      className="flex items-center gap-2 px-3 py-2.5 rounded-xl"
      style={{
        background: isSuccess ? 'var(--color-accent-50)' : 'var(--color-red-50)',
        border: `1px solid ${isSuccess ? 'var(--color-accent-300)' : 'var(--color-red-300)'}`,
      }}
    >
      {isSuccess
        ? <CheckCircle2 size={13} style={{ color: 'var(--color-accent-600)' }} className="flex-shrink-0" />
        : <AlertCircle  size={13} style={{ color: 'var(--color-red-600)' }} className="flex-shrink-0" />}
      <p className="text-[12px] font-medium" style={{ color: isSuccess ? 'var(--color-accent-600)' : 'var(--color-red-600)' }}>
        {msg.text}
      </p>
    </motion.div>
  );
}

// ── PerfilSection ─────────────────────────────────────────────────────────────

function PerfilSection() {
  const [userEmail, setUserEmail]         = useState('');
  const [displayName, setDisplayName]     = useState('');
  const [nameLoading, setNameLoading]     = useState(false);
  const [nameMsg, setNameMsg]             = useState(null);

  const [currentPass, setCurrentPass]     = useState('');
  const [newPass, setNewPass]             = useState('');
  const [confirmPass, setConfirmPass]     = useState('');
  const [showPass, setShowPass]           = useState(false);
  const [passLoading, setPassLoading]     = useState(false);
  const [passMsg, setPassMsg]             = useState(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      setUserEmail(user?.email || '');
      setDisplayName(
        user?.user_metadata?.display_name?.trim() ||
        user?.email?.split('@')[0] ||
        ''
      );
    });
  }, []);

  // ── Save display name ──────────────────────────────────────────────────────

  const handleSaveName = async (e) => {
    e.preventDefault();
    const trimmed = displayName.trim();
    if (!trimmed || trimmed.length < 2) return;
    setNameLoading(true);
    setNameMsg(null);

    const { error } = await supabase.auth.updateUser({ data: { display_name: trimmed } });
    if (error) {
      setNameMsg({ type: 'error', text: 'Ocorreu um erro ao salvar. Tente novamente.' });
      setNameLoading(false);
      return;
    }

    // Mirror to profiles table so farm member lookups stay in sync
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      await supabase.from('profiles').update({ display_name: trimmed }).eq('id', user.id);
    }

    setNameMsg({ type: 'success', text: 'Nome atualizado com sucesso' });
    setNameLoading(false);
  };

  // ── Change password ────────────────────────────────────────────────────────

  const handleChangePass = async (e) => {
    e.preventDefault();
    setPassMsg(null);

    if (newPass.length < 8) {
      setPassMsg({ type: 'error', text: 'A senha deve ter pelo menos 8 caracteres' });
      return;
    }
    if (newPass !== confirmPass) {
      setPassMsg({ type: 'error', text: 'As senhas não coincidem' });
      return;
    }

    setPassLoading(true);

    // Verify current password by attempting sign-in
    const { error: signInErr } = await supabase.auth.signInWithPassword({
      email: userEmail,
      password: currentPass,
    });
    if (signInErr) {
      setPassMsg({ type: 'error', text: 'Senha atual incorreta' });
      setPassLoading(false);
      return;
    }

    // Update to new password (session remains active)
    const { error: updateErr } = await supabase.auth.updateUser({ password: newPass });
    if (updateErr) {
      setPassMsg({ type: 'error', text: 'Ocorreu um erro ao salvar. Tente novamente.' });
    } else {
      setPassMsg({ type: 'success', text: 'Senha alterada com sucesso' });
      setCurrentPass('');
      setNewPass('');
      setConfirmPass('');
    }

    setPassLoading(false);
  };

  const nameValid = displayName.trim().length >= 2;

  return (
    <div className="space-y-5">

      {/* ── Nome ── */}
      <div className="card p-5">
        <div className="flex items-center gap-2 mb-4">
          <User size={15} style={{ color: 'var(--color-accent-700)' }} />
          <p className="text-[14px] font-bold text-foreground">Nome</p>
        </div>
        <form onSubmit={handleSaveName} className="space-y-3">
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
              Nome de exibição
            </label>
            <input
              type="text"
              value={displayName}
              onChange={e => { setDisplayName(e.target.value); setNameMsg(null); }}
              required
              minLength={2}
              className="w-full px-3 py-3 rounded-xl text-[14px] outline-none"
              style={{
                background: 'var(--color-neutral-100)',
                border: '1.5px solid var(--color-neutral-200)',
                color: 'var(--color-neutral-800)',
              }}
            />
          </div>
          {userEmail && (
            <p className="text-[11px] text-muted-foreground px-0.5">
              E-mail: {userEmail}
            </p>
          )}
          <AnimatePresence>{nameMsg && <InlineMsg msg={nameMsg} />}</AnimatePresence>
          <button
            type="submit"
            disabled={nameLoading || !nameValid}
            className="w-full py-3 rounded-2xl text-[13px] font-bold text-white transition-all active:scale-[0.98] disabled:opacity-50"
            style={{ background: 'var(--color-accent-700)' }}
          >
            {nameLoading ? 'Salvando…' : 'Salvar nome'}
          </button>
        </form>
      </div>

      {/* ── Senha ── */}
      <div className="card p-5">
        <div className="flex items-center gap-2 mb-4">
          <Lock size={15} style={{ color: 'var(--color-accent-700)' }} />
          <p className="text-[14px] font-bold text-foreground">Alterar Senha</p>
        </div>
        <form onSubmit={handleChangePass} className="space-y-3">
          {[
            { label: 'Senha atual',         value: currentPass,  setter: setCurrentPass,  placeholder: '••••••••' },
            { label: 'Nova senha (mín. 8 caracteres)', value: newPass,      setter: setNewPass,      placeholder: '••••••••' },
            { label: 'Confirmar nova senha', value: confirmPass,  setter: setConfirmPass,  placeholder: '••••••••' },
          ].map(({ label, value, setter, placeholder }) => (
            <div key={label} className="flex flex-col gap-1.5">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                {label}
              </label>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  value={value}
                  onChange={e => { setter(e.target.value); setPassMsg(null); }}
                  placeholder={placeholder}
                  required
                  className="w-full pl-3 pr-9 py-3 rounded-xl text-[14px] outline-none"
                  style={{
                    background: 'var(--color-neutral-100)',
                    border: '1.5px solid var(--color-neutral-200)',
                    color: 'var(--color-neutral-800)',
                  }}
                />
                {label === 'Senha atual' && (
                  <button
                    type="button"
                    onClick={() => setShowPass(s => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                    tabIndex={-1}
                  >
                    {showPass ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                )}
              </div>
            </div>
          ))}
          <AnimatePresence>{passMsg && <InlineMsg msg={passMsg} />}</AnimatePresence>
          <button
            type="submit"
            disabled={passLoading || !currentPass || !newPass || !confirmPass}
            className="w-full py-3 rounded-2xl text-[13px] font-bold text-white transition-all active:scale-[0.98] disabled:opacity-50"
            style={{ background: 'var(--color-accent-700)' }}
          >
            {passLoading ? 'Alterando…' : 'Alterar senha'}
          </button>
        </form>
      </div>
    </div>
  );
}

// ── Dados da fazenda (backup e histórico) ───────────────────────────────────
// Só aparece para quem administra ao menos uma propriedade.

function LinhaAcao({ Icon, titulo, sub, onClick }) {
  return (
    <button onClick={onClick} className="w-full flex items-center gap-3 py-3 text-left">
      <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: 'var(--color-accent-50)' }}>
        <Icon size={16} style={{ color: 'var(--color-accent-700)' }} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-[13px] font-bold text-foreground truncate">{titulo}</p>
        <p className="text-[11px] text-muted-foreground truncate">{sub}</p>
      </div>
      <ChevronRight size={16} className="text-muted-foreground flex-shrink-0" />
    </button>
  );
}

function DadosFazendaSection({ propriedades }) {
  const [backupDe, setBackupDe] = useState(null);
  const [historico, setHistorico] = useState(false);
  if (!propriedades.length) return null;
  return (
    <div className="card p-5 mt-5">
      <div className="flex items-center gap-2 mb-1">
        <Database size={15} style={{ color: 'var(--color-accent-700)' }} />
        <p className="text-[14px] font-bold text-foreground">Dados da fazenda</p>
      </div>
      <div className="divide-y divide-border">
        {propriedades.map(p => (
          <LinhaAcao key={p.id} Icon={Database} titulo={`Backup — ${p.nome}`}
            sub="Exportar ou importar os dados desta propriedade" onClick={() => setBackupDe(p)} />
        ))}
        <LinhaAcao Icon={History} titulo="Histórico de alterações" sub="Quem mudou o quê e quando (auditoria)"
          onClick={() => setHistorico(true)} />
      </div>
      {backupDe && <BackupModal propriedade={backupDe} onClose={() => setBackupDe(null)} />}
      {historico && <AuditLogModal onClose={() => setHistorico(false)} />}
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────

export default function SettingsPage({ onBack, propriedadesAdmin = [] }) {
  return (
    <div className="min-h-screen bg-background">
      {/* ── Header ── */}
      <div className="gradient-hero px-5 pb-5" style={{ paddingTop: 'var(--hero-pad-top)' }}>
        <button
          onClick={onBack}
          className="flex items-center gap-1.5 text-white/60 text-[12px] font-medium mb-4 hover:text-white transition-colors"
        >
          <ArrowLeft size={14} /> Início
        </button>
        <h1 className="font-display text-white text-2xl font-extrabold leading-tight">
          Configurações
        </h1>
        <p className="text-white/50 text-[12px] mt-1">Perfil, senha e dados da fazenda</p>
      </div>

      {/* ── Content ── */}
      <div className="page-body pt-5 pb-32">
        <PerfilSection />
        <DadosFazendaSection propriedades={propriedadesAdmin} />
      </div>
    </div>
  );
}
