// Server-side storage. Every collection lives in one Postgres table:
//   records(collection text, id text, data jsonb, updated_at timestamptz)
// When no DATABASE_URL is set (local development) a JSON file in .data/ is used instead.
import 'server-only';
import { neon } from '@neondatabase/serverless';
import fs from 'fs';
import path from 'path';

const URL = process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
let sql = null;
let ready = null;

function db() {
  if (!sql) sql = neon(URL);
  return sql;
}

async function ensure() {
  if (!ready) {
    ready = (async () => {
      const s = db();
      await s.query(`create table if not exists records (
        collection text not null,
        id text not null,
        data jsonb not null,
        updated_at timestamptz not null default now(),
        primary key (collection, id))`);
    })().catch((e) => { ready = null; throw e; });
  }
  return ready;
}

// ---------- local JSON fallback ----------
const FILE = path.join(process.cwd(), '.data', 'db.json');
function readFile() {
  try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return {}; }
}
function writeFile(obj) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(obj));
}

export const usingDatabase = !!URL;

export async function list(collection) {
  if (!URL) {
    const all = readFile()[collection] || {};
    return Object.entries(all).map(([id, data]) => ({ ...data, id }));
  }
  await ensure();
  const rows = await db().query('select id, data from records where collection = $1 order by id', [collection]);
  return rows.map((r) => ({ ...r.data, id: r.id }));
}

export async function listIds(collection) {
  if (!URL) return Object.keys(readFile()[collection] || {});
  await ensure();
  const rows = await db().query('select id from records where collection = $1', [collection]);
  return rows.map((r) => r.id);
}

export async function get(collection, id) {
  if (!URL) {
    const d = (readFile()[collection] || {})[id];
    return d ? { ...d, id } : null;
  }
  await ensure();
  const rows = await db().query('select data from records where collection = $1 and id = $2', [collection, id]);
  return rows[0] ? { ...rows[0].data, id } : null;
}

export async function put(collection, id, data) {
  const clean = { ...data };
  delete clean.id;
  if (!URL) {
    const all = readFile();
    all[collection] = all[collection] || {};
    all[collection][id] = clean;
    writeFile(all);
    return { ...clean, id };
  }
  await ensure();
  await db().query(
    `insert into records (collection, id, data, updated_at) values ($1, $2, $3::jsonb, now())
     on conflict (collection, id) do update set data = excluded.data, updated_at = now()`,
    [collection, id, JSON.stringify(clean)]
  );
  return { ...clean, id };
}

export async function remove(collection, id) {
  if (!URL) {
    const all = readFile();
    if (all[collection]) delete all[collection][id];
    writeFile(all);
    return;
  }
  await ensure();
  await db().query('delete from records where collection = $1 and id = $2', [collection, id]);
}

// Insert many records at once. If replace is true the collection is emptied first.
export async function bulk(collection, items, replace = false) {
  if (!URL) {
    const all = readFile();
    if (replace || !all[collection]) all[collection] = {};
    for (const it of items) {
      const { id, ...rest } = it;
      all[collection][id] = rest;
    }
    writeFile(all);
    return items.length;
  }
  await ensure();
  const s = db();
  if (replace) await s.query('delete from records where collection = $1', [collection]);
  const CHUNK = 300;
  for (let i = 0; i < items.length; i += CHUNK) {
    const part = items.slice(i, i + CHUNK).map(({ id, ...rest }) => ({ id: String(id), data: rest }));
    await s.query(
      `insert into records (collection, id, data, updated_at)
       select $1, x.id, x.data, now() from jsonb_to_recordset($2::jsonb) as x(id text, data jsonb)
       on conflict (collection, id) do update set data = excluded.data, updated_at = now()`,
      [collection, JSON.stringify(part)]
    );
  }
  return items.length;
}

// Delete the records whose data.<field> is one of the given values (e.g. one employee's service history)
export async function removeWhere(collection, field, values) {
  if (!values.length) return 0;
  if (!URL) {
    const all = readFile();
    const coll = all[collection] || {};
    let n = 0;
    for (const [id, d] of Object.entries(coll)) if (values.includes(d[field])) { delete coll[id]; n++; }
    writeFile(all);
    return n;
  }
  await ensure();
  const rows = await db().query(`delete from records where collection = $1 and data->>'${field.replace(/[^a-zA-Z]/g, '')}' = any($2::text[]) returning id`, [collection, values]);
  return rows.length;
}
