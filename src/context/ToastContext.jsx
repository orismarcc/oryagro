/**
 * Avisos do app (toasts) — agora desenhados pelo Toast do BoardUI
 * (components/base/toast). A API do app não mudou:
 *   const toast = useToast(); toast.success('Salvo!'); toast.error('Falhou');
 */
import React, { createContext, useContext, useEffect, useMemo } from 'react';
import { toast as bui, Toaster } from '@/components/base/toast/toast';

const ToastContext = createContext(null);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast deve ser usado dentro de <ToastProvider>');
  return ctx;
}

const dur = (d, padrao) => (d === 0 ? Infinity : d ?? padrao);

export function ToastProvider({ children }) {
  // Atalhos (mesma assinatura de antes: mensagem e duração opcional em ms; 0 = fica)
  const toast = useMemo(() => ({
    success: (msg, d) => bui.success(msg, { duration: dur(d, 4000) }),
    error:   (msg, d) => bui.error(msg, { duration: dur(d, 6000) }),
    // BoardUI não tem "aviso": usa o informativo
    warning: (msg, d) => bui.info(msg, { duration: dur(d, 5000) }),
    info:    (msg, d) => bui.info(msg, { duration: dur(d, 4000) }),
  }), []);

  // ── Erros de banco antes silenciosos → toast ───────────────────────────────
  // logDbError dispara 'oryagro:db-error' (com throttle). Aqui mostramos uma
  // mensagem genérica e segura ao usuário.
  useEffect(() => {
    const onDbError = (e) => {
      const isWrite = e?.detail?.kind === 'write';
      if (isWrite) toast.error('Não foi possível salvar. Verifique sua conexão e tente novamente.', 6000);
      else toast.warning('Conexão instável ao carregar dados. Alguns itens podem estar desatualizados.', 6000);
    };
    window.addEventListener('oryagro:db-error', onDbError);
    return () => window.removeEventListener('oryagro:db-error', onDbError);
  }, [toast]);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      {/* acima da barra inferior e de qualquer folha/modal */}
      <Toaster
        position="bottom-center"
        limit={3}
        aria-label="Avisos"
        closeLabel="Fechar"
        className="z-[9999] bottom-[calc(env(safe-area-inset-bottom,0px)+92px)]"
      />
    </ToastContext.Provider>
  );
}
