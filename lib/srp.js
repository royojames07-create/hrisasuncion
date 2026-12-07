// System of Ranking Positions (SRP): built live from the plantilla items, so every permanent (funded) position in the
// plantilla is listed, including items added later. The level and next-in-rank positions come from the SRP file
// (lib/srpseed.js) until changed on the SRP page; those changes are kept in the "srp" collection (doc "main").
import { SRP_SEED, SRP_SECTIONS } from './srpseed';

// ---- position titles and office codes, compared loosely ----
const ABBR = [[/gov'?t\.?/g, 'government'], [/\bdept\.?/g, 'department'], [/\bmun\.?(?=\s)/g, 'municipal'], [/\basst\.?/g, 'assistant'],
  [/\bdev'?t\.?/g, 'development'], [/\bconst\.?(?=\s)/g, 'construction'], [/\bmaint\.?(?=\s)/g, 'maintenance'], [/\badmin\.?(?=\s)/g, 'administrative'],
  [/\bsanitary\b/g, 'sanitation'], [/\bcoll\.?(?=\s)/g, 'collection'], [/\bsr\.?(?=\s)/g, 'senior'], [/\bdev\.?(?=\s)/g, 'development']];
export function normTitle(t) {
  let s = ` ${String(t || '').toLowerCase()} `;
  for (const [re, w] of ABBR) s = s.replace(re, w);
  return s.replace(/[^a-z0-9]+/g, '');
}
const OFFICE_ALIAS = { MGSO: 'GSO', 'MEO / MOTORPOOL': 'MEO' };
export function officeKey(code) {
  const c = String(code || '').trim().toUpperCase();
  return OFFICE_ALIAS[c] || c;
}
export const keyOf = (office, title) => `${officeKey(office)}|${normTitle(title)}`;

function lev(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length; if (!m || !n) return m + n;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
// closest title among candidates (same office), or null when none is close. Titles that differ only in the part
// in parentheses (e.g. "Municipal Gov't. Dept. Head I (HRMO V)" and "… (Human Resource Management Officer V)")
// match when that is the only such title among the candidates.
const baseTitle = (t) => normTitle(String(t || '').replace(/\(.*$/, ''));
function closest(title, candidates) {
  const t = normTitle(title);
  let best = null, bd = Infinity;
  for (const c of candidates) { const d = lev(t, normTitle(c)); if (d < bd) { bd = d; best = c; } }
  if (best != null && bd <= Math.max(2, Math.floor(t.length * 0.12))) return best;
  const b = baseTitle(title), same = [...new Set(candidates.filter((c) => baseTitle(c) === b))];
  return b.length > 8 && same.length === 1 ? same[0] : null;
}

// positions that are not ranked: elective officials and personal/confidential staff
const NOT_RANKED = /^(municipal (vice )?mayor|vice mayor|sb member|sangguniang bayan member|private secretary)/i;

const SEED_BY_OFFICE = (() => {
  const m = {};
  for (const [office, position, level, nir] of SRP_SEED) (m[officeKey(office)] = m[officeKey(office)] || []).push({ position, level, nir });
  return m;
})();
const SEED_LEVEL_BY_TITLE = (() => { const m = {}; for (const [, p, l] of SRP_SEED) m[normTitle(p)] = l; return m; })();

export function sgOf(item, year) {
  const yy = String(year || new Date().getFullYear()).slice(2);
  return String(item[`sg${yy}`] || item.sg27 || item.sg26 || '').trim();
}
const ONE = /\b(assistant|aide|clerk|draftsman|operator|inspector|driver|capataz|worker|attendant|caretaker|guard|server|utility|helper|mapping)\b/i;
export function guessLevel(title, sg) {
  const s = SEED_LEVEL_BY_TITLE[normTitle(title)];
  if (s) return s;
  if (/^senior /i.test(title) || /officer|head|engineer|nurse|midwife|dentist|pharmacist|technologist|agriculturist/i.test(title)) return '2nd';
  return +sg >= 11 && !ONE.test(title) ? '2nd' : '1st';
}

export function isRankedItem(it) {
  return it.type === 'Permanent' && !NOT_RANKED.test(String(it.position || '').trim());
}

// -> { sections: [{ office, title, rows }], newCount, rows }
// row: { item, key, position, office, itemNo, sg, level, nir: [{ title, sg, inPlantilla }], fromFile, isNew, excluded }
export function buildSrp(items, config, settings, year) {
  const cfg = (config && config.titles) || {};
  const offices = (settings && settings.offices) || [];
  const order = new Map(offices.map((o, i) => [officeKey(o.code), i]));
  const all = (items || []).filter((it) => it.type === 'Permanent');
  // titles in the plantilla per office (for matching next-in-rank titles and showing their SG)
  const titlesIn = {};
  for (const it of all) { const k = officeKey(it.office); (titlesIn[k] = titlesIn[k] || new Map()).set(normTitle(it.position), it); }

  const rows = [];
  for (const it of all) {
    const k = keyOf(it.office, it.position), ok = officeKey(it.office), c = cfg[k];
    const ranked = c && c.include != null ? c.include : isRankedItem(it);
    if (!ranked) continue;
    const sg = sgOf(it, year);
    let level, nirTitles, fromFile = false, isNew = false;
    if (c && c.level) { level = c.level; nirTitles = c.nir || []; }
    else {
      const seedRows = SEED_BY_OFFICE[ok] || [];
      const hit = seedRows.find((s) => normTitle(s.position) === normTitle(it.position)) || (() => { const ct = closest(it.position, seedRows.map((s) => s.position)); return ct ? seedRows.find((s) => s.position === ct) : null; })();
      if (hit) { level = hit.level; nirTitles = hit.nir; fromFile = true; }
      else { level = guessLevel(it.position, sg); nirTitles = []; isNew = true; }
    }
    const inOffice = titlesIn[ok] || new Map();
    const nir = nirTitles.map((t) => {
      const exact = inOffice.get(normTitle(t));
      const match = exact || (() => { const ct = closest(t, [...inOffice.values()].map((x) => x.position)); return ct ? inOffice.get(normTitle(ct)) : null; })();
      return match ? { title: match.position, sg: sgOf(match, year), inPlantilla: true } : { title: t, sg: '', inPlantilla: false };
    });
    rows.push({ item: it, key: k, position: it.position, office: it.office, officeKey: ok, itemNo: it.itemNew || it.itemOld || '', sg, level, nir, fromFile, isNew });
  }
  const sections = [];
  const byOffice = new Map();
  for (const r of rows) { if (!byOffice.has(r.officeKey)) byOffice.set(r.officeKey, []); byOffice.get(r.officeKey).push(r); }
  for (const [ok, list] of byOffice) {
    const o = offices.find((x) => officeKey(x.code) === ok);
    const seedTitle = Object.entries(SRP_SECTIONS).find(([code]) => officeKey(code) === ok);
    list.sort((a, b) => (+b.sg || 0) - (+a.sg || 0) || a.position.localeCompare(b.position) || String(a.itemNo).localeCompare(String(b.itemNo), undefined, { numeric: true }));
    sections.push({ office: ok, code: list[0].office, title: seedTitle ? seedTitle[1] : String((o && o.name) || ok).toUpperCase(), rows: list });
  }
  sections.sort((a, b) => (order.has(a.office) ? order.get(a.office) : 999) - (order.has(b.office) ? order.get(b.office) : 999));
  return { sections, rows, newCount: rows.filter((r) => r.isNew).length };
}

// The SRP line for one plantilla item (for the Plantilla Items tab), or null when the position is not ranked
export function srpFor(item, srp) {
  return (srp && srp.rows.find((r) => r.item.id === item.id)) || null;
}
export const nirText = (r) => (r && r.nir.length ? r.nir.map((n) => n.title).join(' / ') : 'Open');
export const nirSgText = (r) => (r && r.nir.length ? r.nir.map((n) => n.sg || '—').join('/') : '');
export const SRP_DEFAULT_SIGNATORIES = { preparedBy: 'JAMES C. ROYO, PhD, CHRA', preparedByPos: 'MHRMO', notedBy: 'ATTY. ROSARIO R. DAYADAY', notedByPos: 'Municipal Mayor' };
