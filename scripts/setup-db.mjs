import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const { Client } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

function sanitizePostgresUrl(rawUrl) {
  const parsed = new URL(rawUrl);
  parsed.searchParams.delete('sslmode');
  parsed.searchParams.delete('supa');
  return parsed.toString();
}

async function main() {
  loadEnvFile(path.join(ROOT_DIR, '.env.local'));
  loadEnvFile(path.join(ROOT_DIR, '.env'));

  const rawConnectionUrl =
    process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL;

  if (!rawConnectionUrl) {
    console.error(
      'Missing POSTGRES_URL_NON_POOLING or POSTGRES_URL in environment or .env.local.'
    );
    process.exit(1);
  }

  const schemaPath = path.join(ROOT_DIR, 'supabase', 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');

  const connectionString = sanitizePostgresUrl(rawConnectionUrl);
  const parsedHost = new URL(connectionString).hostname;
  const isLocal =
    parsedHost === 'localhost' ||
    parsedHost === '127.0.0.1' ||
    parsedHost === '::1';

  const client = new Client({
    connectionString,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });

  try {
    await client.connect();
    await client.query(schemaSql);

    const { rows } = await client.query(`
      SELECT tablename
      FROM pg_tables
      WHERE schemaname = 'public'
        AND tablename IN ('games', 'emails', 'leaderboard')
      ORDER BY tablename ASC;
    `);

    const tables = rows.map((r) => r.tablename).join(', ');
    console.log(`Supabase schema applied successfully. Tables verified: ${tables}`);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('Database setup failed:', err instanceof Error ? err.message : 'Unknown error');
  process.exit(1);
});
