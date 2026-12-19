import { progresso } from '../../frontend/src/formulario.js';
import { Router } from 'express';
import { pool } from '../db.js';
import { exige } from '../auth.js';

const r = Router();
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const FORMAS = ['Pix', 'Dinheiro', 'Cartão', 'Transferência'];
const VER = ['secretaria', 'tesouraria', 'caixa']; // quem pode ver o financeiro
const MIMES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const MAX_ANEXO = 5 * 1024 * 1024;

const centavos = (v) => (Number.isInteger(v) && v >= 0 ? v : null);
const texto = (v) => String(v ?? '').trim();

// ---------- Comprovantes ----------
r.post('/anexos', exige('tesouraria', 'caixa'), async (req, res) => {
  const nome = texto(req.body?.nome) || 'comprovante';
  const mime = texto(req.body?.mime);
  if (!MIMES.includes(mime)) return res.status(400).json({ erro: 'Envie foto (JPG/PNG) ou PDF.' });
  const dados = Buffer.from(String(req.body?.base64 || ''), 'base64');
  if (!dados.length) return res.status(400).json({ erro: 'Arquivo vazio.' });
  if (dados.length > MAX_ANEXO) return res.status(400).json({ erro: 'Arquivo maior que 5 MB.' });
  const { rows } = await pool.query(
    'INSERT INTO anexos (nome, mime, tamanho, dados, criado_por) VALUES ($1,$2,$3,$4,$5) RETURNING id',
    [nome.slice(0, 120), mime, dados.length, dados, req.usuario.id]
  );
  res.status(201).json({ id: rows[0].id });
});

r.get('/anexos/:id', exige(...VER), async (req, res) => {
  const { rows } = await pool.query('SELECT nome, mime, dados FROM anexos WHERE id=$1', [req.params.id]);
  if (!rows.length) return res.status(404).json({ erro: 'Comprovante não encontrado.' });
  res.set('Content-Type', rows[0].mime);
  res.set('Content-Disposition', `inline; filename="${encodeURIComponent(rows[0].nome)}"`);
  res.set('Cache-Control', 'private, max-age=86400');
  res.send(rows[0].dados);
});

// ---------- Configuração de valores ----------
const CONFIG_PADRAO = {
  inscricao: 0,             // centavos — cobrada em fevereiro, valor próprio
  inscricao_vencimento: null,
  inscricao_desconto_irmao: false,
  mensalidade: 0,           // centavos
  meses: [3, 4, 5, 6, 7, 8, 9, 10, 11], // fevereiro é o mês da inscrição
  dia_vencimento: 10,
  desconto_irmao_pct: 0,    // % de desconto do 2º filho em diante
  aventuri: 0,              // centavos (valor total)
  aventuri_vencimento: null,
  aventuri_desconto_irmao: false,
};

async function lerConfig(ano) {
  const { rows } = await pool.query('SELECT valor FROM config WHERE chave=$1', [`financeiro_${ano}`]);
  return { ...CONFIG_PADRAO, ...(rows[0]?.valor || {}) };
}

r.get('/config/:ano', exige(...VER), async (req, res) => res.json(await lerConfig(Number(req.params.ano))));

r.put('/config/:ano', exige('tesouraria'), async (req, res) => {
  const ano = Number(req.params.ano);
  const b = req.body || {};
  const c = {
    inscricao: centavos(b.inscricao ?? 0),
    inscricao_vencimento: DATA.test(b.inscricao_vencimento || '') ? b.inscricao_vencimento : null,
    inscricao_desconto_irmao: !!b.inscricao_desconto_irmao,
    mensalidade: centavos(b.mensalidade),
    meses: (Array.isArray(b.meses) ? b.meses : []).map(Number).filter((m) => m >= 1 && m <= 12).sort((a, z) => a - z),
    dia_vencimento: Math.min(28, Math.max(1, Number(b.dia_vencimento) || 10)),
    desconto_irmao_pct: Math.min(100, Math.max(0, Number(b.desconto_irmao_pct) || 0)),
    aventuri: centavos(b.aventuri),
    aventuri_vencimento: DATA.test(b.aventuri_vencimento || '') ? b.aventuri_vencimento : null,
    aventuri_desconto_irmao: !!b.aventuri_desconto_irmao,
  };
  if (c.inscricao === null || c.mensalidade === null || c.aventuri === null) return res.status(400).json({ erro: 'Valores inválidos.' });
  await pool.query(
    `INSERT INTO config (chave, valor) VALUES ($1,$2) ON CONFLICT (chave) DO UPDATE SET valor=EXCLUDED.valor`,
    [`financeiro_${ano}`, c]
  );
  res.json(c);
});

// Gera (ou atualiza) as cobranças do ano para todas as crianças ativas.
// Cobrança que já tem pagamento não muda de valor.
export async function gerarCobrancas(ano, usuarioId) {
  const c = await lerConfig(ano);
  const { rows: criancas } = await pool.query(
    `SELECT id, responsavel_id, tipo,
            CASE WHEN tipo = 'CRIANCA' AND responsavel_id IS NOT NULL
                 THEN ROW_NUMBER() OVER (PARTITION BY tipo, responsavel_id ORDER BY id) - 1 ELSE 0 END AS ordem_irmao
     FROM criancas WHERE ativo ORDER BY id`
  );
  const pad = (n) => String(n).padStart(2, '0');
  let criadas = 0, atualizadas = 0, canceladas = 0;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const k of criancas) {
      const irmao = Number(k.ordem_irmao) > 0;
      const itens = [];
      if (c.inscricao > 0) {
        const desc = irmao && c.inscricao_desconto_irmao ? Math.round((c.inscricao * c.desconto_irmao_pct) / 100) : 0;
        itens.push({ tipo: 'INSCRICAO', mes: null, valor: c.inscricao - desc, desconto: desc, venc: c.inscricao_vencimento || `${ano}-02-${pad(c.dia_vencimento)}` });
      }
      if (c.mensalidade > 0) {
        const desc = irmao ? Math.round((c.mensalidade * c.desconto_irmao_pct) / 100) : 0;
        for (const mes of c.meses) {
          itens.push({ tipo: 'MENSALIDADE', mes, valor: c.mensalidade - desc, desconto: desc, venc: `${ano}-${pad(mes)}-${pad(c.dia_vencimento)}` });
        }
      }
      if (c.aventuri > 0) {
        const desc = irmao && c.aventuri_desconto_irmao ? Math.round((c.aventuri * c.desconto_irmao_pct) / 100) : 0;
        itens.push({ tipo: 'AVENTURI', mes: null, valor: c.aventuri - desc, desconto: desc, venc: c.aventuri_vencimento });
      }
      // Tira (cancela) o que saiu da configuração — ex.: mês desmarcado — se ainda não tem pagamento
      const chaves = itens.map((it) => `${it.tipo}:${it.mes || 0}`);
      const { rowCount: removidas } = await client.query(
        `UPDATE cobrancas c SET cancelada=true, cancel_motivo='Retirada da configuração'
         WHERE c.crianca_id=$1 AND c.ano=$2 AND NOT c.cancelada
           AND NOT (c.tipo || ':' || COALESCE(c.mes,0)) = ANY($3::text[])
           AND NOT EXISTS (SELECT 1 FROM pagamentos p WHERE p.cobranca_id=c.id AND NOT p.cancelado)`,
        [k.id, ano, chaves]
      );
      canceladas += removidas;
      for (const it of itens) {
        const { rows } = await client.query(
          `SELECT id, valor, desconto, vencimento,
                  EXISTS (SELECT 1 FROM pagamentos p WHERE p.cobranca_id=c.id AND NOT p.cancelado) AS tem_pagto
           FROM cobrancas c WHERE crianca_id=$1 AND tipo=$2 AND ano=$3 AND COALESCE(mes,0)=$4 AND NOT cancelada`,
          [k.id, it.tipo, ano, it.mes || 0]
        );
        if (!rows.length) {
          await client.query(
            `INSERT INTO cobrancas (crianca_id, tipo, ano, mes, valor, desconto, vencimento, criado_por)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
            [k.id, it.tipo, ano, it.mes, it.valor, it.desconto, it.venc, usuarioId]
          );
          criadas++;
        } else if (!rows[0].tem_pagto && (rows[0].valor !== it.valor || rows[0].desconto !== it.desconto || rows[0].vencimento !== it.venc)) {
          await client.query('UPDATE cobrancas SET valor=$1, desconto=$2, vencimento=$3 WHERE id=$4', [it.valor, it.desconto, it.venc, rows[0].id]);
          atualizadas++;
        }
      }
    }
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
  return { criadas, atualizadas, canceladas };
}

r.post('/cobrancas/gerar/:ano', exige('tesouraria'), async (req, res) => {
  res.json(await gerarCobrancas(Number(req.params.ano), req.usuario.id));
});

// ---------- Responsáveis e crianças ----------
r.get('/criancas', exige(...VER), async (req, res) => {
  const ano = Number(req.query.ano) || 2027;
  const { rows } = await pool.query(
    `SELECT k.id, k.nome, k.nascimento, k.ativo, k.responsavel_id, k.tipo,
            r.nome AS responsavel, COALESCE(r.telefone, k.telefone) AS telefone, r.nome2 AS responsavel2, r.telefone2,
            COALESCE(SUM(c.valor) FILTER (WHERE NOT c.cancelada AND (c.vencimento IS NULL OR c.vencimento <= CURRENT_DATE)), 0)::int AS devido_ate_hoje,
            COALESCE(SUM(p.pago), 0)::int AS pago,
            CASE WHEN fu.status = 'ABERTO' AND fu.expira_em < now() THEN 'VENCIDO' ELSE fu.status END AS ficha_estado,
            (k.ficha_id IS NOT NULL) AS ficha_aprovada,
            fu.dados AS f_dados, (fu.assinatura_id IS NOT NULL) AS f_assinada, k.ficha AS f_aprovada
     FROM criancas k
     LEFT JOIN responsaveis r ON r.id = k.responsavel_id
     LEFT JOIN LATERAL (SELECT status, expira_em, dados, assinatura_id FROM fichas WHERE crianca_id = k.id ORDER BY id DESC LIMIT 1) fu ON true
     LEFT JOIN cobrancas c ON c.crianca_id = k.id AND c.ano = $1
     LEFT JOIN LATERAL (SELECT SUM(valor) AS pago FROM pagamentos WHERE cobranca_id = c.id AND NOT cancelado AND NOT c.cancelada) p ON true
     GROUP BY k.id, r.id, fu.status, fu.expira_em, fu.dados, fu.assinatura_id
     ORDER BY k.ativo DESC, k.nome`,
    [ano]
  );
  // % da ficha preenchida (só o número sai daqui; os dados da ficha não)
  res.json(rows.map(({ f_dados, f_assinada, f_aprovada, ...k }) => {
    const direcao = k.tipo === 'DIRECAO';
    const base = direcao
      ? { tipo_ficha: 'DIRECAO', nome: k.nome, nascimento: k.nascimento, celular: k.telefone }
      : { nome: k.nome, nascimento: k.nascimento, pai_nome: k.responsavel, pai_celular: k.telefone, mae_nome: k.responsavel2, mae_celular: k.telefone2 };
    const salvo = f_dados || f_aprovada;
    const d = salvo && { ...salvo, tipo_ficha: direcao ? 'DIRECAO' : 'CRIANCA' };
    return { ...k, ficha_pct: progresso(d || base, d ? f_assinada || !!f_aprovada : false) };
  }));
});

r.get('/responsaveis', exige(...VER), async (_req, res) => {
  // Famílias com os nomes dos filhos, para a busca "já tem filho no AVT"
  const { rows } = await pool.query(
    `SELECT r.id, r.nome, r.telefone, r.nome2, r.telefone2,
            COALESCE(STRING_AGG(k.nome, ', ' ORDER BY k.nome) FILTER (WHERE k.id IS NOT NULL), '') AS filhos
     FROM responsaveis r LEFT JOIN criancas k ON k.responsavel_id = r.id AND k.ativo
     GROUP BY r.id ORDER BY r.nome`
  );
  res.json(rows);
});

async function salvarResponsavel(client, b, usuarioId) {
  const nome2 = texto(b.responsavel2) || null;
  const tel2 = nome2 ? texto(b.telefone2) || null : null;
  if (b.responsavel_id) {
    const nome = texto(b.responsavel);
    if (nome) {
      await client.query(
        'UPDATE responsaveis SET nome=$1, telefone=$2, nome2=$3, telefone2=$4 WHERE id=$5',
        [nome, texto(b.telefone) || null, nome2, tel2, b.responsavel_id]
      );
    }
    return Number(b.responsavel_id);
  }
  const nome = texto(b.responsavel);
  if (!nome) throw Object.assign(new Error('Informe o nome do pai/responsável.'), { status: 400 });
  const { rows } = await client.query(
    'INSERT INTO responsaveis (nome, telefone, nome2, telefone2, criado_por) VALUES ($1,$2,$3,$4,$5) RETURNING id',
    [nome, texto(b.telefone) || null, nome2, tel2, usuarioId]
  );
  return rows[0].id;
}

const tipoDe = (b) => (b.tipo === 'DIRECAO' ? 'DIRECAO' : 'CRIANCA');

r.post('/criancas', exige('secretaria'), async (req, res) => {
  const b = req.body || {};
  const tipo = tipoDe(b);
  const nome = texto(b.nome);
  if (!nome) return res.status(400).json({ erro: tipo === 'DIRECAO' ? 'Informe o nome.' : 'Informe o nome da criança.' });
  const nascimento = DATA.test(b.nascimento || '') ? b.nascimento : null;
  const client = await pool.connect();
  let id;
  try {
    await client.query('BEGIN');
    // Direção não tem responsável: o telefone é da própria pessoa
    const rid = tipo === 'DIRECAO' ? null : await salvarResponsavel(client, b, req.usuario.id);
    const { rows } = await client.query(
      'INSERT INTO criancas (nome, nascimento, responsavel_id, tipo, telefone, criado_por) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
      [nome, nascimento, rid, tipo, tipo === 'DIRECAO' ? texto(b.telefone) || null : null, req.usuario.id]
    );
    id = rows[0].id;
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    if (e.status) return res.status(e.status).json({ erro: e.message });
    throw e;
  } finally {
    client.release();
  }
  // Já cria as cobranças do ano, se os valores estiverem configurados
  const ano = Number(b.ano) || new Date().getFullYear();
  await gerarCobrancas(ano, req.usuario.id);
  res.status(201).json({ id });
});

r.put('/criancas/:id', exige('secretaria'), async (req, res) => {
  const b = req.body || {};
  const id = Number(req.params.id);
  const tipo = tipoDe(b);
  const nome = texto(b.nome);
  if (!nome) return res.status(400).json({ erro: tipo === 'DIRECAO' ? 'Informe o nome.' : 'Informe o nome da criança.' });
  const nascimento = DATA.test(b.nascimento || '') ? b.nascimento : null;
  const ativo = b.ativo !== false;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const rid = tipo === 'DIRECAO' ? null : await salvarResponsavel(client, b, req.usuario.id);
    const { rowCount } = await client.query(
      'UPDATE criancas SET nome=$1, nascimento=$2, responsavel_id=$3, ativo=$4, tipo=$5, telefone=$6 WHERE id=$7',
      [nome, nascimento, rid, ativo, tipo, tipo === 'DIRECAO' ? texto(b.telefone) || null : null, id]
    );
    if (!rowCount) throw Object.assign(new Error('Criança não encontrada.'), { status: 404 });
    if (!ativo) {
      // Desligada: cancela as cobranças que ainda vão vencer e não têm pagamento
      await client.query(
        `UPDATE cobrancas c SET cancelada=true, cancel_motivo='Criança desligada do clube'
         WHERE c.crianca_id=$1 AND NOT c.cancelada AND (c.vencimento IS NULL OR c.vencimento > CURRENT_DATE)
           AND NOT EXISTS (SELECT 1 FROM pagamentos p WHERE p.cobranca_id=c.id AND NOT p.cancelado)`,
        [id]
      );
    }
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    if (e.status) return res.status(e.status).json({ erro: e.message });
    throw e;
  } finally {
    client.release();
  }
  res.json({ id });
});

// ---------- Cobranças e baixas ----------
r.get('/cobrancas', exige(...VER), async (req, res) => {
  const ano = Number(req.query.ano) || 2027;
  const filtros = ['c.ano = $1'];
  const params = [ano];
  if (req.query.crianca_id) { params.push(Number(req.query.crianca_id)); filtros.push(`c.crianca_id = $${params.length}`); }
  if (req.query.tipo) { params.push(String(req.query.tipo)); filtros.push(`c.tipo = $${params.length}`); }
  if (req.query.mes) { params.push(Number(req.query.mes)); filtros.push(`c.mes = $${params.length}`); }
  const { rows } = await pool.query(
    `SELECT c.id, c.crianca_id, k.nome AS crianca, k.tipo AS tipo_pessoa,
            CASE WHEN k.tipo = 'DIRECAO' THEN 'Direção' ELSE CONCAT_WS(' e ', r.nome, r.nome2) END AS responsavel,
            COALESCE(r.telefone, k.telefone) AS telefone,
            c.tipo, c.ano, c.mes, c.valor, c.desconto, c.vencimento, c.cancelada, c.cancel_motivo,
            COALESCE((SELECT SUM(valor) FROM pagamentos p WHERE p.cobranca_id=c.id AND NOT p.cancelado), 0)::int AS pago,
            COALESCE((SELECT json_agg(json_build_object(
                'id', p.id, 'valor', p.valor, 'data', p.data, 'forma', p.forma, 'anexo_id', p.anexo_id,
                'cancelado', p.cancelado, 'cancel_motivo', p.cancel_motivo, 'por', u.nome) ORDER BY p.data, p.id)
              FROM pagamentos p LEFT JOIN usuarios u ON u.id = p.criado_por WHERE p.cobranca_id=c.id), '[]') AS pagamentos
     FROM cobrancas c
     JOIN criancas k ON k.id = c.crianca_id
     LEFT JOIN responsaveis r ON r.id = k.responsavel_id
     WHERE ${filtros.join(' AND ')}
     ORDER BY k.nome, CASE c.tipo WHEN 'INSCRICAO' THEN 0 WHEN 'MENSALIDADE' THEN 1 ELSE 2 END, c.mes`,
    params
  );
  res.json(rows);
});

r.post('/cobrancas/:id/pagamentos', exige('tesouraria'), async (req, res) => {
  const id = Number(req.params.id);
  const b = req.body || {};
  const valor = centavos(b.valor);
  if (!valor) return res.status(400).json({ erro: 'Informe o valor pago.' });
  if (!DATA.test(b.data || '')) return res.status(400).json({ erro: 'Informe a data do pagamento.' });
  if (!FORMAS.includes(b.forma)) return res.status(400).json({ erro: 'Forma de pagamento inválida.' });
  if (!b.anexo_id) return res.status(400).json({ erro: 'A baixa só pode ser feita com o comprovante anexado.' });
  const { rows } = await pool.query(
    `SELECT c.valor, c.cancelada,
            COALESCE((SELECT SUM(valor) FROM pagamentos p WHERE p.cobranca_id=c.id AND NOT p.cancelado), 0)::int AS pago
     FROM cobrancas c WHERE c.id=$1`, [id]
  );
  if (!rows.length) return res.status(404).json({ erro: 'Cobrança não encontrada.' });
  if (rows[0].cancelada) return res.status(400).json({ erro: 'Cobrança cancelada.' });
  const restante = rows[0].valor - rows[0].pago;
  if (valor > restante) return res.status(400).json({ erro: `O valor passa do que falta pagar (${(restante / 100).toFixed(2).replace('.', ',')}).` });
  const { rows: p } = await pool.query(
    'INSERT INTO pagamentos (cobranca_id, valor, data, forma, anexo_id, criado_por) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
    [id, valor, b.data, b.forma, Number(b.anexo_id), req.usuario.id]
  );
  res.status(201).json({ id: p[0].id });
});

r.post('/pagamentos/:id/cancelar', exige('tesouraria'), async (req, res) => {
  const motivo = texto(req.body?.motivo);
  if (!motivo) return res.status(400).json({ erro: 'Informe o motivo.' });
  const { rowCount } = await pool.query(
    'UPDATE pagamentos SET cancelado=true, cancel_motivo=$1 WHERE id=$2 AND NOT cancelado', [motivo, req.params.id]
  );
  if (!rowCount) return res.status(404).json({ erro: 'Pagamento não encontrado.' });
  res.json({ ok: true });
});

r.post('/cobrancas/:id/cancelar', exige('tesouraria'), async (req, res) => {
  const motivo = texto(req.body?.motivo);
  if (!motivo) return res.status(400).json({ erro: 'Informe o motivo.' });
  const { rows } = await pool.query(
    'SELECT 1 FROM pagamentos WHERE cobranca_id=$1 AND NOT cancelado LIMIT 1', [req.params.id]
  );
  if (rows.length) return res.status(400).json({ erro: 'Essa cobrança tem pagamento. Cancele o pagamento antes.' });
  const { rowCount } = await pool.query(
    'UPDATE cobrancas SET cancelada=true, cancel_motivo=$1 WHERE id=$2 AND NOT cancelada', [motivo, req.params.id]
  );
  if (!rowCount) return res.status(404).json({ erro: 'Cobrança não encontrada.' });
  res.json({ ok: true });
});

export default r;
