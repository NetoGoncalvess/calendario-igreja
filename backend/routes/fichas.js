import { Router } from 'express';
import crypto from 'node:crypto';
import { pool } from '../db.js';
import { exige } from '../auth.js';

// Formulário online para os pais (ficha de inscrição, ficha médica e termos).
// Parte pública: /api/formulario/:token (sem login, só com o link).
// Parte da direção: /api/criancas/:id/ficha e /api/fichas/:id/... (setor secretaria).
const r = Router();
const DIAS_PADRAO = 15;
const MAX_DADOS = 60 * 1024;
const MAX_FOTO = 5 * 1024 * 1024;
const MAX_ASSINATURA = 600 * 1024;
const texto = (v) => String(v ?? '').trim();

async function salvarAnexo(client, nome, mime, base64, max) {
  const dados = Buffer.from(String(base64 || ''), 'base64');
  if (!dados.length) return null;
  if (dados.length > max) throw Object.assign(new Error('Arquivo grande demais.'), { status: 400 });
  const { rows } = await client.query(
    'INSERT INTO anexos (nome, mime, tamanho, dados) VALUES ($1,$2,$3,$4) RETURNING id',
    [nome, mime, dados.length, dados]
  );
  return rows[0].id;
}

// Dados que o formulário já abre preenchidos
async function preenchimento(ficha) {
  const { rows } = await pool.query(
    `SELECT k.nome, k.nascimento, k.ficha, k.tipo, k.telefone AS tel_proprio,
            r.nome AS r1, r.telefone AS t1, r.nome2 AS r2, r.telefone2 AS t2
     FROM criancas k LEFT JOIN responsaveis r ON r.id = k.responsavel_id WHERE k.id = $1`,
    [ficha.crianca_id]
  );
  const k = rows[0];
  const tipo_ficha = k.tipo === 'DIRECAO' ? 'DIRECAO' : 'CRIANCA';
  if (ficha.dados) return { ...ficha.dados, tipo_ficha }; // devolvido: o pai só corrige o que mandou
  if (k.ficha) return { ...k.ficha, tipo_ficha }; // já tem ficha aprovada: só atualiza
  if (tipo_ficha === 'DIRECAO') return { tipo_ficha, nome: k.nome, nascimento: k.nascimento || '', celular: k.tel_proprio || '' };
  return { tipo_ficha, nome: k.nome, nascimento: k.nascimento || '', pai_nome: k.r1 || '', pai_celular: k.t1 || '', mae_nome: k.r2 || '', mae_celular: k.t2 || '' };
}

const estado = (f) => (f.status === 'ABERTO' && new Date(f.expira_em) < new Date() ? 'VENCIDO' : f.status);

// ---------- Público (pais) ----------
r.get('/formulario/:token', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT f.*, k.nome AS crianca, k.tipo FROM fichas f JOIN criancas k ON k.id = f.crianca_id WHERE f.token = $1`,
    [req.params.token]
  );
  if (!rows.length) return res.status(404).json({ erro: 'Link inválido. Peça um novo link à direção do clube.' });
  const f = rows[0];
  const st = estado(f);
  const primeiro = f.crianca.split(' ')[0];
  // Fora do prazo ou já enviado: não mostra nenhum dado
  const tipo = f.tipo === 'DIRECAO' ? 'DIRECAO' : 'CRIANCA';
  if (st !== 'ABERTO') return res.json({ estado: st, crianca: primeiro, tipo });
  res.json({
    estado: st,
    crianca: primeiro,
    tipo,
    expira_em: f.expira_em,
    recado: f.recado,
    tem_foto: !!f.foto_id,
    dados: await preenchimento(f),
  });
});

r.post('/formulario/:token', async (req, res) => {
  const { rows } = await pool.query('SELECT f.*, k.tipo FROM fichas f JOIN criancas k ON k.id = f.crianca_id WHERE f.token = $1', [req.params.token]);
  if (!rows.length) return res.status(404).json({ erro: 'Link inválido.' });
  const f = rows[0];
  if (estado(f) !== 'ABERTO') return res.status(409).json({ erro: 'Este link não está mais aberto. Fale com a direção do clube.' });

  const dados = req.body?.dados;
  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) return res.status(400).json({ erro: 'Formulário vazio.' });
  if (JSON.stringify(dados).length > MAX_DADOS) return res.status(400).json({ erro: 'Formulário grande demais.' });
  dados.tipo_ficha = f.tipo === 'DIRECAO' ? 'DIRECAO' : 'CRIANCA';
  if (!texto(dados.nome)) return res.status(400).json({ erro: 'Informe o nome.' });
  if (!dados.aceite_inscricao || !dados.aceite_medica) return res.status(400).json({ erro: 'Marque as declarações no final.' });
  if (!['Autorizo', 'Não autorizo'].includes(dados.imagem)) return res.status(400).json({ erro: 'Responda sobre o uso de imagem.' });
  if (!texto(dados.assinante_nome)) return res.status(400).json({ erro: 'Informe o nome de quem assina.' });
  const assinatura = req.body?.assinatura;
  if (!assinatura && !f.assinatura_id) return res.status(400).json({ erro: 'Faça a assinatura.' });
  const foto = req.body?.foto;
  if (foto && !['image/jpeg', 'image/png', 'image/webp'].includes(foto.mime)) return res.status(400).json({ erro: 'A foto precisa ser JPG ou PNG.' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const fotoId = foto ? await salvarAnexo(client, 'foto-3x4', foto.mime, foto.base64, MAX_FOTO) : f.foto_id;
    const assId = assinatura ? await salvarAnexo(client, 'assinatura.png', 'image/png', assinatura, MAX_ASSINATURA) : f.assinatura_id;
    await client.query(
      `UPDATE fichas SET status='ENVIADO', dados=$2, foto_id=$3, assinatura_id=$4, enviado_em=now(), enviado_info=$5 WHERE id=$1`,
      [f.id, dados, fotoId, assId, { ip: req.ip, navegador: String(req.get('user-agent') || '').slice(0, 300) }]
    );
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
  res.json({ ok: true });
});

// ---------- Direção ----------
const SEC = exige('secretaria');

r.get('/criancas/:id/ficha', SEC, async (req, res) => {
  const k = (await pool.query('SELECT id, ficha, ficha_id FROM criancas WHERE id=$1', [req.params.id])).rows[0];
  if (!k) return res.status(404).json({ erro: 'Cadastro não encontrado.' });
  const { rows } = await pool.query(
    `SELECT f.id, f.token, f.status, f.expira_em, f.recado, f.dados, f.foto_id, f.assinatura_id, f.enviado_em, f.enviado_info,
            f.obs, f.conferido_em, u.nome AS conferido_por
     FROM fichas f LEFT JOIN usuarios u ON u.id = f.conferido_por
     WHERE f.crianca_id = $1 ORDER BY f.id DESC LIMIT 1`,
    [k.id]
  );
  const atual = rows[0] ? { ...rows[0], estado: estado(rows[0]) } : null;
  let aprovada = null;
  if (k.ficha_id) {
    aprovada = (await pool.query(
      `SELECT f.id, f.dados, f.foto_id, f.assinatura_id, f.enviado_em, f.conferido_em, u.nome AS conferido_por
       FROM fichas f LEFT JOIN usuarios u ON u.id = f.conferido_por WHERE f.id = $1`, [k.ficha_id]
    )).rows[0] || null;
  }
  res.json({ atual, aprovada });
});

// Gera o link (ou devolve o que ainda está aberto)
r.post('/criancas/:id/ficha/link', SEC, async (req, res) => {
  const k = (await pool.query(`SELECT id, tipo, ativo FROM criancas WHERE id=$1`, [req.params.id])).rows[0];
  if (!k) return res.status(404).json({ erro: 'Cadastro não encontrado.' });
  const ult = (await pool.query('SELECT * FROM fichas WHERE crianca_id=$1 ORDER BY id DESC LIMIT 1', [k.id])).rows[0];
  if (ult && estado(ult) === 'ABERTO') return res.json({ ...ult, estado: 'ABERTO' });
  if (ult && ult.status === 'ENVIADO') return res.status(409).json({ erro: 'Há uma ficha enviada esperando conferência.' });
  if (ult && estado(ult) === 'VENCIDO') {
    // Vencido sem resposta: renova o mesmo link
    const { rows } = await pool.query(
      `UPDATE fichas SET expira_em = now() + make_interval(days => $2) WHERE id=$1 RETURNING *`, [ult.id, DIAS_PADRAO]
    );
    return res.json({ ...rows[0], estado: 'ABERTO' });
  }
  const { rows } = await pool.query(
    `INSERT INTO fichas (crianca_id, token, status, expira_em, criado_por)
     VALUES ($1, $2, 'ABERTO', now() + make_interval(days => $3), $4) RETURNING *`,
    [k.id, crypto.randomBytes(18).toString('base64url'), DIAS_PADRAO, req.usuario.id]
  );
  res.status(201).json({ ...rows[0], estado: 'ABERTO' });
});

async function fichaEnviada(id) {
  const f = (await pool.query('SELECT * FROM fichas WHERE id=$1', [id])).rows[0];
  if (!f) throw Object.assign(new Error('Ficha não encontrada.'), { status: 404 });
  if (f.status !== 'ENVIADO') throw Object.assign(new Error('Esta ficha não está esperando conferência.'), { status: 409 });
  return f;
}

// Aprovar: os dados viram o cadastro da criança (e da família)
r.post('/fichas/:id/aprovar', SEC, async (req, res) => {
  const f = await fichaEnviada(req.params.id);
  const d = f.dados;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const nasc = /^\d{4}-\d{2}-\d{2}$/.test(d.nascimento || '') ? d.nascimento : null;
    const { rows } = await client.query(
      `UPDATE criancas SET nome=$2, nascimento=COALESCE($3, nascimento), ficha=$4, ficha_id=$5,
              telefone = CASE WHEN tipo = 'DIRECAO' THEN COALESCE(NULLIF($6,''), telefone) ELSE telefone END
       WHERE id=$1 RETURNING responsavel_id`,
      [f.crianca_id, texto(d.nome), nasc, d, f.id, texto(d.celular)]
    );
    const rid = rows[0]?.responsavel_id;
    if (rid) {
      const n1 = texto(d.pai_nome), t1 = texto(d.pai_celular || d.pai_telefone);
      const n2 = texto(d.mae_nome), t2 = texto(d.mae_celular || d.mae_telefone);
      await client.query(
        `UPDATE responsaveis SET
           nome = COALESCE(NULLIF($2,''), nome), telefone = COALESCE(NULLIF($3,''), telefone),
           nome2 = COALESCE(NULLIF($4,''), nome2), telefone2 = COALESCE(NULLIF($5,''), telefone2)
         WHERE id=$1`,
        [rid, n1, t1, n2, t2]
      );
    }
    await client.query(
      `UPDATE fichas SET status='APROVADO', conferido_por=$2, conferido_em=now(), obs=$3 WHERE id=$1`,
      [f.id, req.usuario.id, texto(req.body?.obs) || null]
    );
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
  res.json({ ok: true });
});

// Devolver: reabre o mesmo link por mais N dias com um recado para o pai
r.post('/fichas/:id/devolver', SEC, async (req, res) => {
  const f = await fichaEnviada(req.params.id);
  const recado = texto(req.body?.recado);
  if (!recado) return res.status(400).json({ erro: 'Escreva o que o responsável precisa corrigir.' });
  const dias = Math.min(60, Math.max(1, Number(req.body?.dias) || DIAS_PADRAO));
  const { rows } = await pool.query(
    `UPDATE fichas SET status='ABERTO', recado=$2, expira_em = now() + make_interval(days => $3),
            conferido_por=$4, conferido_em=now() WHERE id=$1 RETURNING *`,
    [f.id, recado, dias, req.usuario.id]
  );
  res.json({ ...rows[0], estado: 'ABERTO' });
});

// Presencial: fecha o link; a direção resolve com o responsável pessoalmente
r.post('/fichas/:id/presencial', SEC, async (req, res) => {
  const f = (await pool.query('SELECT * FROM fichas WHERE id=$1', [req.params.id])).rows[0];
  if (!f) return res.status(404).json({ erro: 'Ficha não encontrada.' });
  if (!['ABERTO', 'ENVIADO'].includes(f.status)) return res.status(409).json({ erro: 'Esta ficha já foi resolvida.' });
  await pool.query(
    `UPDATE fichas SET status='PRESENCIAL', obs=$2, conferido_por=$3, conferido_em=now() WHERE id=$1`,
    [f.id, texto(req.body?.obs) || null, req.usuario.id]
  );
  res.json({ ok: true });
});

export default r;
