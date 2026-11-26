import pg from "pg";
const { Pool } = pg;

const sslConfig =
  process.env.DB_SSL === "false"
    ? false
    : { rejectUnauthorized: false };

// Base principal: lecturas críticas y escrituras (INSERT, UPDATE, DELETE)
export const writePool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: sslConfig,
});

// Réplica de lectura: si existe READ_DATABASE_URL usa la réplica; si no, cae a la principal
export const readPool = new Pool({
  connectionString: process.env.READ_DATABASE_URL || process.env.DATABASE_URL,
  ssl: sslConfig,
});