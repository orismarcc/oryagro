/** PDF de "O que dá mais?" — recebe as mesmas linhas da tela (lib/planejar → linhaComparar). */
import { reaisCurto } from './planejar';
import { fmtBRL } from './format';

const VERDE = [4, 96, 63];

export async function baixarComparacao(linhas, areaHa) {
  const { default: jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const hoje = new Date().toLocaleDateString('pt-BR');
  const area = `${areaHa.toLocaleString('pt-BR')} ha`;

  doc.setFillColor(...VERDE); doc.rect(0, 0, 297, 22, 'F');
  doc.setTextColor(255); doc.setFontSize(14); doc.setFont('helvetica', 'bold');
  doc.text(`O que dá mais em ${area}`, 14, 10);
  doc.setFontSize(9); doc.setFont('helvetica', 'normal');
  doc.text(`OryAgro · ${hoje}`, 14, 16.5);

  autoTable(doc, {
    startY: 28,
    head: [['Cultura', 'Gasta', 'Vende', 'Sobra', 'Sobra por ano', 'Conta de']],
    body: linhas.map(l => [
      l.canteiros ? `${l.cultura.nome} (${l.canteiros.toLocaleString('pt-BR')} canteiros)` : l.cultura.nome,
      fmtBRL(l.r.custoTotal), fmtBRL(l.r.receita), fmtBRL(l.r.lucro),
      l.cultura.tipoCultura === 'perene' || l.meses ? reaisCurto(l.porAno).replace('−', '-') : '-',
      `${l.meses ? `ciclo de até ${l.meses} meses` : l.quando}${l.ajustada ? ', com ajustes seus' : ''}`,
    ]),
    styles: { fontSize: 9, cellPadding: 3 },
    headStyles: { fillColor: VERDE },
    columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right', fontStyle: 'bold' }, 4: { halign: 'right' } },
  });
  doc.setFontSize(8); doc.setTextColor(110);
  doc.text('Estimativa com preços médios de Mato Grosso (2024/2025), os preços já pagos e os números ajustados. Confira com fornecedores da região.', 14, doc.internal.pageSize.height - 8);
  doc.save(`o-que-da-mais-${hoje.replace(/\//g, '-')}.pdf`);
}
