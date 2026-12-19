import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useDB, mutate, audit, saveCampaign, generateBriefsFromMatrix, saveBrief, validateBrief, newBriefCode, approveBrief, can } from '../domain/store';
import type { Campaign, Brief, FLine, PersonaCode, Format, MatrixCell, Kpi as KpiT } from '../domain/types';
import { Page, Card, Btn, Field, Chip, Alert, Empty, Modal, useAction, Select } from '../ui/kit';
import { fmtDate, uid, vnd, FORMAT_LABEL, FORMAT_CHANNEL, F_LABEL, PERSONA_LABEL, vnDateKey } from '../domain/util';

const ALL_FORMATS = Object.keys(FORMAT_LABEL) as Format[];
const blankCampaign = (): Campaign => ({ id: uid('cp'), name: '', objective: '', mainF: 'F1', personas: ['A'], channels: ['Facebook'], pillarIds: [], kpis: [{ key: 'Tỷ lệ lưu bài', target: '≥ 3%', denominator: 'Lượt xem', definition: 'saves / views' }], budgetVnd: null, start: vnDateKey(), end: vnDateKey(new Date(Date.now() + 30 * 864e5)), status: 'DRAFT', funnel: 'TOFU' });

export function Strategy() {
  const db = useDB(); const act = useAction(); const nav = useNavigate();
  const [edit, setEdit] = useState<Campaign | null>(null);
  const mix = (['F1', 'F2', 'F3'] as FLine[]).map(f => ({ f, n: db.pillars.filter(p => p.f === f).reduce((s, p) => s + p.weight, 0) }));
  const tot = mix.reduce((s, m) => s + m.n, 0) || 1;
  return <Page id="M06-01" title="Chiến lược & campaign" desc="Mỗi campaign chọn đúng 1 tuyến F chính, KPI có định nghĩa và mẫu số." actions={<Btn kind="primary" perm="edit" onClick={() => setEdit(blankCampaign())}>Tạo campaign</Btn>}>
    <div className="grid g3 mb">{mix.map(m => <Card key={m.f}><div className="small muted">{F_LABEL[m.f]}</div><div style={{ fontSize: 26, fontWeight: 700 }}>{Math.round((m.n / tot) * 100)}%</div><div className="small muted">tỷ trọng trụ cột ({db.pillars.filter(p => p.f === m.f).length} trụ)</div></Card>)}</div>
    <div className="table-wrap"><table className="t"><thead><tr><th>Campaign</th><th>Tuyến</th><th>Persona</th><th>Kênh</th><th>Thời gian</th><th className="num">Ngân sách</th><th>KPI</th><th>Trạng thái</th><th></th></tr></thead><tbody>
      {db.campaigns.map(c => <tr key={c.id}><td><b>{c.name}</b><div className="small muted">{c.objective}</div></td><td><Chip color="lav">{c.mainF}</Chip></td><td>{c.personas.join(', ')}</td><td className="small">{c.channels.join(', ')}</td><td className="small">{fmtDate(c.start)} → {fmtDate(c.end)}</td><td className="num">{c.budgetVnd === null ? 'N/A' : vnd(c.budgetVnd)}</td><td className="small">{c.kpis.map(k => `${k.key} ${k.target}`).join('; ')}</td><td><Chip color={c.status === 'APPROVED' ? 'green' : 'gray'}>{c.status}</Chip></td>
        <td><div className="row"><Btn sm onClick={() => nav(`/strategy/${c.id}/matrix`)}>Ma trận</Btn><Btn sm perm="edit" onClick={() => setEdit(structuredClone(c))}>Sửa</Btn>{c.status === 'DRAFT' && <Btn sm perm="approve" onClick={() => act(() => mutate(d => { d.campaigns.find(x => x.id === c.id)!.status = 'APPROVED'; audit('APPROVE_CAMPAIGN', 'campaign', c.name); }), 'Đã duyệt campaign')}>Duyệt</Btn>}</div></td></tr>)}
    </tbody></table></div>
    <Card title="Trụ cột nội dung" className="mt"><div className="grid g4">{db.pillars.map(p => <div key={p.id} className="list-item"><div className="row between"><b className="small">{p.code}</b><Chip color="lav">{p.f}</Chip></div><div className="small">{p.title}</div><div className="small muted">trọng số {p.weight}</div></div>)}</div></Card>
    {edit && <CampaignModal c={edit} onClose={() => setEdit(null)} onSave={c => { const ok = act(() => { saveCampaign(c); return true; }, 'Đã lưu campaign'); if (ok) setEdit(null); }} />}
  </Page>;
}
function CampaignModal({ c: init, onClose, onSave }: { c: Campaign; onClose: () => void; onSave: (c: Campaign) => void }) {
  const db = useDB(); const [c, setC] = useState(init);
  const setKpi = (i: number, k: Partial<KpiT>) => setC({ ...c, kpis: c.kpis.map((x, j) => j === i ? { ...x, ...k } : x) });
  return <Modal title={c.name ? `Campaign: ${c.name}` : 'Campaign mới'} wide onClose={onClose} footer={<><Btn onClick={onClose}>Hủy</Btn><Btn kind="primary" onClick={() => onSave(c)}>Lưu</Btn></>}>
    <div className="stack">
      <div className="grid g2"><Field label="Tên" required><input value={c.name} onChange={e => setC({ ...c, name: e.target.value })} /></Field><Field label="Mục tiêu"><input value={c.objective} onChange={e => setC({ ...c, objective: e.target.value })} /></Field></div>
      <div className="grid g4">
        <Field label="Tuyến F chính (chọn 1)"><Select value={c.mainF} onChange={v => setC({ ...c, mainF: v })} options={(['F1', 'F2', 'F3'] as FLine[]).map(f => ({ value: f, label: F_LABEL[f] }))} /></Field>
        <Field label="Phễu"><Select value={c.funnel} onChange={v => setC({ ...c, funnel: v })} options={['TOFU', 'MOFU', 'BOFU'].map(x => ({ value: x, label: x }))} /></Field>
        <Field label="Bắt đầu"><input type="date" value={c.start} onChange={e => setC({ ...c, start: e.target.value })} /></Field>
        <Field label="Kết thúc"><input type="date" value={c.end} onChange={e => setC({ ...c, end: e.target.value })} /></Field>
      </div>
      <Field label="Persona"><div className="row">{(['A', 'B', 'C'] as PersonaCode[]).map(p => <label key={p} className="row small"><input type="checkbox" checked={c.personas.includes(p)} onChange={e => setC({ ...c, personas: e.target.checked ? [...c.personas, p] : c.personas.filter(x => x !== p) })} />{p} · {PERSONA_LABEL[p]}</label>)}</div></Field>
      <Field label="Kênh"><div className="row">{['Facebook', 'TikTok', 'YouTube', 'Website', 'Zalo', 'Shopee'].map(ch => <label key={ch} className="row small"><input type="checkbox" checked={c.channels.includes(ch)} onChange={e => setC({ ...c, channels: e.target.checked ? [...c.channels, ch] : c.channels.filter(x => x !== ch) })} />{ch}</label>)}</div></Field>
      <Field label="Trụ cột"><div className="row">{db.pillars.filter(p => p.f === c.mainF).map(p => <label key={p.id} className="row small"><input type="checkbox" checked={c.pillarIds.includes(p.id)} onChange={e => setC({ ...c, pillarIds: e.target.checked ? [...c.pillarIds, p.id] : c.pillarIds.filter(x => x !== p.id) })} />{p.code} {p.title}</label>)}</div></Field>
      <Field label="Ngân sách (VND, trống = chưa đặt)"><input type="number" value={c.budgetVnd ?? ''} onChange={e => setC({ ...c, budgetVnd: e.target.value === '' ? null : Number(e.target.value) })} /></Field>
      <b className="small">KPI (bắt buộc định nghĩa + mẫu số)</b>
      {c.kpis.map((k, i) => <div key={i} className="grid g4"><input placeholder="Tên KPI" value={k.key} onChange={e => setKpi(i, { key: e.target.value })} /><input placeholder="Mục tiêu" value={k.target} onChange={e => setKpi(i, { target: e.target.value })} /><input placeholder="Mẫu số" value={k.denominator} onChange={e => setKpi(i, { denominator: e.target.value })} /><input placeholder="Định nghĩa" value={k.definition} onChange={e => setKpi(i, { definition: e.target.value })} /></div>)}
      <Btn sm kind="ghost" onClick={() => setC({ ...c, kpis: [...c.kpis, { key: '', target: '', denominator: '', definition: '' }] })}>+ KPI</Btn>
    </div>
  </Modal>;
}

export function Matrix() {
  const { id } = useParams(); const db = useDB(); const act = useAction(); const nav = useNavigate();
  const c = db.campaigns.find(x => x.id === id);
  const [nc, setNc] = useState({ sku: 'KIT-LANDAU', persona: 'A' as PersonaCode, pillarId: '', angle: '', format: 'FACEBOOK_POST' as Format, count: 1 });
  if (!c) return <Page id="M06-02" title="Ma trận sản xuất"><Empty title="Không tìm thấy campaign" /></Page>;
  const cells = db.matrix.filter(m => m.campaignId === c.id);
  const total = cells.reduce((s, m) => s + m.count, 0);
  const upd = (cell: MatrixCell, patch: Partial<MatrixCell>) => act(() => { if (!can('edit')) throw new Error('Không có quyền'); mutate(d => { Object.assign(d.matrix.find(m => m.id === cell.id)!, patch); }); });
  const skus = db.products.filter(p => p.status === 'ON_SALE');
  return <Page id="M06-02" title="Ma trận sản xuất" desc={<>{c.name} · {F_LABEL[c.mainF]} · tổng {total} nội dung (giới hạn batch {db.workspace.batchCap})</>}
    actions={<><Btn onClick={() => nav('/strategy')}>← Campaign</Btn><Btn kind="primary" perm="edit" disabledReason={!cells.length ? 'Ma trận trống' : total > db.workspace.batchCap ? `Vượt giới hạn batch ${db.workspace.batchCap}` : null} onClick={() => { const n = act(() => generateBriefsFromMatrix(c.id)); if (n !== undefined) act(() => 0, n ? `Đã tạo ${n} brief nháp (bỏ qua ô trùng)` : 'Không có brief mới – các ô đã có brief'); }}>Sinh brief từ ma trận</Btn></>}>
    {total > db.workspace.batchCap && <Alert kind="err">Tổng {total} vượt giới hạn batch {db.workspace.batchCap}.</Alert>}
    <div className="table-wrap"><table className="t"><thead><tr><th>SKU</th><th>Persona</th><th>Trụ cột</th><th>Góc nội dung</th><th>Định dạng</th><th className="num">Số lượng</th><th></th></tr></thead><tbody>
      {cells.map(m => <tr key={m.id}><td className="mono small">{m.sku}</td><td>{m.persona}</td><td className="small">{db.pillars.find(p => p.id === m.pillarId)?.title ?? '—'}</td><td><input value={m.angle} onChange={e => upd(m, { angle: e.target.value })} /></td><td className="small">{FORMAT_LABEL[m.format]}</td><td className="num"><input type="number" min={0} max={20} style={{ width: 70 }} value={m.count} onChange={e => upd(m, { count: Math.max(0, Math.min(20, Number(e.target.value))) })} /></td><td><Btn sm kind="ghost" perm="edit" onClick={() => act(() => mutate(d => { d.matrix = d.matrix.filter(x => x.id !== m.id); }))}>Xóa</Btn></td></tr>)}
      {(['A', 'B', 'C'] as PersonaCode[]).filter(p => (nc.format === 'ADS_COPY' || nc.format === 'VIDEO_ADS_SCRIPT') && p === 'B').length > 0 && null}
    </tbody></table></div>
    <Card title="Thêm ô" className="mt"><div className="grid g4">
      <Field label="SKU"><Select value={nc.sku} onChange={v => setNc({ ...nc, sku: v })} options={skus.map(p => ({ value: p.sku, label: p.label }))} /></Field>
      <Field label="Persona"><Select value={nc.persona} onChange={v => setNc({ ...nc, persona: v })} options={c.personas.map(p => ({ value: p, label: PERSONA_LABEL[p] }))} /></Field>
      <Field label="Trụ cột"><Select value={nc.pillarId} onChange={v => setNc({ ...nc, pillarId: v })} options={[{ value: '', label: '—' }, ...db.pillars.filter(p => p.f === c.mainF).map(p => ({ value: p.id, label: p.title }))]} /></Field>
      <Field label="Định dạng"><Select value={nc.format} onChange={v => setNc({ ...nc, format: v })} options={ALL_FORMATS.map(f => ({ value: f, label: FORMAT_LABEL[f] }))} /></Field>
      <Field label="Góc nội dung"><input value={nc.angle} onChange={e => setNc({ ...nc, angle: e.target.value })} /></Field>
      <Field label="Số lượng"><input type="number" min={1} max={20} value={nc.count} onChange={e => setNc({ ...nc, count: Number(e.target.value) })} /></Field>
    </div>
      {(nc.format === 'ADS_COPY' || nc.format === 'VIDEO_ADS_SCRIPT') && nc.persona === 'B' && <Alert kind="err">Quảng cáo trả tiền không nhắm teen (persona B).</Alert>}
      <Btn kind="primary" perm="edit" className="mt" disabledReason={!nc.angle || !nc.pillarId ? 'Cần góc nội dung và trụ cột' : (nc.format === 'ADS_COPY' || nc.format === 'VIDEO_ADS_SCRIPT') && nc.persona === 'B' ? 'Ads không nhắm teen' : cells.some(m => m.sku === nc.sku && m.persona === nc.persona && m.pillarId === nc.pillarId && m.format === nc.format) ? 'Ô trùng đã tồn tại' : null} onClick={() => act(() => mutate(d => { d.matrix.push({ id: uid('mx'), campaignId: c.id, ...nc }); audit('ADD_MATRIX_CELL', 'campaign', c.name); }), 'Đã thêm ô')}>Thêm ô</Btn>
    </Card>
  </Page>;
}

export function CalendarPage() {
  const db = useDB(); const act = useAction(); const nav = useNavigate();
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [fF, setFF] = useState<'ALL' | FLine>('ALL');
  const days = useMemo(() => { const start = new Date(month); const off = (start.getDay() + 6) % 7; start.setDate(start.getDate() - off); return Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; }); }, [month]);
  const items = db.calendar.filter(c => fF === 'ALL' || c.f === fF);
  const key = (d: Date) => vnDateKey(d);
  const unscheduled = items.filter(c => !c.date);
  const [drag, setDrag] = useState<string | null>(null);
  const move = (id: string, date: string | null) => act(() => { if (!can('edit')) throw new Error('Không có quyền chỉnh lịch'); mutate(d => { const x = d.calendar.find(c => c.id === id)!; if (x.locked) throw new Error('Mục đã khóa (đã duyệt/lên lịch đăng) – không kéo'); x.date = date; audit('MOVE_CALENDAR', 'calendar_item', x.title, 'OK', undefined, date ?? 'unscheduled'); }); });
  const stateColor = { PRODUCTION: 'blue', REVIEW: 'amber', APPROVED: 'green' } as const;
  return <Page id="M06-03" title="Lịch nội dung" desc="Kéo thả để xếp lịch sản xuất; mục đã khóa không di chuyển. Giờ Việt Nam (Asia/Ho_Chi_Minh).">
    <div className="row mb between"><div className="row"><Btn sm onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>‹</Btn><b>Tháng {month.getMonth() + 1}/{month.getFullYear()}</b><Btn sm onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>›</Btn></div>
      <Select value={fF} onChange={setFF} options={[{ value: 'ALL', label: 'Mọi tuyến' }, { value: 'F1', label: 'F1' }, { value: 'F2', label: 'F2' }, { value: 'F3', label: 'F3' }]} /></div>
    <div className="split" style={{ gridTemplateColumns: 'minmax(0,1fr) 240px' }}>
      <div className="cal">{['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(d => <div key={d} className="cal-h">{d}</div>)}
        {days.map(d => { const k = key(d); const evs = items.filter(c => c.date?.slice(0, 10) === k); return <div key={k} className={`cal-d ${d.getMonth() !== month.getMonth() ? 'other' : ''} ${k === vnDateKey() ? 'today' : ''}`} onDragOver={e => e.preventDefault()} onDrop={() => { if (drag) move(drag, k); setDrag(null); }}>
          <div className="small muted">{d.getDate()}</div>
          {evs.map(c => <div key={c.id} className={`cal-ev ${stateColor[c.state]}`} draggable={!c.locked} onDragStart={() => setDrag(c.id)} onClick={() => c.briefId && nav(`/briefs/${c.briefId}`)} title={`${c.title} · ${c.channel} · ${c.state}${c.locked ? ' · khóa' : ''}`}>{c.locked ? '🔒 ' : ''}{c.title}</div>)}
        </div>; })}
      </div>
      <Card title={`Chưa xếp lịch (${unscheduled.length})`}><div className="stack-sm" onDragOver={e => e.preventDefault()} onDrop={() => { if (drag) move(drag, null); setDrag(null); }} style={{ minHeight: 120 }}>{unscheduled.map(c => <div key={c.id} className="list-item" draggable={!c.locked} onDragStart={() => setDrag(c.id)}><b className="small">{c.title}</b><div className="small muted">{c.channel} · {c.f} · {c.persona}</div><input type="date" onChange={e => e.target.value && move(c.id, e.target.value)} /></div>)}{!unscheduled.length && <div className="small muted">Không có</div>}</div>
        <div className="small mt"><Chip color="blue">Sản xuất</Chip><Chip color="amber">Chờ duyệt</Chip><Chip color="green">Đã duyệt</Chip></div>
      </Card>
    </div>
  </Page>;
}

export function BriefDetail() {
  const { id } = useParams(); const [sp] = useSearchParams(); const db = useDB(); const act = useAction(); const nav = useNavigate();
  const existing = db.briefs.find(b => b.id === id);
  const insightId = sp.get('insight');
  const [b, setB] = useState<Brief>(() => existing ? structuredClone(existing) : { id: uid('br'), code: newBriefCode(), campaignId: db.campaigns[0]?.id ?? null, version: 1, sku: 'KIT-LANDAU', persona: 'A', mainF: 'F1', pillarId: db.pillars[0]?.id ?? '', insightIds: insightId ? [insightId] : [], goal: '', keyMessage: insightId ? (db.insights.find(i => i.id === insightId)?.hypothesis ?? '') : '', proof: 'Fact SKU từ DNA active', cta: 'Xem bảng chọn size và thành phần Kit', format: 'FACEBOOK_POST', channel: 'Facebook', deadline: vnDateKey(new Date(Date.now() + 7 * 864e5)), quantity: 1, status: 'DRAFT', funnel: 'TOFU', createdAt: new Date().toISOString(), history: [] });
  if (id !== 'new' && !existing) return <Page id="M06-04" title="Brief chi tiết"><Empty title="Không tìm thấy brief" /></Page>;
  const errs = validateBrief(b);
  const set = (p: Partial<Brief>) => setB({ ...b, ...p });
  const dirty = JSON.stringify(existing) !== JSON.stringify(b);
  const items = db.items.filter(i => i.briefId === b.id);
  return <Page id="M06-04" title={`Brief ${b.code}`} desc={<>v{b.version} · <Chip color={b.status === 'APPROVED' ? 'green' : 'gray'}>{b.status === 'APPROVED' ? 'Đã duyệt (Ready)' : 'Nháp'}</Chip> · Sửa brief đã duyệt tạo phiên bản mới về Nháp.</>}
    actions={<><Btn perm="edit" disabledReason={!dirty ? 'Chưa có thay đổi' : errs.length ? 'Còn lỗi kiểm tra' : null} onClick={() => { const ok = act(() => { saveBrief(b, existing ? 'Cập nhật brief' : 'Tạo brief'); return true; }, 'Đã lưu brief'); if (ok && !existing) nav(`/briefs/${b.id}`, { replace: true }); }}>Lưu</Btn>
      <Btn kind="primary" perm="approve" disabledReason={!existing ? 'Lưu trước' : dirty ? 'Có thay đổi chưa lưu' : b.status === 'APPROVED' ? 'Đã duyệt' : errs.length ? errs[0] : null} onClick={() => { const ok = act(() => { approveBrief(b.id); return true; }, 'Brief đã Ready'); if (ok) setB(structuredClone(db.briefs.find(x => x.id === b.id)!)); }}>Duyệt brief</Btn>
      <Btn disabledReason={b.status !== 'APPROVED' || dirty ? 'Brief cần được duyệt' : null} onClick={() => nav(`/runs/new?brief=${b.id}`)}>Tạo lệnh sản xuất</Btn></>}>
    {errs.length > 0 && <Alert kind="warn">Definition of Ready chưa đạt: {errs.join('; ')}</Alert>}
    <div className="split" style={{ gridTemplateColumns: 'minmax(0,1fr) 320px' }}>
      <Card><div className="stack">
        <div className="grid g3">
          <Field label="Campaign"><Select value={b.campaignId ?? ''} onChange={v => set({ campaignId: v || null })} options={[{ value: '', label: '— Không —' }, ...db.campaigns.map(c => ({ value: c.id, label: c.name }))]} /></Field>
          <Field label="SKU"><Select value={b.sku} onChange={v => set({ sku: v })} options={db.products.map(p => ({ value: p.sku, label: `${p.label}${p.status === 'UPDATING' ? ' (đang cập nhật)' : ''}` }))} /></Field>
          <Field label="Tuyến F (chọn 1)"><Select value={b.mainF} onChange={v => set({ mainF: v })} options={(['F1', 'F2', 'F3'] as FLine[]).map(f => ({ value: f, label: F_LABEL[f] }))} /></Field>
          <Field label="Persona"><Select value={b.persona} onChange={v => set({ persona: v })} options={(['A', 'B', 'C'] as PersonaCode[]).map(p => ({ value: p, label: PERSONA_LABEL[p] }))} /></Field>
          <Field label="Định dạng"><Select value={b.format} onChange={v => set({ format: v, channel: FORMAT_CHANNEL[v] })} options={ALL_FORMATS.map(f => ({ value: f, label: FORMAT_LABEL[f] }))} /></Field>
          <Field label="Trụ cột"><Select value={b.pillarId} onChange={v => set({ pillarId: v })} options={db.pillars.map(p => ({ value: p.id, label: `${p.code} ${p.title}` }))} /></Field>
        </div>
        <Field label="Mục tiêu" required><input value={b.goal} onChange={e => set({ goal: e.target.value })} /></Field>
        <Field label="Thông điệp chính" required><textarea value={b.keyMessage} onChange={e => set({ keyMessage: e.target.value })} /></Field>
        <Field label="Bằng chứng/proof"><input value={b.proof} onChange={e => set({ proof: e.target.value })} /></Field>
        <Field label="CTA" required><input value={b.cta} onChange={e => set({ cta: e.target.value })} /></Field>
        <div className="grid g4"><Field label="Kênh"><input value={b.channel} onChange={e => set({ channel: e.target.value })} /></Field><Field label="Phễu"><Select value={b.funnel} onChange={v => set({ funnel: v })} options={['TOFU', 'MOFU', 'BOFU'].map(x => ({ value: x, label: x }))} /></Field><Field label="Hạn"><input type="date" value={b.deadline.slice(0, 10)} onChange={e => set({ deadline: e.target.value })} /></Field><Field label="Số lượng"><input type="number" min={1} value={b.quantity} onChange={e => set({ quantity: Number(e.target.value) })} /></Field></div>
        <Field label="Insight liên kết"><div className="stack-sm">{db.insights.map(i => <label key={i.id} className="row small"><input type="checkbox" checked={b.insightIds.includes(i.id)} onChange={e => set({ insightIds: e.target.checked ? [...b.insightIds, i.id] : b.insightIds.filter(x => x !== i.id) })} />{i.theme} <Chip color={i.status === 'VERIFIED' ? 'green' : i.status === 'REJECTED' ? 'red' : 'amber'}>{i.status}</Chip></label>)}</div></Field>
      </div></Card>
      <div className="stack">
        <Card title="Lịch sử phiên bản">{!b.history.length ? <div className="small muted">Chưa lưu</div> : [...b.history].reverse().map(h => <div key={h.version} className="small list-item">v{h.version} · {fmtDate(h.at, true)}<div className="muted">{h.note}</div></div>)}</Card>
        <Card title={`Nội dung từ brief (${items.length})`}>{!items.length ? <div className="small muted">Chưa có</div> : items.map(i => <Link key={i.id} to={`/write/${i.id}`} className="list-item small" style={{ display: 'block' }}>{i.code} · {i.title}</Link>)}</Card>
      </div>
    </div>
  </Page>;
}
