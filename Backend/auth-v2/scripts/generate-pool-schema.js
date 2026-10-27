/**
 * Generates schema DDL into src/database/pool.js `tables` array from new_docs/new_cybersio_schema.sql
 * Run: node scripts/generate-pool-schema.js
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SCHEMA = 'cybersio';
const SQL_PATH = path.join(ROOT, 'new_docs/new_cybersio_schema.sql');
const POOL_PATH = path.join(ROOT, 'src/database/pool.js');

const sql = fs.readFileSync(SQL_PATH, 'utf8');

const stripped = sql
  .replace(/--[^\n]*/g, '')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  // COMMENT ON strings may contain semicolons — skip (docs only, not required at runtime)
  .split('\n')
  .filter((line) => !line.trim().toUpperCase().startsWith('COMMENT ON'))
  .join('\n');

const rawStatements = stripped
  .split(';')
  .map((s) => s.trim())
  .filter(Boolean);

const enumTypes = [];
const tableNames = new Set();

for (const stmt of rawStatements) {
  const typeMatch = stmt.match(/^CREATE TYPE "([^"]+)" AS ENUM/i);
  if (typeMatch) enumTypes.push(typeMatch[1]);
  const tableMatch = stmt.match(/^CREATE TABLE "([^"]+)"/i);
  if (tableMatch) tableNames.add(tableMatch[1]);
}

/** Qualify enum type references only outside double-quoted identifiers. */
function qualifyEnums(body) {
  const parts = body.split(/("(?:[^"\\]|\\.)*")/g);
  return parts
    .map((part, i) => {
      if (i % 2 === 1) return part;
      let out = part;
      for (const t of enumTypes) {
        out = out.replace(new RegExp(`\\b${t}\\b`, 'g'), `${SCHEMA}.${t}`);
      }
      return out;
    })
    .join('');
}

function qualifyTableName(name) {
  if (tableNames.has(name)) return `${SCHEMA}."${name}"`;
  return `"${name}"`;
}

function qualifyTables(stmt) {
  let out = stmt;

  out = out.replace(/^CREATE TABLE "([^"]+)"/i, (_, t) => `CREATE TABLE IF NOT EXISTS ${qualifyTableName(t)}`);
  out = out.replace(/^ALTER TABLE "([^"]+)"/i, (_, t) => `ALTER TABLE ${qualifyTableName(t)}`);
  out = out.replace(/\bON "([^"]+)"/g, (_, t) => `ON ${qualifyTableName(t)}`);
  out = out.replace(/\bREFERENCES "([^"]+)"/g, (_, t) => `REFERENCES ${qualifyTableName(t)}`);
  out = out.replace(
    /COMMENT ON TABLE "([^"]+)"/gi,
    (_, t) => `COMMENT ON TABLE ${qualifyTableName(t)}`
  );
  out = out.replace(
    /COMMENT ON COLUMN "([^"]+)"\."([^"]+)"/gi,
    (_, t, col) => `COMMENT ON COLUMN ${qualifyTableName(t)}."${col}"`
  );

  return out;
}

function indexName(table, cols, unique, whereClause) {
  const suffix = whereClause ? '_active' : '';
  const base = `${table}_${cols.map((c) => c.replace(/"/g, '')).join('_')}${suffix}${unique ? '_uniq' : ''}_idx`;
  return base.replace(/[^a-zA-Z0-9_]/g, '_').slice(0, 63);
}

function toIdempotent(stmt) {
  const upper = stmt.trim().toUpperCase();

  if (upper.startsWith('CREATE TYPE')) {
    const m = stmt.match(/^CREATE TYPE "([^"]+)" AS ENUM([\s\S]*)$/i);
    if (!m) throw new Error(`Unparseable CREATE TYPE: ${stmt.slice(0, 80)}`);
    const body = `CREATE TYPE ${SCHEMA}."${m[1]}" AS ENUM${m[2]}`;
    return `DO $$ BEGIN ${body}; EXCEPTION WHEN duplicate_object THEN NULL; END $$;`;
  }

  if (upper.startsWith('CREATE TABLE')) {
    return qualifyTables(qualifyEnums(stmt)).replace(
      /^CREATE TABLE IF NOT EXISTS/i,
      'CREATE TABLE IF NOT EXISTS'
    );
  }

  if (upper.startsWith('CREATE UNIQUE INDEX') || upper.startsWith('CREATE INDEX')) {
    const unique = upper.startsWith('CREATE UNIQUE INDEX');
    const namedMatch =
      stmt.match(/^CREATE UNIQUE INDEX "([^"]+)"/i) ||
      stmt.match(/^CREATE INDEX "([^"]+)"/i);
    const onMatch = stmt.match(/\sON\s+"([^"]+)"\s*\(([^)]+)\)(\s+WHERE[\s\S]*)?$/i);
    if (!onMatch) return qualifyTables(qualifyEnums(stmt));
    const [, table, cols, where = ''] = onMatch;
    const colList = cols.split(',').map((c) => c.trim());
    const idxName = namedMatch?.[1] || indexName(table, colList, unique, where.trim());
    const kind = unique ? 'CREATE UNIQUE INDEX' : 'CREATE INDEX';
    const sql = `${kind} IF NOT EXISTS "${idxName}" ON "${table}" (${cols})${where}`;
    return qualifyTables(qualifyEnums(sql));
  }

  if (upper.startsWith('ALTER TABLE')) {
    const body = qualifyTables(qualifyEnums(stmt));
    return `DO $$ BEGIN ${body}; EXCEPTION WHEN duplicate_object THEN NULL; END $$;`;
  }

  return qualifyTables(qualifyEnums(stmt));
}

const statements = [
  `CREATE SCHEMA IF NOT EXISTS ${SCHEMA};`,
  ...rawStatements.map(toIdempotent),
];

function escapeForTemplate(sqlText) {
  return sqlText.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\$/g, '\\$\\$');
}

function formatStatement(sqlText) {
  if (sqlText.includes('\n') || sqlText.length > 120) {
    return `\`${escapeForTemplate(sqlText)}\``;
  }
  return `'${sqlText.replace(/'/g, "\\'")}'`;
}

const tablesArray = statements.map(formatStatement).join(',\n  ');

const poolSrc = fs.readFileSync(POOL_PATH, 'utf8');

const schemaBlock = `const PGSCHEMA = process.env.PGSCHEMA || '${SCHEMA}';

/** Qualify cybersio.* placeholders for runtime schema (PGSCHEMA). */
function qualifySchema(sql, schema) {
  return sql.replaceAll('${SCHEMA}.', schema + '.');
}

// IAM schema DDL — created on startup (do not load .sql files at runtime)
const tables = [
  ${tablesArray}
].map((sql) => qualifySchema(sql, PGSCHEMA));

// Incremental migrations for existing databases (idempotent SQL only)
const migrations = [
  // Example:
  // \`ALTER TABLE cybersio.users ADD COLUMN IF NOT EXISTS phone varchar(20);\`,
];
`;

let newPool = poolSrc.replace(
  /const tables = \[\];\s*\n\s*\/\/ Migrations to add new columns to existing tables\s*\nconst migrations = \[\];/,
  schemaBlock
);

if (newPool === poolSrc) {
  // Regenerate: replace existing tables block
  newPool = poolSrc.replace(
    /const PGSCHEMA[\s\S]*?const migrations = \[[\s\S]*?\];/,
    schemaBlock
  );
}

newPool = newPool.replace(
  `    const { bootstrapDatabase } = await import('./bootstrap.js');
    await bootstrapDatabase();`,
  `    const { runSeeds } = await import('./bootstrap.js');
    await runSeeds();`
);

if (!newPool.includes('const tables = [')) {
  console.error('Could not patch pool.js');
  process.exit(1);
}

fs.writeFileSync(POOL_PATH, newPool);
console.log(`Updated ${POOL_PATH} with ${statements.length} schema statements`);
