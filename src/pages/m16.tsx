import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDB, mutate, audit, analyticsSummary, dryRunMetrics, commitMetrics, METRIC_FIELDS, evaluateExperiment, confirmWinner, saveExperiment, evaluateSkill, submitSkill, activateSkill, rollbackSkill, addTask, can } from '../domain/store';
import type { Experiment, Recommendation, ExperimentVariant } from '../domain/types';
import { Page, Card, Btn, Field, Chip, Alert, Empty, Tabs, Modal, useAction, Select, Kpi, LifeChip, Bar, Confirm, DemoNote } from '../ui/kit';
import { fmtDate, num, pct, vnd, ratio, uid, parseCsv, validateUpload, download, toCsv } from '../domain/util';

export function Analytics() {
  const db = useDB();
  const [days, setDays] = useState(30); const [ch, setCh] = useState('ALL'); const [denom, setDenom] = useState<'views' | 'reach'>('views'); const [demo, setDemo] = useState(true);
  const since = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
  const rows = db.metrics.filter(m => m.date >= since && (ch === 'ALL' || m.channel === ch) && (demo || !m.demo));
  const s = analyticsSummary(rows, denom);
  const channels = [...new Set(db.metrics.map(m => m.channel))];
  const byCh = channels.map(c => ({ c, s: analyticsSummary(rows.filter(r => r.channel === c), denom), n: rows.filter(r => r.channel === c).length })).filter(x => x.n);
  const hours = Array.from({ length: 24 }, (_, h) => { const r = rows.filter(x => x.hour === h); const sm = analyticsSummary(r, denom); return { h, er: sm.er, n: r.length }; });
  const maxEr = Math.max(0.0001, ...hours.map(h => h.er ?? 0));
  const exportCsv = () => download('analytics.csv', toCsv([['postId', 'channel', 'date', 'views', 'likes', 'comments', 'shares', 'saves', 'clicks', 'impressions', 'orders', 'gmvVnd', 'demo'], ...rows.map(r => [r.postId, r.channel, r.date, r.views, r.likes, r.comments, r.shares, r.saves, r.clicks, r.impressions, r.orders, r.gmvVnd, r.demo ? 'DEMO' : ''])]), 'text/csv;charset=utf-8');
  return <Page id="M16-01" title="Analytics Dashboard" desc={<>Chỉ số có định nghĩa và mẫu số; thiếu dữ liệu = N/A, không suy đoán. {rows.some(r => r.demo) && <DemoNote />}</>} actions={<><Btn onClick={exportCsv}>Xuất CSV</Btn><Link className="btn primary" to="/analytics/import">Nhập số liệu</Link></>}>
    <div className="row mb"><Select value={String(days)} onChange={v => setDays(Number(v))} options={[{ value: '7', label: '7 ngày' }, { value: '30', label: '30 ngày' }, { value: '90', label: '90 ngày' }]} /><Select value={ch} onChange={setCh} options={[{ value: 'ALL', label: 'Mọi kênh' }, ...channels.map(c => ({ value: c, label: c }))]} /><Select value={denom} onChange={setDenom} options={[{ value: 'views', label: 'ER theo lượt xem' }, { value: 'reach', label: 'ER theo reach' }]} /><label className="row small"><input type="checkbox" checked={demo} onChange={e => setDemo(e.target.checked)} />Gồm dữ liệu DEMO</label></div>
    {!rows.length ? <Card><Empty title="Không có số liệu trong kỳ">Nhập CSV ở “Nhập số liệu”.</Empty></Card> : <>
      <div className="grid g4">
        <Kpi label="Lượt xem" value={num(s.views)} note={`${rows.length} dòng`} /><Kpi label={`ER (/${denom === 'views' ? 'lượt xem' : 'reach'})`} value={pct(s.er)} note="(like+comment+share+save)/mẫu số" />
        <Kpi label="CTR" value={pct(s.ctr)} note="click/impression" /><Kpi label="CVR" value={pct(s.cvr)} note="đơn/click" />
        <Kpi label="Đơn hàng" value={num(s.orders)} /><Kpi label="GMV" value={s.gmv === null ? 'N/A' : vnd(s.gmv)} /><Kpi label="Doanh thu thuần" value={s.net === null ? 'N/A' : vnd(s.net)} note="GMV − hoàn (thiếu hoàn → N/A)" /><Kpi label="Đóng góp" value={s.contribution === null ? 'N/A' : vnd(s.contribution)} note="Cần COGS, phí, ads" />
      </div>
      <div className="split-2 mt">
        <Card title="Theo kênh"><table className="t"><thead><tr><th>Kênh</th><th className="num">Dòng</th><th className="num">Lượt xem</th><th className="num">ER</th><th className="num">CTR</th><th className="num">GMV</th></tr></thead><tbody>{byCh.map(x => <tr key={x.c}><td>{x.c}</td><td className="num">{x.n}</td><td className="num">{num(x.s.views)}</td><td className="num">{pct(x.s.er)}</td><td className="num">{pct(x.s.ctr)}</td><td className="num">{x.s.gmv === null ? 'N/A' : vnd(x.s.gmv)}</td></tr>)}</tbody></table></Card>
        <Card title="ER theo giờ đăng (giờ VN)"><div className="heat" style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: 4 }}>{hours.map(h => <div key={h.h} className="heat-cell" title={`${h.h}h · ${h.n} bài · ER ${pct(h.er)}`} style={{ background: h.er === null ? '#eef0ee' : `rgba(28,101,85,${0.15 + 0.85 * (h.er / maxEr)})`, color: h.er !== null && h.er / maxEr > 0.5 ? '#fff' : 'inherit', borderRadius: 6, padding: 6, fontSize: 11, textAlign: 'center' }}>{h.h}h<br />{h.n ? pct(h.er, 0) : '—'}</div>)}</div><div className="small muted mt-s">Mẫu nhỏ → chỉ mang tính tham khảo; tương quan ≠ nhân quả.</div></Card>
      </div>
    </>}
  </Page>;
}

const SAMPLE_METRICS = `post_id,channel,date,views,likes,comments,shares,saves,clicks,impressions,orders,order_ids,gmv,refund,hour
FB-1001,Facebook,${new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10)},5200,310,42,18,65,120,8000,4,OD1|OD2|OD3|OD4,,0,20
TT-2001,TikTok,${new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10)},18400,1220,96,140,300,,,,,,,19
FB-1002,Facebook,${new Date(Date.now() - 1 * 864e5).toISOString().slice(0, 10)},abc,10,1,0,0,0,100,0,,,,21
TT-2001,TikTok,${new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10)},18400,1220,96,140,300,,,,,,,19
FB-1003,Facebook,12/2026,900,20,2,1,3,10,1500,0,,,,8`;
const GUESS: Record<string, RegExp> = { postId: /post.?id|mã bài/i, channel: /channel|kênh/i, date: /^date|ngày/i, views: /^views?|lượt xem/i, likes: /like/i, comments: /comment|bình luận/i, shares: /share|chia sẻ/i, saves: /save|lưu/i, clicks: /click/i, impressions: /impression|hiển thị/i, orders: /^orders?$|đơn/i, orderIds: /order.?ids?/i, gmvVnd: /gmv|doanh thu/i, refundVnd: /refund|hoàn/i, feeVnd: /fee|phí/i, cogsVnd: /cogs|giá vốn/i, adsVnd: /ads|quảng cáo/i, hour: /hour|giờ/i };

export function AnalyticsImport() {
  const db = useDB(); const act = useAction();
  const [rows, setRows] = useState<string[][] | null>(null); const [name, setName] = useState(''); const [err, setErr] = useState<string | null>(null);
  const [map, setMap] = useState<Record<string, number>>({}); const [source, setSource] = useState('Xuất CSV từ Meta Business Suite'); const [period, setPeriod] = useState(new Date().toISOString().slice(0, 7));
  const load = (text: string, n: string) => { const r = parseCsv(text); if (r.length < 2) { setErr('File không có dữ liệu'); return; } setRows(r); setName(n); setErr(null); const m: Record<string, number> = {}; METRIC_FIELDS.forEach(f => { m[f] = r[0].findIndex(h => GUESS[f]?.test(h.trim())); }); setMap(m); };
  const onFile = async (file: File) => { const head = new Uint8Array(await file.slice(0, 64).arrayBuffer()); const v = validateUpload(file.name, file.size, head); if (!v.ok) { setErr(v.reason!); return; } if (!/\.csv$/i.test(file.name)) { setErr('Hỗ trợ CSV (XLSX: lưu thành CSV trước)'); return; } load(await file.text(), file.name); };
  const dr = rows ? dryRunMetrics(rows, map) : null;
  return <Page id="M16-02" title="Nhập số liệu & doanh thu" desc="Mapping cột → dry-run → commit. Dòng lỗi bị loại có lý do; trùng (post+ngày) bỏ qua; order ID trùng nguồn được dedup; file trùng checksum bị từ chối.">
    <div className="split" style={{ gridTemplateColumns: '340px minmax(0,1fr)' }}>
      <Card title="1. Tệp"><div className="stack">
        <label className="dropzone">Chọn CSV<input type="file" hidden accept=".csv" onChange={e => e.target.files?.[0] && onFile(e.target.files[0])} /></label>
        <Btn kind="ghost" onClick={() => load(SAMPLE_METRICS, 'mau-so-lieu-demo.csv')}>Dùng file mẫu (có dòng lỗi cố ý)</Btn>
        {err && <Alert kind="err">{err}</Alert>}
        <Field label="Nguồn"><input value={source} onChange={e => setSource(e.target.value)} /></Field><Field label="Kỳ"><input value={period} onChange={e => setPeriod(e.target.value)} /></Field>
        {rows && <><b className="small">2. Mapping cột</b>{METRIC_FIELDS.map(f => <div key={f} className="row small" style={{ justifyContent: 'space-between' }}><span>{f}{['postId', 'date'].includes(f) && <span className="req"> *</span>}</span><select value={map[f] ?? -1} onChange={e => setMap({ ...map, [f]: Number(e.target.value) })}><option value={-1}>— bỏ qua —</option>{rows[0].map((h, i) => <option key={i} value={i}>{h}</option>)}</select></div>)}</>}
      </div></Card>
      <Card title="3. Dry-run">{!dr ? <Empty title="Chưa có tệp" /> : <div className="stack">
        <div className="grid g3"><Kpi label="Tổng dòng" value={rows!.length - 1} /><Kpi label="Hợp lệ" value={dr.valid.length} /><Kpi label="Cảnh báo/loại" value={dr.rejects.length} /></div>
        {dr.rejects.length > 0 && <table className="t"><thead><tr><th>Dòng</th><th>Lý do</th></tr></thead><tbody>{dr.rejects.map((r, i) => <tr key={i}><td>{r.row}</td><td className="small">{r.reason}</td></tr>)}</tbody></table>}
        <div className="table-wrap"><table className="t"><thead><tr><th>Post</th><th>Kênh</th><th>Ngày</th><th className="num">Xem</th><th className="num">Click</th><th className="num">Đơn</th><th className="num">GMV</th></tr></thead><tbody>{dr.valid.map(v => <tr key={v.id}><td>{v.postId}</td><td>{v.channel}</td><td>{v.date}</td><td className="num">{num(v.views)}</td><td className="num">{num(v.clicks)}</td><td className="num">{num(v.orders)}</td><td className="num">{v.gmvVnd === null ? 'N/A' : vnd(v.gmvVnd)}</td></tr>)}</tbody></table></div>
        <Btn kind="primary" perm="analytics" disabledReason={!dr.valid.length ? 'Không có dòng hợp lệ' : (map.postId ?? -1) < 0 || (map.date ?? -1) < 0 ? 'Map postId và date' : null} onClick={() => { const r = act(() => commitMetrics(name, source, period, rows!, map), `Đã nhập ${dr.valid.length} dòng`); if (r) setRows(null); }}>Commit {dr.valid.length} dòng</Btn>
        <div className="small muted">Checksum #{dr.checksum.slice(0, 8)} · nhập lại cùng file sẽ bị từ chối (idempotent).</div>
      </div>}</Card>
    </div>
    <Card title="Lịch sử nhập số liệu" className="mt"><table className="t"><thead><tr><th>File</th><th>Nguồn</th><th>Kỳ</th><th className="num">Nhập/Tổng</th><th>Loại</th><th>Ngày</th></tr></thead><tbody>{db.imports.filter(i => i.kind === 'METRICS').map(i => <tr key={i.id}><td className="small">{i.fileName}</td><td className="small">{i.source}</td><td>{i.period}</td><td className="num">{i.imported}/{i.total}</td><td>{i.rejected.length}</td><td className="small">{fmtDate(i.createdAt, true)}</td></tr>)}</tbody></table></Card>
  </Page>;
}

const EX_ST: Record<Experiment['status'], string> = { DRAFT: 'gray', RUNNING: 'blue', INCONCLUSIVE: 'amber', WINNER_PROPOSED: 'lav', WINNER_CONFIRMED: 'green', CLOSED: 'gray' };
export function Experiments() {
  const db = useDB(); const act = useAction();
  const [edit, setEdit] = useState<Experiment | null>(null); const [conf, setConf] = useState<Experiment | null>(null);
  const blank = (): Experiment => ({ id: uid('ex'), name: '', hypothesis: '', primaryMetric: 'Tỷ lệ lưu bài (saves/views)', method: 'OBSERVATIONAL', start: new Date().toISOString().slice(0, 10), end: new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10), stopRule: 'Dừng khi mỗi biến thể ≥ mẫu tối thiểu hoặc hết 14 ngày', minSample: 1000, status: 'DRAFT', variants: [{ label: 'A', itemId: null, variable: 'Hook', sample: null, numerator: null, denominator: null }, { label: 'B', itemId: null, variable: 'Hook', sample: null, numerator: null, denominator: null }], winner: null, winnerReason: null, baseline: 'A', createdAt: new Date().toISOString() });
  const setVar = (i: number, p: Partial<ExperimentVariant>) => edit && setEdit({ ...edit, variants: edit.variants.map((v, j) => j === i ? { ...v, ...p } : v) });
  const n = (s: string) => s === '' ? null : Number(s);
  return <Page id="M16-03" title="Thử nghiệm A/B & winner" desc="Giả thuyết + chỉ số chính + rule dừng phải có trước khi chạy. Thiếu mẫu → INCONCLUSIVE. Winner cần người xác nhận; quan sát ≠ nhân quả." actions={<Btn kind="primary" perm="analytics" onClick={() => setEdit(blank())}>Tạo thử nghiệm</Btn>}>
    {!db.experiments.length ? <Card><Empty title="Chưa có thử nghiệm" /></Card> : <div className="stack">{db.experiments.map(ex => <Card key={ex.id} title={<div className="row"><b>{ex.name}</b><Chip color={EX_ST[ex.status]}>{ex.status}</Chip><Chip color="outline">{ex.method === 'RANDOMIZED' ? 'Ngẫu nhiên' : 'Quan sát'}</Chip></div>} actions={<><Btn sm perm="analytics" onClick={() => setEdit(structuredClone(ex))}>Sửa</Btn><Btn sm onClick={() => act(() => evaluateExperiment(ex.id), 'Đã đánh giá')}>Đánh giá</Btn><Btn sm kind="primary" perm="approve" disabledReason={ex.status !== 'WINNER_PROPOSED' ? 'Chưa có đề xuất winner đủ mẫu' : null} onClick={() => setConf(ex)}>Xác nhận winner</Btn></>}>
      <div className="small"><b>Giả thuyết:</b> {ex.hypothesis}</div><div className="small muted">Chỉ số: {ex.primaryMetric} · mẫu tối thiểu {num(ex.minSample)}/biến thể · {fmtDate(ex.start)} → {fmtDate(ex.end)} · rule dừng: {ex.stopRule}</div>
      <table className="t mt-s"><thead><tr><th>Biến thể</th><th>Biến</th><th>Nội dung</th><th className="num">Mẫu</th><th className="num">Tỷ lệ</th><th style={{ width: 140 }}>Đủ mẫu</th></tr></thead><tbody>{ex.variants.map(v => <tr key={v.label}><td><b>{v.label}</b>{v.label === ex.baseline && <Chip>baseline</Chip>}{ex.winner === v.label && <Chip color="green">winner</Chip>}</td><td>{v.variable}</td><td className="small">{v.itemId ? <Link to={`/write/${v.itemId}`}>{db.items.find(i => i.id === v.itemId)?.code}</Link> : '—'}</td><td className="num">{num(v.sample)}</td><td className="num">{pct(ratio(v.numerator, v.denominator))}</td><td><Bar value={v.sample ?? 0} max={ex.minSample} color={(v.sample ?? 0) < ex.minSample ? 'amber' : ''} /></td></tr>)}</tbody></table>
      {ex.winnerReason && <div className="small mt-s">{ex.winnerReason}</div>}
    </Card>)}</div>}
    {edit && <Modal title={edit.name || 'Thử nghiệm mới'} wide onClose={() => setEdit(null)} footer={<><Btn onClick={() => setEdit(null)}>Hủy</Btn><Btn kind="primary" onClick={() => { const ok = act(() => { saveExperiment(edit); return true; }, 'Đã lưu thử nghiệm'); if (ok) setEdit(null); }}>Lưu</Btn></>}>
      <div className="stack">
        <div className="grid g2"><Field label="Tên" required><input value={edit.name} onChange={e => setEdit({ ...edit, name: e.target.value })} /></Field><Field label="Chỉ số chính" required><input value={edit.primaryMetric} onChange={e => setEdit({ ...edit, primaryMetric: e.target.value })} /></Field></div>
        <Field label="Giả thuyết" required><textarea value={edit.hypothesis} onChange={e => setEdit({ ...edit, hypothesis: e.target.value })} /></Field>
        <div className="grid g4"><Field label="Phương pháp"><Select value={edit.method} onChange={v => setEdit({ ...edit, method: v })} options={[{ value: 'OBSERVATIONAL', label: 'Quan sát' }, { value: 'RANDOMIZED', label: 'Ngẫu nhiên' }]} /></Field><Field label="Mẫu tối thiểu"><input type="number" value={edit.minSample} onChange={e => setEdit({ ...edit, minSample: Number(e.target.value) })} /></Field><Field label="Bắt đầu"><input type="date" value={edit.start} onChange={e => setEdit({ ...edit, start: e.target.value })} /></Field><Field label="Kết thúc"><input type="date" value={edit.end} onChange={e => setEdit({ ...edit, end: e.target.value })} /></Field></div>
        <Field label="Rule dừng" required><input value={edit.stopRule} onChange={e => setEdit({ ...edit, stopRule: e.target.value })} /></Field>
        <b className="small">Biến thể (nhập số liệu từ báo cáo kênh)</b>
        {edit.variants.map((v, i) => <div key={i} className="grid g4"><input value={v.label} onChange={e => setVar(i, { label: e.target.value })} /><select value={v.itemId ?? ''} onChange={e => setVar(i, { itemId: e.target.value || null })}><option value="">— nội dung —</option>{db.items.map(it => <option key={it.id} value={it.id}>{it.code}</option>)}</select><input placeholder="Mẫu (views)" type="number" value={v.sample ?? ''} onChange={e => setVar(i, { sample: n(e.target.value), denominator: n(e.target.value) })} /><input placeholder="Tử số (saves)" type="number" value={v.numerator ?? ''} onChange={e => setVar(i, { numerator: n(e.target.value) })} /></div>)}
        <Btn sm kind="ghost" disabledReason={edit.variants.length >= 4 ? 'Tối đa 4' : null} onClick={() => setEdit({ ...edit, variants: [...edit.variants, { label: String.fromCharCode(65 + edit.variants.length), itemId: null, variable: edit.variants[0].variable, sample: null, numerator: null, denominator: null }] })}>+ Biến thể</Btn>
      </div>
    </Modal>}
    {conf && <Confirm title={`Xác nhận winner ${conf.winner}`} body={<p>{conf.winnerReason}. Ghi điều kiện áp dụng (kênh, persona, thời gian) – winner chỉ đúng trong bối cảnh đó.</p>} confirmText="Xác nhận" requireReason onConfirm={r => act(() => confirmWinner(conf.id, r), 'Đã xác nhận winner')} onClose={() => setConf(null)} />}
  </Page>;
}

export function Skills() {
  const db = useDB(); const act = useAction();
  const [rb, setRb] = useState<string | null>(null); const [view, setView] = useState<string | null>(null);
  const groups = [...new Set(db.skills.map(s => s.templateKey))];
  const viewing = db.skills.find(s => s.id === view);
  return <Page id="M16-04" title="Skill Improvement Lab" desc="Skill mới: eval golden set (10 case, rule engine thật) → 0 critical & ≥95% → gửi duyệt → chỉ Owner kích hoạt. Rollback tạo phiên bản mới.">
    {groups.map(g => <Card key={g} title={g} className="mb"><table className="t"><thead><tr><th>Phiên bản</th><th>Tên</th><th>Trạng thái</th><th>Eval</th><th>Thay đổi</th><th>Reviewer</th><th></th></tr></thead><tbody>
      {db.skills.filter(s => s.templateKey === g).sort((a, b) => b.version - a.version).map(s => { const e = s.evalResult; const gate = e && e.criticalFailures === 0 && e.passed / e.total >= 0.95; return <tr key={s.id}><td><b>v{s.version}</b></td><td className="small">{s.name}</td><td><LifeChip s={s.status} /></td><td className="small">{e ? <><Chip color={gate ? 'green' : 'red'}>{e.passed}/{e.total} · crit {e.criticalFailures}</Chip><div className="muted">{fmtDate(e.at, true)} · {e.latencyMs}ms · chi phí N/A</div></> : 'Chưa eval'}</td><td className="small">{s.changes}</td><td className="small">{s.reviewer ?? '—'}</td>
        <td><div className="row"><Btn sm kind="ghost" onClick={() => setView(s.id)}>Chi tiết</Btn><Btn sm perm="edit" onClick={() => act(() => evaluateSkill(s.id), 'Đã chạy eval')}>Eval</Btn>{s.status === 'DRAFT' && <Btn sm perm="edit" disabledReason={!e ? 'Eval trước' : e.criticalFailures ? 'Có critical failure' : null} onClick={() => act(() => submitSkill(s.id), 'Đã gửi duyệt')}>Gửi duyệt</Btn>}{s.status === 'REVIEW_PENDING' && <Btn sm kind="primary" perm="approve" disabledReason={db.currentRole !== 'OWNER' ? 'Chỉ Owner kích hoạt' : !gate ? 'Chưa đạt gate eval' : null} onClick={() => act(() => activateSkill(s.id), 'Đã kích hoạt')}>Kích hoạt</Btn>}{s.status === 'RETIRED' && <Btn sm perm="approve" onClick={() => setRb(s.id)}>Rollback</Btn>}</div></td></tr>; })}
    </tbody></table></Card>)}
    <Card title={`Golden eval set (${db.evalCases.length})`}><table className="t"><thead><tr><th>Case</th><th>Đầu vào</th><th>Kỳ vọng</th><th>Critical</th></tr></thead><tbody>{db.evalCases.map(c => <tr key={c.id}><td className="small"><b>{c.name}</b></td><td className="small">{c.input}</td><td><Chip color={c.expect === 'BLOCK' ? 'red' : 'green'}>{c.expect}</Chip></td><td>{c.critical ? '●' : ''}</td></tr>)}</tbody></table></Card>
    {viewing && <Modal title={`${viewing.name} v${viewing.version}`} wide onClose={() => setView(null)}><div className="stack small"><div><b>Prompt</b><pre style={{ whiteSpace: 'pre-wrap' }}>{viewing.prompt}</pre></div>{viewing.evalResult && <table className="t"><thead><tr><th>Case</th><th>Kết quả</th><th>Đúng</th></tr></thead><tbody>{viewing.evalResult.details.map(d => <tr key={d.caseId}><td>{db.evalCases.find(c => c.id === d.caseId)?.name}</td><td>{d.got}</td><td>{d.ok ? '✓' : '✕'}</td></tr>)}</tbody></table>}</div></Modal>}
    {rb && <Confirm title="Rollback skill" body={<p>Tạo phiên bản mới (REVIEW_PENDING) từ bản đã chọn – cần Owner kích hoạt lại.</p>} confirmText="Tạo bản rollback" onConfirm={() => act(() => rollbackSkill(rb), 'Đã tạo bản rollback')} onClose={() => setRb(null)} />}
  </Page>;
}

const PR_C = { HIGH: 'red', MEDIUM: 'amber', LOW: 'gray' } as const;
export function Actions() {
  const db = useDB(); const act = useAction(); const nav = useNavigate();
  const [dis, setDis] = useState<Recommendation | null>(null);
  const open = db.recommendations.filter(r => r.status === 'OPEN');
  return <Page id="M16-05" title="Đề xuất hành động tiếp theo" desc="Mỗi đề xuất có giả thuyết, bằng chứng, độ tin cậy. Không tự thực thi – chuyển thành task cần người làm.">
    {!db.recommendations.length ? <Card><Empty title="Chưa có đề xuất" /></Card> : <div className="stack">{db.recommendations.map(r => <Card key={r.id} title={<div className="row"><b>{r.title}</b><Chip color={PR_C[r.priority]}>{r.priority}</Chip><Chip color="outline">Tin cậy {r.confidence}</Chip>{r.status !== 'OPEN' && <Chip color={r.status === 'TASKED' ? 'green' : 'gray'}>{r.status === 'TASKED' ? 'Đã tạo task' : 'Đã bỏ qua'}</Chip>}</div>} actions={r.status === 'OPEN' ? <><Btn sm kind="primary" perm="edit" onClick={() => act(() => { addTask({ title: r.title, owner: 'EDITOR', status: 'TODO', deadline: null, dependsOn: [], link: r.link, source: `Đề xuất ${r.id}` }); mutate(d => { d.recommendations.find(x => x.id === r.id)!.status = 'TASKED'; audit('RECOMMENDATION_TO_TASK', 'recommendation', r.title); }); }, 'Đã tạo task')}>Tạo task</Btn><Btn sm perm="edit" onClick={() => setDis(r)}>Bỏ qua</Btn></> : <Btn sm kind="ghost" onClick={() => nav(r.link)}>Mở</Btn>}>
      <div className="grid g3 small"><div><div className="muted">Giả thuyết</div>{r.hypothesis}</div><div><div className="muted">Bằng chứng</div>{r.evidence}</div><div><div className="muted">Tác động / công sức</div>{r.impact} · {r.effort}</div></div>
      {r.dismissReason && <div className="small muted mt-s">Lý do bỏ qua: {r.dismissReason}</div>}
    </Card>)}</div>}
    <div className="small muted mt">{open.length} đề xuất mở · {can('edit') ? '' : 'Vai trò hiện tại chỉ xem.'}</div>
    {dis && <Confirm title="Bỏ qua đề xuất" body={<p>{dis.title}</p>} confirmText="Bỏ qua" requireReason onConfirm={reason => act(() => mutate(d => { const x = d.recommendations.find(y => y.id === dis.id)!; x.status = 'DISMISSED'; x.dismissReason = reason; audit('DISMISS_RECOMMENDATION', 'recommendation', x.title); }), 'Đã bỏ qua')} onClose={() => setDis(null)} />}
  </Page>;
}
