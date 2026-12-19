import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useDB, mutate, audit, createDecode, ensureDecodeLayers, extractFormulaFrom, createSkillFromFormula, evaluateSkill, submitSkill, activateSkill } from '../domain/store';
import type { DecodeRun, FormulaVersion } from '../domain/types';
import { Page, Card, Btn, Field, Chip, Alert, Empty, Tabs, Modal, useAction, Select, LifeChip, Bar } from '../ui/kit';
import { fmtDate, secToTc, uid, download } from '../domain/util';

const TYPE_LABEL: Record<DecodeRun['sourceType'], string> = { VIDEO: 'Video', TRANSCRIPT: 'Transcript', POST: 'Bài viết', ADS: 'Quảng cáo', CAMPAIGN: 'Chiến dịch', SALES_POST: 'Bài bán hàng' };
const CONF_COLOR = { LOW: 'amber', MEDIUM: 'blue', HIGH: 'green', UNKNOWN: 'gray' } as const;
const isVideo = (d: DecodeRun) => d.sourceType === 'VIDEO' || d.sourceType === 'TRANSCRIPT';

export function DecodeList() {
  const db = useDB(); const nav = useNavigate();
  return <Page id="M04" title="Business Decode Studio" desc="Giải mã video/bài viết/quảng cáo thành quan sát + giả thuyết + công thức. Không sao chép nguyên văn nguồn." actions={<Btn kind="primary" perm="run" onClick={() => nav('/decode/new')}>Decode nguồn mới</Btn>}>
    <div className="grid g2">
      <Card title="Phiên decode">{!db.decodes.length ? <Empty title="Chưa có phiên decode" /> : <div className="stack-sm">{db.decodes.map(d => <Link key={d.id} to={isVideo(d) ? `/decode/${d.id}` : `/decode/${d.id}/text`} className="list-item" style={{ color: 'inherit', textDecoration: 'none' }}><div className="row between"><b className="small">{d.sourceTitle}</b><Chip color={d.status === 'REVIEWED' ? 'green' : 'amber'}>{d.status === 'REVIEWED' ? 'Đã review' : 'Nháp'}</Chip></div><div className="small muted">{TYPE_LABEL[d.sourceType]} · {d.analysisType} · {fmtDate(d.createdAt)}</div></Link>)}</div>}</Card>
      <Card title="Công thức">{!db.formulas.length ? <Empty title="Chưa có công thức" /> : <div className="stack-sm">{db.formulas.map(f => { const v = f.versions[f.versions.length - 1]; return <Link key={f.id} to={`/decode/formulas/${f.id}`} className="list-item" style={{ color: 'inherit', textDecoration: 'none' }}><div className="row between"><b className="small">{f.name}</b><LifeChip s={v.status} /></div><div className="small muted">v{v.version} · {v.pattern.slice(0, 90)}</div></Link>; })}</div>}</Card>
    </div>
  </Page>;
}

const SAMPLE_TRANSCRIPT = `[00:00] Mẹ ơi, mai con đi cắm trại 2 ngày mà con sợ "tới" giữa chừng...
[00:03] Mẹ mở tủ, lấy ra một chiếc túi nhỏ màu hồng.
[00:08] "Mình cùng xem trong này có gì nhé" – mẹ bày từng món lên giường.
[00:15] Con hỏi: "Miếng dài với miếng ngắn khác nhau sao mẹ?"
[00:22] Mẹ giải thích: ngày nhẹ dùng miếng ngắn, ngày học dài dùng miếng dài hơn, ban đêm có thể dùng quần.
[00:35] Con cười: "Vậy con bỏ túi này vào ba lô là xong."
[00:40] Chữ trên màn hình: Chuẩn bị trước – lần đầu nhẹ nhàng hơn.`;

export function DecodeNew() {
  const nav = useNavigate(); const act = useAction(); const [sp] = useSearchParams();
  const [f, setF] = useState({ sourceTitle: sp.get('title') ?? '', sourceType: 'VIDEO' as DecodeRun['sourceType'], analysisType: 'Cấu trúc + cảm xúc', modalities: ['transcript'] as string[], rightsConfirmed: false, metrics: '', durationSec: '45', transcript: '' });
  const mods = ['transcript', 'frames', 'audio', 'on-screen text', 'metrics'];
  const submit = () => { const r = act(() => createDecode({ sourceTitle: f.sourceTitle, sourceType: f.sourceType, analysisType: f.analysisType, modalities: f.modalities, rightsConfirmed: f.rightsConfirmed, metrics: f.metrics || null, durationSec: f.durationSec ? Number(f.durationSec) : null, transcript: f.transcript }), 'Đã tạo phiên decode (nháp)'); if (r) nav(isVideo(r) ? `/decode/${r.id}` : `/decode/${r.id}/text`); };
  return <Page id="M04-01" title="Tiếp nhận nguồn Decode" desc="Nhập link/transcript/bài viết. DEMO không tải video, không chạy ASR/vision – chỉ phân tích văn bản bạn cung cấp; lớp thiếu modality ghi rõ “thiếu dữ liệu”.">
    <div className="split-2">
      <Card title="Nguồn"><div className="stack">
        <Field label="Tên nguồn" required><input value={f.sourceTitle} onChange={e => setF({ ...f, sourceTitle: e.target.value })} placeholder="VD: Video mẹ chuẩn bị đồ cắm trại cho con" /></Field>
        <div className="grid g2">
          <Field label="Loại nguồn"><Select value={f.sourceType} onChange={v => setF({ ...f, sourceType: v })} options={(Object.keys(TYPE_LABEL) as DecodeRun['sourceType'][]).map(k => ({ value: k, label: TYPE_LABEL[k] }))} /></Field>
          <Field label="Kiểu phân tích"><Select value={f.analysisType} onChange={v => setF({ ...f, analysisType: v })} options={['Cấu trúc + cảm xúc', 'Hook & giữ chân', 'Chuyển đổi', 'Toàn diện 16 lớp'].map(x => ({ value: x, label: x }))} /></Field>
        </div>
        <Field label="Modality có sẵn"><div className="row">{mods.map(m => <label key={m} className="row small"><input type="checkbox" checked={f.modalities.includes(m)} onChange={e => setF({ ...f, modalities: e.target.checked ? [...f.modalities, m] : f.modalities.filter(x => x !== m) })} />{m}</label>)}</div></Field>
        <div className="grid g2"><Field label="Thời lượng (giây)"><input type="number" value={f.durationSec} onChange={e => setF({ ...f, durationSec: e.target.value })} /></Field><Field label="Số liệu (nếu có)" help="Trống → không kết luận hiệu quả"><input value={f.metrics} onChange={e => setF({ ...f, metrics: e.target.value })} placeholder="VD: 120k view (nguồn: Kalodata 12/2026)" /></Field></div>
        <label className="row small"><input type="checkbox" checked={f.rightsConfirmed} onChange={e => setF({ ...f, rightsConfirmed: e.target.checked })} /> Tôi xác nhận có quyền dùng nguồn này để phân tích nội bộ (không tái bản)</label>
      </div></Card>
      <Card title="Transcript / nội dung" actions={<Btn sm kind="ghost" onClick={() => setF({ ...f, transcript: SAMPLE_TRANSCRIPT, sourceTitle: f.sourceTitle || 'Video mẫu: mẹ chuẩn bị túi cho con đi trại' })}>Dùng mẫu</Btn>}>
        <div className="stack"><textarea rows={14} value={f.transcript} onChange={e => setF({ ...f, transcript: e.target.value })} placeholder="[00:00] câu thoại… (timestamp [mm:ss] giúp tách segment)" />
          <div className="small muted">Timestamp chỉ lấy từ [mm:ss] bạn cung cấp – hệ thống không bịa mốc thời gian.</div>
          <Btn kind="primary" perm="run" disabledReason={!f.sourceTitle ? 'Cần tên nguồn' : !f.rightsConfirmed ? 'Cần xác nhận quyền dùng nguồn' : !f.transcript.trim() ? 'Cần nội dung văn bản' : null} onClick={submit}>Phân tích</Btn>
        </div>
      </Card>
    </div>
  </Page>;
}

function useDecode() {
  const { id } = useParams(); const db = useDB();
  if (id) ensureDecodeLayers(id); // idempotent: chỉ điền khi layer trống
  useEffect(() => { /* noop */ }, [id]);
  return db.decodes.find(d => d.id === id);
}
function DecodeActions({ d }: { d: DecodeRun }) {
  const act = useAction(); const nav = useNavigate();
  return <>
    <Btn perm="approve" disabledReason={d.status === 'REVIEWED' ? 'Đã review' : null} onClick={() => act(() => mutate(x => { x.decodes.find(y => y.id === d.id)!.status = 'REVIEWED'; audit('REVIEW_DECODE', 'decode_run', d.sourceTitle, 'OK', 'DRAFT', 'REVIEWED'); }), 'Đã đánh dấu review')}>Đánh dấu đã review</Btn>
    <Btn kind="primary" perm="edit" disabledReason={d.status !== 'REVIEWED' ? 'Cần review decode trước (FR-039)' : null} onClick={() => { const fm = act(() => extractFormulaFrom(d.id), 'Đã trích công thức (nháp)'); if (fm) nav(`/decode/formulas/${fm.id}`); }}>Trích công thức</Btn>
    <Btn onClick={() => download(`decode-${d.id}.json`, JSON.stringify(d, null, 2), 'application/json')}>Xuất JSON</Btn>
  </>;
}
function Layers({ d }: { d: DecodeRun }) {
  return <div className="table-wrap"><table className="t"><thead><tr><th>Lớp</th><th>Quan sát (observation)</th><th>Giả thuyết</th><th>Độ tin cậy</th></tr></thead><tbody>
    {d.layers.map(l => <tr key={l.name}><td><b>{l.name}</b></td><td className="small">{l.observed || '—'}{l.missing && <div><Chip color="gray">Thiếu: {l.missing}</Chip></div>}</td><td className="small" style={{ fontStyle: 'italic' }}>{l.hypothesis || '—'}</td><td><Chip color={CONF_COLOR[l.confidence]}>{l.confidence}</Chip></td></tr>)}
  </tbody></table></div>;
}

export function DecodeVideo() {
  const d = useDecode(); const [tab, setTab] = useState<'layers' | 'timeline' | 'limits'>('layers');
  if (!d) return <Page id="M04-02" title="Phân tích video 16 lớp"><Empty title="Không tìm thấy phiên decode" /></Page>;
  const dur = d.durationSec ?? Math.max(10, ...d.segments.map(s => s.endSec));
  return <Page id="M04-02" title="Phân tích video 16 lớp" desc={<>{d.sourceTitle} · {TYPE_LABEL[d.sourceType]} · modality: {d.modalities.join(', ')}</>} actions={<DecodeActions d={d} />}>
    {!d.metrics && <Alert kind="warn">Không có số liệu hiệu quả → không kết luận “vì sao video thắng”; mọi nhận định ở cột giả thuyết.</Alert>}
    <div className="split mt" style={{ gridTemplateColumns: '320px minmax(0,1fr)' }}>
      <Card title="Nguồn"><div className="placeholder-media" style={{ height: 300 }}>Video không được tải trong DEMO<br />({d.durationSec ?? '?'} giây)</div><pre className="small mt" style={{ whiteSpace: 'pre-wrap', maxHeight: 220, overflow: 'auto' }}>{d.transcript}</pre></Card>
      <div>
        <Tabs value={tab} onChange={setTab} tabs={[{ id: 'layers', label: `16 lớp (${d.layers.length})` }, { id: 'timeline', label: `Timeline (${d.segments.length})` }, { id: 'limits', label: 'Giới hạn' }]} />
        {tab === 'layers' && <Layers d={d} />}
        {tab === 'timeline' && (!d.segments.length ? <Empty title="Không có timestamp [mm:ss] trong transcript – không tạo segment" /> : <div className="stack-sm">
          <div className="timeline" style={{ position: 'relative', height: 26, background: 'var(--surface-2, #eef2ee)', borderRadius: 8 }}>{d.segments.map(s => <span key={s.id} title={s.observation} style={{ position: 'absolute', left: `${(s.startSec / dur) * 100}%`, width: `${Math.max(1, ((s.endSec - s.startSec) / dur) * 100)}%`, top: 3, bottom: 3, background: 'var(--primary)', opacity: .35, borderRadius: 6 }} />)}</div>
          {d.segments.map(s => <div key={s.id} className="list-item"><div className="row"><span className="mono small">{secToTc(s.startSec)}–{secToTc(s.endSec)}</span></div><div className="small"><b>Quan sát:</b> {s.observation}</div><div className="small muted"><i>Giả thuyết: {s.hypothesis}</i></div></div>)}
        </div>)}
        {tab === 'limits' && <ul className="small">{d.limitations.map((l, i) => <li key={i}>{l}</li>)}</ul>}
      </div>
    </div>
  </Page>;
}

export function DecodeText() {
  const d = useDecode();
  if (!d) return <Page id="M04-03" title="Giải mã bài viết/quảng cáo/chiến dịch"><Empty title="Không tìm thấy phiên decode" /></Page>;
  return <Page id="M04-03" title="Giải mã bài viết/quảng cáo/chiến dịch" desc={<>{d.sourceTitle} · {TYPE_LABEL[d.sourceType]}</>} actions={<DecodeActions d={d} />}>
    <div className="split-2">
      <Card title="Dàn ý nguồn (tách câu)">{!d.outline?.length ? <Empty title="Không có dàn ý" /> : <div className="stack-sm">{d.outline.map((o, i) => <div key={i} className="row" style={{ alignItems: 'flex-start' }}><Chip color={o.part === 'Hook' ? 'pink' : o.part === 'CTA' ? 'green' : o.part === 'Offer' ? 'amber' : o.part === 'Proof' ? 'blue' : 'gray'}>{o.part}</Chip><span className="small">{o.text}</span></div>)}</div>}</Card>
      <Card title="Các lớp phân tích"><Layers d={d} /></Card>
    </div>
    <Alert kind="info">Không tái sử dụng câu chữ nguồn trong nội dung Teenie – chỉ trích cấu trúc ở bước công thức.</Alert>
  </Page>;
}

export function FormulaLab() {
  const { id } = useParams(); const db = useDB(); const act = useAction(); const nav = useNavigate();
  const fm = db.formulas.find(f => f.id === id);
  const [edit, setEdit] = useState<FormulaVersion | null>(null);
  if (!fm) return <Page id="M04-04" title="Công thức & Skill Lab"><Empty title="Không tìm thấy công thức" /></Page>;
  const cur = fm.versions[fm.versions.length - 1];
  const skills = db.skills.filter(s => s.sourceFormulaId === fm.id);
  const origin = db.decodes.find(d => d.id === fm.originDecodeId);
  return <Page id="M04-04" title="Công thức & Skill Lab" desc={<>{fm.name}{origin && <> · từ <Link to={isVideo(origin) ? `/decode/${origin.id}` : `/decode/${origin.id}/text`}>{origin.sourceTitle}</Link></>}</>}
    actions={<><Btn perm="edit" onClick={() => setEdit(structuredClone(cur))}>Sửa → phiên bản mới</Btn><Btn kind="primary" perm="edit" onClick={() => { const sk = act(() => createSkillFromFormula(fm.id), 'Đã tạo skill nháp từ công thức'); void sk; }}>Tạo skill từ công thức</Btn></>}>
    <div className="split-2">
      <Card title={<div className="row"><h3 style={{ margin: 0 }}>v{cur.version}</h3><LifeChip s={cur.status} /></div>}>
        <div className="stack small">
          <div><div className="muted">Mẫu (pattern)</div><b>{cur.pattern}</b></div>
          <div><div className="muted">Biến</div>{cur.variables.map(v => <Chip key={v} color="lav">{v}</Chip>)}</div>
          <div><div className="muted">Ràng buộc</div><ul>{cur.constraints.map((c, i) => <li key={i}>{c}</li>)}</ul></div>
          <div><div className="muted">Anti-pattern</div><ul>{cur.antiPatterns.map((c, i) => <li key={i}>{c}</li>)}</ul></div>
          <div><div className="muted">Counterexample</div>{cur.counterexample || <Chip color="red">Thiếu – không thể tạo skill</Chip>}</div>
          <div><div className="muted">Ví dụ áp dụng (Teenie)</div>{cur.example}</div>
          <div className="muted">Nguồn: {cur.sourceRefs.join(', ')}</div>
          {cur.status !== 'APPROVED_ACTIVE' && <Btn perm="approve" onClick={() => act(() => mutate(d => { const f = d.formulas.find(x => x.id === fm.id)!; f.versions.forEach(v => { if (v.status === 'APPROVED_ACTIVE') v.status = 'RETIRED'; }); f.versions[f.versions.length - 1].status = 'APPROVED_ACTIVE'; audit('APPROVE_FORMULA', 'formula', `${fm.name} v${cur.version}`); }), 'Đã duyệt công thức')}>Duyệt công thức</Btn>}
        </div>
        <div className="mt"><b className="small">Lịch sử</b>{[...fm.versions].reverse().map(v => <div key={v.version} className="small row"><span>v{v.version}</span><LifeChip s={v.status} /></div>)}</div>
      </Card>
      <Card title="Skill dùng công thức này">
        {!skills.length ? <Empty title="Chưa có skill">Tạo skill rồi chạy eval golden set (10 case).</Empty> : <div className="stack">{skills.map(s => <div key={s.id} className="list-item"><div className="row between"><b>{s.name} v{s.version}</b><LifeChip s={s.status} /></div>
          {s.evalResult ? <div className="small mt-s">Eval: {s.evalResult.passed}/{s.evalResult.total} · critical {s.evalResult.criticalFailures} · {s.evalResult.latencyMs} ms<Bar value={s.evalResult.passed} max={s.evalResult.total} color={s.evalResult.criticalFailures ? 'red' : ''} /></div> : <div className="small muted">Chưa eval</div>}
          <div className="row mt-s">
            <Btn sm perm="edit" onClick={() => act(() => evaluateSkill(s.id), 'Đã chạy eval')}>Chạy eval</Btn>
            {s.status === 'DRAFT' && <Btn sm perm="edit" disabledReason={!s.evalResult ? 'Chạy eval trước' : null} onClick={() => act(() => submitSkill(s.id), 'Đã gửi duyệt')}>Gửi duyệt</Btn>}
            {s.status === 'REVIEW_PENDING' && <Btn sm kind="primary" perm="approve" onClick={() => act(() => activateSkill(s.id), 'Đã kích hoạt skill')}>Kích hoạt (Owner)</Btn>}
            <Btn sm kind="ghost" onClick={() => nav('/analytics/skills')}>Skill Lab</Btn>
          </div></div>)}</div>}
      </Card>
    </div>
    {edit && <Modal title={`Phiên bản mới v${cur.version + 1}`} wide onClose={() => setEdit(null)} footer={<><Btn onClick={() => setEdit(null)}>Hủy</Btn><Btn kind="primary" disabledReason={!edit.counterexample.trim() ? 'Cần counterexample' : null} onClick={() => { act(() => mutate(d => { const f = d.formulas.find(x => x.id === fm.id)!; f.versions.push({ ...edit, version: cur.version + 1, status: 'DRAFT' }); audit('NEW_FORMULA_VERSION', 'formula', `${fm.name} v${cur.version + 1}`); }), 'Đã tạo phiên bản công thức mới'); setEdit(null); }}>Lưu</Btn></>}>
      <div className="stack">
        <Field label="Pattern"><textarea value={edit.pattern} onChange={e => setEdit({ ...edit, pattern: e.target.value })} /></Field>
        <Field label="Biến (phân tách dấu phẩy)"><input value={edit.variables.join(', ')} onChange={e => setEdit({ ...edit, variables: e.target.value.split(',').map(s => s.trim()).filter(Boolean) })} /></Field>
        <Field label="Ràng buộc (mỗi dòng 1)"><textarea value={edit.constraints.join('\n')} onChange={e => setEdit({ ...edit, constraints: e.target.value.split('\n').filter(Boolean) })} /></Field>
        <Field label="Counterexample" required><textarea value={edit.counterexample} onChange={e => setEdit({ ...edit, counterexample: e.target.value })} /></Field>
      </div>
    </Modal>}
  </Page>;
}
export const _uid = uid;
