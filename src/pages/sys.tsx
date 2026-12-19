import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useDB, getDB, workspaceUpdate, markRead, mutate, audit, can, ROLE_LABEL, monthSpend, versionText } from '../domain/store';
import type { Role, Integration, Notification } from '../domain/types';
import { Page, Card, Btn, Field, Chip, Alert, Empty, Tabs, Drawer, Confirm, useAction, useToast, ContentChip, Select, highlight } from '../ui/kit';
import { fmtDate, vnd, download, toCsv, FORMAT_LABEL, uid } from '../domain/util';
import { SCREENS } from '../screens';

export function Login() {
  const nav = useNavigate();
  const [email, setEmail] = useState('owner@teenie.example');
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  return <div className="auth-wrap">
    <div className="auth-left">
      <div className="brand-mark" style={{ width: 52, height: 52, fontSize: 24 }}>T</div>
      <h1 style={{ marginTop: 20, fontSize: 34 }}>Teenie Content Factory</h1>
      <p className="muted" style={{ fontSize: 16, maxWidth: 440 }}>Nhà máy nội dung nội bộ – DNA → nghiên cứu → sản xuất → kiểm duyệt → phân phối → đo lường.</p>
      <p className="small muted mt">Công ty TNHH Thịnh Vượng Nguyên · S00-01</p>
    </div>
    <div className="auth-right"><div className="auth-form stack">
      <h2>Đăng nhập</h2>
      <Alert kind="info">Ứng dụng nội bộ – chỉ tài khoản được cấp quyền. Bản <b>DEMO</b> công khai không yêu cầu đăng nhập.</Alert>
      <Field label="Email công việc" required error={!valid ? 'Email sai định dạng' : null}><input type="email" value={email} onChange={e => setEmail(e.target.value)} className={!valid ? 'invalid' : ''} /></Field>
      <Field label="Mật khẩu hoặc magic link" help="Supabase Auth chưa cấu hình trong bản demo"><input type="password" disabled placeholder="Không dùng trong DEMO" /></Field>
      <div className="row"><Btn disabledReason="Chưa cấu hình Auth provider (CONFIG_REQUIRED)">Gửi liên kết</Btn><Btn disabledReason="Chưa cấu hình Auth provider">Đăng nhập</Btn></div>
      <Btn kind="primary" onClick={() => nav('/dashboard')} disabled={!valid}>Vào bản DEMO (không cần đăng nhập) →</Btn>
      <span className="small muted">Quên mật khẩu? Liên hệ Owner workspace. Không có đăng ký công khai.</span>
    </div></div>
  </div>;
}

export function Onboarding() {
  const db = useDB(); const nav = useNavigate(); const act = useAction();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(db.workspace.name);
  const [tz, setTz] = useState(db.workspace.timezone);
  const [mode, setMode] = useState<'DEMO' | 'REAL'>('DEMO');
  const [budget, setBudget] = useState(String(db.workspace.budgetMonthVnd ?? ''));
  const steps = ['Thương hiệu', 'DNA', 'Kênh', 'Ngân sách'];
  const dnaOk = db.dnaVersions.some(v => v.status === 'APPROVED_ACTIVE');
  const budgetNum = budget.trim() === '' ? null : Number(budget);
  const budgetErr = budgetNum !== null && (!Number.isInteger(budgetNum) || budgetNum < 0) ? 'Số nguyên VND ≥ 0' : null;
  return <Page id="S00-02" title="Thiết lập ban đầu" desc="Wizard 4 bước – có thể tiếp tục sau, lưu nháp mỗi bước.">
    <div className="wizard">{steps.map((s, i) => <span key={s} className={`step ${i === step ? 'on' : i < step ? 'done' : ''}`}>{i < step ? '✓' : i + 1}. {s}</span>)}</div>
    <div className="split-2">
      <Card>
        {step === 0 && <div className="stack"><Field label="Tên workspace" required><input value={name} onChange={e => setName(e.target.value)} /></Field><Field label="Múi giờ"><Select value={tz} onChange={setTz} options={[{ value: 'Asia/Ho_Chi_Minh', label: 'Asia/Ho_Chi_Minh (GMT+7)' }]} /></Field><Field label="Chế độ"><div className="row"><label className="row"><input type="radio" checked={mode === 'DEMO'} onChange={() => setMode('DEMO')} /> Demo (provider mock)</label><label className="row" title="Cần backend Supabase + secrets server-side"><input type="radio" disabled /> Thật – chưa khả dụng (CONFIG_REQUIRED)</label></div></Field></div>}
        {step === 1 && <div className="stack">{dnaOk ? <Alert kind="ok">DNA Teenie V2 đã active (hồ sơ website 18/12/2026).</Alert> : <Alert kind="warn">Thiếu DNA – nhập tài liệu tại Bộ não DNA.</Alert>}<Link to="/dna" className="btn">Import / xem DNA</Link></div>}
        {step === 2 && <div className="stack"><Alert kind="info">Chưa có kết nối kênh. TikTok mặc định xuất gói thủ công; Meta/YouTube cần OAuth hợp lệ.</Alert><div className="row"><Link to="/settings/integrations" className="btn">Mở trung tâm tích hợp</Link><Btn onClick={() => setStep(3)}>Bỏ qua tích hợp</Btn></div></div>}
        {step === 3 && <div className="stack"><Field label="Giới hạn chi phí AI/tháng (VND)" error={budgetErr} help="Để trống = chưa cấu hình → không cho chạy batch"><input inputMode="numeric" value={budget} onChange={e => setBudget(e.target.value)} /></Field></div>}
        <div className="row between mt">
          <Btn onClick={() => setStep(s => Math.max(0, s - 1))} disabled={step === 0}>Quay lại</Btn>
          {step < 3 ? <Btn kind="primary" onClick={() => setStep(s => s + 1)} disabledReason={step === 0 && !name.trim() ? 'Nhập tên workspace' : null}>Tiếp tục</Btn>
            : <Btn kind="primary" perm="admin" disabledReason={budgetErr} onClick={() => { const r = act(() => workspaceUpdate({ name, timezone: tz, budgetMonthVnd: budgetNum, onboardingDone: true }), 'Đã hoàn tất thiết lập'); if (r !== undefined || true) nav('/dashboard'); }}>Hoàn tất</Btn>}
        </div>
      </Card>
      <Card title="Checklist">
        <div className="stack-sm">
          <div>{name.trim() ? '✅' : '⬜'} Tên workspace</div>
          <div>{dnaOk ? '✅' : '⬜'} DNA đã duyệt</div>
          <div>⬜ Kết nối kênh (tùy chọn)</div>
          <div>{budgetNum !== null && !budgetErr ? '✅' : '⬜'} Hạn mức chi phí</div>
          <div className="small muted mt">Owner xác nhận ở bước cuối. Chế độ: {mode}.</div>
        </div>
      </Card>
    </div>
  </Page>;
}

export function Search() {
  const db = useDB(); const [sp, setSp] = useSearchParams();
  const q = sp.get('q') ?? ''; const type = sp.get('type') ?? 'ALL'; const status = sp.get('status') ?? 'ALL'; const sku = sp.get('sku') ?? 'ALL';
  const [sel, setSel] = useState<string | null>(null);
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); if (v === 'ALL' || !v) n.delete(k); else n.set(k, v); setSp(n); };
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  const results = useMemo(() => {
    const out: { id: string; type: string; title: string; snippet: string; link: string; status?: string; sku?: string }[] = [];
    if (!terms.length) return out;
    const hit = (s: string) => terms.every(t => s.toLowerCase().includes(t));
    for (const it of db.items.filter(i => !i.archived)) { const v = db.versions.find(x => x.id === it.currentVersionId)!; const txt = it.title + ' ' + versionText(v); if (hit(txt)) out.push({ id: it.id, type: 'CONTENT', title: `${it.code} · ${it.title}`, snippet: versionText(v).slice(0, 220), link: `/write/${it.id}`, status: v.status, sku: it.sku }); }
    for (const d of db.dnaDocs) if (hit(d.title + ' ' + d.body)) out.push({ id: d.id, type: 'DNA', title: d.title, snippet: d.body.slice(0, 220), link: '/dna' });
    for (const c of db.dnaVersions.find(v => v.status === 'APPROVED_ACTIVE')?.chunks ?? []) if (hit(c.text)) out.push({ id: c.id, type: 'DNA_CHUNK', title: `Chunk ${c.id}`, snippet: c.text, link: '/dna/versions' });
    for (const r of db.research) if (hit(r.title + ' ' + (r.keyword ?? ''))) out.push({ id: r.id, type: 'SOURCE', title: r.title, snippet: r.provenance, link: '/research' });
    for (const i of db.insights) if (hit(i.theme + ' ' + i.hypothesis)) out.push({ id: i.id, type: 'INSIGHT', title: i.theme, snippet: i.hypothesis, link: `/insights/${i.id}` });
    for (const h of db.hooks) if (hit(h.text)) out.push({ id: h.id, type: 'HOOK', title: h.text, snippet: h.channel, link: '/ideas/hooks' });
    return out.filter(r => (type === 'ALL' || r.type === type) && (status === 'ALL' || r.status === status) && (sku === 'ALL' || r.sku === sku));
  }, [db, q, type, status, sku]);
  const restricted = db.currentRole === 'VIEWER';
  const shown = restricted ? results.filter(r => r.type !== 'DNA' && r.type !== 'DNA_CHUNK') : results;
  const cur = shown.find(r => r.id === sel);
  return <Page id="S00-03" title="Tìm kiếm toàn hệ thống" desc="Áp quyền trước khi truy xuất; fallback keyword (semantic search cần pgvector – chưa bật trong DEMO).">
    <input style={{ fontSize: 16, minHeight: 46 }} placeholder="Tìm theo từ khóa, ví dụ “băng quần”, “kit”, “size”" value={q} onChange={e => set('q', e.target.value)} aria-label="Từ khóa" autoFocus />
    <div className="split mt" style={{ gridTemplateColumns: '220px minmax(0,1fr) 320px' }}>
      <Card title="Bộ lọc"><div className="stack">
        <Field label="Loại tài sản"><Select value={type} onChange={v => set('type', v)} options={[{ value: 'ALL', label: 'Tất cả' }, { value: 'CONTENT', label: 'Nội dung' }, { value: 'DNA', label: 'Tài liệu DNA' }, { value: 'DNA_CHUNK', label: 'Chunk DNA' }, { value: 'SOURCE', label: 'Nguồn nghiên cứu' }, { value: 'INSIGHT', label: 'Insight' }, { value: 'HOOK', label: 'Hook' }]} /></Field>
        <Field label="SKU"><Select value={sku} onChange={v => set('sku', v)} options={[{ value: 'ALL', label: 'Tất cả' }, ...db.products.map(p => ({ value: p.sku, label: p.label }))]} /></Field>
        <Field label="Trạng thái duyệt"><Select value={status} onChange={v => set('status', v)} options={[{ value: 'ALL', label: 'Tất cả' }, { value: 'DRAFT', label: 'Nháp' }, { value: 'QA_FAILED', label: 'Bị chặn' }, { value: 'REVIEW_PENDING', label: 'Chờ duyệt' }, { value: 'APPROVED', label: 'Đã duyệt' }]} /></Field>
        <span className="small muted">Bộ lọc lưu trên URL – có thể chia sẻ.</span>
      </div></Card>
      <div className="stack">
        {restricted && <Alert kind="warn">Kết quả bị giới hạn theo quyền Viewer (ẩn tài liệu DNA nội bộ).</Alert>}
        {!terms.length ? <Card><Empty icon="⌕" title="Nhập từ khóa để tìm">Ví dụ: băng quần, Kit, size L/XL</Empty></Card>
          : !shown.length ? <Card><Empty title="Không có kết quả">Thử từ khóa khác hoặc bỏ bộ lọc.</Empty></Card>
            : shown.map(r => <div key={r.type + r.id} className={`list-item ${sel === r.id ? 'on' : ''}`} onClick={() => setSel(r.id)} tabIndex={0} onKeyDown={e => e.key === 'Enter' && setSel(r.id)}>
              <div className="row between"><b>{highlight(r.title, terms)}</b><Chip color="outline">{r.type}</Chip></div>
              <div className="small muted mt-s">{highlight(r.snippet, terms)}</div>
            </div>)}
        <span className="small muted">{shown.length} kết quả · index keyword cập nhật theo thời gian thực (DEMO).</span>
      </div>
      <Card title="Xem trước">{cur ? <div className="stack"><b>{cur.title}</b>{cur.status && <ContentChip s={cur.status as never} />}<p className="small">{cur.snippet}</p><Link to={cur.link} className="btn primary">Mở chi tiết</Link></div> : <Empty title="Chọn một kết quả" />}</Card>
    </div>
  </Page>;
}

export function Settings() {
  const db = useDB(); const act = useAction();
  const [tab, setTab] = useState<'general' | 'members' | 'cost' | 'data'>('general');
  const [ws, setWs] = useState({ ...db.workspace });
  const [invite, setInvite] = useState({ email: '', role: 'EDITOR' as Role });
  const [confirm, setConfirm] = useState<null | { kind: 'revoke'; id: string } | { kind: 'delete' }>(null);
  const dirty = JSON.stringify(ws) !== JSON.stringify(db.workspace);
  const spend = monthSpend();
  return <Page id="S00-04" title="Thiết lập workspace" desc="Chung · Thành viên · Chi phí · Dữ liệu. Mọi thay đổi ghi audit.">
    {!can('admin') && <Alert kind="warn">Không đủ quyền: chỉ Owner chỉnh thiết lập. Bạn đang xem ở chế độ đọc.</Alert>}
    <Tabs value={tab} onChange={setTab} tabs={[{ id: 'general', label: 'Chung' }, { id: 'members', label: 'Thành viên' }, { id: 'cost', label: 'Chi phí' }, { id: 'data', label: 'Dữ liệu' }]} />
    {tab === 'general' && <Card><div className="grid g3">
      <Field label="Tên" required><input value={ws.name} onChange={e => setWs({ ...ws, name: e.target.value })} disabled={!can('admin')} /></Field>
      <Field label="Timezone"><input value={ws.timezone} disabled /></Field>
      <Field label="Locale"><input value={ws.locale} disabled /></Field>
      <Field label="Ngưỡng duyệt QA" help="≥ 90 (không hạ hard gate)"><input type="number" value={ws.qaThreshold} min={90} max={100} onChange={e => setWs({ ...ws, qaThreshold: Number(e.target.value) })} disabled={!can('admin')} /></Field>
      <Field label="Chế độ"><input value={ws.mode} disabled /></Field>
      <Field label="Slug"><input value={ws.slug} disabled /></Field>
    </div></Card>}
    {tab === 'members' && <Card title="Thành viên & vai trò">
      <div className="table-wrap"><table className="t"><thead><tr><th>Tên</th><th>Email</th><th>Vai trò</th><th>Trạng thái</th><th></th></tr></thead><tbody>
        {db.members.map(m => <tr key={m.id}><td>{m.name}</td><td>{m.email}</td><td>{ROLE_LABEL[m.role]}</td><td><Chip color={m.status === 'ACTIVE' ? 'green' : m.status === 'INVITED' ? 'amber' : 'gray'}>{m.status}</Chip></td><td>{m.role !== 'OWNER' && m.status !== 'REVOKED' && <Btn sm kind="danger" perm="admin" onClick={() => setConfirm({ kind: 'revoke', id: m.id })}>Thu hồi quyền</Btn>}</td></tr>)}
      </tbody></table></div>
      <div className="row mt"><input placeholder="email@teenie.example" value={invite.email} onChange={e => setInvite({ ...invite, email: e.target.value })} style={{ maxWidth: 260 }} /><Select value={invite.role} onChange={r => setInvite({ ...invite, role: r })} options={(['EDITOR', 'REVIEWER', 'ANALYST', 'VIEWER'] as Role[]).map(r => ({ value: r, label: ROLE_LABEL[r] }))} style={{ maxWidth: 160 }} />
        <Btn perm="admin" disabledReason={!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(invite.email) ? 'Email không hợp lệ' : null} onClick={() => act(() => mutate(d => { if (d.members.some(m => m.email === invite.email)) throw new Error('Email đã có trong workspace'); d.members.push({ id: uid('u'), name: invite.email.split('@')[0], email: invite.email, role: invite.role, status: 'INVITED' }); audit('INVITE_MEMBER', 'member', invite.email); }), 'Đã tạo lời mời (DEMO: không gửi email)')}>Mời thành viên</Btn></div>
      <p className="small muted mt-s">MVP 1 owner – mô hình quyền OWNER/EDITOR/REVIEWER/ANALYST/VIEWER áp dụng ngay. Dùng ô chọn vai trò trên topbar để thử.</p>
    </Card>}
    {tab === 'cost' && <div className="grid g2">
      <Card title="Hạn mức"><div className="stack">
        <Field label="Giới hạn tháng (VND)" help="Để trống = chưa cấu hình"><input inputMode="numeric" value={ws.budgetMonthVnd ?? ''} onChange={e => setWs({ ...ws, budgetMonthVnd: e.target.value === '' ? null : Number(e.target.value) })} disabled={!can('budget')} /></Field>
        <Field label="Giới hạn batch (item/lệnh)"><input type="number" value={ws.batchCap} onChange={e => setWs({ ...ws, batchCap: Number(e.target.value) })} disabled={!can('budget')} /></Field>
        <Field label="Ngưỡng cảnh báo"><input value={`${Math.round(ws.alertPct * 100)}%`} disabled /></Field>
      </div></Card>
      <Card title="Sổ chi phí tháng này (ước tính – DEMO rate card)">
        <div className="stack-sm"><div>Ước tính: <b>{vnd(spend.estimated)}</b></div><div>Thực chi đã quyết toán: <b>{spend.actual ? vnd(spend.actual) : '—'}</b></div><div className="small muted">{spend.unknown} sự kiện chưa quyết toán (provider mock không trả chi phí thật).</div>
          {db.workspace.budgetMonthVnd !== null && spend.estimated / db.workspace.budgetMonthVnd >= db.workspace.alertPct && <Alert kind="warn">Đã dùng ≥ {Math.round(db.workspace.alertPct * 100)}% hạn mức.</Alert>}</div>
      </Card>
    </div>}
    {tab === 'data' && <div className="grid g2">
      <Card title="Retention"><div className="stack"><Field label="Logs (ngày)"><input type="number" value={ws.retentionLogsDays} onChange={e => setWs({ ...ws, retentionLogsDays: Number(e.target.value) })} disabled={!can('admin')} /></Field><Field label="File quarantine (ngày)"><input type="number" value={ws.retentionQuarantineDays} onChange={e => setWs({ ...ws, retentionQuarantineDays: Number(e.target.value) })} disabled={!can('admin')} /></Field></div></Card>
      <Card title="Xuất / xóa dữ liệu"><div className="stack">
        <Alert kind="info">Backup: bản DEMO lưu trong trình duyệt (localStorage) – không có backup server. Production: Postgres backup theo gói.</Alert>
        <div className="row"><Btn perm="admin" onClick={() => { download(`teenie_workspace_export_${Date.now()}.json`, JSON.stringify(getDB(), null, 2), 'application/json'); }}>Xuất toàn bộ dữ liệu (JSON)</Btn>
          <Btn kind="danger" perm="admin" onClick={() => setConfirm({ kind: 'delete' })}>Xóa dữ liệu…</Btn></div>
      </div></Card>
    </div>}
    {dirty && <div className="sticky-actions"><span className="muted grow">Có thay đổi chưa lưu</span><Btn onClick={() => setWs({ ...db.workspace })}>Bỏ thay đổi</Btn><Btn kind="primary" perm="admin" onClick={() => act(() => workspaceUpdate(ws), 'Đã lưu thiết lập')}>Lưu</Btn></div>}
    {confirm?.kind === 'revoke' && <Confirm title="Thu hồi quyền thành viên?" body={<p>Thành viên sẽ mất quyền truy cập ngay. Lịch sử audit được giữ.</p>} confirmText="Thu hồi" danger requireReason onConfirm={reason => act(() => mutate(d => { const m = d.members.find(x => x.id === (confirm as { id: string }).id)!; m.status = 'REVOKED'; audit('REVOKE_MEMBER', 'member', m.email, 'OK', 'ACTIVE', 'REVOKED: ' + reason); }), 'Đã thu hồi quyền')} onClose={() => setConfirm(null)} />}
    {confirm?.kind === 'delete' && <Confirm title="Xóa dữ liệu workspace?" body={<Alert kind="err">Bản DEMO: dùng nút ⟲ trên topbar để khôi phục dữ liệu mẫu. Xóa dữ liệu thật cần xác minh quyền và không xóa phiên bản đã duyệt còn liên kết audit.</Alert>} confirmText="Đã hiểu" onConfirm={() => {}} onClose={() => setConfirm(null)} />}
  </Page>;
}

export function Integrations() {
  const db = useDB(); const act = useAction(); const toast = useToast();
  const [sel, setSel] = useState<Integration | null>(null);
  const groups: Integration['group'][] = ['AI', 'MEDIA', 'SOCIAL', 'ANALYTICS'];
  const color = (s: Integration['status']) => s === 'CONNECTED' ? 'green' : s === 'MANUAL' ? 'amber' : s === 'REVOKED' ? 'red' : 'gray';
  const label = (s: Integration['status']) => ({ CONNECTED: 'Đã kết nối', MANUAL: 'Xuất gói thủ công', NOT_CONNECTED: 'Chưa kết nối', REVOKED: 'Đã ngắt' })[s];
  return <Page id="S00-05" title="Trung tâm tích hợp" desc="Không giả API connected. Adapter chưa đủ quyền → CONFIG_REQUIRED + export/manual fallback.">
    {!can('integrations') && <Alert kind="warn">Chỉ Owner quản trị tích hợp và secrets.</Alert>}
    {groups.map(g => <div key={g} className="mb"><h3>{g}</h3><div className="grid g3">
      {db.integrations.filter(i => i.group === g).map(i => <Card key={i.id} title={i.provider} actions={<Chip color={color(i.status)}>{label(i.status)}</Chip>}>
        <p className="small muted">{i.note}</p>
        <div className="small">Khả năng: {i.capabilities.join(', ')}</div>
        <div className="small muted">Ngày kiểm tra: {fmtDate(i.checkedAt, true)}</div>
        <div className="row mt-s">
          <Btn sm perm="integrations" disabledReason="OAuth/secret chỉ cấu hình server-side – bản DEMO không có backend" onClick={() => {}}>Kết nối</Btn>
          <Btn sm perm="integrations" onClick={() => act(() => mutate(d => { const x = d.integrations.find(y => y.id === i.id)!; x.checkedAt = new Date().toISOString(); audit('TEST_INTEGRATION', 'integration', i.provider, 'FAILED', undefined, 'CONFIG_REQUIRED'); })) ?? toast('info', `${i.provider}: CONFIG_REQUIRED – chưa có credentials. Dùng chế độ thủ công.`)}>Kiểm tra</Btn>
          <Btn sm onClick={() => setSel(i)}>Chi tiết</Btn>
        </div>
      </Card>)}
    </div></div>)}
    {sel && <Drawer title={sel.provider} onClose={() => setSel(null)}><div className="stack">
      <Chip color={color(sel.status)}>{label(sel.status)}</Chip>
      <Card title="Capability matrix"><table className="t"><tbody>{sel.capabilities.map(c => <tr key={c}><td>{c}</td><td>{sel.status === 'CONNECTED' ? '✓' : sel.status === 'MANUAL' && c.includes('export') ? '✓ thủ công' : '—'}</td></tr>)}</tbody></table></Card>
      <div className="small">Scope: {sel.scopes.length ? sel.scopes.join(', ') : '—'}</div>
      <div className="small">Tài liệu: {sel.docs.startsWith('http') ? <a href={sel.docs} target="_blank" rel="noreferrer">{sel.docs}</a> : sel.docs}</div>
      <Alert kind="info">Token mã hóa server-side, không lộ ra client, revoke được. Health: {sel.status === 'CONNECTED' ? 'OK' : 'adapter unavailable'}.</Alert>
      <div className="row"><Btn kind="danger" perm="integrations" disabledReason={sel.status !== 'CONNECTED' ? 'Chưa kết nối – không có gì để ngắt' : null}>Ngắt kết nối</Btn><Btn perm="integrations" onClick={() => act(() => mutate(d => { const x = d.integrations.find(y => y.id === sel.id)!; x.status = x.status === 'MANUAL' ? 'NOT_CONNECTED' : 'MANUAL'; audit('TOGGLE_MANUAL_MODE', 'integration', sel.provider); setSel({ ...x }); }), 'Đã cập nhật chế độ thủ công')}>{sel.status === 'MANUAL' ? 'Tắt chế độ thủ công' : 'Bật chế độ thủ công'}</Btn></div>
    </div></Drawer>}
  </Page>;
}

export function Audit() {
  const db = useDB();
  const [f, setF] = useState({ action: '', result: 'ALL' });
  const [sel, setSel] = useState<string | null>(null);
  const rows = db.audit.filter(a => (!f.action || a.action.toLowerCase().includes(f.action.toLowerCase()) || a.entityId.toLowerCase().includes(f.action.toLowerCase())) && (f.result === 'ALL' || a.result === f.result));
  const cur = db.audit.find(a => a.id === sel);
  if (db.currentRole === 'VIEWER') return <Page id="S00-06" title="Nhật ký hệ thống"><Alert kind="err">Permission denied – Viewer không xem được audit log. Liên hệ Owner.</Alert></Page>;
  return <Page id="S00-06" title="Nhật ký hệ thống" desc="Audit append-only: actor, action, entity, request ID, kết quả. Dữ liệu nhạy cảm đã che." actions={<Btn perm="admin" onClick={() => download(`audit_${Date.now()}.csv`, toCsv([['at', 'actor', 'action', 'entity', 'entity_id', 'request_id', 'result'], ...rows.map(a => [a.at, a.actor, a.action, a.entity, a.entityId, a.requestId, a.result])]), 'text/csv')}>Xuất CSV</Btn>}>
    <div className="row mb"><input placeholder="Lọc theo event/entity…" value={f.action} onChange={e => setF({ ...f, action: e.target.value })} style={{ maxWidth: 280 }} /><Select value={f.result} onChange={v => setF({ ...f, result: v })} options={[{ value: 'ALL', label: 'Mọi kết quả' }, { value: 'OK', label: 'OK' }, { value: 'DENIED', label: 'DENIED' }, { value: 'FAILED', label: 'FAILED' }]} style={{ maxWidth: 180 }} /></div>
    {!rows.length ? <Card><Empty title="Không có log phù hợp" /></Card> : <div className="table-wrap"><table className="t"><thead><tr><th>Ngày giờ</th><th>Actor</th><th>Action</th><th>Entity</th><th>ID</th><th>Request ID</th><th>Kết quả</th><th></th></tr></thead><tbody>
      {rows.slice(0, 200).map(a => <tr key={a.id} className="clickable" onClick={() => setSel(a.id)}><td className="num">{fmtDate(a.at, true)}</td><td>{a.actor}</td><td className="mono">{a.action}</td><td>{a.entity}</td><td>{a.entityId}</td><td className="mono">{a.requestId}</td><td><Chip color={a.result === 'OK' ? 'green' : a.result === 'DENIED' ? 'amber' : 'red'}>{a.result}</Chip></td><td><Btn sm kind="ghost">Xem</Btn></td></tr>)}
    </tbody></table></div>}
    {cur && <Drawer title={`Audit ${cur.action}`} onClose={() => setSel(null)}><div className="stack-sm"><div><b>Actor:</b> {cur.actor}</div><div><b>Entity:</b> {cur.entity} · {cur.entityId}</div><div><b>Request ID:</b> <span className="mono">{cur.requestId}</span></div><Card title="Trước (đã redact)"><pre className="code">{cur.before ?? '—'}</pre></Card><Card title="Sau (đã redact)"><pre className="code">{cur.after ?? '—'}</pre></Card></div></Drawer>}
  </Page>;
}

export function Inbox() {
  const db = useDB();
  const [f, setF] = useState<'ALL' | 'UNREAD' | 'ERROR' | 'REVIEW'>('ALL');
  const [sel, setSel] = useState<string | null>(null);
  const mine = db.notifications.filter(n => n.roles.includes(db.currentRole));
  const list = mine.filter(n => f === 'ALL' || (f === 'UNREAD' && !n.read) || n.severity === f);
  const cur = db.notifications.find(n => n.id === sel);
  const sevColor = (s: Notification['severity']) => ({ ERROR: 'red', WARNING: 'amber', INFO: 'blue', REVIEW: 'lav' })[s];
  const count = (k: typeof f) => mine.filter(n => k === 'ALL' || (k === 'UNREAD' && !n.read) || n.severity === k).length;
  return <Page id="S00-07" title="Thông báo và hàng đợi" desc="Lọc theo quyền, dedup theo event. Retry thực hiện tại màn hình job." actions={<Btn onClick={() => markRead(list.map(n => n.id))} disabledReason={!list.some(n => !n.read) ? 'Không còn mục chưa đọc' : null}>Đánh dấu đã đọc</Btn>}>
    <div className="split-l">
      <Card className="pad-0"><div className="stack-sm" style={{ padding: 10 }}>{([['ALL', 'Tất cả'], ['UNREAD', 'Chưa đọc'], ['ERROR', 'Lỗi'], ['REVIEW', 'Chờ duyệt']] as const).map(([k, l]) => <button key={k} className={`list-item row between ${f === k ? 'on' : ''}`} onClick={() => setF(k)} style={{ font: 'inherit', textAlign: 'left' }}><span>{l}</span><Chip color="outline">{count(k)}</Chip></button>)}</div></Card>
      <div className="split-2" style={{ gridTemplateColumns: 'minmax(0,1fr) 340px' }}>
        <div className="stack-sm">{!list.length ? <Card><Empty icon="✉" title="Không có thông báo" /></Card> : list.map(n => <div key={n.id} className={`list-item ${sel === n.id ? 'on' : ''}`} onClick={() => { setSel(n.id); markRead([n.id]); }}>
          <div className="row between"><span className="row">{!n.read && <span aria-label="chưa đọc" style={{ width: 8, height: 8, background: 'var(--primary)', borderRadius: 9 }} />}<b>{n.title}</b></span><Chip color={sevColor(n.severity)}>{n.severity}</Chip></div>
          <div className="small muted">{fmtDate(n.at, true)} · {n.body}</div></div>)}</div>
        <Card title="Chi tiết">{cur ? <div className="stack"><b>{cur.title}</b><p>{cur.body}</p><div className="small muted">Event: <span className="mono">{cur.eventId}</span></div><Link to={cur.link} className="btn primary">Mở liên kết</Link></div> : <Empty title="Chọn thông báo" />}</Card>
      </div>
    </div>
  </Page>;
}

export function Help() {
  const db = useDB();
  return <Page id="HELP" title="Trợ giúp & sitemap 67 màn hình" desc="Bản DEMO: dữ liệu lưu trong trình duyệt này, AI là provider mock xác định, không gọi API trả phí, không đăng bài thật.">
    <div className="grid g2 mb">
      <Card title="Luồng demo gợi ý (Golden story)" className="soft"><ol className="small" style={{ paddingLeft: 18, margin: 0 }}>
        <li>Tạo lệnh: Kit Lần Đầu · F1 · mẹ → 5 FB + 3 TikTok (<Link to="/runs/new">/runs/new</Link>)</li>
        <li>Theo dõi job chạy nền, retry item lỗi (<Link to="/runs/run_demo">/runs/run_demo</Link>)</li>
        <li>Writing Studio: bật “Chèn lỗi mẫu” → QA chặn “đủ cả kỳ / chống tràn 100%”</li>
        <li>Tạo bản sửa tự động → QA đạt → gửi duyệt → duyệt đúng hash (<Link to="/quality">/quality</Link>)</li>
        <li>Xuất gói READY ZIP + manifest (<Link to="/library/export">/library/export</Link>)</li>
        <li>Lên lịch TikTok → xuất gói thủ công → nhập URL xác nhận (<Link to="/publish/history">/publish/history</Link>)</li>
        <li>Nhập CSV metrics → analytics N/A khi thiếu mẫu số; A/B inconclusive; eval skill</li>
      </ol></Card>
      <Card title="Giới hạn bản DEMO"><ul className="small" style={{ paddingLeft: 18, margin: 0 }}>
        <li>Không có backend/Auth/RLS server – mô hình quyền mô phỏng phía client (đổi vai trò ở topbar).</li>
        <li>Provider AI/ảnh/video/voice/render: chưa kết nối → CONFIG_REQUIRED + export prompt pack.</li>
        <li>Không có kết nối kênh thật – TikTok/Meta/YouTube chỉ xuất gói thủ công.</li>
        <li>Rate card chi phí là giả định DEMO.</li>
      </ul></Card>
    </div>
    <div className="table-wrap"><table className="t"><thead><tr><th>Screen ID</th><th>Màn hình</th><th>Route</th><th>FR</th></tr></thead><tbody>
      {SCREENS.map(s => { const script = db.items.find(i => i.format.includes('SCRIPT'))?.id; const link = s.route.replace(':id', s.module === 'M01' ? 'run_demo' : s.module === 'M04' && s.route.includes('formulas') ? (db.formulas[0]?.id ?? 'x') : s.module === 'M04' ? (db.decodes[0]?.id ?? 'x') : s.module === 'M05' ? 'in_1' : s.module === 'M06' && s.route.includes('strategy') ? 'cp_f1' : s.module === 'M06' ? 'br_1' : s.module === 'M09' ? (script ?? 'x') : s.module === 'M11' ? 'vp_1' : s.module === 'M12' ? (db.repurposes[0]?.id ?? 'demo') : (db.items[0]?.id ?? 'x'));
        return <tr key={s.id}><td className="mono">{s.id}</td><td>{s.name}</td><td><Link to={link}>{s.route}</Link></td><td className="small">{s.fr}</td></tr>; })}
    </tbody></table></div>
    <p className="small muted mt">Định dạng nội dung hỗ trợ: {Object.values(FORMAT_LABEL).join(', ')}.</p>
  </Page>;
}
