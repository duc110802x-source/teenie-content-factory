import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useDB, mutate, audit, validateInsight } from '../domain/store';
import type { Insight, PersonaCode } from '../domain/types';
import { Page, Card, Btn, Field, Chip, Alert, Empty, Tabs, Modal, useAction, Select, LifeChip } from '../ui/kit';
import { fmtDate, uid, PERSONA_LABEL, F_LABEL } from '../domain/util';

const ST: Record<Insight['status'], [string, string]> = { UNVERIFIED: ['Giả thuyết', 'amber'], VERIFIED: ['Đã kiểm chứng', 'green'], REJECTED: ['Bác bỏ', 'red'], INCONCLUSIVE: ['Chưa đủ dữ liệu', 'gray'] };
const TYPE_LABEL: Record<Insight['type'], string> = { PAIN: 'Nỗi đau', DESIRE: 'Mong muốn', OBJECTION: 'Rào cản', TRIGGER: 'Kích hoạt' };

export function Personas() {
  const db = useDB(); const [code, setCode] = useState<PersonaCode>('A');
  const p = db.personas.find(x => x.code === code)!;
  const stages = Object.keys(p.journey);
  return <Page id="M05-01" title="Persona & Customer Journey" desc="Persona tổng hợp – không chứa dữ liệu cá nhân. Teen (B) không là đối tượng quảng cáo trả tiền.">
    <Tabs value={code} onChange={setCode} tabs={db.personas.map(x => ({ id: x.code, label: `${x.code} · ${x.name}` }))} />
    <div className="split-2">
      <Card title={p.name} actions={<LifeChip s={p.status} />}>
        <p className="small">{p.description}</p>
        <div className="grid g2 small">
          <div><b>Mục tiêu</b><ul>{p.goals.map((g, i) => <li key={i}>{g}</li>)}</ul></div>
          <div><b>Rào cản</b><ul>{p.barriers.map((g, i) => <li key={i}>{g}</li>)}</ul></div>
          <div><b>Điểm chạm</b><div>{p.touchpoints.map(t => <Chip key={t} color="outline">{t}</Chip>)}</div></div>
          <div><b>Tuyến F chính</b><div>{p.mainF.map(f => <Chip key={f} color="lav">{F_LABEL[f]}</Chip>)}</div></div>
        </div>
        <div className="small mt"><b>CTA phù hợp:</b> {p.cta}</div>
        <Alert kind="warn">{p.privacy}</Alert>
      </Card>
      <Card title="Hành trình khách hàng">
        <div className="table-wrap"><table className="t"><thead><tr>{stages.map(s => <th key={s}>{s}</th>)}</tr></thead><tbody><tr>{stages.map(s => <td key={s} className="small" style={{ verticalAlign: 'top' }}><ul style={{ paddingLeft: 16, margin: 0 }}>{p.journey[s].map((x, i) => <li key={i}>{x}</li>)}</ul></td>)}</tr></tbody></table></div>
        <div className="mt small"><b>Insight liên quan:</b> {db.insights.filter(i => i.persona === code).map(i => <Link key={i.id} to={`/insights/${i.id}`} style={{ marginRight: 8 }}>{i.theme}</Link>)}</div>
      </Card>
    </div>
  </Page>;
}

export function Insights() {
  const db = useDB(); const act = useAction(); const nav = useNavigate();
  const [persona, setPersona] = useState<'ALL' | PersonaCode>('ALL');
  const [status, setStatus] = useState<'ALL' | Insight['status']>('ALL');
  const [add, setAdd] = useState(false);
  const [f, setF] = useState({ theme: '', persona: 'A' as PersonaCode, type: 'PAIN' as Insight['type'], situation: '', hypothesis: '', obs: [] as string[] });
  const list = db.insights.filter(i => (persona === 'ALL' || i.persona === persona) && (status === 'ALL' || i.status === status)).sort((a, b) => Number(b.pinned) - Number(a.pinned));
  return <Page id="M05-02" title="Kho insight & phản hồi" desc="Mỗi insight liên kết quan sát gốc; chưa kiểm chứng = giả thuyết. Không dùng insight bị bác bỏ cho brief." actions={<Btn kind="primary" perm="edit" onClick={() => setAdd(true)}>Tạo insight</Btn>}>
    <div className="row mb">
      <Select value={persona} onChange={setPersona} options={[{ value: 'ALL', label: 'Mọi persona' }, ...(['A', 'B', 'C'] as PersonaCode[]).map(p => ({ value: p, label: `${p} · ${PERSONA_LABEL[p]}` }))]} />
      <Select value={status} onChange={setStatus} options={[{ value: 'ALL', label: 'Mọi trạng thái' }, ...(Object.keys(ST) as Insight['status'][]).map(s => ({ value: s, label: ST[s][0] }))]} />
    </div>
    <div className="split" style={{ gridTemplateColumns: 'minmax(0,1fr) 340px' }}>
      <div className="stack-sm">{!list.length ? <Card><Empty title="Không có insight" /></Card> : list.map(i => <Card key={i.id} className="clickable" style={{ cursor: 'pointer' }}>
        <div onClick={() => nav(`/insights/${i.id}`)}>
          <div className="row between"><div className="row">{i.pinned && <span title="Đã ghim">📌</span>}<b>{i.theme}</b></div><Chip color={ST[i.status][1]}>{ST[i.status][0]}</Chip></div>
          <div className="small muted">{PERSONA_LABEL[i.persona]} · {TYPE_LABEL[i.type]} · {i.observationIds.length} quan sát · mẫu {i.sample ?? 'N/A'} · cụm “{i.clusterLabel}”</div>
          <div className="small mt-s"><i>{i.hypothesis}</i></div>
        </div>
        <div className="row mt-s"><Btn sm perm="edit" onClick={() => act(() => mutate(d => { const x = d.insights.find(y => y.id === i.id)!; x.pinned = !x.pinned; audit('PIN_INSIGHT', 'insight', x.theme); }))}>{i.pinned ? 'Bỏ ghim' : 'Ghim'}</Btn></div>
      </Card>)}</div>
      <Card title={`Quan sát gần đây (${db.observations.length})`}><div className="stack-sm" style={{ maxHeight: 560, overflow: 'auto' }}>{db.observations.slice(0, 30).map(o => <div key={o.id} className="list-item"><div className="row"><Chip color={o.kind === 'OBSERVATION' ? 'blue' : 'amber'}>{o.kind === 'OBSERVATION' ? 'Quan sát' : 'Giả thuyết'}</Chip><Chip>{o.category}</Chip><span className="small muted">{o.persona}</span></div><div className="small">{o.text}</div></div>)}</div></Card>
    </div>
    {add && <Modal title="Tạo insight (giả thuyết)" wide onClose={() => setAdd(false)} footer={<><Btn onClick={() => setAdd(false)}>Hủy</Btn><Btn kind="primary" disabledReason={!f.theme || !f.hypothesis ? 'Cần chủ đề và giả thuyết' : !f.obs.length ? 'Liên kết ≥1 quan sát gốc' : null} onClick={() => { act(() => mutate(d => { d.insights.unshift({ id: uid('in'), persona: f.persona, type: f.type, theme: f.theme, situation: f.situation, hypothesis: f.hypothesis, status: 'UNVERIFIED', sample: null, observationIds: f.obs, clusterLabel: 'Thủ công', pillar: '', pinned: false, validations: [] }); audit('CREATE_INSIGHT', 'insight', f.theme, 'OK', undefined, 'UNVERIFIED'); }), 'Đã tạo insight ở trạng thái giả thuyết'); setAdd(false); }}>Lưu</Btn></>}>
      <div className="stack">
        <div className="grid g3"><Field label="Chủ đề" required><input value={f.theme} onChange={e => setF({ ...f, theme: e.target.value })} /></Field><Field label="Persona"><Select value={f.persona} onChange={v => setF({ ...f, persona: v })} options={(['A', 'B', 'C'] as PersonaCode[]).map(p => ({ value: p, label: PERSONA_LABEL[p] }))} /></Field><Field label="Loại"><Select value={f.type} onChange={v => setF({ ...f, type: v })} options={(Object.keys(TYPE_LABEL) as Insight['type'][]).map(t => ({ value: t, label: TYPE_LABEL[t] }))} /></Field></div>
        <Field label="Tình huống"><input value={f.situation} onChange={e => setF({ ...f, situation: e.target.value })} /></Field>
        <Field label="Giả thuyết" required><textarea value={f.hypothesis} onChange={e => setF({ ...f, hypothesis: e.target.value })} /></Field>
        <Field label="Quan sát gốc"><div className="stack-sm" style={{ maxHeight: 200, overflow: 'auto' }}>{db.observations.map(o => <label key={o.id} className="row small"><input type="checkbox" checked={f.obs.includes(o.id)} onChange={e => setF({ ...f, obs: e.target.checked ? [...f.obs, o.id] : f.obs.filter(x => x !== o.id) })} />{o.text.slice(0, 110)}</label>)}</div></Field>
      </div>
    </Modal>}
  </Page>;
}

export function InsightDetail() {
  const { id } = useParams(); const db = useDB(); const act = useAction(); const nav = useNavigate();
  const ins = db.insights.find(i => i.id === id);
  const [v, setV] = useState({ period: new Date().toISOString().slice(0, 7), method: 'Khảo sát nhanh trên nhóm phụ huynh', sample: '', decision: 'VERIFIED' as 'VERIFIED' | 'REJECTED', reason: '' });
  if (!ins) return <Page id="M05-03" title="Kiểm chứng insight và tạo brief"><Empty title="Không tìm thấy insight" /></Page>;
  const obs = db.observations.filter(o => ins.observationIds.includes(o.id));
  const briefs = db.briefs.filter(b => b.insightIds.includes(ins.id));
  return <Page id="M05-03" title="Kiểm chứng insight và tạo brief" desc={<>{ins.theme} · <Chip color={ST[ins.status][1]}>{ST[ins.status][0]}</Chip></>}
    actions={<Btn kind="primary" perm="edit" disabledReason={ins.status === 'REJECTED' ? 'Insight đã bị bác bỏ' : null} onClick={() => nav(`/briefs/new?insight=${ins.id}`)}>Tạo brief từ insight</Btn>}>
    {ins.status !== 'VERIFIED' && <Alert kind="warn">Insight chưa kiểm chứng – brief dùng nó sẽ ghi rõ “giả thuyết”.</Alert>}
    <div className="split-2 mt">
      <Card title="Nội dung insight"><div className="stack small">
        <div><span className="muted">Persona:</span> {PERSONA_LABEL[ins.persona]} · <span className="muted">Loại:</span> {TYPE_LABEL[ins.type]}</div>
        <div><span className="muted">Tình huống:</span> {ins.situation}</div>
        <div><span className="muted">Giả thuyết:</span> <i>{ins.hypothesis}</i></div>
        <div><b>Quan sát gốc ({obs.length})</b>{obs.map(o => <div key={o.id} className="list-item"><Chip color="blue">Quan sát</Chip> {o.text}<div className="muted">{o.sourceId} · {fmtDate(o.createdAt)}</div></div>)}</div>
        <div><b>Brief đã dùng:</b> {briefs.length ? briefs.map(b => <Link key={b.id} to={`/briefs/${b.id}`} style={{ marginRight: 8 }}>{b.code}</Link>) : 'Chưa có'}</div>
      </div></Card>
      <Card title="Kiểm chứng"><div className="stack">
        <div className="grid g2"><Field label="Kỳ"><input value={v.period} onChange={e => setV({ ...v, period: e.target.value })} /></Field><Field label="Cỡ mẫu" help="< 30 → Chưa đủ dữ liệu"><input type="number" value={v.sample} onChange={e => setV({ ...v, sample: e.target.value })} /></Field></div>
        <Field label="Phương pháp"><input value={v.method} onChange={e => setV({ ...v, method: e.target.value })} /></Field>
        <Field label="Kết luận"><Select value={v.decision} onChange={x => setV({ ...v, decision: x })} options={[{ value: 'VERIFIED', label: 'Xác nhận' }, { value: 'REJECTED', label: 'Bác bỏ' }]} /></Field>
        <Field label="Lý do" required><textarea value={v.reason} onChange={e => setV({ ...v, reason: e.target.value })} /></Field>
        <Btn kind="primary" perm="edit" disabledReason={v.reason.trim().length < 5 ? 'Cần lý do (≥5 ký tự)' : null} onClick={() => act(() => validateInsight(ins.id, v.period, v.method, v.sample === '' ? null : Number(v.sample), v.decision, v.reason), 'Đã ghi kết quả kiểm chứng')}>Ghi kết quả</Btn>
        <b className="small">Lịch sử kiểm chứng</b>
        {!ins.validations.length ? <div className="small muted">Chưa có</div> : ins.validations.map(x => <div key={x.id} className="list-item small"><div className="row between"><Chip color={ST[x.result][1]}>{ST[x.result][0]}</Chip><span className="muted">{fmtDate(x.at, true)}</span></div>{x.method} · mẫu {x.sample ?? 'N/A'} · {x.period}<div>{x.reason}</div></div>)}
      </div></Card>
    </div>
  </Page>;
}
