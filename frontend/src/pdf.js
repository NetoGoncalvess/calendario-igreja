// Geração de PDFs no próprio aparelho (calendário e extrato financeiro).
// jsPDF é carregado só quando alguém pede um PDF, para não pesar a abertura do site.
import { MESES, DIAS, dd } from './datas.js';
import { reais, dataBR, nomeCobranca, situacao } from './util.js';

const AZUL = [27, 47, 110];
const LARANJA = [239, 90, 18];
const CINZA = [91, 98, 117];
const LINHA = [222, 226, 234];
const VERMELHO = [214, 52, 43];
const COR_CAT = { L: [46, 158, 91], A: [74, 123, 234], C: [224, 130, 58] };
const NOME_CAT = { L: 'Igreja local', A: 'ACeAm', B: 'Igreja local + ACeAm', C: 'Aventureiros' };
const CLUBE = 'Clube de Aventureiros Edificadores';

async function carregarLib() {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  return { jsPDF, autoTable };
}

let logoCache = null;
async function logo() {
  if (logoCache) return logoCache;
  const blob = await (await fetch('/logo-192.png')).blob();
  logoCache = await new Promise((ok) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.readAsDataURL(blob);
  });
  return logoCache;
}

const hojeBR = () => new Date().toLocaleDateString('pt-BR');
const dm = (d) => `${dd(d.getDate())}/${dd(d.getMonth() + 1)}`;

// Corta o texto com "…" para caber na largura
function caber(doc, txt, larg) {
  if (doc.getTextWidth(txt) <= larg) return txt;
  let s = txt;
  while (s.length > 1 && doc.getTextWidth(s + '…') > larg) s = s.slice(0, -1);
  return s.trimEnd() + '…';
}

function bolinha(doc, x, y, c) {
  const cores = c === 'B' ? [COR_CAT.L, COR_CAT.A] : [COR_CAT[c] || CINZA];
  cores.forEach((cor, i) => {
    doc.setFillColor(...cor);
    doc.circle(x + i * 1.9, y, 0.8, 'F');
  });
  return cores.length * 1.9 + 0.8;
}

// Faixa azul do topo com a logo
function cabecalho(doc, img, titulo, subtitulo) {
  const W = doc.internal.pageSize.getWidth();
  doc.setFillColor(...AZUL);
  doc.rect(0, 0, W, 22, 'F');
  doc.setFillColor(...LARANJA);
  doc.rect(0, 22, W, 1.2, 'F');
  doc.addImage(img, 'PNG', 8, 3, 16, 16);
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(titulo, 28, 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(subtitulo, 28, 17);
  doc.setTextColor(0, 0, 0);
}

function rodapes(doc) {
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    const W = doc.internal.pageSize.getWidth();
    const H = doc.internal.pageSize.getHeight();
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...CINZA);
    doc.text(`${CLUBE} · gerado em ${hojeBR()}`, 8, H - 5);
    doc.text(`Página ${i} de ${n}`, W - 8, H - 5, { align: 'right' });
  }
}

// ===================== Calendário =====================
// eventos: já com ini/fim (Date) e dias; meses: lista de índices 0..11
export async function pdfCalendario({ ano, eventos, temas, meses, formato, descricao }) {
  const { jsPDF, autoTable } = await carregarLib();
  const img = await logo();
  const doc = new jsPDF({ orientation: formato === 'grade' ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' });
  if (formato === 'grade') meses.forEach((m, i) => { if (i) doc.addPage(); gradeMes(doc, img, ano, m, eventos, temas, descricao); });
  else listaMeses(doc, autoTable, img, ano, meses, eventos, temas, descricao);
  rodapes(doc);
  return doc;
}

const doMes = (eventos, ano, m) => {
  const ini = new Date(ano, m, 1);
  const fim = new Date(ano, m + 1, 0);
  return eventos.filter((e) => e.ini <= fim && e.fim >= ini).sort((a, b) => a.ini - b.ini || a.titulo.localeCompare(b.titulo));
};

function gradeMes(doc, img, ano, m, eventos, temas, descricao) {
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const tema = temas[m + 1];
  cabecalho(doc, img, `Calendário AVT ${ano} · ${MESES[m]}`, [tema && `Tema: ${tema}`, descricao].filter(Boolean).join('   ·   '));

  const evs = doMes(eventos, ano, m);
  const periodos = evs.filter((e) => e.dias > 3);
  const pontuais = evs.filter((e) => e.dias <= 3);

  // Espaço para "Durante o mês" embaixo (até 3 colunas)
  const linhasPer = Math.ceil(periodos.length / 3);
  const rodapeAlt = (periodos.length ? 7 + linhasPer * 4.2 : 0) + 16;

  const x0 = 8;
  const y0 = 28;
  const larg = W - 16;
  const cw = larg / 7;
  const primeiro = new Date(ano, m, 1).getDay();
  const totalDias = new Date(ano, m + 1, 0).getDate();
  const semanas = Math.ceil((primeiro + totalDias) / 7);
  const cabAlt = 6;
  const ch = (H - y0 - cabAlt - rodapeAlt) / semanas;

  // Dias da semana
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  DIAS.forEach((d, i) => {
    doc.setTextColor(...(i === 6 ? VERMELHO : CINZA));
    doc.text(d, x0 + i * cw + 2, y0 + 4.2);
  });

  doc.setDrawColor(...LINHA);
  doc.setLineWidth(0.25);
  const lh = 3.3;
  for (let c = 0; c < semanas * 7; c++) {
    const n = c - primeiro + 1;
    const x = x0 + (c % 7) * cw;
    const y = y0 + cabAlt + Math.floor(c / 7) * ch;
    doc.rect(x, y, cw, ch);
    if (n < 1 || n > totalDias) {
      doc.setFillColor(246, 247, 250);
      doc.rect(x, y, cw, ch, 'FD');
      continue;
    }
    const data = new Date(ano, m, n);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...(data.getDay() === 6 ? VERMELHO : [17, 21, 34]));
    doc.text(String(n), x + 2, y + 4.5);

    const doDia = pontuais.filter((e) => e.ini <= data && e.fim >= data);
    const cabem = Math.max(0, Math.floor((ch - 7) / lh));
    const mostrar = doDia.length > cabem ? doDia.slice(0, Math.max(0, cabem - 1)) : doDia;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    mostrar.forEach((e, i) => {
      const ly = y + 8.3 + i * lh;
      const w = bolinha(doc, x + 2.4, ly - 0.9, e.categoria);
      doc.setTextColor(17, 21, 34);
      doc.text(caber(doc, e.titulo, cw - w - 4), x + 2.4 + w, ly);
    });
    if (mostrar.length < doDia.length) {
      doc.setTextColor(...CINZA);
      doc.text(`+${doDia.length - mostrar.length} mais (ver lista)`, x + 2.4, y + 8.3 + mostrar.length * lh);
    }
  }

  // Durante o mês
  let y = y0 + cabAlt + semanas * ch + 5;
  if (periodos.length) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(17, 21, 34);
    doc.text('Durante o mês', x0, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    const colW = larg / 3;
    periodos.forEach((e, i) => {
      const cx = x0 + (i % 3) * colW;
      const cy = y + 4.5 + Math.floor(i / 3) * 4.2;
      const w = bolinha(doc, cx + 0.8, cy - 0.9, e.categoria);
      doc.setTextColor(...CINZA);
      const datas = `${dm(e.ini)} a ${dm(e.fim)}  `;
      doc.text(datas, cx + 0.8 + w, cy);
      doc.setTextColor(17, 21, 34);
      doc.text(caber(doc, e.titulo, colW - w - doc.getTextWidth(datas) - 4), cx + 0.8 + w + doc.getTextWidth(datas), cy);
    });
    y += 4.5 + linhasPer * 4.2;
  }

  // Legenda
  doc.setFontSize(7);
  let lx = x0;
  ['L', 'A', 'B', 'C'].forEach((c) => {
    const w = bolinha(doc, lx + 0.8, y + 1.5, c);
    doc.setTextColor(...CINZA);
    doc.text(NOME_CAT[c], lx + 0.8 + w, y + 2.4);
    lx += w + doc.getTextWidth(NOME_CAT[c]) + 8;
  });
}

function listaMeses(doc, autoTable, img, ano, meses, eventos, temas, descricao) {
  const umMes = meses.length === 1;
  cabecalho(doc, img, `Calendário AVT ${ano}${umMes ? ` · ${MESES[meses[0]]}` : ''}`, descricao || 'Todos os eventos');
  let y = 30;
  const larg = doc.internal.pageSize.getWidth() - 16;
  meses.forEach((m) => {
    const evs = doMes(eventos, ano, m);
    const tema = temas[m + 1];
    const corpo = evs.map((e) => [
      e.dias > 1 ? `${dm(e.ini)} a ${dm(e.fim)}` : `${dm(e.ini)} ${DIAS[e.ini.getDay()]}`,
      e.titulo,
      e.local || '',
      NOME_CAT[e.categoria] || '',
    ]);
    autoTable(doc, {
      startY: y,
      margin: { left: 8, right: 8, top: 14, bottom: 12 },
      head: [[{ content: `${MESES[m]}${tema ? `  ·  ${tema}` : ''}`, colSpan: 4, styles: { fillColor: AZUL, textColor: 255, fontSize: 10.5, fontStyle: 'bold' } }],
        ['Data', 'Evento', 'Local', 'Origem']],
      body: corpo.length ? corpo : [[{ content: 'Nenhum evento.', colSpan: 4, styles: { textColor: CINZA } }]],
      theme: 'plain',
      styles: { fontSize: 8.5, cellPadding: { top: 1.6, bottom: 1.6, left: 2, right: 2 }, lineColor: LINHA, lineWidth: { bottom: 0.2 } },
      headStyles: { textColor: CINZA, fontStyle: 'bold', fontSize: 8 },
      columnStyles: { 0: { cellWidth: 27 }, 2: { cellWidth: larg * 0.22 }, 3: { cellWidth: 38, cellPadding: { top: 1.6, bottom: 1.6, left: 6.5, right: 2 } } },
      didParseCell: (d) => {
        if (d.section === 'body' && d.column.index === 0 && evs[d.row.index]?.ini.getDay() === 6 && evs[d.row.index].dias === 1) d.cell.styles.textColor = VERMELHO;
      },
      didDrawCell: (d) => {
        if (d.section === 'body' && d.column.index === 3 && evs[d.row.index]) {
          // bolinha antes do nome da origem
          bolinha(doc, d.cell.x + 2, d.cell.y + d.cell.height / 2, evs[d.row.index].categoria);
        }
      },
    });
    y = doc.lastAutoTable.finalY + 6;
  });
}

// ===================== Extrato =====================
export async function pdfExtrato({ ano, pessoa: k, cobrancas }) {
  const { jsPDF, autoTable } = await carregarLib();
  const img = await logo();
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  cabecalho(doc, img, CLUBE, `Extrato financeiro ${ano} · prestação de contas`);

  // Dados da pessoa
  let y = 32;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(k.nome, 8, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...CINZA);
  const linhas = [];
  if (k.tipo === 'DIRECAO') linhas.push(['Direção', k.telefone].filter(Boolean).join(' · '));
  else {
    if (k.responsavel) linhas.push(`Responsável: ${[k.responsavel, k.telefone].filter(Boolean).join(' · ')}`);
    if (k.responsavel2) linhas.push(`Responsável: ${[k.responsavel2, k.telefone2].filter(Boolean).join(' · ')}`);
  }
  linhas.forEach((l) => { y += 5; doc.text(l, 8, y); });

  // Resumo
  const ativas = cobrancas.filter((c) => !c.cancelada);
  const total = ativas.reduce((s, c) => s + c.valor, 0);
  const pago = ativas.reduce((s, c) => s + Math.min(c.pago, c.valor), 0);
  const falta = total - pago;
  y += 6;
  const bw = (W - 16 - 8) / 3;
  [['Total do ano', reais(total), [17, 21, 34]], ['Pago', reais(pago), [17, 102, 58]], ['Em aberto', reais(falta), falta > 0 ? VERMELHO : [17, 21, 34]]].forEach(([t, v, cor], i) => {
    const x = 8 + i * (bw + 4);
    doc.setDrawColor(...LINHA);
    doc.roundedRect(x, y, bw, 15, 2, 2);
    doc.setFontSize(8);
    doc.setTextColor(...CINZA);
    doc.text(t, x + 3, y + 5.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...cor);
    doc.text(v, x + 3, y + 12);
    doc.setFont('helvetica', 'normal');
  });
  y += 22;

  // Cobranças
  autoTable(doc, {
    startY: y,
    margin: { left: 8, right: 8, bottom: 12 },
    head: [['Referente a', 'Vencimento', 'Valor', 'Desconto', 'Pago', 'Situação']],
    body: cobrancas.map((c) => [
      nomeCobranca(c),
      dataBR(c.vencimento),
      reais(c.valor),
      c.desconto > 0 ? reais(c.desconto) : '',
      c.pago > 0 ? reais(c.pago) : '',
      situacao(c).t,
    ]),
    theme: 'plain',
    styles: { fontSize: 9, cellPadding: 2, lineColor: LINHA, lineWidth: { bottom: 0.2 } },
    headStyles: { fillColor: AZUL, textColor: 255, fontStyle: 'bold' },
    columnStyles: { 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' } },
    didParseCell: (d) => {
      if (d.section === 'head' && [2, 3, 4].includes(d.column.index)) d.cell.styles.halign = 'right';
      if (d.section !== 'body' || d.column.index !== 5) return;
      const s = situacao(cobrancas[d.row.index]).k;
      d.cell.styles.textColor = s === 'paga' ? [17, 102, 58] : s === 'atrasada' ? VERMELHO : s === 'cancelada' ? CINZA : [168, 72, 10];
      d.cell.styles.fontStyle = 'bold';
    },
  });

  // Pagamentos recebidos
  const pags = cobrancas.flatMap((c) => c.pagamentos.filter((p) => !p.cancelado).map((p) => ({ ...p, ref: nomeCobranca(c) })))
    .sort((a, b) => (a.data < b.data ? -1 : 1));
  y = doc.lastAutoTable.finalY + 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(17, 21, 34);
  doc.text('Pagamentos recebidos', 8, y);
  autoTable(doc, {
    startY: y + 2,
    margin: { left: 8, right: 8, bottom: 12 },
    head: [['Data', 'Referente a', 'Forma', 'Valor']],
    body: pags.length ? pags.map((p) => [dataBR(p.data), p.ref, p.forma || '', reais(p.valor)]) : [[{ content: 'Nenhum pagamento registrado.', colSpan: 4 }]],
    foot: pags.length ? [[{ content: 'Total recebido', colSpan: 3 }, reais(pags.reduce((s, p) => s + p.valor, 0))]] : undefined,
    theme: 'plain',
    styles: { fontSize: 9, cellPadding: 2, lineColor: LINHA, lineWidth: { bottom: 0.2 } },
    headStyles: { textColor: CINZA, fontStyle: 'bold' },
    footStyles: { fontStyle: 'bold' },
    columnStyles: { 3: { halign: 'right' } },
    didParseCell: (d) => { if (d.column.index === 3) d.cell.styles.halign = 'right'; },
  });
  doc.setFontSize(8);
  doc.setTextColor(...CINZA);
  doc.text('Todos os pagamentos têm comprovante arquivado no sistema do clube.', 8, doc.lastAutoTable.finalY + 6);

  rodapes(doc);
  return doc;
}

// Nome do arquivo legível: mantém acentos e espaços, tira só o que atrapalha (/, :, ? …)
export const nomeArquivo = (s) =>
  s.normalize('NFC').replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim() + '.pdf';

// ===================== Ficha do aventureiro (formulário dos pais) =====================
export async function pdfFicha({ dados: d, foto, assinatura }) {
  const { secoesDe, ehDirecao, visivel, mostrar, TERMO_IMAGEM, DECL_INSCRICAO, DECL_MEDICA, responsavelLegal, dataExtenso } = await import('./formulario.js');
  const SECS = secoesDe(d);
  const direcao = ehDirecao(d);
  const { jsPDF, autoTable } = await carregarLib();
  const img = await logo();
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const legal = responsavelLegal(d);
  const local = `${d.cidade || 'Manaus'}, ${dataExtenso(d.assinado_em)}.`;

  const linhas = (s) => {
    const out = [];
    s.campos.filter((c) => visivel(c, d)).forEach((c) => {
      if (c.h) out.push([{ content: c.h, colSpan: 2, styles: { fontStyle: 'bold', fillColor: [240, 242, 247] } }]);
      else out.push([c.l, mostrar(c, d) || '—']);
    });
    return out;
  };
  const tabela = (s, startY) => autoTable(doc, {
    startY,
    margin: { left: 10, right: 10, top: 28, bottom: 14 },
    head: [[{ content: s.titulo.toUpperCase(), colSpan: 2 }]],
    body: linhas(s),
    theme: 'grid',
    styles: { fontSize: 8.8, cellPadding: 1.8, lineColor: LINHA, lineWidth: 0.2, textColor: [17, 21, 34] },
    headStyles: { fillColor: AZUL, textColor: 255, halign: 'center', fontStyle: 'bold' },
    columnStyles: { 0: { cellWidth: 70, textColor: CINZA } },
    didParseCell: (x) => {
      if (x.section === 'body' && x.column.index === 1 && /^Sim — /.test(String(x.cell.raw))) x.cell.styles.fontStyle = 'bold';
    },
  });
  const assinaturaBloco = (y, declaracao) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(17, 21, 34);
    if (declaracao) {
      const t = doc.splitTextToSize(declaracao, W - 20);
      doc.text(t, W / 2, y, { align: 'center' });
      y += t.length * 4.2 + 2;
    }
    doc.text(local, W / 2, y, { align: 'center' });
    y += 3;
    if (assinatura) doc.addImage(assinatura, 'PNG', W / 2 - 35, y, 70, 22);
    y += 23;
    doc.setDrawColor(17, 21, 34);
    doc.line(W / 2 - 55, y, W / 2 + 55, y);
    doc.setFontSize(8.5);
    doc.text(`${d.assinante_nome || legal.nome} (assinatura eletrônica)`, W / 2, y + 4.5, { align: 'center' });
    return y + 8;
  };

  // 1. Ficha de inscrição
  cabecalho(doc, img, direcao ? 'Compromisso para Voluntários' : 'Ficha de Inscrição', `${CLUBE} · Igreja Adventista do Sétimo Dia`);
  if (foto) {
    doc.addImage(foto, 'JPEG', W - 32, 26, 22, 29);
    doc.setDrawColor(...LINHA);
    doc.rect(W - 32, 26, 22, 29);
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(d.nome || '', 10, 33);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...CINZA);
  doc.text(direcao ? `Direção${legal.telefone ? ` · ${legal.telefone}` : ''}` : `Responsável legal: ${legal.nome} (${legal.parentesco || ''})${legal.telefone ? ` · ${legal.telefone}` : ''}`, 10, 39);
  doc.setTextColor(17, 21, 34);
  // todas as seções menos a médica entram na ficha de inscrição
  SECS.filter((s) => s.id !== 'medica').forEach((s, i) => tabela(s, i === 0 ? (foto ? 58 : 44) : doc.lastAutoTable.finalY + 4));
  let y = doc.lastAutoTable.finalY + 8;
  if (y > 240) { doc.addPage(); y = 34; }
  assinaturaBloco(y, DECL_INSCRICAO);

  // 2. Ficha médica
  doc.addPage();
  cabecalho(doc, img, 'Ficha Médica', `${d.nome}`);
  tabela(SECS.find((s) => s.id === 'medica'), 30);
  y = doc.lastAutoTable.finalY + 8;
  if (y > 230) { doc.addPage(); y = 34; }
  assinaturaBloco(y, DECL_MEDICA);

  // 3. Termo de uso de imagem
  doc.addPage();
  cabecalho(doc, img, 'Termo de Autorização de Uso de Imagem', CLUBE);
  doc.setFontSize(10);
  doc.setTextColor(17, 21, 34);
  const qualif = direcao
    ? `Eu, ${d.nome}, nacionalidade ${d.nacionalidade || '—'}, estado civil ${d.estado_civil || '—'}, portador(a) da Cédula de Identidade RG nº ${d.rg || '—'}${d.orgao ? ` ${d.orgao}` : ''}, inscrito(a) no CPF sob nº ${d.cpf || '—'}, residente na ${d.endereco || '—'}${d.numero ? `, nº ${d.numero}` : ''}, ${d.bairro || ''}, município de ${d.cidade || '—'}/${d.estado || ''}.`
    : `${d.nome}, nacionalidade ${d.nacionalidade || '—'}, menor de idade, neste ato devidamente representado(a) por seu(sua) responsável legal, ${legal.nome || '—'}, nacionalidade ${d.legal_nacionalidade || '—'}, estado civil ${d.legal_estado_civil || '—'}, portador(a) da Cédula de Identidade RG nº ${d.legal_rg || '—'}, inscrito(a) no CPF sob nº ${legal.cpf || '—'}, residente na ${d.endereco || '—'}, ${d.bairro || ''}, município de ${d.cidade || '—'}/${d.estado || ''}.`;
  const termo = d.imagem === 'Não autorizo'
    ? (direcao ? 'NÃO AUTORIZO o uso da minha imagem' : 'NÃO AUTORIZO o uso de imagem da criança acima') + ' em materiais do CLUBE DE AVENTUREIROS EDIFICADORES.'
    : TERMO_IMAGEM;
  let t = doc.splitTextToSize(qualif, W - 20);
  doc.text(t, 10, 34, { align: 'justify', maxWidth: W - 20, lineHeightFactor: 1.5 });
  y = 34 + t.length * 6.2;
  t = doc.splitTextToSize(termo, W - 20);
  doc.text(t, 10, y, { align: 'justify', maxWidth: W - 20, lineHeightFactor: 1.5 });
  y += t.length * 6.2 + 4;
  doc.setFont('helvetica', 'bold');
  doc.text(`${direcao ? "Opção" : "Opção do responsável"}: ${d.imagem || "—"}`, 10, y);
  y = assinaturaBloco(y + 10, '');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  (direcao ? [`Nome: ${d.nome}`, 'Direção do clube', `Telefone p/ contato: ${legal.telefone || '—'}`] : [`Nome da criança: ${d.nome}`, `Por seu responsável legal: ${legal.nome}`, `Telefone p/ contato: ${legal.telefone || '—'}`]).forEach((l, i) => doc.text(l, 10, y + 6 + i * 6));

  rodapes(doc);
  return doc;
}
