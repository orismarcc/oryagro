/**
 * MaisPage — o que não é do dia a dia, em botões grandes (como no painel do
 * lote), cada um já com uma informação: Propriedades · Dinheiro · Planejar · Ajustes.
 */
import React, { useEffect, useState } from 'react';
import { LogOut, Map as MapIcon, Settings, Sprout, Wallet } from 'lucide-react';
import { hojeLocalISO } from '../hooks/useAtividades';
import { loadMinhasContasPagar } from '../hooks/useParcelamento';
import Logo from './Logo';
import JanelaBaixo from './movimento/JanelaBaixo';
import Pressable from './movimento/Pressable';
import ListaEscalonada, { ListaItem } from './movimento/ListaEscalonada';

const plural = (n, um, muitos) => `${n} ${n === 1 ? um : muitos}`;

export default function MaisPage({ onNavigate, onSignOut, isGlobalAdmin = true, userName, nPropriedades = 0, nLotes = 0 }) {
  const [vencimento, setVencimento] = useState(null);
  const [saindo, setSaindo] = useState(false);

  useEffect(() => {
    if (!isGlobalAdmin) return undefined;
    let cancel = false;
    loadMinhasContasPagar().then(rs => { if (!cancel) setVencimento(rs[0]?.data_vencimento || null); }).catch(() => { /* sem sinal: texto fixo */ });
    return () => { cancel = true; };
  }, [isGlobalAdmin]);

  const [, m, d] = (vencimento || '').split('-');
  const botoes = [
    { id: 'propriedades', lbl: 'Propriedades', Icon: MapIcon, tom: 'accent',
      sub: nPropriedades ? `${plural(nPropriedades, 'propriedade', 'propriedades')}, ${plural(nLotes, 'lote', 'lotes')}` : 'Áreas, mapas e equipe' },
    isGlobalAdmin && { id: 'financeiro', lbl: 'Dinheiro', Icon: Wallet, tom: 'blue',
      sub: vencimento ? `Parcela ${vencimento < hojeLocalISO() ? 'venceu' : 'em'} ${d}/${m}` : 'Gastos, sócios e vendas' },
    { id: 'planejar', lbl: 'Planejar', Icon: Sprout, tom: 'amber', sub: 'Simular, comparar e calcular doses' },
    { id: 'configuracoes', lbl: 'Ajustes', Icon: Settings, tom: 'purple', sub: 'Perfil, senha e backup' },
  ].filter(Boolean);

  return (
    <div className="min-h-screen bg-background">
      <div className="gradient-hero px-5 pb-4" style={{ paddingTop: 'var(--hero-pad-top)' }}>
        <div className="max-w-2xl mx-auto flex items-center gap-3">
          <Logo size={38} style={{ borderRadius: 10 }} />
          <div className="min-w-0">
            <h1 className="text-white text-[21px] font-bold leading-tight">Mais</h1>
            {userName && <p className="text-[13px] text-muted-foreground truncate">{userName}</p>}
          </div>
        </div>
      </div>

      <div className="px-4 pt-4 max-w-2xl mx-auto" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 110px)' }}>
        <ListaEscalonada className="grid grid-cols-2 gap-3">
          {botoes.map(({ id, lbl, sub, Icon, tom }, i) => (
            <ListaItem key={id} indice={i} className={`flex ${botoes.length % 2 && i === botoes.length - 1 ? 'col-span-2' : ''}`}>
              <Pressable onClick={() => onNavigate(id)} className="card tecla-cartao flex-1 min-w-0 min-h-[132px] p-3.5 flex flex-col items-start text-left">
                <span className="w-11 h-11 rounded-xl flex items-center justify-center mb-3"
                  style={{ background: `var(--color-${tom}-50)`, color: `var(--color-${tom}-700)` }}>
                  <Icon size={23} aria-hidden="true" />
                </span>
                <span className="block text-[16px] font-bold text-foreground leading-tight">{lbl}</span>
                <span className="block w-full text-[12.5px] text-muted-foreground leading-snug mt-1">{sub}</span>
              </Pressable>
            </ListaItem>
          ))}
        </ListaEscalonada>

        {onSignOut && (
          <Pressable tamanho="grande" onClick={() => setSaindo(true)}
            className="w-full mt-5 flex items-center justify-center gap-2 text-[14.5px] font-bold" style={{ color: 'var(--color-red-700)' }}>
            <LogOut size={17} aria-hidden="true" /> Sair da conta
          </Pressable>
        )}
      </div>

      <JanelaBaixo aberta={saindo} onFechar={() => setSaindo(false)} titulo="Sair da conta?">
        <p className="text-[14px] text-muted-foreground mb-4">Para entrar de novo você vai precisar do e-mail e da senha.</p>
        <div className="flex gap-2.5 mb-2">
          <Pressable tamanho="grande" onClick={() => setSaindo(false)} className="card tecla-cartao flex-1 text-[15px] font-bold text-foreground">Ficar</Pressable>
          <Pressable tamanho="grande" onClick={onSignOut} className="flex-1 rounded-2xl text-[15px] font-bold text-white" style={{ background: 'var(--color-red-700)' }}>Sair</Pressable>
        </div>
      </JanelaBaixo>
    </div>
  );
}
