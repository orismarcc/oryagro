import React, { useState, useEffect, useRef, useCallback, Suspense, lazy } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Dashboard from './components/Dashboard';
import CulturaPicker from './components/CulturaPicker';
import CulturaPage from './components/CulturaPage';
import LotePage from './components/LotePage';
import LoginPage from './components/LoginPage';
import NovaSenhaPage from './components/NovaSenhaPage';
import ConvitePage from './components/ConvitePage';
import PropriedadesPage from './components/PropriedadesPage';
import PropriedadePage from './components/PropriedadePage';
import MigrationWizard from './components/MigrationWizard';
import SettingsPage from './components/SettingsPage';
import { can, FARM_ACTIONS } from './lib/permissions';
import NetworkStatusBanner from './components/NetworkStatus';
import MaisPage from './components/MaisPage';

// ── Páginas pesadas: carregadas sob demanda (code-splitting) ──────────────────
// Reduz o bundle inicial — recharts/jspdf e estas telas só baixam quando abertas.
const PlanejarPage      = lazy(() => import('./components/PlanejarPage'));
const CalendarioPage    = lazy(() => import('./components/CalendarioPage'));
const EstoquePage       = lazy(() => import('./components/EstoquePage'));
const DinheiroPage      = lazy(() => import('./components/DinheiroPage'));
const CompradoresPage   = lazy(() => import('./components/CompradoresPage'));
import InstallPWA from './components/InstallPWA';
import { CULTURAS } from './data/culturas';
import { useAuth } from './hooks/useAuth';
import { useConviteAberto } from './hooks/useConvites';
import { loadPropriedades, loadTodosLotes, loadLote } from './hooks/useSupabaseSync';
import { FarmProvider, useFarm } from './context/FarmContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { AnotarProvider, useAnotar } from './context/AnotarContext';
import { Home, CalendarDays, Package2, LayoutGrid, Plus, ArrowLeft } from 'lucide-react';
import Logo from './components/Logo';
import TelaTransicao from './components/movimento/TelaTransicao';
import Pressable from './components/movimento/Pressable';
import { MOLA, direcaoTela } from './lib/movimento';
import { useVoltar } from './hooks/useVoltar';
import { passosAteOInicio } from './lib/voltar';

const BRAND = 'var(--color-accent-700)';

export default function App() {
  const { session, loading: authLoading, displayName, signOut, linkSenha, encerrarLinkSenha } = useAuth();
  const { codigo, convite, fechar: fecharConvite } = useConviteAberto();

  if (authLoading || convite === undefined) {
    return (
      <ToastProvider>
        <div className="min-h-screen bg-background flex items-center justify-center">
          <Logo size={56} animada />
        </div>
      </ToastProvider>
    );
  }

  if (!session) {
    return (
      <ToastProvider>
        <LoginPage linkFalhou={linkSenha === 'falhou'} codigo={codigo} convite={convite} />
      </ToastProvider>
    );
  }

  if (linkSenha === 'ok') {
    return (
      <ToastProvider>
        <NovaSenhaPage onPronto={encerrarLinkSenha} />
      </ToastProvider>
    );
  }

  if (convite) {
    return (
      <ToastProvider>
        <ConvitePage codigo={codigo} convite={convite} email={session.user.email}
          onPronto={() => fecharConvite()} onDepois={() => fecharConvite(convite.situacao !== 'erro')} onOutraConta={signOut} />
      </ToastProvider>
    );
  }

  return (
    <ToastProvider>
      <FarmProvider session={session}>
        <AppInner session={session} displayName={displayName} signOut={signOut} />
      </FarmProvider>
    </ToastProvider>
  );
}

function AppInner({ session, displayName, signOut }) {
  const { getUserRole, isGlobalAdmin } = useFarm();
  const toast = useToast();

  // BUG-11: detecta expiração de sessão durante o uso e avisa o usuário
  const prevSessionRef = useRef(session);
  useEffect(() => {
    // Se havia sessão antes e agora não há — sessão expirou em uso
    if (prevSessionRef.current && !session) {
      toast.warning('Sua sessão expirou. Faça login novamente.');
    }
    prevSessionRef.current = session;
  }, [session]);

  // BUG-19: Sincronização entre abas — detecta mudanças no localStorage feitas por outra aba
  // e notifica o usuário para recarregar. Não faz reload automático para não interromper o usuário.
  useEffect(() => {
    // Prefixos de chaves que indicam dados do app alterados em outra aba
    const DATA_PREFIXES = ['propriedades_'];
    let lastNotified = 0;

    const onStorage = (e) => {
      if (!e.key) return;
      const isAppKey = DATA_PREFIXES.some(p => e.key.startsWith(p));
      if (!isAppKey) return;
      // Limita a uma notificação por 30 s para não spammar
      const now = Date.now();
      if (now - lastNotified < 30_000) return;
      lastNotified = now;
      toast.info('Dados atualizados em outra aba — recarregue a página para sincronizar.');
    };

    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [toast]);

  // BUG-18 + toque deslocado no app instalado:
  // html/body têm overflow:hidden e quem rola é o <main>. Se a raiz (html/body)
  // for rolada — scrollIntoView, teclado do Android, foco em campo — ela não
  // volta sozinha: o topo (botão Voltar) some e o Android passa a registrar o
  // toque deslocado em relação ao desenho. Por isso:
  //  1) o campo focado é trazido à vista rolando SÓ o contêiner rolável dele;
  //  2) qualquer rolagem da raiz é desfeita na hora.
  useEffect(() => {
    const zerarRaiz = () => {
      const html = document.documentElement;
      const body = document.body;
      if (html.scrollTop || body.scrollTop || window.scrollY) {
        html.scrollTop = 0;
        body.scrollTop = 0;
        window.scrollTo(0, 0);
      }
    };
    const roladorDe = (el) => {
      for (let n = el?.parentElement; n && n !== document.body; n = n.parentElement) {
        const oy = getComputedStyle(n).overflowY;
        if ((oy === 'auto' || oy === 'scroll') && n.scrollHeight > n.clientHeight) return n;
      }
      return null;
    };
    const trazerCampoAVista = () => {
      const el = document.activeElement;
      if (!el || !['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return;
      // Só campos de digitação: checkbox/radio do react-aria têm um <input>
      // escondido fora do lugar — rolar até ele "pula" o painel no meio do toque.
      if (el.tagName === 'INPUT' && /^(checkbox|radio|range|button|submit|reset|file|color|hidden|image)$/i.test(el.type)) return;
      const box = roladorDe(el);
      if (!box) return;
      const vvh = window.visualViewport?.height ?? window.innerHeight;
      const r = el.getBoundingClientRect();
      const b = box.getBoundingClientRect();
      const visivelAte = Math.min(b.bottom, vvh) - 12;
      if (r.bottom > visivelAte) box.scrollTop += r.bottom - visivelAte + 24;
      else if (r.top < b.top + 12) box.scrollTop -= (b.top + 12) - r.top;
    };
    let t = null;
    const aoMudarViewport = () => {
      zerarRaiz();
      clearTimeout(t);
      t = setTimeout(() => { trazerCampoAVista(); zerarRaiz(); }, 120);
    };
    const vv = window.visualViewport;
    vv?.addEventListener('resize', aoMudarViewport);
    vv?.addEventListener('scroll', zerarRaiz);
    window.addEventListener('scroll', zerarRaiz, { passive: true });
    // body com overflow:hidden é rolador próprio: o scroll dele não chega ao window
    document.body.addEventListener('scroll', zerarRaiz, { passive: true });
    document.addEventListener('focusin', aoMudarViewport);
    const aoSairDoCampo = () => setTimeout(zerarRaiz, 50);
    document.addEventListener('focusout', aoSairDoCampo);
    return () => {
      clearTimeout(t);
      vv?.removeEventListener('resize', aoMudarViewport);
      vv?.removeEventListener('scroll', zerarRaiz);
      window.removeEventListener('scroll', zerarRaiz);
      document.body.removeEventListener('scroll', zerarRaiz);
      document.removeEventListener('focusin', aoMudarViewport);
      document.removeEventListener('focusout', aoSairDoCampo);
    };
  }, []);

  // Ref para o contêiner de scroll principal — reseta scrollTop diretamente,
  // método mais confiável no WebView do Android vs. window.scrollTo.
  const mainRef = useRef(null);

  // ── Navegação ──────────────────────────────────────────────────────────────
  // Barra inferior: Início · Agenda · [Anotar] · Estoque · Mais.
  // mainView: 'dashboard' | 'calendario' | 'estoque' | 'mais' | 'lote' | 'cultura-picker' | 'cultura'
  //         | 'propriedades' | 'propriedade' | 'financeiro' (Dinheiro) | 'compradores'
  //         | 'planejar' (Vale a pena · O que dá mais · Quanto usar) | 'configuracoes'
  const [mainView, setMainView]             = useState('dashboard');

  const [culturaId, setCulturaId]           = useState(null);
  const [culturaTab, setCulturaTab]         = useState('lotes');
  const [autoOpenLoteForm, setAutoOpenLoteForm] = useState(false);
  const [loteDoPlano, setLoteDoPlano]       = useState(null); // medidas vindas do Planejar: { culturaId, calc, espEstaca, geo }
  const [selectedLote, setSelectedLote]     = useState(null);
  const [selectedPropriedade, setSelectedPropriedade] = useState(null);

  // Sentido da transição entre telas (Campo vivo). Mesma tela com outro conteúdo
  // (aba da cultura, outro lote) dá direção 0: só esmaece.
  const chaveTela =
    mainView === 'cultura'        ? `cultura-${culturaId}-${culturaTab}` :
    mainView === 'lote'           ? `lote-${selectedLote?.id}` :
    mainView === 'propriedade'    ? `propriedade-${selectedPropriedade?.id}` :
    mainView;
  const [telaAnterior, setTelaAnterior] = useState({ view: mainView, chave: chaveTela });
  const [direcao, setDirecao] = useState(0);
  if (telaAnterior.chave !== chaveTela) {
    setTelaAnterior({ view: mainView, chave: chaveTela });
    setDirecao(direcaoTela(telaAnterior.view, mainView));
  }

  const [showMigrationWizard, setShowMigrationWizard] = useState(false);
  const [compradoresFrom, setCompradoresFrom] = useState('mais'); // de onde abriu Compradores (para o Voltar)
  const [propriedades, setPropriedades] = useState([]);
  const [allLotes, setAllLotes] = useState([]);
  // De onde cada tela de detalhe foi aberta — o "voltar" retorna para lá.
  const [loteOpenedFrom, setLoteOpenedFrom]       = useState('dashboard');
  const [pickerOpenedFrom, setPickerOpenedFrom]   = useState('dashboard');
  const [culturaOpenedFrom, setCulturaOpenedFrom] = useState('dashboard');

  // Reseta scroll ao trocar de tela (scrollTop no contêiner real + rAF pós-render).
  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;
    el.scrollTop = 0;
    const id = requestAnimationFrame(() => { if (el) el.scrollTop = 0; });
    return () => cancelAnimationFrame(id);
  }, [mainView, selectedLote?.id, selectedPropriedade?.id]);

  // Propriedades + lotes (usados pelo Anotar, Análise e navegação)
  const refreshDados = useCallback(() =>
    Promise.all([loadPropriedades(), loadTodosLotes()]).then(([props, ls]) => {
      setPropriedades(props);
      setAllLotes(ls);
      if (props.length === 0 && ls.length > 0) setShowMigrationWizard(true);
    }), []);
  useEffect(() => {
    if (!session) return;
    refreshDados();
  }, [session, refreshDados]);

  // Depois de anotar: o banco pode ter mudado o lote aberto (ex.: transplante muda
  // o total de plantas), então recarrega ele junto com as listas.
  const aposAnotar = async () => {
    refreshDados();
    if (!selectedLote?.id) return;
    const atual = await loadLote(selectedLote.id);
    if (atual) setSelectedLote(l => (l?.id === atual.id ? { ...l, ...atual } : l));
  };

  // Propriedade "padrão" para o Estoque quando não há uma aberta: se só existe uma, é ela.
  const propriedadePadrao = selectedPropriedade ?? (propriedades.length === 1 ? propriedades[0] : null);

  const irPara = (view) => {
    setLoteDoPlano(null);
    setMainView(view);
    setCulturaId(null);
    setAutoOpenLoteForm(false);
  };

  // ── Lote ──
  const abrirLote = (lote, origem = 'dashboard') => {
    setSelectedLote(lote);
    setLoteOpenedFrom(origem);
    if (lote.propriedade_id) {
      const prop = propriedades.find(p => p.id === lote.propriedade_id) ?? null;
      if (prop) setSelectedPropriedade(prop);
    }
    setMainView('lote');
  };
  const handleBackFromLote = () => {
    setSelectedLote(null);
    setMainView(['propriedade', 'financeiro'].includes(loteOpenedFrom) ? loteOpenedFrom : 'dashboard');
    refreshDados();
  };

  // ── Novo lote (escolher cultura → formulário) ──
  const handleAddLote = (origem = 'dashboard') => {
    setPickerOpenedFrom(origem);
    setMainView('cultura-picker');
  };
  const handlePickCultura = (id) => {
    setLoteDoPlano(null);
    setCulturaId(id);
    setCulturaTab('lotes');
    setAutoOpenLoteForm(true);
    setCulturaOpenedFrom(pickerOpenedFrom);
    setMainView('cultura');
  };
  const handleBackFromPicker = () => setMainView(pickerOpenedFrom === 'propriedade' ? 'propriedade' : 'dashboard');
  const handleAddLoteFromPropriedade = (cid) => {
    setPickerOpenedFrom('propriedade');
    setLoteDoPlano(null);
    if (cid && CULTURAS[cid]) {
      setCulturaId(cid);
      setCulturaTab('lotes');
      setAutoOpenLoteForm(true);
      setCulturaOpenedFrom('propriedade');
      setMainView('cultura');
    } else {
      setMainView('cultura-picker');
    }
  };

  // Planejar → "Criar este lote": o mesmo cadastro, já com as medidas da conta.
  const criarLoteDoPlano = (cid, medidas) => {
    setLoteDoPlano({ culturaId: cid, ...medidas });
    setCulturaId(cid);
    setCulturaTab('lotes');
    setAutoOpenLoteForm(true);
    setCulturaOpenedFrom('planejar');
    setMainView('cultura');
  };

  // ── Guia técnico da cultura (aberto a partir do lote) ──
  const abrirGuia = (cid) => {
    setCulturaId(cid);
    setCulturaTab('cronograma');
    setAutoOpenLoteForm(false);
    setCulturaOpenedFrom('lote');
    setMainView('cultura');
  };
  const destinoDaCultura = () => (culturaOpenedFrom === 'lote' && selectedLote ? 'lote'
    : ['propriedade', 'planejar'].includes(culturaOpenedFrom) ? culturaOpenedFrom : 'dashboard');
  const handleBackFromCultura = () => {
    const destino = destinoDaCultura();
    setCulturaId(null);
    setAutoOpenLoteForm(false);
    setMainView(destino);
    refreshDados();
  };

  // ── Propriedades e lotes (via Mais) ──
  // A propriedade pode ser aberta pelo Início ou por Mais → Propriedades; o voltar respeita a origem.
  const [propriedadeOrigem, setPropriedadeOrigem] = useState('propriedades');
  const handleSelectPropriedade = (p, origem = 'propriedades') => { setPropriedadeOrigem(origem); setSelectedPropriedade(p); setMainView('propriedade'); };
  const aposCriarPropriedade = (p) => { refreshDados(); handleSelectPropriedade(p); };
  const handleBackFromPropriedade = () => { setSelectedPropriedade(null); setMainView(propriedadeOrigem); };

  const cultura = culturaId ? CULTURAS[culturaId] : null;

  // Papel do usuário na propriedade em foco
  const userRole = getUserRole(selectedPropriedade?.id);

  // Telas restritas a administradores
  const ADMIN_ONLY_VIEWS = ['financeiro', 'compradores'];
  const navegarMais = (view) => {
    if (ADMIN_ONLY_VIEWS.includes(view) && !isGlobalAdmin) return;
    // Com uma propriedade só, abre direto nela.
    if (view === 'propriedades' && propriedades.length === 1) { handleSelectPropriedade(propriedades[0], 'mais'); return; }
    if (view === 'propriedades') setSelectedPropriedade(null);
    irPara(view);
  };
  const voltarMais = () => irPara('mais');
  const voltarCompradores = () => irPara(compradoresFrom || 'mais');

  // Botão "voltar" do celular: igual à seta de cada tela; as abas voltam para o Início.
  const origemDaTela = {
    calendario: 'dashboard', estoque: 'dashboard', mais: 'dashboard',
    propriedades: 'mais', financeiro: 'mais', planejar: 'mais', configuracoes: 'mais',
    compradores: compradoresFrom || 'mais',
    propriedade: propriedadeOrigem,
    lote: ['propriedade', 'financeiro'].includes(loteOpenedFrom) ? loteOpenedFrom : 'dashboard',
    'cultura-picker': pickerOpenedFrom === 'propriedade' ? 'propriedade' : 'dashboard',
    cultura: destinoDaCultura(),
  };
  const setaDaTela = {
    propriedades: voltarMais, financeiro: voltarMais, planejar: voltarMais, configuracoes: voltarMais,
    compradores: voltarCompradores, propriedade: handleBackFromPropriedade, lote: handleBackFromLote,
    'cultura-picker': handleBackFromPicker, cultura: handleBackFromCultura,
  };
  const niveis = passosAteOInicio(mainView, origemDaTela);
  useVoltar(niveis > 0, setaDaTela[mainView] ?? (() => irPara('dashboard')), { tipo: 'tela', niveis });

  // Qual aba da barra fica acesa
  const VIEWS_MAIS = ['mais', 'propriedades', 'propriedade', 'financeiro', 'compradores',
    'planejar', 'configuracoes'];
  const abaAtiva =
    mainView === 'calendario' ? 'calendario'
    : mainView === 'estoque' ? 'estoque'
    : VIEWS_MAIS.includes(mainView) ? 'mais'
    : (mainView === 'lote' && ['propriedade', 'financeiro'].includes(loteOpenedFrom)) ? 'mais'
    : (mainView === 'cultura' && culturaOpenedFrom === 'planejar') ? 'mais'
    : 'dashboard';
  const corAtiva = mainView === 'lote' && selectedLote && CULTURAS[selectedLote.cultura_id]
    ? CULTURAS[selectedLote.cultura_id].cor : BRAND;

  return (
    <AnotarProvider lotes={allLotes} onAbrir={refreshDados} onSalvo={aposAnotar}>
      {/* 100% do body (que já desconta as áreas seguras); 100dvh somava as áreas e transbordava no app instalado */}
      <div className="bg-background" style={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <NetworkStatusBanner />
        <InstallPWA />

        <main
          ref={mainRef}
          className="pb-36"
          style={{
            flex: '1 1 0%',
            minHeight: 0,              /* necessário para overflow funcionar em flex */
            overflowY: 'auto',
            overflowX: 'hidden',
            WebkitOverflowScrolling: 'touch',
            overscrollBehavior: 'none',
          }}
        >
          <AnimatePresence mode="wait" custom={direcao}>
            <TelaTransicao
              key={chaveTela}
              direcao={direcao}
            >
              <Suspense fallback={
                <div className="flex items-center justify-center py-24">
                  <Logo size={56} animada />
                </div>
              }>
              {mainView === 'dashboard' && (
                <Dashboard
                  onAddLote={() => handleAddLote('dashboard')}
                  onSelectLote={(l) => abrirLote(l, 'dashboard')}
                  onSelectPropriedade={(p) => handleSelectPropriedade(p, 'dashboard')}
                  onGoEstoque={() => setMainView('estoque')}
                  onGoAgenda={() => irPara('calendario')}
                  onGoCompradores={isGlobalAdmin ? () => { setCompradoresFrom('dashboard'); irPara('compradores'); } : null}
                  userName={displayName}
                />
              )}
              {mainView === 'calendario' && <CalendarioPage podeDinheiro={isGlobalAdmin} />}
              {mainView === 'estoque' && (
                <EstoquePage
                  propriedadeId={propriedadePadrao?.id ?? null}
                />
              )}
              {mainView === 'mais' && (
                <MaisPage onNavigate={navegarMais} onSignOut={signOut} isGlobalAdmin={isGlobalAdmin} userName={displayName}
                  nPropriedades={propriedades.length} nLotes={allLotes.length} />
              )}
              {mainView === 'cultura-picker' && (
                <CulturaPicker onSelectCultura={handlePickCultura} onBack={handleBackFromPicker} />
              )}
              {mainView === 'cultura' && cultura && (
                <CulturaPage
                  cultura={cultura}
                  onBack={handleBackFromCultura}
                  autoOpenLoteForm={autoOpenLoteForm}
                  propriedadeId={propriedadePadrao?.id ?? null}
                  initialTab={culturaTab}
                  medidas={loteDoPlano}
                  loteInicial={culturaOpenedFrom === 'lote' ? selectedLote?.id : null}
                  onLoteAtualizado={(l) => {
                    setSelectedLote(s => (s?.id === l.id ? { ...s, ...l } : s));
                    refreshDados();
                  }}
                  onLoteCriado={(novo) => {
                    refreshDados();
                    setCulturaId(null);
                    setAutoOpenLoteForm(false);
                    abrirLote(novo, culturaOpenedFrom === 'propriedade' ? 'propriedade' : 'dashboard');
                  }}
                />
              )}
              {mainView === 'lote' && selectedLote && CULTURAS[selectedLote.cultura_id] && (
                <LotePage
                  lote={selectedLote}
                  cultura={CULTURAS[selectedLote.cultura_id]}
                  onBack={handleBackFromLote}
                  userRole={userRole}
                  propriedade={selectedPropriedade}
                  onRepetido={(l) => abrirLote(l, loteOpenedFrom)}
                  onAbrirGuia={abrirGuia}
                  onLoteAtualizado={(l) => {
                    setSelectedLote(s => (s?.id === l.id ? { ...s, ...l } : s));
                    refreshDados();
                  }}
                />
              )}
              {mainView === 'planejar'   && <PlanejarPage onBack={voltarMais} lotes={allLotes} inicial={loteDoPlano?.culturaId ?? null} onCriarLote={criarLoteDoPlano} />}
              {mainView === 'configuracoes' && (
                <SettingsPage onBack={voltarMais} onSignOut={signOut}
                  propriedadesAdmin={propriedades.filter(p => can(getUserRole(p.id), FARM_ACTIONS.DELETE_ANY))} />
              )}
              {mainView === 'financeiro'    && isGlobalAdmin && (
                <DinheiroPage onBack={voltarMais} propriedades={propriedades}
                  onAbrirVendas={() => { setCompradoresFrom('financeiro'); irPara('compradores'); }}
                  onAbrirLote={(l) => abrirLote(l, 'financeiro')} />
              )}
              {mainView === 'compradores'   && isGlobalAdmin && (
                <CompradoresPage onBack={voltarCompradores} />
              )}
              {mainView === 'propriedades' && (
                <PropriedadesPage
                  onBack={voltarMais}
                  onSelectPropriedade={handleSelectPropriedade}
                  onCriada={aposCriarPropriedade}
                />
              )}
              {mainView === 'propriedade' && selectedPropriedade && (
                <PropriedadePage
                  propriedade={selectedPropriedade}
                  userRole={userRole}
                  onBack={handleBackFromPropriedade}
                  onSelectLote={(l) => abrirLote(l, 'propriedade')}
                  onAddLote={handleAddLoteFromPropriedade}
                  onMudou={(p) => {
                    if (p) setSelectedPropriedade(s => (s?.id === p.id ? { ...s, ...p } : s));
                    refreshDados();
                  }}
                  onCriada={aposCriarPropriedade}
                  onExcluida={() => { setSelectedPropriedade(null); refreshDados(); irPara(propriedades.length === 2 ? 'mais' : 'propriedades'); }}
                />
              )}
              </Suspense>
            </TelaTransicao>
          </AnimatePresence>
        </main>

        {/* ── Barra inferior: 4 destinos + Anotar no centro ── */}
        <BarraInferior aba={abaAtiva} cor={corAtiva} onNav={(v) => {
          if (v === 'mais' && VIEWS_MAIS.includes(mainView) && mainView !== 'mais') { irPara('mais'); return; }
          irPara(v);
        }} />

        {showMigrationWizard && (
          <MigrationWizard
            onComplete={(prop) => {
              setShowMigrationWizard(false);
              setSelectedPropriedade(prop);
            }}
          />
        )}
      </div>
    </AnotarProvider>
  );
}

// ── Barra inferior ───────────────────────────────────────────────────────────
const NAV = [
  { value: 'dashboard',  label: 'Início',  Icon: Home },
  { value: 'calendario', label: 'Agenda',  Icon: CalendarDays },
  { value: 'anotar' },
  { value: 'estoque',    label: 'Estoque', Icon: Package2 },
  { value: 'mais',       label: 'Mais',    Icon: LayoutGrid },
];

function BarraInferior({ aba, cor, onNav }) {
  const { anotar } = useAnotar();
  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-50"
      style={{
        paddingBottom: 'max(env(safe-area-inset-bottom), 8px)',
        willChange: 'transform',
        transform: 'translateZ(0)',
        WebkitTransform: 'translateZ(0)',
      }}
    >
      <div
        className="mx-3 mb-1 rounded-3xl border border-border-button-default max-w-xl sm:mx-auto shadow-dropdown"
        style={{
          background: 'color-mix(in srgb, var(--color-background-primary-default) 92%, transparent)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
        }}
      >
        <div className="flex items-center h-[62px] px-1">
          {NAV.map(({ value, label, Icon }) => {
            if (value === 'anotar') {
              return (
                <div key="anotar" className="flex-1 flex justify-center">
                  <Pressable
                    tecla
                    onClick={() => anotar()}
                    aria-label="Anotar"
                    className="bg-button-primary -mt-1 w-[52px] h-[46px] rounded-2xl flex flex-col items-center justify-center text-text-white"
                  >
                    <Plus size={19} strokeWidth={2.2} />
                    <span className="text-[10px] font-medium leading-none">Anotar</span>
                  </Pressable>
                </div>
              );
            }
            const isActive = aba === value;
            const c = isActive && value === 'dashboard' ? cor : BRAND;
            return (
              <button
                key={value}
                onClick={() => onNav(value)}
                className="relative flex flex-col items-center justify-center flex-1 h-full gap-0.5 rounded-xl mx-0.5 transition-all duration-200 active:scale-95"
                style={{ color: isActive ? c : 'var(--color-text-secondary)' }}
              >
                {isActive && (
                  <motion.span
                    layoutId="nav-pill"
                    className="absolute inset-x-1 inset-y-1.5 rounded-xl bg-background-secondary-default"

                    transition={MOLA.toque}
                  />
                )}
                <span className="relative z-10 flex flex-col items-center gap-0.5">
                  <Icon size={19} strokeWidth={isActive ? 2.1 : 1.6} />
                  <span className="text-[10px] leading-none" style={{ fontWeight: isActive ? 600 : 500 }}>{label}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
