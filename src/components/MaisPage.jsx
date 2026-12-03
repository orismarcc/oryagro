/**
 * MaisPage.jsx — tudo o que não é do dia a dia, num lugar só.
 * Substitui o menu hambúrguer e a aba "Propriedades" da barra inferior.
 */
import React from 'react';
import {
  Building2, Wallet, TrendingUp, Settings, LogOut, ChevronRight,
} from 'lucide-react';
import Logo from './Logo';

const BRAND = 'var(--color-accent-700)';

export default function MaisPage({ onNavigate, onSignOut, isGlobalAdmin = true, userName }) {
  const grupos = [
    {
      titulo: 'Fazenda',
      itens: [
        { id: 'propriedades', Icon: Building2, lbl: 'Propriedades e lotes', sub: 'Áreas, mapas, equipe' },
      ],
    },
    {
      titulo: 'Dinheiro',
      itens: [
        isGlobalAdmin && { id: 'financeiro', Icon: Wallet, lbl: 'Dinheiro', sub: 'Resumo, projeções, sócios e relatórios' },
      ].filter(Boolean),
    },
    {
      titulo: 'Planejar',
      itens: [
        { id: 'planejar', Icon: TrendingUp, lbl: 'Planejar cultura', sub: 'Simular, comparar culturas e calcular doses' },
      ],
    },
    {
      titulo: 'Conta',
      itens: [
        { id: 'configuracoes', Icon: Settings, lbl: 'Configurações', sub: 'Perfil, senha e backup' },
      ],
    },
  ].filter(g => g.itens.length);

  return (
    <div className="min-h-screen bg-background">
      <div className="gradient-hero px-5 pb-6" style={{ paddingTop: 'var(--hero-pad-top)' }}>
        <div className="flex items-center gap-3">
          <Logo size={38} style={{ borderRadius: 10 }} />
          <div>
            <p className="text-white text-[18px] font-black leading-tight">Mais</p>
            {userName && <p className="text-white/60 text-[12px]">{userName}</p>}
          </div>
        </div>
      </div>

      <div className="px-4 pt-4 max-w-2xl mx-auto" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 110px)' }}>
        {grupos.map(g => (
          <div key={g.titulo} className="mb-5">
            <p className="section-label mb-2 px-1">{g.titulo}</p>
            <div className="card overflow-hidden">
              {g.itens.map((it, i) => (
                <button key={it.id} onClick={() => onNavigate(it.id)}
                  className="w-full flex items-center gap-3 px-4 py-3.5 text-left active:bg-black/[0.02]"
                  style={{ borderBottom: i < g.itens.length - 1 ? '1px solid var(--color-neutral-200)' : 'none' }}>
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: 'var(--color-accent-50)' }}>
                    <it.Icon size={17} style={{ color: BRAND }} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[13.5px] font-bold text-foreground">{it.lbl}</p>
                    <p className="text-[11px] text-muted-foreground truncate">{it.sub}</p>
                  </div>
                  <ChevronRight size={16} className="text-muted-foreground" />
                </button>
              ))}
            </div>
          </div>
        ))}

        {onSignOut && (
          <button onClick={() => { if (window.confirm('Sair da conta?')) onSignOut(); }}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl text-[13px] font-bold"
            style={{ background: 'var(--color-red-50)', color: 'var(--color-red-600)', border: '1px solid var(--color-red-200)' }}>
            <LogOut size={15} /> Sair
          </button>
        )}
      </div>
    </div>
  );
}
