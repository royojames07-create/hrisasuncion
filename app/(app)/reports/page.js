'use client';
import { useEffect, useMemo, useState } from 'react';
import { useHR } from '@/lib/client';
import { PageHead, Loading, LetterheadPage, Signatures } from '@/components/ui';
import Filters, { DEFAULT_FILTERS, applyFilters, describeFilters } from '@/components/Filters';
import { LIST_COLUMNS, EMPLOYMENT_STATUSES, EMPLOYEE_FIELDS } from '@/lib/fields';
import { downloadXlsx } from '@/lib/importer';
import * as hr from '@/lib/hr';

const notEnc = '(Not encoded)';
const CATS = {
  sex: ['Sex', (e) => e.sex || notEnc, ['Male', 'Female', notEnc]],
  employmentStatus: ['Employment Status', (e) => e.employmentStatus || notEnc, [...EMPLOYMENT_STATUSES, notEnc]],
  office: ['Office', (e) => e.officeFull || notEnc],
  ageGroup: ['Age Group', (e) => hr.ageGroup(e.age), hr.AGE_GROUPS],
  yearsGroup: ['Years in the LGU', (e) => hr.yearsGroup(e.yearsLgu), hr.YEARS_GROUPS],
  yearsGovGroup: ['Years in the Government', (e) => hr.yearsGroup(e.yearsPerm), hr.YEARS_GROUPS],
  status: ['Employee Status', (e) => e.status || 'Active', ['Active', ...hr.REASONS]],
  sg: ['Salary Grade', (e) => e.sg || notEnc],
  position: ['Position Title', (e) => e.position || notEnc],
  eligibility: ['Eligibility', (e) => e.eligibility || notEnc],
  highestEduc: ['Highest Educational Attainment', (e) => e.highestEduc || notEnc],
  civilStatus: ['Civil Status', (e) => e.civilStatus || notEnc],
  csLevel: ['Level of CS Eligibility', (e) => e.csLevel || hr.estimateCsLevel(e.eligibility)],
  natureOfWork: ['Nature of Work', (e) => e.natureOfWork || notEnc],
};
const DATE_KEYS = new Set(EMPLOYEE_FIELDS.filter((f) => f[3] === 'date').map((f) => f[0]));

function categories(rows, key) {
  const [, fn, order] = CATS[key];
  return hr.countBy(rows, fn, order).map((x) => x.label);
}

export default function Reports() {
  const { employees, settings, asOf, loading, error } = useHR();
  const [f, setF] = useState(DEFAULT_FILTERS);
  const [o, setO] = useState({ type: 'Summary (number of employees)', title: '', orientation: 'Portrait', paper: 'a4', countBy: 'sex', breakBy: 'employmentStatus', sortBy: 'name', perOffice: 'Yes', cols: ['name', 'position', 'employmentStatus'] });
  const [sig, setSig] = useState(null);
  useEffect(() => {
    if (!loading && !sig) setSig({ preparedBy: settings.preparedBy, preparedByPosition: settings.preparedByPosition, certifiedBy: settings.certifiedBy, certifiedByPosition: settings.certifiedByPosition, notedBy: settings.notedBy, notedByPosition: settings.notedByPosition });
  }, [loading, settings, sig]);
  const set = (k) => (ev) => setO({ ...o, [k]: ev.target.value });

  const rows = useMemo(() => applyFilters(employees, { ...f, text: '' }), [employees, f]);
  const isSummary = o.type.startsWith('Summary');

  const summary = useMemo(() => {
    if (!isSummary) return null;
    const rowCats = categories(rows, o.countBy);
    const colCats = o.breakBy ? categories(rows, o.breakBy) : [];
    const rf = CATS[o.countBy][1], cf = o.breakBy ? CATS[o.breakBy][1] : null;
    const table = rowCats.map((rc) => {
      const inRow = rows.filter((e) => rf(e) === rc);
      return { label: rc, cells: colCats.map((cc) => inRow.filter((e) => cf(e) === cc).length), total: inRow.length };
    });
    return { rowCats, colCats, table, colTotals: colCats.map((_, i) => table.reduce((s, r) => s + r.cells[i], 0)) };
  }, [rows, o.countBy, o.breakBy, isSummary]);

  const list = useMemo(() => {
    if (isSummary) return null;
    const sorted = [...rows].sort((a, b) => {
      const x = a[o.sortBy], y = b[o.sortBy];
      if (typeof x === 'number' || typeof y === 'number') return (x ?? 9999) - (y ?? 9999) || a.name.localeCompare(b.name);
      return String(x ?? '').localeCompare(String(y ?? '')) || a.name.localeCompare(b.name);
    });
    if (o.perOffice !== 'Yes') return [{ office: '', rows: sorted }];
    const groups = new Map();
    for (const e of sorted) { const k = e.officeFull || '(No office encoded)'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e); }
    return [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([office, rows]) => ({ office, rows }));
  }, [rows, o.sortBy, o.perOffice, isSummary]);

  if (loading || error || !sig) return <Loading error={error} />;

  const colLabel = (k) => (LIST_COLUMNS.find((c) => c[0] === k) || [k, k])[1];
  const cell = (e, k) => (DATE_KEYS.has(k) ? hr.fmtDate(e[k]) : k === 'actualSalary' ? hr.money(e[k]) : e[k] ?? '');
  const autoTitle = isSummary
    ? `NUMBER OF EMPLOYEES BY ${CATS[o.countBy][0].toUpperCase()}${o.breakBy ? ` AND ${CATS[o.breakBy][0].toUpperCase()}` : ''}`
    : `LIST OF EMPLOYEES${f.office ? ` – ${(settings.offices.find((x) => x.code === f.office)?.name || f.office).toUpperCase()}` : ''}${f.employmentStatus ? ` (${f.employmentStatus})` : ''}`;
  const title = o.title || autoTitle;
  const cols = ['name', ...o.cols.filter((c) => c !== 'name')];

  function exportXlsx() {
    const head = [[title], [describeFilters(f, settings)], [`As of ${hr.longDate(asOf)}   |   Total employees covered: ${rows.length}`], []];
    let body;
    if (isSummary) {
      body = [['No.', CATS[o.countBy][0], ...summary.colCats, 'Total'], ...summary.table.map((r, i) => [i + 1, r.label, ...r.cells, r.total]), ['', 'TOTAL', ...summary.colTotals, rows.length]];
    } else {
      body = [];
      for (const g of list) {
        if (g.office) body.push([g.office]);
        body.push(['No.', ...cols.map(colLabel)]);
        g.rows.forEach((e, i) => body.push([i + 1, ...cols.map((k) => cell(e, k))]));
        body.push([]);
      }
    }
    downloadXlsx(`${title.slice(0, 80)}.xlsx`, [{ name: 'Report', rows: [...head, ...body] }]);
  }

  const sigs = [
    { label: 'Prepared by:', name: sig.preparedBy, position: sig.preparedByPosition },
    { label: 'Certified correct:', name: sig.certifiedBy, position: sig.certifiedByPosition },
    { label: 'Noted by:', name: sig.notedBy, position: sig.notedByPosition },
  ];
  const sigSet = (k) => (ev) => setSig({ ...sig, [k]: ev.target.value });

  return (
    <>
      <PageHead title="Report Builder" sub="Choose the report settings; the preview below updates by itself. Print it (or save as PDF) or download it as a spreadsheet.">
        <button onClick={exportXlsx}>Download .xlsx</button>
        <button className="primary" onClick={() => window.print()}>Print / Save as PDF</button>
      </PageHead>
      <div className="noprint">
        <div className="card">
          <h2>1. Report type</h2>
          <div className="fields">
            <label className="f"><span>Report type</span><select value={o.type} onChange={set('type')}><option>Summary (number of employees)</option><option>List of employees</option></select></label>
            <label className="f"><span>Report title (blank = automatic)</span><input value={o.title} onChange={set('title')} placeholder={autoTitle} /></label>
            <label className="f"><span>Page orientation</span><select value={o.orientation} onChange={set('orientation')}><option>Portrait</option><option>Landscape</option></select></label>
            <label className="f"><span>Paper size</span><select value={o.paper} onChange={set('paper')}><option value="a4">A4 (8.27 × 11.69 in)</option><option value="folio">8.5 × 13 in (long bond)</option></select></label>
          </div>
          <h2>2. Who to include</h2>
          <Filters value={f} onChange={setF} settings={settings} showText={false} />
          <div style={{ height: 12 }} />
          {isSummary ? (<>
            <h2>3. Summary options</h2>
            <div className="fields">
              <label className="f"><span>Count employees by (rows)</span><select value={o.countBy} onChange={set('countBy')}>{Object.entries(CATS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></label>
              <label className="f"><span>Break down by (columns)</span><select value={o.breakBy} onChange={set('breakBy')}><option value="">(no breakdown)</option>{Object.entries(CATS).filter(([k]) => k !== o.countBy).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></label>
            </div>
          </>) : (<>
            <h2>3. List options</h2>
            <div className="fields">
              <label className="f"><span>Sort by</span><select value={o.sortBy} onChange={set('sortBy')}>{LIST_COLUMNS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
              <label className="f"><span>One table per office / department</span><select value={o.perOffice} onChange={set('perOffice')}><option>Yes</option><option>No</option></select></label>
            </div>
            <p className="small muted">Columns to include:</p>
            <div className="fields">
              {LIST_COLUMNS.map(([k, l]) => (
                <label key={k} className="row small" style={{ marginBottom: 4, flexWrap: 'nowrap' }}>
                  <input type="checkbox" checked={k === 'name' || o.cols.includes(k)} disabled={k === 'name'} onChange={(ev) => setO({ ...o, cols: ev.target.checked ? [...o.cols, k] : o.cols.filter((c) => c !== k) })} />{l}
                </label>
              ))}
            </div>
          </>)}
          <h2 style={{ marginTop: 12 }}>4. Signatories <span className="small muted">(leave a name blank to leave it out)</span></h2>
          <div className="fields">
            <label className="f"><span>Prepared by (name)</span><input value={sig.preparedBy} onChange={sigSet('preparedBy')} /></label>
            <label className="f"><span>Prepared by (position)</span><input value={sig.preparedByPosition} onChange={sigSet('preparedByPosition')} /></label>
            <label className="f"><span>Certified correct by (name)</span><input value={sig.certifiedBy} onChange={sigSet('certifiedBy')} /></label>
            <label className="f"><span>Certified correct by (position)</span><input value={sig.certifiedByPosition} onChange={sigSet('certifiedByPosition')} /></label>
            <label className="f"><span>Noted by (name)</span><input value={sig.notedBy} onChange={sigSet('notedBy')} /></label>
            <label className="f"><span>Noted by (position)</span><input value={sig.notedByPosition} onChange={sigSet('notedByPosition')} /></label>
          </div>
        </div>
        <h3>Preview</h3>
      </div>

      <LetterheadPage landscape={o.orientation === 'Landscape'} paper={o.paper}>
        <div className="rep-doc">
        <div className="title" style={{ marginBottom: 6 }}>{title}</div>
        <div style={{ textAlign: 'center', marginBottom: 14 }}>
          {describeFilters(f, settings)}<br />As of {hr.longDate(asOf)}   |   Total employees covered: {rows.length}
        </div>
        {isSummary ? (
          <table>
            <thead><tr><th>No.</th><th>{CATS[o.countBy][0]}</th>{summary.colCats.map((c) => <th key={c} style={{ textAlign: 'right' }}>{c}</th>)}<th style={{ textAlign: 'right' }}>Total</th></tr></thead>
            <tbody>{summary.table.map((r, i) => <tr key={r.label}><td>{i + 1}</td><td>{r.label}</td>{r.cells.map((n, j) => <td key={j} className="num">{n}</td>)}<td className="num"><b>{r.total}</b></td></tr>)}</tbody>
            <tfoot><tr><td></td><td><b>TOTAL</b></td>{summary.colTotals.map((n, j) => <td key={j} className="num"><b>{n}</b></td>)}<td className="num"><b>{rows.length}</b></td></tr></tfoot>
          </table>
        ) : list.map((g) => (
          <div key={g.office || 'all'} style={{ marginBottom: 18, breakInside: 'avoid-page' }}>
            {g.office && <div style={{ fontWeight: 700, margin: '10px 0 4px' }}>{g.office} ({g.rows.length})</div>}
            <table>
              <thead><tr><th>No.</th>{cols.map((k) => <th key={k}>{colLabel(k)}</th>)}</tr></thead>
              <tbody>{g.rows.map((e, i) => <tr key={e.id}><td>{i + 1}</td>{cols.map((k) => <td key={k}>{cell(e, k)}</td>)}</tr>)}</tbody>
            </table>
          </div>
        ))}
        <Signatures list={sigs} />
        </div>
      </LetterheadPage>
    </>
  );
}
