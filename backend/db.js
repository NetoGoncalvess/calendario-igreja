import pg from 'pg';
import 'dotenv/config';

// DATE (1082) volta como texto 'YYYY-MM-DD' — evita deslocamento de fuso
pg.types.setTypeParser(1082, (v) => v);

const ssl = process.env.DATABASE_SSL === 'false' ? false : { rejectUnauthorized: false };

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL?.includes('localhost') ? false : ssl,
});

export async function criarTabelas() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS eventos (
      id          SERIAL PRIMARY KEY,
      data_inicio DATE NOT NULL,
      data_fim    DATE,
      titulo      TEXT NOT NULL,
      categoria   CHAR(1) NOT NULL DEFAULT 'L' CHECK (categoria IN ('L','A','B','C')),
      local       TEXT,
      criado_em   TIMESTAMPTZ NOT NULL DEFAULT now(),
      alterado_em TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS idx_eventos_data ON eventos (data_inicio);
    CREATE TABLE IF NOT EXISTS temas (
      ano  INT NOT NULL,
      mes  INT NOT NULL CHECK (mes BETWEEN 1 AND 12),
      tema TEXT NOT NULL,
      PRIMARY KEY (ano, mes)
    );

    -- ===== Usuários por setor =====
    CREATE TABLE IF NOT EXISTS usuarios (
      id         SERIAL PRIMARY KEY,
      nome       TEXT NOT NULL,
      login      TEXT NOT NULL UNIQUE,
      senha_hash TEXT NOT NULL,
      setores    TEXT[] NOT NULL DEFAULT '{}',
      ativo      BOOLEAN NOT NULL DEFAULT true,
      criado_em  TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    -- ===== Cadastro =====
    CREATE TABLE IF NOT EXISTS responsaveis (
      id         SERIAL PRIMARY KEY,
      nome       TEXT NOT NULL,
      telefone   TEXT,
      criado_em  TIMESTAMPTZ NOT NULL DEFAULT now(),
      criado_por INT REFERENCES usuarios(id)
    );
    -- 2º responsável (ex.: mãe) — opcional, vale para todos os irmãos
    ALTER TABLE responsaveis ADD COLUMN IF NOT EXISTS nome2 TEXT;
    ALTER TABLE responsaveis ADD COLUMN IF NOT EXISTS telefone2 TEXT;
    CREATE TABLE IF NOT EXISTS criancas (
      id             SERIAL PRIMARY KEY,
      nome           TEXT NOT NULL,
      nascimento     DATE,
      responsavel_id INT NOT NULL REFERENCES responsaveis(id),
      ativo          BOOLEAN NOT NULL DEFAULT true,
      criado_em      TIMESTAMPTZ NOT NULL DEFAULT now(),
      criado_por     INT REFERENCES usuarios(id)
    );

    -- Direção também paga: cadastro com tipo, sem responsável, com telefone próprio
    ALTER TABLE criancas ADD COLUMN IF NOT EXISTS tipo TEXT NOT NULL DEFAULT 'CRIANCA';
    ALTER TABLE criancas ADD COLUMN IF NOT EXISTS telefone TEXT;
    ALTER TABLE criancas ALTER COLUMN responsavel_id DROP NOT NULL;

    -- ===== Comprovantes (fotos/PDF) =====
    CREATE TABLE IF NOT EXISTS anexos (
      id         SERIAL PRIMARY KEY,
      nome       TEXT NOT NULL,
      mime       TEXT NOT NULL,
      tamanho    INT NOT NULL,
      dados      BYTEA NOT NULL,
      criado_em  TIMESTAMPTZ NOT NULL DEFAULT now(),
      criado_por INT REFERENCES usuarios(id)
    );

    -- ===== Formulário online dos pais (ficha de inscrição + médica + termos) =====
    -- Cada link vale 15 dias. O que o pai envia fica ENVIADO até a direção conferir:
    -- APROVADO (vai para o cadastro), devolvido (volta a ABERTO com recado) ou PRESENCIAL.
    CREATE TABLE IF NOT EXISTS fichas (
      id            SERIAL PRIMARY KEY,
      crianca_id    INT NOT NULL REFERENCES criancas(id),
      token         TEXT NOT NULL UNIQUE,
      status        TEXT NOT NULL CHECK (status IN ('ABERTO','ENVIADO','APROVADO','PRESENCIAL','CANCELADO')),
      expira_em     TIMESTAMPTZ NOT NULL,
      recado        TEXT,
      dados         JSONB,
      foto_id       INT REFERENCES anexos(id),
      assinatura_id INT REFERENCES anexos(id),
      enviado_em    TIMESTAMPTZ,
      enviado_info  JSONB,
      obs           TEXT,
      conferido_por INT REFERENCES usuarios(id),
      conferido_em  TIMESTAMPTZ,
      criado_em     TIMESTAMPTZ NOT NULL DEFAULT now(),
      criado_por    INT REFERENCES usuarios(id)
    );
    CREATE INDEX IF NOT EXISTS ix_fichas_crianca ON fichas (crianca_id, id DESC);
    ALTER TABLE criancas ADD COLUMN IF NOT EXISTS ficha JSONB;
    ALTER TABLE criancas ADD COLUMN IF NOT EXISTS ficha_id INT;

    -- ===== Configuração (valores por ano) =====
    CREATE TABLE IF NOT EXISTS config (
      chave TEXT PRIMARY KEY,
      valor JSONB NOT NULL
    );

    -- ===== Cobranças: mensalidades e AVENTURI =====
    CREATE TABLE IF NOT EXISTS cobrancas (
      id            SERIAL PRIMARY KEY,
      crianca_id    INT NOT NULL REFERENCES criancas(id),
      tipo          TEXT NOT NULL CHECK (tipo IN ('MENSALIDADE','AVENTURI')),
      ano           INT NOT NULL,
      mes           INT,
      valor         INT NOT NULL,           -- centavos, já com desconto
      desconto      INT NOT NULL DEFAULT 0, -- centavos
      vencimento    DATE,
      cancelada     BOOLEAN NOT NULL DEFAULT false,
      cancel_motivo TEXT,
      criado_em     TIMESTAMPTZ NOT NULL DEFAULT now(),
      criado_por    INT REFERENCES usuarios(id)
    );
    -- Inscrição (fevereiro) é cobrança própria, com valor diferente da mensalidade
    ALTER TABLE cobrancas DROP CONSTRAINT IF EXISTS cobrancas_tipo_check;
    ALTER TABLE cobrancas ADD CONSTRAINT cobrancas_tipo_check CHECK (tipo IN ('INSCRICAO','MENSALIDADE','AVENTURI'));
    CREATE UNIQUE INDEX IF NOT EXISTS uq_cobranca
      ON cobrancas (crianca_id, tipo, ano, COALESCE(mes, 0)) WHERE NOT cancelada;

    -- Pagamento (baixa): só existe com comprovante
    CREATE TABLE IF NOT EXISTS pagamentos (
      id            SERIAL PRIMARY KEY,
      cobranca_id   INT NOT NULL REFERENCES cobrancas(id),
      valor         INT NOT NULL CHECK (valor > 0),
      data          DATE NOT NULL,
      forma         TEXT NOT NULL,
      anexo_id      INT NOT NULL REFERENCES anexos(id),
      cancelado     BOOLEAN NOT NULL DEFAULT false,
      cancel_motivo TEXT,
      criado_em     TIMESTAMPTZ NOT NULL DEFAULT now(),
      criado_por    INT REFERENCES usuarios(id)
    );

    -- ===== Caixa do clube =====
    -- ENTRADA: já nasce FINALIZADA.
    -- SAIDA: nasce ABERTA (dinheiro com a pessoa) e só fica FINALIZADA com o comprovante da compra.
    CREATE TABLE IF NOT EXISTS caixa (
      id             SERIAL PRIMARY KEY,
      tipo           TEXT NOT NULL CHECK (tipo IN ('ENTRADA','SAIDA')),
      data           DATE NOT NULL,
      descricao      TEXT NOT NULL,
      valor          INT NOT NULL CHECK (valor > 0), -- entrada: valor; saída: quanto a pessoa pegou
      pessoa         TEXT,                            -- quem pegou o dinheiro (saída)
      status         TEXT NOT NULL CHECK (status IN ('ABERTA','FINALIZADA','CANCELADA')),
      valor_gasto    INT,                             -- saída finalizada: quanto gastou de verdade
      anexo_id       INT REFERENCES anexos(id),
      finalizado_em  TIMESTAMPTZ,
      finalizado_por INT REFERENCES usuarios(id),
      cancel_motivo  TEXT,
      criado_em      TIMESTAMPTZ NOT NULL DEFAULT now(),
      criado_por     INT REFERENCES usuarios(id)
    );
  `);
}
