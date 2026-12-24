/** OQueDaMais — as culturas em ordem do que sobra, todas pela mesma conta da tela "Vale a pena". */
import React, { useState } from 'react';
import { ArrowLeftRight, FileDown, Loader2 } from 'lucide-react';
import { CULTURAS, CULTURAS_LIST } from '../../data/culturas';
import { useCurvasProducao } from '../../hooks/useCurvasProducao';
import { useToast } from '../../context/ToastContext';
import { linhaComparar, numeroBR, reaisCurto } from '../../lib/planejar';
import LinhaInicio from '../inicio/LinhaInicio';
import Recolher from '../inicio/Recolher';
import { ListaItem } from '../movimento/ListaEscalonada';
import Pressable from '../movimento/Pressable';
import BarraCultura from './BarraCultura';
import { Escolha } from './pecas';
import IconeCultura from '../IconeCultura';

const AREAS = [0.25, 0.5, 1, 2, 5].map(a => ({ id: a, texto: `${numeroBR(a)} ha` }));
const unidadeDe = (l) => (l.cultura.tipo === 'campo' && l.cultura.venda.producaoKgPorHa ? 'kg' : `${l.cultura.venda.unidade}s`.replace(/\s*\(.*$/, ''));

export default function OQueDaMais({ minhas, ajustes, pagos, onAbrirConta }) {
  useCurvasProducao();
  const toast = useToast();
  const [areaHa, setAreaHa] = useState(1);
  const [quais, setQuais] = useState(minhas.length > 1 ? 'minhas' : 'todas');
  const [por, setPor] = useState('mes');
  const [ordem, setOrdem] = useState('sobra');
  const [aberta, setAberta] = useState(null);
  const [duas, setDuas] = useState(false);
  const [par, setPar] = useState([minhas[0] || 'maracuja', minhas[1] || (minhas[0] === 'acerola' ? 'maracuja' : 'acerola')]);
  const [baixando, setBaixando] = useState(false);

  const linha = (id) => linhaComparar(CULTURAS[id], { areaHa, ajustes: ajustes[id], pagos: pagos[id] });
  const linhas = (quais === 'minhas' ? minhas : CULTURAS_LIST.map(c => c.id)).map(linha)
    .sort((a, b) => (ordem === 'gasto' ? a.r.custoTotal - b.r.custoTotal : b.porMes - a.porMes));
  const media = (l) => (por === 'mes' ? l.porMes : l.porAno);
  const maior = Math.max(1, ...linhas.map(l => (ordem === 'gasto' ? l.r.custoTotal : Math.abs(media(l)))));
  const [a, b] = par.map(linha);

  const baixar = async () => {
    setBaixando(true);
    try { await (await import('../../lib/comparacaoPdf')).baixarComparacao(linhas, areaHa); }
    catch { toast.error('Não consegui montar o PDF. Tente de novo.'); }
    setBaixando(false);
  };

  return (
    <div className="flex flex-col gap-3.5">
      <Escolha rotulo="Área" opcoes={AREAS} valor={areaHa} onMudar={setAreaHa} />
      {minhas.length > 1 && <Escolha rotulo="Quais culturas" opcoes={[{ id: 'minhas', texto: 'As que planto' }, { id: 'todas', texto: 'Todas' }]} valor={quais} onMudar={setQuais} />}
      <Escolha rotulo="Mostrar" opcoes={[{ id: 'mes', texto: 'Por mês' }, { id: 'ano', texto: 'Por ano' }]} valor={por} onMudar={setPor} />
      <Escolha rotulo="Ordem" opcoes={[{ id: 'sobra', texto: 'Sobra mais' }, { id: 'gasto', texto: 'Gasta menos' }]} valor={ordem} onMudar={setOrdem} />

      <div className="flex flex-col gap-2.5">
        {linhas.map((l, i) => {
          const { id } = l.cultura;
          return (
            <ListaItem key={id} indice={i} className="card overflow-hidden">
              <button type="button" onClick={() => setAberta(x => (x === id ? null : id))} aria-expanded={aberta === id} className="w-full text-left p-3.5">
                <BarraCultura linha={l} maior={maior} gasto={ordem === 'gasto'} por={por} />
              </button>
              <Recolher aberto={aberta === id}>
                <div className="border-t border-border-button-default p-3.5">
                  <div className="grid grid-cols-3 gap-2 mb-1">
                    {[[l.perene ? 'Gasta p/ começar' : 'Gasta', reaisCurto(l.r.custoTotal)], ['Vende', reaisCurto(l.r.receita)], ['Colhe', `${numeroBR(l.r.producaoTotal, 0)} ${unidadeDe(l)}`]].map(([t, v]) => (
                      <div key={t} className="min-w-0"><p className="text-[12.5px] text-muted-foreground">{t}</p><p className="text-[14.5px] font-bold text-foreground leading-snug">{v}</p></div>
                    ))}
                  </div>
                  <p className="text-[12.5px] text-muted-foreground leading-snug">{l.perene ? 'Venda e colheita de um ano com a planta produzindo cheio.' : `Num ciclo de ${l.tempo}.`}</p>
                  {l.canteiros && <p className="text-[12.5px] text-muted-foreground">São {numeroBR(l.canteiros, 0)} canteiros, com meio metro entre eles. Para dar esse valor, precisa vender cerca de {numeroBR(l.r.producaoTotal / l.meses, 0)} {unidadeDe(l)} por mês.</p>}
                  <Pressable onClick={() => onAbrirConta(id, l.canteiros ? { canteiros: l.canteiros } : { areaHa })} className="min-h-11 -mb-2 text-[14px] font-bold" style={{ color: 'var(--color-accent-700)' }}>Abrir a conta completa</Pressable>
                </div>
              </Recolher>
            </ListaItem>
          );
        })}
      </div>
      <p className="text-[13px] text-muted-foreground px-0.5 leading-snug">
        Estimativa com preços médios, o que você pagou e os números que você escreveu. O valor por mês é uma média: o dinheiro entra na colheita, não todo mês. No ciclo curto, a conta replanta sem parar e vende tudo.
      </p>

      <div className="card overflow-hidden">
        <LinhaInicio Icon={ArrowLeftRight} tom="blue" titulo="Duas lado a lado" sub="Veja onde está a diferença" aberto={duas} onClick={() => setDuas(d => !d)} />
        <Recolher aberto={duas}><LadoALado a={a} b={b} par={par} setPar={setPar} por={por} /></Recolher>
      </div>

      <Pressable tamanho="grande" onClick={baixar} disabled={baixando} className="card tecla-cartao flex items-center justify-center gap-2 text-[14.5px] font-bold" style={{ color: 'var(--color-accent-700)' }}>
        {baixando ? <Loader2 size={17} className="animate-spin" /> : <FileDown size={17} aria-hidden="true" />} Baixar esta lista em PDF
      </Pressable>
    </div>
  );
}

function Linha({ t, va, vb, forte }) {
  return (
    <div className={`grid grid-cols-[1.15fr_1fr_1fr] gap-2 py-2 text-[13.5px] ${forte ? 'font-bold text-foreground' : 'text-muted-foreground'}`}>
      <span className="min-w-0">{t}</span><span className="text-right tabular-nums">{va}</span><span className="text-right tabular-nums">{vb}</span>
    </div>
  );
}

function LadoALado({ a, b, par, setPar, por }) {
  const custo = (l, n) => l.r.composicaoCustos.find(c => c.name === n)?.value || 0;
  const nomes = [...new Set([...a.r.composicaoCustos, ...b.r.composicaoCustos].map(c => c.name))];
  const melhor = a.porMes === b.porMes ? null : a.porMes > b.porMes ? a : b;
  const dif = Math.abs(por === 'mes' ? a.porMes - b.porMes : a.porAno - b.porAno);
  return (
    <div className="border-t border-border-button-default p-3.5">
      <div className="grid grid-cols-2 gap-2.5 mb-2">
        {par.map((id, i) => (
          <select key={i} value={id} aria-label={i ? 'Segunda cultura' : 'Primeira cultura'} className="min-h-12 px-3 rounded-xl text-[16px] min-w-0 w-full"
            onChange={e => setPar(p => p.map((x, j) => (j === i ? e.target.value : x)))}>
            {CULTURAS_LIST.filter(c => c.id !== par[1 - i]).map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        ))}
      </div>
      {melhor && <p className="text-[14.5px] font-bold text-foreground my-2"><IconeCultura id={melhor.cultura.id} /> {melhor.cultura.nome} deixa {reaisCurto(dif)} a mais {por === 'mes' ? 'por mês' : 'por ano'}</p>}
      <div className="divide-y divide-border-button-default">
        <Linha forte t="" va={a.cultura.nome} vb={b.cultura.nome} />
        <Linha t="A conta é de" va={a.perene ? 'ano cheio' : a.tempo} vb={b.perene ? 'ano cheio' : b.tempo} />
        <Linha forte t="Vende" va={reaisCurto(a.r.receita)} vb={reaisCurto(b.r.receita)} />
        {nomes.map(n => <Linha key={n} t={n} va={reaisCurto(custo(a, n))} vb={reaisCurto(custo(b, n))} />)}
        <Linha forte t="Gasta ao todo" va={reaisCurto(a.r.custoTotal)} vb={reaisCurto(b.r.custoTotal)} />
        <Linha forte t="Sobra" va={reaisCurto(a.r.lucro)} vb={reaisCurto(b.r.lucro)} />
        <Linha forte t="Média por mês" va={reaisCurto(a.porMes)} vb={reaisCurto(b.porMes)} />
        <Linha forte t="Média por ano" va={reaisCurto(a.porAno)} vb={reaisCurto(b.porAno)} />
        {(a.r.paybackAno || b.r.paybackAno) && <Linha t="Se paga no ano" va={a.r.paybackAno ?? '—'} vb={b.r.paybackAno ?? '—'} />}
      </div>
    </div>
  );
}
