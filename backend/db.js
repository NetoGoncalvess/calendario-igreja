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
  `);
}
