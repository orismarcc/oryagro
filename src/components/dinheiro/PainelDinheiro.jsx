/**
 * PainelDinheiro — a entrada do Dinheiro: três perguntas com a resposta já à
 * mostra (Quanto gastei? · Quem deve a quem? · Quanto vou receber?). Tocar abre.
 */
import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Check, ChevronRight, FileText } from 'lucide-react';
import LinhaInicio from '../inicio/LinhaInicio';
import Pressable from '../movimento/Pressable';
import NumeroAnimado from '../movimento/NumeroAnimado';
import ListaEscalonada, { ListaItem } from '../movimento/ListaEscalonada';
import { MOLA, atrasoItem } from '../../lib/movimento';
import { fmtBRL } from '../finance/helpers';
import { fmtReais, fmtReaisCurto } from './projecoes/formato';
import BarraConta from './BarraConta';

const VALOR = 'block text-[27px] leading-tight font-bold text-foreground tabular-nums';

function Pergunta({ indice, pergunta, onClick, children }) {
  return (
    <ListaItem indice={indice}>
      <Pressable onClick={onClick} className="card tecla-cartao w-full px-4 pt-3.5 pb-4 text-left block">
        <span className="flex items-center justify-between gap-2 mb-1">
          <span className="text-[15px] font-semibold text-accent-700">{pergunta}</span>
          <ChevronRight size={18} aria-hidden="true" className="flex-shrink-0 text-muted-foreground" />
        </span>
        {children}
      </Pressable>
    </ListaItem>
  );
}

const Carregando = () => <span className="block h-[54px] rounded-xl animate-pulse bg-neutral-100" role="status" aria-label="Carregando" />;
const Sub = ({ children }) => <span className="block text-[12.5px] text-muted-foreground leading-snug mt-1">{children}</span>;

function Pessoa({ nome, tom }) {
  const iniciais = String(nome || '?').trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
  return (
    <span className="w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0 text-[14px] font-bold" aria-hidden="true"
      style={{ background: `var(--color-${tom}-100)`, color: `var(--color-${tom}-800)` }}>{iniciais}</span>
  );
}

function RespostaSocios({ socios }) {
  if (!socios) return <Carregando />;
  if (socios.erro) return <span className="block text-[15px] font-semibold text-foreground">Toque para ver</span>;
  const { pares, outras, total } = socios;
  const maior = pares.find((p) => p.valor > 0);
  const resto = pares.filter((p) => p.valor > 0).length - 1 + outras.length;
  if (total <= 0) {
    return (
      <span className="flex items-center gap-2.5 mt-1">
        <span className="w-11 h-11 rounded-full flex items-center justify-center bg-accent-50 text-accent-700"><Check size={20} aria-hidden="true" /></span>
        <span className="text-[17px] font-bold text-foreground">Ninguém deve nada</span>
      </span>
    );
  }
  if (!maior) {
    return <><NumeroAnimado valor={total} formatar={fmtBRL} className={VALOR} /><Sub>em partes que falta acertar</Sub></>;
  }
  return (
    <>
      <NumeroAnimado valor={maior.valor} formatar={fmtBRL} className={VALOR} />
      <span className="flex items-center gap-2.5 mt-2">
        <Pessoa nome={maior.devedor.nome} tom="orange" />
        <ArrowRight size={18} aria-hidden="true" className="flex-shrink-0 text-muted-foreground" />
        <Pessoa nome={maior.credor.nome} tom="accent" />
        <span className="flex-1 min-w-0 text-[13.5px] text-foreground leading-snug">
          <strong>{maior.devedor.nome}</strong> deve a <strong>{maior.credor.nome}</strong>
        </span>
      </span>
      {resto > 0 && <Sub>e mais {resto} {resto === 1 ? 'acerto' : 'acertos'} · {fmtBRL(total)} ao todo</Sub>}
    </>
  );
}

function Colunas({ linhas }) {
  const reduzir = useReducedMotion();
  const max = Math.max(1, ...linhas.map((l) => l.receita));
  return (
    <span className="flex items-end gap-2 flex-shrink-0" aria-hidden="true">
      {linhas.map((l, i) => (
        <span key={l.ano} className="flex flex-col items-center justify-end gap-1">
          <motion.span className="block w-7 rounded-t-md"
            style={{ background: i === 0 ? 'var(--color-accent-600)' : 'var(--color-neutral-300)' }}
            initial={{ height: reduzir ? Math.max(3, (l.receita / max) * 48) : 0 }} animate={{ height: Math.max(3, (l.receita / max) * 48) }}
            transition={reduzir ? { duration: 0 } : { ...MOLA.entrada, delay: 0.15 + atrasoItem(i) }} />
          <span className="text-[12px] text-muted-foreground tabular-nums">{l.ano}</span>
        </span>
      ))}
    </span>
  );
}

function RespostaReceber({ receber }) {
  if (!receber) return <Carregando />;
  const { vendido, aReceber, previsao } = receber;
  const p = previsao?.linhas[0];
  return (
    <span className="flex items-end justify-between gap-3">
      <span className="min-w-0">
        {aReceber > 0 ? (
          <><NumeroAnimado valor={aReceber} formatar={fmtBRL} className={VALOR} />
            <Sub>a receber de vendas{p ? ` · previsão de ${fmtReaisCurto(p.receita)} em ${p.ano}` : ''}</Sub></>
        ) : p ? (
          <><NumeroAnimado valor={p.receita} formatar={fmtReais} className={VALOR} />
            <Sub>previsão para {p.ano}, antes dos custos{vendido > 0 ? ` · já vendi ${fmtBRL(vendido)}` : ''}</Sub>
            {!vendido && <Sub>Ainda não vendeu nada</Sub>}</>
        ) : (
          <span className="block text-[17px] font-bold text-foreground">{vendido > 0 ? `Já vendi ${fmtBRL(vendido)}` : 'Sem colheita prevista ainda'}</span>
        )}
        {aReceber === null && <Sub>Não consegui ver o que falta receber</Sub>}
      </span>
      {previsao && <Colunas linhas={previsao.linhas} />}
    </span>
  );
}

export default function PainelDinheiro({ geral, socios, receber, onAbrir }) {
  return (
    <div className="page-body pt-4" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 110px)' }}>
      <ListaEscalonada className="flex flex-col gap-3">
        <Pergunta indice={0} pergunta="Quanto gastei?" onClick={() => onAbrir('gastei')}>
          {!geral ? <Carregando /> : geral.gasto === 0 && geral.vendido === 0
            ? <span className="block text-[17px] font-bold text-foreground">Nenhum gasto anotado</span>
            : <><NumeroAnimado valor={geral.gasto} formatar={fmtBRL} className={`${VALOR} mb-2.5`} /><BarraConta conta={geral} alta /></>}
        </Pergunta>
        <Pergunta indice={1} pergunta="Quem deve a quem?" onClick={() => onAbrir('socios')}>
          <RespostaSocios socios={socios} />
        </Pergunta>
        <Pergunta indice={2} pergunta="Quanto vou receber?" onClick={() => onAbrir('receber')}>
          <RespostaReceber receber={receber} />
        </Pergunta>
        <ListaItem indice={3}>
          <LinhaInicio className="card" tom="blue" Icon={FileText} titulo="Relatórios" sub="PDF, crédito rural e planilha do contador" onClick={() => onAbrir('relatorios')} />
        </ListaItem>
      </ListaEscalonada>
    </div>
  );
}
