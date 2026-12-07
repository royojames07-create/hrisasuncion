'use client';
// System of Ranking Positions: every permanent position in the plantilla, with its level and next-in-rank positions.
// Built from Plantilla Items each time, so items added (or funded) there appear here at once.
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useHR, useCollection, api } from '@/lib/client';
import { PageHead, Loading, Modal, LetterheadPage, attempt } from '@/components/ui';
import { downloadXlsx } from '@/lib/importer';
import { buildSrp, nirText, nirSgText, isRankedItem, keyOf, SRP_DEFAULT_SIGNATORIES } from '@/lib/srp';

export default function SrpPage() {
  const { settings, loading, error } = useHR();
  const pl = useCollection('plantilla');
  const cfgCol = useCollection('srp');
  const cfg = useMemo(() => (cfgCol.rows || []).find((r) => r.id === 'main') || {}, [cfgCol.rows]);
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const [paper, setPaper] = useState('a4');
  const [q, setQ] = useState('');
  const [onlyNew, setOnlyNew] = useState(false);
  const [edit, setEdit] = useState(null);
  const [sig, setSig] = useState(null);

  const srp = useMemo(() => buildSrp(pl.rows || [], cfg, settings, year), [pl.rows, cfg, settings, year]);
  const signs = { ...SRP_DEFAULT_SIGNATORIES, ...(cfg.signatories || {}) };
  // not ranked (elective, personal staff, or taken out of the SRP) — can be put back
  const excluded = useMemo(() => (pl.rows || []).filter((it) => it.type === 'Permanent' && !srp.rows.some((r) => r.item.id === it.id)), [pl.rows, srp]);

  // open a position from a link (?key=OFFICE|title)
  useEffect(() => {
    const k = new URLSearchParams(window.location.search).get('key');
    if (k && srp.rows.length && !edit) { const r = srp.rows.find((x) => x.key === k); if (r) openEdit(r); }
  }, [srp.rows.length]); // eslint-disable-line react-hooks/exhaustive-deps

  function openEdit(r) { setEdit({ row: r, level: r.level, nir: r.nir.map((n) => n.title), include: true }); }
  async function saveCfg(titles, signatories) {
    const { id, ...rest } = cfg;
    const data = { ...rest, titles: titles || rest.titles || {}, ...(signatories ? { signatories } : {}) };
    return attempt(() => (id ? api.update('srp', 'main', data) : api.create('srp', data, 'main')), 'System of Ranking Positions saved.');
  }
  async function saveEdit() {
    const titles = { ...(cfg.titles || {}) };
    titles[edit.row.key] = edit.include ? { level: edit.level, nir: edit.nir } : { include: false };
    if ((await saveCfg(titles)) !== undefined) setEdit(null);
  }
  async function resetEdit() {
    const titles = { ...(cfg.titles || {}) }; delete titles[edit.row.key];
    if ((await saveCfg(titles)) !== undefined) setEdit(null);
  }
  async function putBack(it) {
    const titles = { ...(cfg.titles || {}) }, k = keyOf(it.office, it.position);
    if (titles[k] && titles[k].include === false) delete titles[k]; else titles[k] = { include: true };
    await saveCfg(titles);
  }

  function exportXlsx() {
    const head = ['Positions to be Filled', 'Item No.', 'Location', 'Salary Grade', 'Level', 'Next in Rank Position', 'Location', 'Salary Grade'];
    const out = [['SYSTEM OF RANKING POSITIONS (SRP)'], ['FOR FIRST AND SECOND LEVEL'], [`AS OF CY ${year}`], [], head];
    for (const s of srp.sections) { out.push([s.title]); for (const r of s.rows) out.push([r.position, r.itemNo, r.office, r.sg, r.level, nirText(r), r.nir.length ? r.office : '', nirSgText(r)]); }
    out.push([], ['Prepared by:', '', '', '', '', 'Noted by:'], [signs.preparedBy, '', '', '', '', signs.notedBy], [signs.preparedByPos, '', '', '', '', signs.notedByPos]);
    downloadXlsx(`System of Ranking Positions CY ${year}.xlsx`, [{ name: 'SRP', rows: out }]);
  }

  if (loading || error || pl.loading || cfgCol.loading) return <Loading error={error || pl.error || cfgCol.error} />;
  const w = q.toUpperCase();
  const shown = srp.sections.map((s) => ({ ...s, rows: s.rows.filter((r) => (!onlyNew || r.isNew) && (!w || `${r.position} ${r.office} ${nirText(r)} ${r.itemNo}`.toUpperCase().includes(w))) })).filter((s) => s.rows.length);
  const officeTitles = edit ? [...new Map(srp.rows.filter((r) => r.officeKey === edit.row.officeKey && r.key !== edit.row.key).map((r) => [r.position, r])).values()] : [];

  return (
    <>
      <div className="noprint">
        <PageHead title="System of Ranking Positions" sub="First and second level positions, taken from the permanent items in Plantilla Items. Positions added or funded there appear here automatically.">
          <select value={year} onChange={(e) => setYear(+e.target.value)} style={{ width: 120 }}>{[thisYear - 1, thisYear, thisYear + 1].filter((y) => y >= 2026 && y <= 2027).map((y) => <option key={y} value={y}>CY {y}</option>)}</select>
          <select value={paper} onChange={(e) => setPaper(e.target.value)} style={{ width: 130 }}><option value="a4">A4</option><option value="folio">8.5 × 13</option></select>
          <button className="primary" onClick={() => window.print()}>Print / Save as PDF</button>
          <button onClick={exportXlsx}>Download .xlsx</button>
        </PageHead>
        <div className="grid g4" style={{ marginBottom: 16 }}>
          <div className="stat"><div className="v">{srp.rows.length}</div><div className="l">Ranked positions (plantilla items)</div></div>
          <div className="stat"><div className="v">{srp.rows.filter((r) => r.level === '1st').length} · {srp.rows.filter((r) => r.level === '2nd').length}</div><div className="l">First level · second level</div></div>
          <div className="stat"><div className="v">{srp.rows.filter((r) => !r.nir.length).length}</div><div className="l">Open (no next-in-rank)</div></div>
          <div className="stat" style={{ cursor: 'pointer' }} onClick={() => setOnlyNew(!onlyNew)}><div className="v" style={{ color: srp.newCount ? 'var(--warn)' : undefined }}>{srp.newCount}</div><div className="l">New positions to rank</div></div>
        </div>
        {srp.newCount > 0 && (
          <div className="note warn">{srp.newCount} position(s) in Plantilla Items are not in the SRP yet. They are listed as <b>Open</b> with a suggested level; click each one to set its level and next-in-rank position: {srp.rows.filter((r) => r.isNew).map((r, i) => <span key={r.item.id}>{i ? ', ' : ''}<button className="link sm" onClick={() => openEdit(r)}>{r.position} ({r.office})</button></span>)}</div>
        )}
        <div className="card row">
          <input className="grow" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search position, office, item no. or next-in-rank" />
          <label className="row small" style={{ gap: 6 }}><input type="checkbox" checked={onlyNew} onChange={(e) => setOnlyNew(e.target.checked)} style={{ width: 'auto' }} /> Only new positions</label>
          <button className="sm" onClick={() => setSig({ ...signs })}>Signatories…</button>
        </div>
        <div className="card tight">
          <table className="srp-screen">
            <thead><tr><th>Position to be filled</th><th>Item no.</th><th>Location</th><th className="r">SG</th><th>Level</th><th>Next-in-rank position</th><th className="r">SG</th></tr></thead>
            <tbody>
              {shown.map((s) => [
                <tr key={s.office} className="srp-sec"><td colSpan={7}>{s.title}</td></tr>,
                ...s.rows.map((r) => (
                  <tr key={r.item.id} className="clickable" onClick={() => openEdit(r)}>
                    <td>{r.position}{r.isNew && <span className="pill warn" style={{ marginLeft: 6 }}>new</span>}{!r.fromFile && !r.isNew && <span className="pill brand" style={{ marginLeft: 6 }} title="Changed on this page">edited</span>}</td>
                    <td className="nowrap"><Link href={`/plantilla?item=${encodeURIComponent(r.item.id)}`} onClick={(e) => e.stopPropagation()}>{r.itemNo || 'open item'}</Link></td>
                    <td>{r.office}</td><td className="r">{r.sg}</td><td>{r.level}</td>
                    <td>{r.nir.length ? r.nir.map((n, i) => <span key={i}>{i ? ' / ' : ''}{n.title}{!n.inPlantilla && <span className="pill bad" style={{ marginLeft: 4 }} title="No item with this title in this office's plantilla">not in plantilla</span>}</span>) : <span className="muted">Open</span>}</td>
                    <td className="r">{nirSgText(r)}</td>
                  </tr>
                )),
              ])}
              {!shown.length && <tr><td colSpan={7} className="muted">Nothing to show.</td></tr>}
            </tbody>
          </table>
        </div>
        {excluded.length > 0 && (
          <details className="card"><summary className="small">{excluded.length} permanent item(s) not ranked (elective officials, personal staff, or taken out of the SRP)</summary>
            <ul className="small" style={{ margin: '8px 0 0', paddingLeft: 18 }}>{excluded.map((it) => <li key={it.id}>{it.position} ({it.office}) {!isRankedItem(it) ? <span className="muted">· not ranked by default</span> : null} <button className="link sm" onClick={() => putBack(it)}>{isRankedItem(it) ? 'Put back in the SRP' : 'Include in the SRP'}</button></li>)}</ul>
          </details>
        )}
        <h3 className="noprint" style={{ margin: '20px 0 8px' }}>Print preview</h3>
      </div>

      <LetterheadPage paper={paper}>
        <div className="srp-doc">
          <div className="srp-title">SYSTEM OF RANKING POSITIONS (SRP)<br />FOR FIRST AND SECOND LEVEL<br /><span>AS OF CY {year}</span></div>
          <table className="srp-table">
            <colgroup><col style={{ width: '30%' }} /><col style={{ width: '9%' }} /><col style={{ width: '6%' }} /><col style={{ width: '6%' }} /><col style={{ width: '31%' }} /><col style={{ width: '9%' }} /><col style={{ width: '9%' }} /></colgroup>
            <thead><tr><th>POSITIONS TO BE FILLED</th><th>LOCATION</th><th>SALARY GRADE</th><th>LEVEL</th><th>NEXT IN RANK POSITION</th><th>LOCATION</th><th>SALARY GRADE</th></tr></thead>
            <tbody>
              {srp.sections.map((s) => [
                <tr key={s.office} className="sec"><td colSpan={7}>{s.title}</td></tr>,
                ...s.rows.map((r) => (
                  <tr key={r.item.id}><td>{r.position}</td><td className="c">{r.office}</td><td className="c">{r.sg}</td><td className="c">{r.level}</td><td>{nirText(r)}</td><td className="c">{r.nir.length ? r.office : ''}</td><td className="c">{nirSgText(r)}</td></tr>
                )),
              ])}
            </tbody>
          </table>
          <div className="srp-sign">
            <div><span>Prepared by:</span><b>{signs.preparedBy}</b>{signs.preparedByPos}<div>Date: ____________</div></div>
            <div><span>Noted by:</span><b>{signs.notedBy}</b>{signs.notedByPos}<div>Date: ____________</div></div>
          </div>
        </div>
      </LetterheadPage>

      {edit && (
        <Modal title={edit.row.position} onClose={() => setEdit(null)}>
          <p className="small muted" style={{ marginTop: 0 }}>{edit.row.office} · SG {edit.row.sg || '—'} · Item {edit.row.itemNo || '—'} · <Link href={`/plantilla?item=${encodeURIComponent(edit.row.item.id)}`}>open the plantilla item</Link>. Changes apply to every item with this title in {edit.row.office}.</p>
          {edit.row.isNew && <div className="note warn">This position was added to the plantilla after the SRP. The level below is a suggestion; set the next-in-rank position(s) and click Save.</div>}
          <label className="row small" style={{ gap: 6, marginBottom: 10 }}><input type="checkbox" checked={edit.include} onChange={(e) => setEdit({ ...edit, include: e.target.checked })} style={{ width: 'auto' }} /> Include in the System of Ranking Positions</label>
          {edit.include && <>
            <div className="fields">
              <label className="f"><span>Level</span><select value={edit.level} onChange={(e) => setEdit({ ...edit, level: e.target.value })}><option value="1st">1st</option><option value="2nd">2nd</option></select></label>
            </div>
            <div className="f" style={{ marginTop: 8 }}><span className="small"><b>Next-in-rank position(s)</b> in {edit.row.office} — none ticked means <b>Open</b></span>
              <div style={{ maxHeight: 260, overflow: 'auto', border: '1px solid var(--line)', borderRadius: 8, padding: 8, marginTop: 4 }}>
                {officeTitles.length === 0 && <div className="small muted">No other position in this office.</div>}
                {officeTitles.map((r) => (
                  <label key={r.position} className="row small" style={{ gap: 6, flexWrap: 'nowrap' }}>
                    <input type="checkbox" style={{ width: 'auto' }} checked={edit.nir.includes(r.position)} onChange={(e) => setEdit({ ...edit, nir: e.target.checked ? [...edit.nir, r.position] : edit.nir.filter((x) => x !== r.position) })} />
                    {r.position} <span className="muted">· SG {r.sg || '—'}</span>
                  </label>
                ))}
                {edit.nir.filter((t) => !officeTitles.some((r) => r.position === t)).map((t) => (
                  <label key={t} className="row small" style={{ gap: 6 }}><input type="checkbox" style={{ width: 'auto' }} checked onChange={() => setEdit({ ...edit, nir: edit.nir.filter((x) => x !== t) })} /> {t} <span className="pill bad">not in plantilla</span></label>
                ))}
              </div>
            </div>
          </>}
          <div className="row" style={{ marginTop: 12 }}>
            <button className="primary" onClick={saveEdit}>Save</button>
            {cfg.titles && cfg.titles[edit.row.key] && <button onClick={resetEdit}>Go back to the SRP file</button>}
            <button onClick={() => setEdit(null)}>Cancel</button>
          </div>
        </Modal>
      )}
      {sig && (
        <Modal title="Signatories" onClose={() => setSig(null)}>
          <div className="fields">
            <label className="f"><span>Prepared by</span><input value={sig.preparedBy} onChange={(e) => setSig({ ...sig, preparedBy: e.target.value })} /></label>
            <label className="f"><span>Position</span><input value={sig.preparedByPos} onChange={(e) => setSig({ ...sig, preparedByPos: e.target.value })} /></label>
            <label className="f"><span>Noted by</span><input value={sig.notedBy} onChange={(e) => setSig({ ...sig, notedBy: e.target.value })} /></label>
            <label className="f"><span>Position</span><input value={sig.notedByPos} onChange={(e) => setSig({ ...sig, notedByPos: e.target.value })} /></label>
          </div>
          <div className="row"><button className="primary" onClick={async () => { if ((await saveCfg(null, sig)) !== undefined) setSig(null); }}>Save</button><button onClick={() => setSig(null)}>Cancel</button></div>
        </Modal>
      )}
    </>
  );
}
