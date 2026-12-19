// Campos do formulário dos pais, copiados das folhas impressas:
// Ficha de Inscrição, Ficha Médica, Termo de Uso de Imagem e declaração médica.
// Usado pelo formulário público, pela tela de conferência da direção e pelo PDF.

const SN = ['Sim', 'Não'];
const CAMISETAS = ['2', '4', '6', '8', '10', '12', '14', '16', 'PP', 'P', 'M', 'G', 'GG'];
const DOENCAS = ['Catapora', 'Meningite', 'Hepatite', 'Dengue', 'Pneumonia', 'Malária', 'Febre amarela', 'H1N1', 'Cólera', 'Rubéola', 'Sarampo', 'Tétano', 'Varíola', 'Coqueluche', 'Difteria', 'Caxumba', 'Renite', 'Bronquite'];
const SANGUE = ['A+', 'A-', 'AB+', 'AB-', 'B+', 'B-', 'O+', 'O-', 'Não sei'];
const QUEM = ['Pai', 'Mãe', 'Outra pessoa'];
const ESTADO_CIVIL = ['Solteiro(a)', 'Casado(a)', 'União estável', 'Divorciado(a)', 'Viúvo(a)'];

const outro = (d) => d.legal_quem === 'Outra pessoa';
const pessoa = (p, extra = []) => [
  { k: `${p}_email`, l: 'E-mail', t: 'email' },
  { k: `${p}_cpf`, l: 'CPF', t: 'cpf' },
  { k: `${p}_telefone`, l: 'Telefone', t: 'tel' },
  { k: `${p}_celular`, l: 'Celular / WhatsApp', t: 'tel' },
  ...extra,
];
// "Sim / Não" com campo de detalhe quando a resposta é Sim
const sn = (k, l, det = 'Qual?') => ({ k, l, t: 'sn', det });

export const SECOES = [
  {
    id: 'crianca',
    foto: true,
    titulo: 'Dados do aventureiro',
    folha: 'Ficha de Inscrição',
    campos: [
      { k: 'nome', l: 'Nome completo', req: true, largo: true },
      { k: 'sexo', l: 'Sexo', t: 'radio', op: ['Masculino', 'Feminino'], req: true },
      { k: 'nascimento', l: 'Data de nascimento', t: 'date', req: true },
      { k: 'nacionalidade', l: 'Nacionalidade', def: 'Brasileira' },
      { k: 'colegio', l: 'Colégio' },
      { k: 'serie', l: 'Série (ano)' },
      { k: 'bolsa_familia', l: 'Beneficiado pelo Bolsa Família?', t: 'radio', op: SN },
      {
        k: 'classes', l: 'Classes investidas', t: 'checks', req: true, largo: true,
        op: ['Abelhinhas', 'Luminares', 'Edificadores', 'Mãos Ajudadoras', 'Nenhuma', 'Primeira vez no clube'],
        unicas: ['Nenhuma', 'Primeira vez no clube'], // não combinam com as classes
        dica: 'Marque "Nenhuma" se participou do clube mas não recebeu classe (por exemplo, faltou no dia da investidura).',
      },
      { k: 'endereco', l: 'Endereço (rua e número)', req: true, largo: true },
      { k: 'bairro', l: 'Bairro', req: true },
      { k: 'cep', l: 'CEP', t: 'cep' },
      { k: 'cidade', l: 'Cidade', def: 'Manaus', req: true },
      { k: 'estado', l: 'Estado', def: 'AM' },
      { k: 'certidao', l: 'Certidão de nascimento (matrícula)', largo: true },
      { k: 'religiao', l: 'Religião' },
      { k: 'rg', l: 'RG' },
      { k: 'orgao', l: 'Órgão expedidor' },
      { k: 'cpf', l: 'CPF', t: 'cpf' },
      { k: 'whatsapp', l: 'Pai / mãe tem WhatsApp?', t: 'radio', op: SN },
      { k: 'camiseta', l: 'Tamanho da camiseta', t: 'select', op: CAMISETAS },
    ],
  },
  {
    id: 'pais',
    titulo: 'Pais e responsável legal',
    folha: 'Ficha de Inscrição',
    campos: [
      { h: 'Pai' },
      { k: 'pai_nome', l: 'Nome do pai', largo: true },
      ...pessoa('pai'),
      { h: 'Mãe' },
      { k: 'mae_nome', l: 'Nome da mãe', largo: true },
      ...pessoa('mae'),
      { h: 'Responsável legal' },
      { k: 'legal_quem', l: 'Quem é o responsável legal?', t: 'radio', op: QUEM, req: true, largo: true },
      { k: 'legal_nome', l: 'Nome do responsável legal', req: true, largo: true, se: outro },
      { k: 'legal_parentesco', l: 'Grau de parentesco', req: true, se: outro },
      ...pessoa('legal').map((c) => ({ ...c, se: outro })),
      { h: 'Para o termo de autorização', dica: 'Dados de quem assina pela criança (o responsável legal).' },
      { k: 'legal_nacionalidade', l: 'Nacionalidade', def: 'Brasileira' },
      { k: 'legal_estado_civil', l: 'Estado civil', t: 'select', op: ESTADO_CIVIL },
      { k: 'legal_rg', l: 'RG' },
    ],
  },
  {
    id: 'medica',
    titulo: 'Ficha médica',
    folha: 'Ficha Médica',
    campos: [
      { k: 'plano', l: 'Tem plano de saúde?', t: 'radio', op: SN, req: true },
      { k: 'plano_qual', l: 'Qual plano?', se: (d) => d.plano === 'Sim' },
      { k: 'sus', l: 'Número da Carteira Nacional de Saúde (SUS)', largo: true },
      { k: 'doencas', l: 'Já teve ou tem (marque só as que teve)', t: 'checks', op: DOENCAS, largo: true },
      sn('alergia_pele', 'Possui alergia cutânea (pele)?'),
      sn('alergia_alimentar', 'Possui alergia alimentar?', 'A qual alimento?'),
      sn('alergia_remedio', 'Possui alergia a medicamentos?', 'A qual remédio?'),
      {
        k: 'deficiencia', l: 'Deficiência', t: 'checks', req: true, largo: true,
        op: ['Não possui', 'Física (cadeirante)', 'Visual', 'Auditiva', 'Fala (mudo ou dificuldade)'],
        unicas: ['Não possui'],
      },
      sn('cardiaco', 'Possui problemas cardíacos?', 'Utiliza remédios? Quais?'),
      sn('diabetico', 'É diabético?', 'Utiliza remédios? Quais?'),
      sn('renal', 'Possui problemas renais?', 'Utiliza remédios? Quais?'),
      sn('psicologico', 'Problemas psicológicos?', 'Utiliza remédios? Quais?'),
      sn('outros', 'Outros problemas de saúde e outros medicamentos?', 'Quais?'),
      sn('recente', 'Problemas de saúde recentes?', 'Quais?'),
      sn('remedio_recente', 'Medicamentos usados recentemente (este ano)?', 'Quais?'),
      sn('fratura', 'Teve ferimentos graves ou fraturas recentes?', 'Quais?'),
      sn('cirurgia', 'Passou por cirurgias?', 'Quais?'),
      { k: 'internacao', l: 'Motivo de internação nos últimos cinco anos', t: 'area', largo: true, dica: 'Deixe em branco se não houve.' },
      { k: 'sangue', l: 'Tipo de sangue', t: 'radio', op: SANGUE, largo: true },
    ],
  },
];

// ===== Ficha da direção (adulto): dados pessoais + emergência + a mesma ficha médica =====
const FUNCOES = ['Diretor(a)', 'Diretor(a) associado(a)', 'Secretário(a)', 'Tesoureiro(a)', 'Conselheiro(a)', 'Instrutor(a)', 'Capelão / capelã', 'Apoio'];
const CAMISETAS_ADULTO = ['PP', 'P', 'M', 'G', 'GG', 'XG', 'XGG'];
export const SECOES_DIRECAO = [
  {
    id: 'pessoal',
    foto: true,
    titulo: 'Dados pessoais',
    folha: 'Ficha de Inscrição',
    campos: [
      { k: 'nome', l: 'Nome completo', req: true, largo: true },
      { k: 'sexo', l: 'Sexo', t: 'radio', op: ['Masculino', 'Feminino'], req: true },
      { k: 'nascimento', l: 'Data de nascimento', t: 'date', req: true },
      { k: 'nacionalidade', l: 'Nacionalidade', def: 'Brasileira' },
      { k: 'estado_civil', l: 'Estado civil', t: 'select', op: ESTADO_CIVIL },
      { k: 'funcao', l: 'Função na direção', t: 'select', op: FUNCOES, req: true },
      { k: 'profissao', l: 'Profissão' },
      { k: 'igreja', l: 'Igreja onde é membro', def: 'IASD Raiz' },
      { k: 'batizado', l: 'É batizado(a)?', t: 'radio', op: SN },
      { k: 'endereco', l: 'Endereço (rua e número)', req: true, largo: true },
      { k: 'bairro', l: 'Bairro', req: true },
      { k: 'cep', l: 'CEP', t: 'cep' },
      { k: 'cidade', l: 'Cidade', def: 'Manaus', req: true },
      { k: 'estado', l: 'Estado', def: 'AM' },
      { k: 'rg', l: 'RG' },
      { k: 'orgao', l: 'Órgão expedidor' },
      { k: 'cpf', l: 'CPF', t: 'cpf' },
      { k: 'email', l: 'E-mail', t: 'email' },
      { k: 'celular', l: 'Celular / WhatsApp', t: 'tel', req: true },
      { k: 'camiseta', l: 'Tamanho da camiseta', t: 'select', op: CAMISETAS_ADULTO },
      { h: 'Contato de emergência', dica: 'Quem avisar se acontecer algo durante uma atividade.' },
      { k: 'emerg_nome', l: 'Nome', req: true, largo: true },
      { k: 'emerg_parentesco', l: 'Parentesco' },
      { k: 'emerg_telefone', l: 'Telefone', t: 'tel', req: true },
    ],
  },
];

export const TERMO_IMAGEM =
  'AUTORIZO o uso de imagem em todo e qualquer material entre fotos e documentos para ser utilizado em campanhas promocionais e institucionais do CLUBE DE AVENTUREIROS EDIFICADORES, sejam essas destinadas à divulgação ao público em geral. A presente autorização é concedida a título gratuito, abrangendo o uso da imagem acima mencionada em todo território nacional, das seguintes formas: (I) outdoor; (II) folhetos em geral (encartes, mala direta, catálogo, etc.); (III) folder de apresentação; (IV) anúncios em revistas e jornais em geral; (V) redes sociais (Facebook e Instagram); (VI) cartazes; (VII) mídia eletrônica (painéis, vídeos, televisão, programa para rádio, entre outros). Por esta ser a expressão da minha vontade, declaro que autorizo o uso acima descrito sem que nada haja a ser reclamado a título de direitos conexos à imagem ou a qualquer outro, e assino a presente autorização.';
export const DECL_INSCRICAO = 'Atesto serem VERDADEIRAS todas as informações preenchidas na ficha de inscrição.';
export const DECL_MEDICA = 'Atesto serem VERDADEIRAS todas as informações médicas preenchidas e me responsabilizo por quaisquer acidentes que venham a ocorrer em decorrência do não informe de problemas médicos de qualquer natureza.';

export const visivel = (c, d) => !c.se || c.se(d);

export function valoresPadrao(d) {
  const novo = { ...d };
  secoesDe(d).forEach((s) => s.campos.forEach((c) => {
    if (c.def && !novo[c.k]) novo[c.k] = c.def;
  }));
  return novo;
}

const vazio = (v) => (Array.isArray(v) ? !v.length : !String(v ?? '').trim());

// Erros de uma seção: { campo: mensagem }
export function errosSecao(s, d) {
  const e = {};
  s.campos.forEach((c) => {
    if (!c.k || !visivel(c, d)) return;
    if (c.req && vazio(d[c.k])) e[c.k] = 'Obrigatório';
    if (c.t === 'sn' && !d[c.k]) e[c.k] = 'Responda Sim ou Não';
    if (c.t === 'sn' && d[c.k] === 'Sim' && vazio(d[`${c.k}_det`])) e[c.k] = 'Conte qual';
    if (c.t === 'email' && d[c.k] && !/^\S+@\S+\.\S+$/.test(d[c.k])) e[c.k] = 'E-mail inválido';
    if (c.t === 'cpf' && d[c.k] && String(d[c.k]).replace(/\D/g, '').length !== 11) e[c.k] = 'CPF com 11 números';
  });
  if (s.id === 'pais') {
    if (vazio(d.pai_nome) && vazio(d.mae_nome)) e.pai_nome = 'Informe o pai ou a mãe';
    const quem = { Pai: 'pai', Mãe: 'mae', 'Outra pessoa': 'legal' }[d.legal_quem];
    if (quem && quem !== 'legal' && vazio(d[`${quem}_nome`])) e.legal_quem = `Preencha o nome ${quem === 'pai' ? 'do pai' : 'da mãe'} acima`;
    if (quem && vazio(d[`${quem}_celular`]) && vazio(d[`${quem}_telefone`])) e[`${quem}_celular`] = 'Telefone de quem é o responsável';
  }
  return e;
}

// Nome, CPF e telefone de quem assina (responsável legal)
export function responsavelLegal(d) {
  if (ehDirecao(d)) return { nome: d.nome || '', cpf: d.cpf || '', telefone: d.celular || '', parentesco: d.funcao || 'Direção' };
  const p = { Pai: 'pai', Mãe: 'mae', 'Outra pessoa': 'legal' }[d.legal_quem] || 'pai';
  return {
    nome: d[`${p}_nome`] || '',
    cpf: d[`${p}_cpf`] || '',
    telefone: d[`${p}_celular`] || d[`${p}_telefone`] || '',
    parentesco: p === 'legal' ? d.legal_parentesco : d.legal_quem,
  };
}

const dataBR = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s || '') ? s.split('-').reverse().join('/') : s || '');

// Texto que aparece na conferência e no PDF
export function mostrar(c, d) {
  const v = d[c.k];
  if (c.t === 'checks') return (v || []).join(', ');
  if (c.t === 'date') return dataBR(v);
  if (c.t === 'sn') return v === 'Sim' ? `Sim — ${d[`${c.k}_det`] || ''}` : v || '';
  return String(v ?? '');
}

export const MESES_EXT = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export function dataExtenso(iso) {
  const d = iso ? new Date(iso) : new Date();
  return `${d.getDate()} de ${MESES_EXT[d.getMonth()]} de ${d.getFullYear()}`;
}

// Quanto da ficha já está preenchido (0 a 100).
// Conta os campos que aparecem para esta família; "marque se teve" (listas) não conta,
// porque deixar em branco também é resposta. Pai ou mãe sem nome: os dados dele não contam.
// As 4 autorizações finais (2 declarações, uso de imagem e assinatura) entram no total.
export function progresso(d, assinada = false) {
  if (!d) return 0;
  const semPai = !String(d.pai_nome || '').trim() && String(d.mae_nome || '').trim();
  const semMae = !String(d.mae_nome || '').trim() && String(d.pai_nome || '').trim();
  let total = 0;
  let feito = 0;
  secoesDe(d).forEach((s) => s.campos.forEach((c) => {
    if (!c.k || (c.t === 'checks' && !c.req) || !visivel(c, d)) return;
    if ((semPai && c.k.startsWith('pai_')) || (semMae && c.k.startsWith('mae_'))) return;
    total++;
    const v = d[c.k];
    const ok = c.t === 'checks' ? (v || []).length > 0 : c.t === 'sn' ? v === 'Não' || (v === 'Sim' && String(d[`${c.k}_det`] || '').trim()) : String(v ?? '').trim();
    if (ok) feito++;
  }));
  const termos = [d.aceite_inscricao, d.aceite_medica, d.imagem, assinada];
  total += termos.length;
  feito += termos.filter(Boolean).length;
  return Math.round((feito / total) * 100);
}

SECOES_DIRECAO.push(SECOES.find((s) => s.id === 'medica'));

// Qual ficha: a do aventureiro ou a da direção (marcada nos dados como tipo_ficha)
export const ehDirecao = (d) => d?.tipo_ficha === 'DIRECAO';
export const secoesDe = (d) => (ehDirecao(d) ? SECOES_DIRECAO : SECOES);
