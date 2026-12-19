import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useDB, generateBriefing, monthSpend, planRun, createRun, pauseRun, resumeRun, cancelRun, retryItem, askChat, addTask, setTaskStatus, sendToReview, runQaFor, analyticsSummary, can, DomainError } from '../domain/store';
import type { Format, FLine, PersonaCode, Role, ContentStatus, Brief } from '../domain/types';
import { Page, Card, Btn, Field, Chip, Alert, Empty, Kpi, Drawer, Modal, Confirm, useAction, useToast, RunChip, ItemChip, ContentChip, Bar, Select, DemoNote, Reason } from '../ui/kit';
import { fmtDate, vnd, num, pct, FORMAT_LABEL, WRITING_FORMATS, SCRIPT_FORMATS, RATE_CARD_DEMO, F_LABEL, PERSONA_LABEL, uid, vnDateKey } from '../domain/util';
import { exportPack } from '../domain/export';

export function Dashboard() {
  const db = useDB(); const nav = useNavigate(); const act = useAction();
  const [days, setDays] = useState(7);
  const since = Date.now() - days * 864e5;
  const cur = db.items.filter(i => !i.archived).map(i => ({ i, v: db.versions.find(x => x.id === i.currentVersionId)! }));
  const producing = cur.filter(x => ['DRAFT', 'GENERATING', 'QA_PENDING', 'QA_FAILED', 'QA_PASSED'].includes(x.v.status)).length + db.runs.flatMap(r => r.items).filter(i => ['QUEUED', 'RUNNING'].includes(i.status)).length;
  const review = cur.filter(x => x.v.status === 'REVIEW_PENDING').length;
  const published = db.publications.filter(p => ['PUBLISHED_CONFIRMED', 'MANUAL_CONFIRMED'].includes(p.status)).length;
  const spend = monthSpend(); const cap = db.workspace.budgetMonthVnd;
  const stages: [string, ContentStatus[]][] = [['Nháp', ['DRAFT', 'GENERATING']], ['QA', ['QA_PENDING', 'QA_PASSED']], ['Bị chặn', ['QA_FAILED']], ['Chờ duyệt', ['REVIEW_PENDING']], ['Đã duyệt', ['APPROVED']]];
  const byDay = useMemo(() => { const arr: { d: string; n: number }[] = []; for (let k = Math.min(days, 14) - 1; k >= 0; k--) { const d = vnDateKey(new Date(Date.now() - k * 864e5)); arr.push({ d, n: db.items.filter(i => vnDateKey(new Date(i.createdAt)) === d).length }); } return arr; }, [db, days]);
  const maxN = Math.max(1, ...byDay.map(x => x.n));
  const briefing = db.briefings.find(b => b.dateKey === vnDateKey());
  const todo = db.tasks.filter(t => t.status !== 'DONE' && (t.owner === db.currentRole || db.currentRole === 'OWNER')).slice(0, 6);
  const metrics = db.metrics.filter(m => new Date(m.date).getTime() >= since);
  const sum = analyticsSummary(metrics, 'views');
  const camp = db.campaigns[0];
  return <Page id="M01-01" title="Tổng quan Content Factory" desc={<>Trạng thái lấy từ dữ liệu, không suy từ lời AI. <DemoNote /></>}
    actions={<><Select value={String(days)} onChange={v => setDays(Number(v))} options={[{ value: '7', label: '7 ngày qua' }, { value: '30', label: '30 ngày qua' }]} aria-label="Kỳ" /><Btn kind="primary" perm="run" onClick={() => nav('/runs/new')}>✦ Tạo lệnh</Btn></>}>
    {cap !== null && spend.estimated / cap >= db.workspace.alertPct && <div className="mb"><Alert kind="warn">Cảnh báo ngân sách: đã dùng {Math.round(spend.estimated / cap * 100)}% hạn mức tháng.</Alert></div>}
    <div className="grid g4 mb">
      <Kpi label="Đang sản xuất" value={producing} delta="Nháp, QA, job đang chạy" onClick={() => nav('/runs')} />
      <Kpi label="Chờ duyệt" value={review} delta="Đã đạt QA" onClick={() => nav('/quality')} />
      <Kpi label="Đã đăng" value={published} delta="Đã xác nhận (receipt/URL)" onClick={() => nav('/publish/history')} />
      <Kpi label="Chi phí AI (tháng)" value={vnd(spend.estimated)} delta={cap !== null ? `Hạn mức ${vnd(cap)} · ước tính` : 'Chưa cấu hình hạn mức'} onClick={() => nav('/settings')} note="Rate card DEMO, chưa quyết toán" />
    </div>
    <div className="split-2">
      <div className="stack">
        <Card title="Pipeline nội dung" actions={<Link to="/runs" className="btn sm">Xem tất cả</Link>}>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(5, 1fr)' }}>{stages.map(([l, ss]) => { const n = cur.filter(x => ss.includes(x.v.status)).length; return <div key={l} className="card" style={{ padding: 12, boxShadow: 'none', cursor: 'pointer' }} onClick={() => nav(l === 'Bị chặn' || l === 'Chờ duyệt' ? '/quality' : '/library')}><div className="small muted">{l}</div><div style={{ fontSize: 22, fontWeight: 600 }}>{n}</div></div>; })}</div>
        </Card>
        <Card title={`Nội dung tạo theo ngày (${Math.min(days, 14)} ngày)`} actions={<span className="small muted">Nguồn: content_items.created_at</span>}>
          {byDay.every(x => x.n === 0) ? <Empty title="Chưa có dữ liệu trong kỳ" /> : <><div className="bar-chart" aria-label="Biểu đồ cột">{byDay.map(x => <div key={x.d} className="b" style={{ height: `${(x.n / maxN) * 100}%` }} title={`${x.d}: ${x.n}`}><span>{x.n || ''}</span></div>)}</div><div className="row between small muted mt-s"><span>{byDay[0].d.slice(5)}</span><span>{byDay[byDay.length - 1].d.slice(5)}</span></div></>}
        </Card>
        <Card title="Content KPI (FR-006)" actions={<DemoNote />}>
          {!camp ? <Empty title="Chưa có chiến dịch" /> : <div className="table-wrap"><table className="t"><thead><tr><th>Chỉ số</th><th>Mục tiêu</th><th>Thực tế</th><th>Mẫu số</th><th>Chênh lệch</th></tr></thead><tbody>
            {camp.kpis.map(k => { const actual = k.key === 'ctr' ? sum.ctr : k.key === 'saves_rate' ? (sum.saves !== null && sum.views ? sum.saves / sum.views : null) : null; return <tr key={k.key}><td>{k.definition}</td><td>{k.target}</td><td className="num">{pct(actual)}</td><td>{k.denominator}</td><td className="small muted">{actual === null ? 'N/A – thiếu dữ liệu/mẫu số' : 'Mục tiêu là đề xuất, chưa so sánh tự động'}</td></tr>; })}
          </tbody></table></div>}
          <p className="small muted mt-s">Kỳ: {days} ngày · {num(sum.views)} views (DEMO) · không cộng trùng nguồn.</p>
        </Card>
      </div>
      <div className="stack">
        <Card title="Báo cáo sáng" actions={<Btn sm onClick={() => act(() => generateBriefing(), briefing ? 'Đã làm mới bản tin hôm nay (không nhân đôi)' : 'Đã tạo bản tin hôm nay')}>{briefing ? 'Làm mới' : 'Tạo bản tin'}</Btn>}>
          {!briefing ? <Empty icon="☀" title="Chưa có bản tin hôm nay">Lịch chạy 07:00 giờ VN; bấm để tạo ngay.</Empty> : <div className="stack-sm"><div className="small muted">{fmtDate(briefing.createdAt, true)} · khóa {briefing.dateKey}</div><div className="small">{briefing.summary}</div>
            {briefing.priorities.length ? briefing.priorities.map((p, i) => <Link key={i} to={p.link} className="list-item" style={{ display: 'block' }}><b>{i + 1}. {p.title}</b><div className="small muted">{p.reason}</div></Link>) : <Alert kind="ok">Không có việc ưu tiên.</Alert>}</div>}
        </Card>
        <Card title="Việc cần xử lý" actions={<Link to="/inbox" className="btn sm">Xem tất cả</Link>}>
          {!todo.length ? <Empty title="Không có việc tồn đọng" /> : <div className="stack-sm">{todo.map(t => { const late = t.deadline && t.deadline < vnDateKey(); return <div key={t.id} className="list-item" onClick={() => nav(t.link)}><div className="row between"><b className="small">{t.title}</b>{late && <Chip color="red">Trễ hạn</Chip>}</div><div className="small muted">{t.owner} · hạn {t.deadline ? fmtDate(t.deadline) : '—'}</div></div>; })}</div>}
        </Card>
      </div>
    </div>
  </Page>;
}

type Out = { format: Format; count: number };
export function RunNew() {
  const db = useDB(); const nav = useNavigate(); const act = useAction(); const toast = useToast();
  const approved = db.briefs.filter(b => b.status === 'APPROVED');
  const [step, setStep] = useState(0);
  const [briefId, setBriefId] = useState(approved[0]?.id ?? '');
  const [outs, setOuts] = useState<Out[]>([{ format: 'FACEBOOK_POST', count: 5 }, { format: 'TIKTOK_SCRIPT', count: 3 }]);
  const [maxCost, setMaxCost] = useState(100000);
  const [idemKey] = useState(() => uid('idem'));
  const [chat, setChat] = useState(false); const [q, setQ] = useState('');
  const [confirm, setConfirm] = useState(false);
  const plan = planRun(briefId, outs, maxCost);
  const brief = plan.brief;
  const director = brief ? [
    { t: 'Chốt brief & DNA snapshot', dep: '—', role: 'OWNER' as Role },
    { t: `Sinh ${plan.total} nháp (${outs.map(o => `${o.count} ${FORMAT_LABEL[o.format]}`).join(', ')})`, dep: '1', role: 'EDITOR' as Role },
    { t: 'QA tự động từng item (hard-block trước điểm)', dep: '2', role: 'REVIEWER' as Role },
    { t: 'Duyệt đúng phiên bản/hash', dep: '3', role: 'OWNER' as Role },
    { t: 'Xuất gói READY / lên lịch thủ công', dep: '4', role: 'OWNER' as Role },
  ] : [];
  const setCount = (i: number, c: number) => setOuts(o => o.map((x, j) => j === i ? { ...x, count: c } : x));
  return <Page id="M01-02" title="Tạo lệnh và bàn điều phối AI" desc="Brief → Sản lượng/chi phí → Xác nhận. Không chạy hàng loạt khi chưa ước lượng chi phí." actions={<Btn onClick={() => setChat(true)}>💬 Trợ lý AI</Btn>}>
    <div className="wizard">{['Brief', 'Sản lượng/chi phí', 'Xác nhận'].map((s, i) => <span key={s} className={`step ${i === step ? 'on' : i < step ? 'done' : ''}`}>{i < step ? '✓' : i + 1}. {s}</span>)}</div>
    <div className="split-2">
      <Card>
        {step === 0 && <div className="stack">
          {!approved.length && <Alert kind="warn">Chưa có brief đã duyệt. <Link to="/briefs/new">Tạo brief</Link> rồi duyệt trước khi chạy.</Alert>}
          <Field label="Brief đã duyệt" required><Select value={briefId} onChange={setBriefId} options={[{ value: '', label: '— Chọn brief —' }, ...db.briefs.map(b => ({ value: b.id, label: `${b.code} · ${b.sku} · ${b.mainF} · ${PERSONA_LABEL[b.persona]}${b.status !== 'APPROVED' ? ' (chưa duyệt)' : ''}` }))]} /></Field>
          {brief && <div className="grid g3">
            <Field label="SKU"><input value={db.products.find(p => p.sku === brief.sku)?.label ?? brief.sku} disabled /></Field>
            <Field label="Tuyến F"><input value={F_LABEL[brief.mainF]} disabled /></Field>
            <Field label="Nhóm"><input value={PERSONA_LABEL[brief.persona]} disabled /></Field>
            <Field label="Mục tiêu"><input value={brief.goal} disabled /></Field>
            <Field label="Kênh"><input value={brief.channel} disabled /></Field>
            <Field label="Deadline"><input value={fmtDate(brief.deadline)} disabled /></Field>
          </div>}
          {brief && <Link to={`/briefs/${brief.id}`} className="small">Sửa brief (tạo version mới, cần duyệt lại) →</Link>}
        </div>}
        {step === 1 && <div className="stack">
          <table className="t"><thead><tr><th>Format</th><th>Số lượng</th><th>Đơn giá DEMO</th><th>Thành tiền</th><th></th></tr></thead><tbody>
            {outs.map((o, i) => <tr key={i}><td><Select value={o.format} onChange={f => setOuts(x => x.map((y, j) => j === i ? { ...y, format: f } : y))} options={[...WRITING_FORMATS, ...SCRIPT_FORMATS].map(f => ({ value: f, label: FORMAT_LABEL[f] }))} /></td>
              <td style={{ width: 110 }}><input type="number" min={0} value={o.count} onChange={e => setCount(i, Number(e.target.value))} /></td><td className="num">{vnd(RATE_CARD_DEMO[o.format])}</td><td className="num">{vnd(RATE_CARD_DEMO[o.format] * o.count)}</td><td><Btn sm kind="ghost" onClick={() => setOuts(x => x.filter((_, j) => j !== i))} aria-label="Xóa dòng">✕</Btn></td></tr>)}
          </tbody></table>
          <Btn sm onClick={() => setOuts(o => [...o, { format: 'SEO_ARTICLE', count: 1 }])}>+ Thêm format</Btn>
          <div className="grid g2"><Field label="Trần chi phí lệnh (VND)" required><input type="number" value={maxCost} onChange={e => setMaxCost(Number(e.target.value))} /></Field><Field label="Dự toán"><input value={`${vnd(plan.estimated)} · ${plan.total} item`} disabled /></Field></div>
          <div className="small muted">Hạn mức tháng còn lại: {plan.remaining === null ? 'chưa cấu hình' : vnd(plan.remaining)} · batch cap {db.workspace.batchCap} · provider: Mock (DEMO, không tốn phí thật)</div>
        </div>}
        {step === 2 && <div className="stack">
          <Alert kind="info">Plan hash <span className="mono">{plan.planHash.slice(0, 10)}</span> · Idempotency-Key <span className="mono">{idemKey.slice(-10)}</span> – gửi lại không tạo lệnh trùng.</Alert>
          <table className="t"><tbody><tr><td>Brief</td><td>{brief?.code} · {brief?.goal}</td></tr><tr><td>Sản lượng</td><td>{outs.filter(o => o.count > 0).map(o => `${o.count} ${FORMAT_LABEL[o.format]}`).join(' + ')}</td></tr><tr><td>Dự toán</td><td>{vnd(plan.estimated)} / trần {vnd(maxCost)}</td></tr><tr><td>DNA snapshot</td><td>V{db.dnaVersions.find(v => v.status === 'APPROVED_ACTIVE')?.versionNo ?? '—'}</td></tr><tr><td>Chế độ</td><td>DEMO · provider mock</td></tr></tbody></table>
        </div>}
        {plan.errors.length > 0 && step > 0 && <div className="mt"><Alert kind="err"><b>Chưa thể chạy:</b><ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>{plan.errors.map(e => <li key={e}>{e}</li>)}</ul></Alert></div>}
        <div className="row between mt">
          <Btn onClick={() => setStep(s => s - 1)} disabled={step === 0}>Quay lại</Btn>
          {step < 2 ? <Btn kind="primary" disabledReason={step === 0 && !brief ? 'Chọn brief' : step === 1 && plan.errors.length ? 'Sửa lỗi ở trên' : null} onClick={() => setStep(s => s + 1)}>Tiếp tục</Btn>
            : <div className="btn-wrap"><Btn kind="primary" perm="run" disabledReason={plan.errors.length ? plan.errors[0] : null} onClick={() => setConfirm(true)}>Chạy sản xuất</Btn></div>}
        </div>
      </Card>
      <div className="stack">
        <Card title="AI Content Director – kế hoạch (FR-002)">
          {!brief ? <Empty title="Chọn brief để lập kế hoạch">Thiếu đầu vào → chỉ đề xuất, không chạy.</Empty> : <div className="stack-sm">{director.map((d, i) => <div key={i} className="row between small"><span>{i + 1}. {d.t}</span><Chip color="outline">{d.role}</Chip></div>)}
            <div className="small muted">Phụ thuộc tuần tự (DAG không vòng). Dự toán {vnd(plan.estimated)}. Chỉ là đề xuất – không tự đăng.</div>
            <Btn sm perm="edit" onClick={() => act(() => { let prev: string[] = []; director.slice(2).forEach(d => { addTask({ title: `${brief.code}: ${d.t}`, owner: d.role, status: 'TODO', deadline: brief.deadline, dependsOn: prev, link: '/quality', source: 'Director' }); prev = [db.tasks[0].id]; }); }, 'Đã tạo 3 task có phụ thuộc')}>Tạo task từ kế hoạch</Btn></div>}
        </Card>
        <Card title="Chi phí"><div className="stack-sm"><div className="row between"><span>Dự toán lệnh</span><b>{vnd(plan.estimated)}</b></div><Bar value={plan.estimated} max={Math.max(maxCost, 1)} color={plan.estimated > maxCost ? 'red' : ''} /><div className="small muted">So với trần lệnh {vnd(maxCost)}</div></div></Card>
      </div>
    </div>
    {confirm && <Modal title="Xác nhận chạy sản xuất" onClose={() => setConfirm(false)} footer={<><Btn onClick={() => setConfirm(false)}>Quay lại</Btn><Btn kind="primary" onClick={() => { const r = act(() => createRun(briefId, outs.filter(o => o.count > 0), maxCost, idemKey, plan.planHash)); setConfirm(false); if (r) { toast('ok', `Đã xếp hàng ${r.code}`); nav(`/runs/${r.id}`); } }}>Chạy sản xuất</Btn></>}>
      <p>Tạo <b>{plan.total}</b> item, dự toán <b>{vnd(plan.estimated)}</b> (trần {vnd(maxCost)}). Mỗi item chạy độc lập; lỗi một item không hủy cả lệnh.</p>
    </Modal>}
    {chat && <Drawer title="Trợ lý AI (FR-009)" onClose={() => setChat(false)}><div className="stack">
      <Alert kind="info">Trả lời dựa trên DNA đã duyệt, có trích nguồn. Hành động ghi dữ liệu luôn cần bạn xác nhận.</Alert>
      <div className="stack-sm" style={{ maxHeight: 420, overflowY: 'auto' }}>{db.chat.length === 0 && <span className="small muted">Thử: “size L/XL có chỉnh eo không?”, “Kit gồm gì?”, “giá Kit bao nhiêu?”</span>}
        {db.chat.map(m => <div key={m.id} className="card" style={{ padding: 10, background: m.role === 'user' ? 'var(--primary-soft)' : '#fff', boxShadow: 'none' }}><div className="small muted">{m.role === 'user' ? 'Bạn' : 'Trợ lý'}</div><div style={{ whiteSpace: 'pre-wrap' }}>{m.text}</div>{m.refs.length > 0 && <div className="small muted mt-s">Nguồn: {m.refs.join(', ')}</div>}{m.actionDraft && <Link to={m.actionDraft.link} className="btn sm mt-s" onClick={() => setChat(false)}>{m.actionDraft.label}</Link>}</div>)}</div>
      <form className="row" onSubmit={e => { e.preventDefault(); if (q.trim()) { askChat(q); setQ(''); } }}><input value={q} onChange={e => setQ(e.target.value)} placeholder="Hỏi về DNA, SKU, kế hoạch…" className="grow" /><Btn kind="primary" type="submit">Gửi</Btn></form>
    </div></Drawer>}
  </Page>;
}

export function RunList() {
  const db = useDB(); const nav = useNavigate(); const toast = useToast();
  const [drag, setDrag] = useState<string | null>(null);
  const cols: { id: string; label: string; ss: ContentStatus[] }[] = [
    { id: 'draft', label: 'Nháp', ss: ['DRAFT', 'GENERATING'] }, { id: 'qa', label: 'QA', ss: ['QA_PENDING', 'QA_PASSED', 'QA_FAILED'] }, { id: 'review', label: 'Chờ duyệt', ss: ['REVIEW_PENDING'] }, { id: 'approved', label: 'Đã duyệt', ss: ['APPROVED'] }, { id: 'published', label: 'Đã đăng', ss: [] },
  ];
  const items = db.items.filter(i => !i.archived).map(i => ({ i, v: db.versions.find(x => x.id === i.currentVersionId)! }));
  const colOf = (x: typeof items[0]) => x.i.publishState === 'PUBLISHED' ? 'published' : cols.find(c => c.ss.includes(x.v.status))?.id ?? 'draft';
  const drop = (target: string) => {
    const x = items.find(y => y.i.id === drag); setDrag(null); if (!x) return;
    const from = colOf(x);
    try {
      if (from === target) return;
      if (target === 'published' || target === 'approved') throw new DomainError('INVALID_TRANSITION', target === 'published' ? 'Không kéo thẳng sang Đã đăng – cần duyệt + xác nhận đăng (AC-005)' : 'Duyệt phải qua màn hình Phê duyệt phiên bản (đúng hash)', 409);
      if (target === 'qa') { runQaFor(x.v.id); toast('ok', 'Đã chạy QA'); return; }
      if (target === 'review') { sendToReview(x.v.id); toast('ok', 'Đã gửi duyệt'); return; }
      throw new DomainError('INVALID_TRANSITION', 'Chuyển ngược trạng thái: hãy sửa nội dung để tạo phiên bản nháp mới', 409);
    } catch (e) { toast('err', (e as Error).message); }
  };
  return <Page id="M01-03" title="Tiến độ sản xuất và job" desc="Pipeline nội dung (kéo-thả chỉ cho phép chuyển trạng thái hợp lệ) và danh sách lệnh chạy nền." actions={<Btn kind="primary" perm="run" onClick={() => nav('/runs/new')}>✦ Tạo lệnh</Btn>}>
    <Card title="Production pipeline (FR-005)" className="mb">
      <div className="kanban">{cols.map(c => { const list = items.filter(x => colOf(x) === c.id); return <div key={c.id} className="kcol" onDragOver={e => e.preventDefault()} onDrop={() => drop(c.id)}><h4><span>{c.label}</span><Chip color="outline">{list.length}</Chip></h4>
        {list.slice(0, 12).map(x => <div key={x.i.id} className="kcard" draggable={can('edit')} onDragStart={() => setDrag(x.i.id)} onClick={() => nav(`/write/${x.i.id}`)}><b>{x.i.title}</b><div className="row mt-s"><Chip color="outline">{x.i.sku}</Chip><Chip color="outline">{x.i.channel}</Chip></div><div className="row between mt-s"><ContentChip s={x.v.status} /><span className="small muted">v{x.v.versionNo}</span></div></div>)}
        {list.length > 12 && <div className="small muted">+{list.length - 12} mục</div>}
      </div>; })}</div>
    </Card>
    <Card title="Lệnh sản xuất">
      {!db.runs.length ? <Empty title="Chưa có lệnh" /> : <div className="table-wrap"><table className="t"><thead><tr><th>Mã</th><th>Nội dung</th><th>Trạng thái</th><th>Tiến độ</th><th>Dự toán</th><th>Tạo lúc</th></tr></thead><tbody>
        {db.runs.map(r => { const done = r.items.filter(i => ['SUCCEEDED', 'FAILED', 'CANCELLED'].includes(i.status)).length; return <tr key={r.id} className="clickable" onClick={() => nav(`/runs/${r.id}`)}><td className="mono">{r.code}</td><td>{r.title}</td><td><RunChip s={r.status} /></td><td style={{ minWidth: 140 }}><Bar value={done} max={r.items.length} /><span className="small muted">{done}/{r.items.length}</span></td><td className="num">{vnd(r.estimatedVnd)}</td><td>{fmtDate(r.createdAt, true)}</td></tr>; })}
      </tbody></table></div>}
    </Card>
  </Page>;
}

export function RunDetail() {
  const { id } = useParams(); const db = useDB(); const act = useAction(); const nav = useNavigate();
  const run = db.runs.find(r => r.id === id);
  const [sel, setSel] = useState<string | null>(null);
  const [cancel, setCancel] = useState(false);
  if (!run) return <Page id="M01-03" title="Tiến độ sản xuất và job"><Alert kind="err">Không tìm thấy lệnh hoặc bạn không có quyền (404).</Alert></Page>;
  const cols: [string, string[]][] = [['Đợi', ['QUEUED', 'PAUSED']], ['Đang chạy', ['RUNNING']], ['Kiểm duyệt', ['QA']], ['Thành công', ['SUCCEEDED']], ['Lỗi', ['FAILED', 'CANCELLED']]];
  const used = db.costs.filter(c => c.runId === run.id).reduce((s, c) => s + c.estimatedVnd, 0);
  const failed = run.items.filter(i => i.status === 'FAILED');
  const it = run.items.find(i => i.id === sel);
  const resultIds = run.items.map(i => i.resultItemId).filter(Boolean).map(rid => db.items.find(x => x.id === rid)?.currentVersionId).filter((x): x is string => !!x);
  return <Page id="M01-03" title={`${run.code} – Tiến độ sản xuất`} desc={<>{run.title} · <RunChip s={run.status} /></>}
    actions={<>
      {run.status === 'PAUSED' ? <Btn perm="run" onClick={() => act(() => resumeRun(run.id), 'Đã tiếp tục')}>Tiếp tục</Btn> : <Btn perm="run" disabledReason={!['QUEUED', 'RUNNING'].includes(run.status) ? 'Chỉ tạm dừng lệnh đang chạy' : null} onClick={() => act(() => pauseRun(run.id), 'Đã tạm dừng các item đang đợi')}>Tạm dừng</Btn>}
      <Btn kind="danger" perm="run" disabledReason={['SUCCEEDED', 'CANCELLED', 'FAILED', 'PARTIAL'].includes(run.status) ? 'Lệnh đã kết thúc' : null} onClick={() => setCancel(true)}>Hủy</Btn>
      <Btn perm="run" disabledReason={!failed.length ? 'Không có item lỗi' : null} onClick={() => act(() => failed.forEach(f => retryItem(run.id, f.id)), `Đã xếp hàng chạy lại ${failed.length} item lỗi`)}>Chạy lại lỗi</Btn>
      <Btn disabledReason={!resultIds.length ? 'Chưa có kết quả' : null} onClick={() => exportPack(resultIds, 'DRAFT', ['MD', 'CSV', 'SRT'])}>Xuất kết quả (nháp)</Btn>
    </>}>
    <div className="grid g4 mb">
      <Kpi label="Tổng item" value={run.items.length} />
      <Kpi label="Hoàn thành" value={run.items.filter(i => i.status === 'SUCCEEDED').length} />
      <Kpi label="Lỗi" value={failed.length} />
      <Kpi label="Chi phí đã dùng" value={vnd(used)} delta={`Dự toán ${vnd(run.estimatedVnd)} · trần ${vnd(run.maxCostVnd)}`} note="Ước tính, chưa quyết toán" />
    </div>
    <div className="kanban mb">{cols.map(([l, ss]) => { const list = run.items.filter(i => ss.includes(i.status)); return <div key={l} className="kcol"><h4><span>{l}</span><Chip color="outline">{list.length}</Chip></h4>{list.slice(0, 8).map(i => <div key={i.id} className="kcard" onClick={() => setSel(i.id)}>#{i.ordinal} {FORMAT_LABEL[i.format]}<div className="row between mt-s"><ItemChip s={i.status} />{i.errorCode && <span className="small mono">{i.errorCode}</span>}</div></div>)}{list.length > 8 && <div className="small muted">+{list.length - 8}</div>}</div>; })}</div>
    <Card title="Danh sách item">
      <div className="table-wrap"><table className="t"><thead><tr><th>#</th><th>Format</th><th>Trạng thái</th><th>Lần thử</th><th>Kết quả</th><th>Lỗi</th><th></th></tr></thead><tbody>
        {run.items.map(i => { const res = i.resultItemId ? db.items.find(x => x.id === i.resultItemId) : null; return <tr key={i.id} className="clickable" onClick={() => setSel(i.id)}><td>{i.ordinal}</td><td>{FORMAT_LABEL[i.format]}</td><td><ItemChip s={i.status} /></td><td>{i.attempts.length}</td><td>{res ? <Link to={`/write/${res.id}`} onClick={e => e.stopPropagation()}>{res.code}</Link> : '—'}</td><td className="mono small">{i.errorCode ?? '—'}</td><td>{i.status === 'FAILED' && <Btn sm perm="run" onClick={e => { e.stopPropagation(); act(() => retryItem(run.id, i.id), 'Đã xếp hàng retry'); }}>Retry</Btn>}</td></tr>; })}
      </tbody></table></div>
    </Card>
    {it && <Drawer title={`Item #${it.ordinal} · ${FORMAT_LABEL[it.format]}`} onClose={() => setSel(null)}><div className="stack">
      <ItemChip s={it.status} />
      {it.errorCode === 'SCHEMA_INVALID' && <Alert kind="warn">SCHEMA_INVALID: không retry tự động cho tới khi sửa prompt/schema. Retry thủ công sẽ tạo attempt mới.</Alert>}
      <Card title="Attempts">{it.attempts.length ? it.attempts.map(a => <div key={a.no} className="small">#{a.no} · {fmtDate(a.at, true)} · {a.status} {a.errorCode ?? ''} · {a.usageTokens} tokens · {vnd(a.costVnd)}</div>) : <span className="small muted">Chưa chạy</span>}</Card>
      <Card title="Log"><pre className="code">{it.log.join('\n')}</pre></Card>
      {it.resultItemId && <Btn kind="primary" onClick={() => nav(`/write/${it.resultItemId}`)}>Mở output</Btn>}
    </div></Drawer>}
    {cancel && <Confirm title="Hủy lệnh?" body={<p>Các item đang đợi sẽ bị hủy. Item đã thành công được giữ lại, usage vẫn được đối soát.</p>} confirmText="Hủy lệnh" danger onConfirm={() => act(() => cancelRun(run.id), 'Đã hủy lệnh')} onClose={() => setCancel(false)} />}
  </Page>;
}
export type { Brief, FLine, PersonaCode };
void Reason; void setTaskStatus;
