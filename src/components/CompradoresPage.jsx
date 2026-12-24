/**
 * CompradoresPage — quanto falta receber, de quem cobrar e a lista de quem compra.
 * Cada leitura falha por si: sem conseguir ler, a tela avisa em vez de dizer que ninguém deve.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronRight, Plus, Search, X } from 'lucide-react';
import { hojeLocalISO } from '../hooks/useAtividades';
import { loadCompradores, loadParcelasPagasBatch, loadTodasParcelasPendentes } from '../hooks/useCompradores';
import { useToast } from '../context/ToastContext';
import { casaBusca, iniciais, jeitoDePagar, nomeTipo, resumirCobrancas, textoVencimento } from '../lib/compradores';
import { fmtBRL } from '../lib/format';
import FichaComprador from './compradores/FichaComprador';
import FormComprador from './compradores/FormComprador';
import JaPagou from './compradores/JaPagou';
import Ligar from './compradores/Ligar';
import Recolher from './inicio/Recolher';
import JanelaBaixo from './movimento/JanelaBaixo';
import ListaEscalonada, { ListaItem } from './movimento/ListaEscalonada';
import NumeroAnimado from './movimento/NumeroAnimado';
import Pressable from './movimento/Pressable';

const PRIMEIRAS = 5;
const TOM = { bom: ['accent-100', 'accent-800'], atrasa: ['orange-100', 'orange-800'], atrasado: ['red-100', 'red-800'] };
const Titulo = ({ children }) => <h2 className="text-[14px] font-semibold text-muted-foreground mt-6 mb-2">{children}</h2>;

function Cobranca({ p, hoje, telefone, onPagou }) {
  const venceu = p.data_vencimento < hoje;
  return (
    <div className="card p-3.5" style={venceu ? { background: 'var(--color-red-50)', borderColor: 'var(--color-red-200)' } : undefined}>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[16px] font-bold text-foreground leading-snug">{p.comprador_nome || 'Sem comprador'}</p>
          <p className="text-[13.5px] mt-0.5"><span className={venceu ? 'font-semibold' : 'text-muted-foreground'} style={venceu ? { color: 'var(--color-red-700)' } : undefined}>{textoVencimento(p.data_vencimento, hoje)}</span>
            {p.lote && <span className="text-muted-foreground"> · {p.lote}</span>}</p>
        </div>
        <p className="text-[18px] font-bold text-foreground flex-shrink-0">{fmtBRL(p.valor)}</p>
      </div>
      <div className="flex gap-2.5 mt-3">
        <Pressable tecla tamanho="grande" onClick={onPagou} className="flex-1 rounded-2xl text-[15px] font-bold text-white" style={{ background: 'var(--color-accent-700)' }}>Já pagou</Pressable>
        <Ligar telefone={telefone} nome={p.comprador_nome} className="flex-1" />
      </div>
    </div>
  );
}

function LinhaComprador({ c, jeito, onClick }) {
  const [fundo, letra] = TOM[jeito?.nivel] || [];
  return (
    <Pressable onClick={onClick} className="card tecla-cartao w-full p-3.5 flex items-center gap-3 text-left">
      <span className="w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 text-[16px] font-bold" aria-hidden="true"
        style={{ background: 'var(--color-accent-100)', color: 'var(--color-accent-800)' }}>{iniciais(c.nome)}</span>
      <span className="flex-1 min-w-0">
        <span className="block text-[16px] font-bold text-foreground leading-snug">{c.nome}</span>
        <span className="block text-[13px] text-muted-foreground truncate">{[nomeTipo(c.tipo), c.cidade].filter(Boolean).join(' · ')}</span>
        {jeito && <span className="inline-block mt-1.5 px-2.5 py-0.5 rounded-lg text-[12.5px] font-semibold" style={{ background: `var(--color-${fundo})`, color: `var(--color-${letra})` }}>{jeito.texto}</span>}
      </span>
      <ChevronRight size={19} className="text-muted-foreground flex-shrink-0" aria-hidden="true" />
    </Pressable>
  );
}

export default function CompradoresPage({ onBack }) {
  const toast = useToast();
  const hoje = hojeLocalISO();
  const [dados, setDados] = useState({}); // { compradores, pendentes, pagas }: undefined = lendo · null = não consegui ler
  const [busca, setBusca] = useState('');
  const [todas, setTodas] = useState(false);
  const [verInativos, setVerInativos] = useState(false);
  const [janela, setJanela] = useState(null); // { tipo: 'novo' | 'mudar' | 'ficha' | 'pagou', alvo }

  const carregar = useCallback(() => {
    const ler = (campo, busca_) => busca_().catch(() => null).then(v => setDados(d => ({ ...d, [campo]: v ?? d[campo] ?? null })));
    ler('compradores', loadCompradores);
    ler('pendentes', loadTodasParcelasPendentes);
    ler('pagas', loadParcelasPagasBatch);
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  const { compradores, pendentes, pagas } = dados;
  const porId = useMemo(() => Object.fromEntries((compradores || []).map(c => [c.id, c])), [compradores]);
  const jeitos = useMemo(() => Object.fromEntries((compradores || []).map(c => {
    const dele = (l) => (l || []).filter(p => p.comprador_id === c.id);
    return [c.id, jeitoDePagar({ pagas: dele(pagas), abertas: dele(pendentes), hoje })];
  })), [compradores, pagas, pendentes, hoje]);
  const { lista, total, vencido } = useMemo(() => resumirCobrancas(
    (pendentes || []).map(p => ({ ...p, comprador_nome: porId[p.comprador_id]?.nome || p.comprador_nome })), hoje), [pendentes, porId, hoje]);

  const q = busca.trim();
  const achados = (compradores || []).filter(c => casaBusca(c, q));
  const ativos = achados.filter(c => c.status !== 'inativo');
  const inativos = achados.filter(c => c.status === 'inativo');
  const cobrar = q ? lista.filter(p => casaBusca(porId[p.comprador_id] || { nome: p.comprador_nome || 'Sem comprador' }, q)) : lista;
  const visiveis = todas || q ? cobrar : cobrar.slice(0, PRIMEIRAS);
  const falhou = compradores === null || pendentes === null;
  const nada = compradores?.length === 0 && pendentes?.length === 0;

  const fechar = () => setJanela(null);
  const salvo = (row) => {
    setDados(d => ({ ...d, compradores: [...(d.compradores || []).filter(c => c.id !== row.id), row].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')) }));
    toast.success(janela?.tipo === 'mudar' ? 'Dados salvos.' : 'Comprador salvo.');
    fechar();
  };
  const linhas = (l) => l.map((c, i) => <ListaItem key={c.id} indice={i}><LinhaComprador c={c} jeito={jeitos[c.id]} onClick={() => setJanela({ tipo: 'ficha', alvo: c })} /></ListaItem>);

  const alvo = janela?.alvo;
  return (
    <div className="min-h-screen bg-background">
      <div className="gradient-hero px-2 pb-4" style={{ paddingTop: 'var(--hero-pad-top)' }}>
        <div className="max-w-2xl mx-auto flex items-center gap-1">
          {onBack && <button type="button" onClick={onBack} aria-label="Voltar" className="w-11 h-11 flex items-center justify-center flex-shrink-0 text-foreground"><ArrowLeft size={21} aria-hidden="true" /></button>}
          <div className="min-w-0">
            <h1 className="text-white text-[21px] font-bold leading-tight">Compradores</h1>
            <p className="text-[13px] text-muted-foreground">Quem compra e quem falta pagar</p>
          </div>
        </div>
      </div>

      <div className="px-4 pt-4 max-w-2xl mx-auto" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 110px)' }}>
        {falhou && (
          <div className="card p-3.5 mb-3" role="alert" style={{ background: 'var(--color-orange-50)', borderColor: 'var(--color-orange-200)' }}>
            <p className="text-[14.5px] font-semibold text-foreground leading-snug">{pendentes === null ? 'Não consegui ver quem falta pagar. Confira o sinal.' : 'Não consegui carregar os compradores. Confira o sinal.'}</p>
            <Pressable tamanho="grande" onClick={() => { setDados({}); carregar(); }} className="card tecla-cartao w-full mt-3 text-[15px] font-bold text-foreground">Tentar de novo</Pressable>
          </div>
        )}
        {pendentes === undefined && <div className="h-24 rounded-2xl bg-muted animate-pulse" />}
        {pendentes && !nada && (
          <div className="card p-4">
            <p className="text-[13.5px] text-muted-foreground">Falta receber</p>
            <NumeroAnimado valor={total} formatar={fmtBRL} className="block text-[29px] font-bold text-foreground leading-tight" />
            <p className={`text-[13.5px] mt-0.5 ${vencido > 0 ? 'font-semibold' : 'text-muted-foreground'}`} style={vencido > 0 ? { color: 'var(--color-red-700)' } : undefined}>
              {vencido > 0 ? `${fmtBRL(vencido)} já venceu` : total > 0 ? 'Nada vencido' : 'Ninguém está devendo'}</p>
          </div>
        )}
        {nada && (
          <div className="card p-5 text-center">
            <p className="text-[17px] font-bold text-foreground">Nenhum comprador ainda</p>
            <p className="text-[14.5px] text-muted-foreground leading-snug mt-1.5">Cadastre quem compra de você. Ao anotar uma venda, escolha o comprador e aqui aparece quem falta pagar.</p>
          </div>
        )}

        {compradores?.length > 0 && (
          <div className="relative mt-3">
            <Search size={19} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-accent-700 pointer-events-none" aria-hidden="true" />
            <input type="text" enterKeyHint="search" aria-label="Procurar comprador" placeholder="Procurar pelo nome" value={busca} onChange={e => setBusca(e.target.value)}
              className="w-full min-h-12 rounded-xl text-[16px] text-foreground outline-none" style={{ paddingLeft: 44, paddingRight: 48, background: 'var(--color-background-primary-default)', border: '1px solid var(--color-border-button-default)' }} />
            {busca && <button type="button" onClick={() => setBusca('')} aria-label="Limpar a busca" className="absolute right-0.5 top-0 w-12 h-12 flex items-center justify-center text-muted-foreground"><X size={18} aria-hidden="true" /></button>}
          </div>
        )}

        {visiveis.length > 0 && (
          <>
            <Titulo>Para cobrar</Titulo>
            <ListaEscalonada className="flex flex-col gap-2.5">
              {visiveis.map((p, i) => <ListaItem key={p.id} indice={i}><Cobranca p={p} hoje={hoje} telefone={porId[p.comprador_id]?.telefone} onPagou={() => setJanela({ tipo: 'pagou', alvo: p })} /></ListaItem>)}
            </ListaEscalonada>
            {cobrar.length > visiveis.length && <button type="button" onClick={() => setTodas(true)} className="w-full min-h-12 text-[14.5px] font-semibold text-accent-700">Ver as outras {cobrar.length - visiveis.length}</button>}
          </>
        )}

        {compradores === undefined && <div className="h-20 rounded-2xl bg-muted animate-pulse mt-6" />}
        {ativos.length > 0 && <><Titulo>Seus compradores</Titulo><ListaEscalonada className="flex flex-col gap-2.5">{linhas(ativos)}</ListaEscalonada></>}
        {inativos.length > 0 && (
          <div className="mt-4">
            <button type="button" onClick={() => setVerInativos(v => !v)} aria-expanded={verInativos || !!q} className="w-full min-h-11 flex items-center justify-between text-[14px] font-semibold text-muted-foreground">
              Não compram mais · {inativos.length} <ChevronDown size={18} aria-hidden="true" className={`transition-transform duration-300 ${verInativos || q ? 'rotate-180' : ''}`} />
            </button>
            <Recolher aberto={verInativos || !!q}><div className="flex flex-col gap-2.5 pt-1 pb-1.5">{linhas(inativos)}</div></Recolher>
          </div>
        )}
        {q && !achados.length && !cobrar.length && <p className="text-center text-[14.5px] text-muted-foreground mt-8">Ninguém com “{q}”.</p>}

        {compradores && (
          <Pressable tamanho="grande" onClick={() => setJanela({ tipo: 'novo' })} className="card tecla-cartao w-full mt-5 flex items-center justify-center gap-2 text-[15.5px] font-bold" style={{ color: 'var(--color-accent-800)' }}>
            <Plus size={19} aria-hidden="true" /> Novo comprador
          </Pressable>
        )}
      </div>

      <JanelaBaixo aberta={janela?.tipo === 'novo' || janela?.tipo === 'mudar'} onFechar={fechar} titulo={janela?.tipo === 'mudar' ? 'Mudar dados' : 'Novo comprador'}>
        <FormComprador key={alvo?.id || 'novo'} comprador={alvo} onSalvo={salvo} />
      </JanelaBaixo>
      <JanelaBaixo aberta={janela?.tipo === 'ficha'} onFechar={fechar} titulo={alvo?.nome}>
        {alvo && (
          <FichaComprador comprador={alvo} deve={lista.filter(p => p.comprador_id === alvo.id).reduce((s, p) => s + Number(p.valor || 0), 0)}
            onMudar={() => setJanela({ tipo: 'mudar', alvo })}
            onExcluido={(c) => { setDados(d => ({ ...d, compradores: d.compradores.filter(x => x.id !== c.id) })); fechar(); toast.success('Comprador excluído.'); carregar(); }} />
        )}
      </JanelaBaixo>
      <JanelaBaixo aberta={janela?.tipo === 'pagou'} onFechar={fechar} titulo="Já pagou?">
        {alvo && <JaPagou parcela={alvo} onPago={(p) => { setDados(d => ({ ...d, pendentes: d.pendentes.filter(x => x.id !== p.id) })); fechar(); toast.success('Pagamento anotado.'); carregar(); }} />}
      </JanelaBaixo>
    </div>
  );
}
