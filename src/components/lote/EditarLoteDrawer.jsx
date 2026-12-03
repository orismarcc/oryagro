/**
 * EditarLoteDrawer — edita um lote já cadastrado: nome, datas, área (ou
 * canteiro), espaçamento (inclusive fileira dupla), nº de plantas,
 * propagação, solo/análise e observações.
 *
 * O nº de plantas é recalculado pela mesma conta do cadastro
 * (calcularPlantas) sempre que área/espaçamento mudam; se o produtor digitar
 * a contagem dele, ela é mantida.
 */
import React, { useState } from 'react';
import { Save } from 'lucide-react';
import { Drawer, DrawerHeader, DrawerBody, DrawerFooter } from '@/components/base/drawer/drawer';
import { Button } from '@/components/base/buttons/button';
import { Input } from '@/components/base/input/input';
import { Textarea } from '@/components/base/textarea/textarea';
import { Select, SelectItem } from '@/components/base/select/select';
import AnaliseSoloForm from '../AnaliseSoloForm';
import { calcularPlantas } from '../../hooks/useSimulador';
import { atualizarLote } from '../../hooks/useSupabaseSync';
import { ehPerene } from '../../lib/safra';
import { useToast } from '../../context/ToastContext';

const txt = (v) => (v == null ? '' : String(v).replace('.', ','));
const n = (v) => {
  const x = parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(x) ? x : null;
};

/** Converte o painel de análise (strings) em números para o banco. */
function sanitizeAnalise(analise) {
  const out = {};
  Object.entries(analise || {}).forEach(([k, v]) => {
    const x = n(v);
    if (x != null) out[k] = x;
  });
  return Object.keys(out).length ? out : null;
}

export default function EditarLoteDrawer({ lote, cultura, isOpen, onOpenChange, onSalvo }) {
  return (
    <Drawer isOpen={isOpen} onOpenChange={onOpenChange} placement="end" size="lg" aria-label="Editar lote">
      {({ close }) => <Formulario lote={lote} cultura={cultura} onSalvo={onSalvo} fechar={close} />}
    </Drawer>
  );
}

function Formulario({ lote, cultura, onSalvo, fechar }) {
  const toast = useToast();
  const isCampo = cultura.tipo === 'campo';
  const perene = ehPerene(lote);
  const temDupla = Boolean(cultura.fileiraDupla);
  const metodos = cultura.metodosPropagacao || [];

  const [f, setF] = useState(() => ({
    nome: lote.nome || '',
    data_plantio: lote.data_plantio || '',
    safra_inicio: lote.safra_inicio || lote.data_plantio || '',
    area_ha: txt(lote.area_ha),
    comprimento_m: txt(lote.comprimento_m),
    largura_m: txt(lote.largura_m),
    espacamento_linhas: txt(lote.espacamento_linhas),
    espacamento_plantas: txt(lote.espacamento_plantas),
    dupla: temDupla && Number(lote.espacamento_fileira_dupla) > 0,
    espacamento_fileira_dupla: txt(lote.espacamento_fileira_dupla || cultura.fileiraDupla?.entreLinhas || ''),
    metodo_propagacao: lote.metodo_propagacao || metodos[0]?.key || null,
    observacoes: lote.observacoes || '',
  }));
  const [plantasManual, setPlantasManual] = useState(null); // contagem digitada pelo produtor
  const [solo, setSolo] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const set = (k) => (v) => setF(s => ({ ...s, [k]: v }));

  const dim = calcularPlantas(cultura, {
    areaHa: f.area_ha.replace(',', '.'),
    comprimento: f.comprimento_m.replace(',', '.'),
    largura: f.largura_m.replace(',', '.'),
    espacamentoLinhas: f.espacamento_linhas.replace(',', '.'),
    espacamentoPlantas: f.espacamento_plantas.replace(',', '.'),
    entreLinhasDupla: temDupla ? (f.dupla ? f.espacamento_fileira_dupla.replace(',', '.') : '0') : undefined,
  });
  const plantasCalc = dim.totalPlantas || 0;
  const plantas = plantasManual ?? String(plantasCalc);

  const salvar = async () => {
    if (!f.nome.trim()) { toast.error('Informe o nome do lote.'); return; }
    if (!f.data_plantio) { toast.error('Informe a data de plantio.'); return; }
    if (isCampo && !(n(f.area_ha) > 0)) { toast.error('Informe uma área maior que zero.'); return; }
    if (!isCampo && !(n(f.comprimento_m) > 0 && n(f.largura_m) > 0)) { toast.error('Informe comprimento e largura do canteiro.'); return; }
    const totalPlantas = Math.round(n(plantas) ?? plantasCalc);
    if (!(totalPlantas > 0)) { toast.error('O nº de plantas ficou zero: confira área e espaçamento.'); return; }

    const dados = {
      nome: f.nome.trim(),
      data_plantio: f.data_plantio,
      espacamento_linhas: n(f.espacamento_linhas),
      espacamento_plantas: n(f.espacamento_plantas),
      total_plantas: totalPlantas,
      observacoes: f.observacoes.trim() || null,
      ...(perene ? { safra_inicio: f.safra_inicio || f.data_plantio } : {}),
      ...(isCampo ? { area_ha: n(f.area_ha) } : { comprimento_m: n(f.comprimento_m), largura_m: n(f.largura_m) }),
      ...(temDupla ? { espacamento_fileira_dupla: f.dupla ? n(f.espacamento_fileira_dupla) : null } : {}),
      ...(metodos.length ? { metodo_propagacao: f.metodo_propagacao } : {}),
      ...(cultura.espaldeira && dim.estacas ? { estacas: dim.estacas } : {}),
    };
    if (solo) {
      dados.tipo_solo = solo.tipoSolo || null;
      dados.analise_solo = solo.ativo ? sanitizeAnalise(solo.analise) : null;
    }

    setSalvando(true);
    try {
      const atualizado = await atualizarLote(lote.id, dados);
      toast.success(atualizado._queued ? 'Alterações guardadas: sobem quando o sinal voltar.' : 'Lote atualizado.');
      onSalvo?.({ ...lote, ...dados, ...atualizado });
      fechar();
    } catch {
      toast.error('Não foi possível salvar. Verifique a conexão e tente de novo.');
    } finally {
      setSalvando(false);
    }
  };

  const dec = { inputMode: 'decimal' };
  return (
    <>
      <DrawerHeader title="Editar lote" closeLabel="Fechar" description={`${cultura.emoji} ${cultura.nome}`} />
      <DrawerBody className="pt-3">
        <div className="flex flex-col gap-4 pb-2">
          <Input label="Nome do lote" value={f.nome} onChange={set('nome')} />

          <div className="grid grid-cols-2 gap-3">
            <Input label="Data de plantio" type="date" value={f.data_plantio} onChange={set('data_plantio')}
              hint={metodos.find(m => m.key === f.metodo_propagacao)?.diasViveiro ? 'Dia 0 do lote (semeadura/viveiro)' : undefined} />
            {perene && <Input label="Início da safra atual" type="date" value={f.safra_inicio} onChange={set('safra_inicio')} />}
          </div>

          {isCampo ? (
            <Input label="Área (ha)" value={f.area_ha} onChange={set('area_ha')} {...dec} />
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <Input label="Comprimento do canteiro (m)" value={f.comprimento_m} onChange={set('comprimento_m')} {...dec} />
              <Input label="Largura do canteiro (m)" value={f.largura_m} onChange={set('largura_m')} {...dec} />
            </div>
          )}

          {temDupla && (
            <div className="flex gap-2" role="radiogroup" aria-label="Sistema de plantio">
              {[[true, 'Fileira dupla'], [false, 'Fileira simples']].map(([v, l]) => (
                <button key={l} type="button" role="radio" aria-checked={f.dupla === v}
                  onClick={() => set('dupla')(v)}
                  className="flex-1 rounded-xl border px-3 py-2 text-[13px] font-semibold"
                  style={f.dupla === v
                    ? { background: 'var(--color-accent-50)', borderColor: 'var(--color-accent-600)', color: 'var(--color-accent-800)' }
                    : { background: 'var(--color-background-primary-default)', borderColor: 'var(--color-border-button-default)', color: 'var(--color-text-secondary)' }}>
                  {l}
                </button>
              ))}
            </div>
          )}

          <div className={`grid gap-3 ${temDupla && f.dupla ? 'grid-cols-3' : 'grid-cols-2'}`}>
            <Input label={temDupla && f.dupla ? 'Entre fileiras duplas (m)' : 'Entre linhas (m)'}
              value={f.espacamento_linhas} onChange={set('espacamento_linhas')} {...dec} />
            {temDupla && f.dupla && (
              <Input label="Entre as linhas da dupla (m)" value={f.espacamento_fileira_dupla}
                onChange={set('espacamento_fileira_dupla')} {...dec} />
            )}
            <Input label="Entre plantas (m)" value={f.espacamento_plantas} onChange={set('espacamento_plantas')} {...dec} />
          </div>

          <Input label="Nº de plantas" value={plantas} inputMode="numeric"
            onChange={(v) => setPlantasManual(v)}
            hint={plantasManual != null && Number(n(plantasManual)) !== plantasCalc
              ? `Pela área e espaçamento seriam ${plantasCalc.toLocaleString('pt-BR')}.`
              : 'Calculado pela área e espaçamento — pode corrigir com a sua contagem.'} />
          {plantasManual != null && (
            <button type="button" onClick={() => setPlantasManual(null)}
              className="-mt-2 self-start text-[12px] font-semibold" style={{ color: 'var(--color-accent-700)' }}>
              Voltar ao cálculo automático
            </button>
          )}

          {metodos.length > 0 && (
            <Select label="Propagação" selectedKey={f.metodo_propagacao}
              onSelectionChange={(k) => set('metodo_propagacao')(k)} className="w-full" triggerClassName="w-full">
              {metodos.map(m => <SelectItem key={m.key} id={m.key}>{m.label}</SelectItem>)}
            </Select>
          )}

          <AnaliseSoloForm cultura={cultura} onChange={setSolo}
            inicial={{ tipoSolo: lote.tipo_solo, analise: lote.analise_solo }} />

          <Textarea label="Observações" value={f.observacoes} onChange={set('observacoes')} />
        </div>
      </DrawerBody>
      <DrawerFooter>
        <div className="flex w-full gap-2">
          <Button variant="secondary" onClick={fechar}>Cancelar</Button>
          <Button variant="primary" className="flex-1" leadingIcon={Save} onClick={salvar} disabled={salvando}>
            {salvando ? 'Salvando…' : 'Salvar alterações'}
          </Button>
        </div>
      </DrawerFooter>
    </>
  );
}
