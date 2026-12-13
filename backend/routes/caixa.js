import { Router } from 'express';
import { pool } from '../db.js';
import { exige } from '../auth.js';

const r = Router();
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const texto = (v) => String(v ?? '').trim();
const centavos = (v) => (Number.isInteger(v) && v > 0 ? v : null);

// Extrato: lançamentos do caixa + pagamentos de mensalidade/AVENTURI (entradas automáticas)
r.get('/caixa', exige('caixa', 'tesouraria'), async (req, res) => {
  const ano = Number(req.query.ano) || 2027;
  const mes = Number(req.query.mes) || null;
  const periodo = mes
    ? [`${ano}-${String(mes).padStart(2, '0')}-01`, `(DATE '${ano}-${String(mes).padStart(2, '0')}-01' + INTERVAL '1 month')::date`]
    : [`${ano}-01-01`, `DATE '${ano + 1}-01-01'`];

  const { rows: lanc } = await pool.query(
    `SELECT x.id, x.tipo, x.data, x.descricao, x.valor, x.pessoa, x.status, x.valor_gasto, x.anexo_id,
            x.cancel_motivo, x.finalizado_em, u.nome AS por, f.nome AS finalizado_por
     FROM caixa x
     LEFT JOIN usuarios u ON u.id = x.criado_por
     LEFT JOIN usuarios f ON f.id = x.finalizado_por
     WHERE x.data >= $1::date AND x.data < ${periodo[1]}
     ORDER BY x.data DESC, x.id DESC`,
    [periodo[0]]
  );
  const { rows: pagtos } = await pool.query(
    `SELECT p.id, p.data, p.valor, p.forma, p.anexo_id, c.tipo, c.mes, k.nome AS crianca, u.nome AS por
     FROM pagamentos p
     JOIN cobrancas c ON c.id = p.cobranca_id
     JOIN criancas k ON k.id = c.crianca_id
     LEFT JOIN usuarios u ON u.id = p.criado_por
     WHERE NOT p.cancelado AND p.data >= $1::date AND p.data < ${periodo[1]}
     ORDER BY p.data DESC, p.id DESC`,
    [periodo[0]]
  );

  // Saídas sem comprovante (de qualquer data)
  const { rows: abertas } = await pool.query(
    `SELECT x.id, x.data, x.descricao, x.valor, x.pessoa, u.nome AS por
     FROM caixa x LEFT JOIN usuarios u ON u.id = x.criado_por
     WHERE x.tipo='SAIDA' AND x.status='ABERTA' ORDER BY x.data, x.id`
  );

  // Saldo geral (desde sempre): entra o que entrou, sai o que foi retirado (aberta) ou gasto (finalizada)
  const { rows: s } = await pool.query(`
    SELECT
      COALESCE((SELECT SUM(valor) FROM caixa WHERE tipo='ENTRADA' AND status='FINALIZADA'), 0)::int AS entradas,
      COALESCE((SELECT SUM(valor) FROM pagamentos WHERE NOT cancelado), 0)::int AS mensalidades,
      COALESCE((SELECT SUM(valor) FROM caixa WHERE tipo='SAIDA' AND status='ABERTA'), 0)::int AS com_pessoas,
      COALESCE((SELECT COUNT(*) FROM caixa WHERE tipo='SAIDA' AND status='ABERTA'), 0)::int AS qtd_abertas,
      COALESCE((SELECT SUM(valor_gasto) FROM caixa WHERE tipo='SAIDA' AND status='FINALIZADA'), 0)::int AS gasto
  `);
  const t = s[0];
  res.json({
    lancamentos: lanc,
    abertas,
    pagamentos: pagtos,
    resumo: { ...t, saldo: t.entradas + t.mensalidades - t.com_pessoas - t.gasto },
  });
});

r.post('/caixa/entrada', exige('caixa'), async (req, res) => {
  const b = req.body || {};
  const valor = centavos(b.valor);
  if (!valor) return res.status(400).json({ erro: 'Informe o valor.' });
  if (!texto(b.descricao)) return res.status(400).json({ erro: 'Informe de onde veio o dinheiro.' });
  if (!DATA.test(b.data || '')) return res.status(400).json({ erro: 'Informe a data.' });
  const { rows } = await pool.query(
    `INSERT INTO caixa (tipo, data, descricao, valor, status, anexo_id, criado_por)
     VALUES ('ENTRADA',$1,$2,$3,'FINALIZADA',$4,$5) RETURNING id`,
    [b.data, texto(b.descricao), valor, b.anexo_id ? Number(b.anexo_id) : null, req.usuario.id]
  );
  res.status(201).json({ id: rows[0].id });
});

// Saída: a pessoa pega o dinheiro. Fica ABERTA até trazer o comprovante.
r.post('/caixa/saida', exige('caixa'), async (req, res) => {
  const b = req.body || {};
  const valor = centavos(b.valor);
  if (!valor) return res.status(400).json({ erro: 'Informe o valor retirado.' });
  if (!texto(b.descricao)) return res.status(400).json({ erro: 'Informe para que é a compra.' });
  if (!texto(b.pessoa)) return res.status(400).json({ erro: 'Informe quem pegou o dinheiro.' });
  if (!DATA.test(b.data || '')) return res.status(400).json({ erro: 'Informe a data.' });
  const { rows } = await pool.query(
    `INSERT INTO caixa (tipo, data, descricao, valor, pessoa, status, criado_por)
     VALUES ('SAIDA',$1,$2,$3,$4,'ABERTA',$5) RETURNING id`,
    [b.data, texto(b.descricao), valor, texto(b.pessoa), req.usuario.id]
  );
  res.status(201).json({ id: rows[0].id });
});

// Prestação de contas: comprovante + quanto gastou de verdade → FINALIZADA
r.post('/caixa/:id/finalizar', exige('caixa'), async (req, res) => {
  const b = req.body || {};
  const gasto = Number.isInteger(b.valor_gasto) && b.valor_gasto >= 0 ? b.valor_gasto : null;
  if (gasto === null) return res.status(400).json({ erro: 'Informe quanto foi gasto.' });
  if (!b.anexo_id) return res.status(400).json({ erro: 'Anexe o comprovante da compra.' });
  const { rowCount } = await pool.query(
    `UPDATE caixa SET status='FINALIZADA', valor_gasto=$1, anexo_id=$2, finalizado_em=now(), finalizado_por=$3
     WHERE id=$4 AND tipo='SAIDA' AND status='ABERTA'`,
    [gasto, Number(b.anexo_id), req.usuario.id, req.params.id]
  );
  if (!rowCount) return res.status(400).json({ erro: 'Essa saída não está em aberto.' });
  res.json({ ok: true });
});

r.post('/caixa/:id/cancelar', exige('caixa'), async (req, res) => {
  const motivo = texto(req.body?.motivo);
  if (!motivo) return res.status(400).json({ erro: 'Informe o motivo.' });
  const { rowCount } = await pool.query(
    `UPDATE caixa SET status='CANCELADA', cancel_motivo=$1 WHERE id=$2 AND status <> 'CANCELADA'`,
    [motivo, req.params.id]
  );
  if (!rowCount) return res.status(404).json({ erro: 'Lançamento não encontrado.' });
  res.json({ ok: true });
});

export default r;
