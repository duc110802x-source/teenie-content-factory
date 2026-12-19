import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDB, mutate, audit, genIdeas, setIdeaStatus, genHooks } from '../domain/store';
import type { Idea, FLine, PersonaCode, HookItem } from '../domain/types';
import { Page, Card, Btn, Field, Chip, Alert, Empty, Modal, useAction, Select, Bar, Confirm } from '../ui/kit';
import { F_LABEL, PERSONA_LABEL, download, toCsv } from '../domain/util';

const KIND_LABEL: Record<Idea['kind'], string> = { IDEA: 'Ý tưởng', BIG_IDEA: 'Big idea', STORY: 'Câu chuyện (hư cấu)', TREND: 'Bắt trend' };
const IST: Record<Idea['status'], [string, string]> = { NEW: ['Mới', 'gray'], SELECTED: ['Đã chọn', 'green'], REJECTED: ['Loại', 'red'], SENT: ['Đã chuyển brief', 'blue'] };

export function Ideas() {
  const db = useDB(); const act = useAction(); const nav = useNavigate();
  const [f, setF] = useState({ briefId: '', f: 'F1' as FLine, persona: 'A' as PersonaCode, pillarId: db.pillars[0]?.id ?? '', count: 6, kind: 'IDEA' as Idea['kind'] });
  const [st, setSt] = useState<'ALL' | Idea['status']>('ALL');
  const [ovr, setOvr] = useState<Idea | null>(null);
  const list = db.ideas.filter(i => st === 'ALL' || i.status === st);
  return <Page id="M07-01" title="Idea Factory" desc="Sinh ý tưởng theo tuyến F/persona/trụ cột; chấm điểm minh bạch; phát hiện trùng gần (≥70%) cần lý do override.">
    <Card title="Sinh ý tưởng"><div className="grid g4">
      <Field label="Brief (tùy chọn)"><Select value={f.briefId} onChange={v => { const b = db.briefs.find(x => x.id === v); setF({ ...f, briefId: v, ...(b ? { f: b.mainF, persona: b.persona, pillarId: b.pillarId } : {}) }); }} options={[{ value: '', label: '— Không —' }, ...db.briefs.map(b => ({ value: b.id, label: `${b.code} · ${b.keyMessage.slice(0, 40)}` }))]} /></Field>
      <Field label="Tuyến F"><Select value={f.f} onChange={v => setF({ ...f, f: v })} options={(['F1', 'F2', 'F3'] as FLine[]).map(x => ({ value: x, label: F_LABEL[x] }))} /></Field>
      <Field label="Persona"><Select value={f.persona} onChange={v => setF({ ...f, persona: v })} options={(['A', 'B', 'C'] as PersonaCode[]).map(p => ({ value: p, label: PERSONA_LABEL[p] }))} /></Field>
      <Field label="Trụ cột"><Select value={f.pillarId} onChange={v => setF({ ...f, pillarId: v })} options={db.pillars.map(p => ({ value: p.id, label: `${p.code} ${p.title}` }))} /></Field>
      <Field label="Loại"><Select value={f.kind} onChange={v => setF({ ...f, kind: v })} options={(Object.keys(KIND_LABEL) as Idea['kind'][]).map(k => ({ value: k, label: KIND_LABEL[k] }))} /></Field>
      <Field label="Số lượng (1–20)"><input type="number" min={1} max={20} value={f.count} onChange={e => setF({ ...f, count: Number(e.target.value) })} /></Field>
    </div>
      {f.kind === 'STORY' && <Alert kind="info">Câu chuyện hư cấu sẽ được gắn nhãn “Nhân vật/tình huống minh họa” – không trình bày như trải nghiệm có thật.</Alert>}
      <div className="row mt"><Btn kind="primary" perm="run" onClick={() => act(() => genIdeas(f.briefId || null, f.f, f.persona, f.pillarId, f.count, f.kind), `Đã sinh ${f.count} ý tưởng (mock provider, 0₫)`)}>Sinh ý tưởng</Btn><Btn onClick={() => nav('/ideas/review')}>So sánh & chấm</Btn></div>
    </Card>
    <div className="row mt mb"><Select value={st} onChange={setSt} options={[{ value: 'ALL', label: 'Mọi trạng thái' }, ...(Object.keys(IST) as Idea['status'][]).map(s => ({ value: s, label: IST[s][0] }))]} /><span className="small muted">{list.length} ý tưởng</span></div>
    {!list.length ? <Card><Empty title="Chưa có ý tưởng" /></Card> : <div className="grid g3">{list.map(i => <Card key={i.id}>
      <div className="row between"><Chip color="lav">{KIND_LABEL[i.kind]}</Chip><Chip color={IST[i.status][1]}>{IST[i.status][0]}</Chip></div>
      <b className="mt-s" style={{ display: 'block' }}>{i.title}</b>
      <div className="small muted">{i.angle}</div>
      <div className="small mt-s"><i>{i.hypothesis}</i></div>
      {i.fiction && <Chip color="pink">Nhân vật minh họa</Chip>}
      {i.duplicateOf && <Alert kind="warn">Trùng gần với “{i.duplicateOf}”{i.overrideReason ? ` – override: ${i.overrideReason}` : ''}</Alert>}
      {i.score && <div className="small mt-s">Điểm {i.score.total}/100<Bar value={i.score.total} /><div className="muted">{i.score.explain}</div></div>}
      <div className="row mt-s">
        <Btn sm kind="primary" perm="edit" disabledReason={i.status === 'SELECTED' ? 'Đã chọn' : null} onClick={() => i.duplicateOf ? setOvr(i) : act(() => setIdeaStatus(i.id, 'SELECTED'), 'Đã chọn')}>Chọn</Btn>
        <Btn sm perm="edit" disabledReason={i.status === 'REJECTED' ? 'Đã loại' : null} onClick={() => act(() => setIdeaStatus(i.id, 'REJECTED'))}>Loại</Btn>
        <Btn sm perm="edit" disabledReason={i.status !== 'SELECTED' ? 'Chọn trước' : null} onClick={() => { act(() => setIdeaStatus(i.id, 'SENT')); nav(`/briefs/new`); }}>→ Brief</Btn>
      </div>
    </Card>)}</div>}
    {ovr && <Confirm title="Override trùng lặp" body={<p>Ý tưởng “{ovr.title}” trùng gần với “{ovr.duplicateOf}”. Nhập lý do để vẫn chọn (ghi audit).</p>} confirmText="Vẫn chọn" requireReason onConfirm={r => act(() => setIdeaStatus(ovr.id, 'SELECTED', r), 'Đã chọn với lý do override')} onClose={() => setOvr(null)} />}
  </Page>;
}

export function Hooks() {
  const db = useDB(); const act = useAction();
  const [f, setF] = useState({ f: 'F1' as FLine, persona: 'A' as PersonaCode, type: 'HOOK' as HookItem['type'], count: 8, channel: 'TikTok' });
  const [onlySaved, setOnlySaved] = useState(false);
  const list = db.hooks.filter(h => !onlySaved || h.saved);
  return <Page id="M07-02" title="Hook, tiêu đề & CTA" desc="Hook 3 giây kèm visual cue; CTA không ép mua, không dọa nạt; không body-shaming." actions={<Btn onClick={() => download('hooks.csv', toCsv([['type', 'text', 'visualCue', 'channel', 'tone', 'saved'], ...list.map(h => [h.type, h.text, h.visualCue, h.channel, h.tone, h.saved ? 'yes' : 'no'])]), 'text/csv;charset=utf-8')}>Xuất CSV</Btn>}>
    <Card><div className="grid g4">
      <Field label="Loại"><Select value={f.type} onChange={v => setF({ ...f, type: v })} options={[{ value: 'HOOK', label: 'Hook 3 giây' }, { value: 'HEADLINE', label: 'Tiêu đề' }, { value: 'CTA', label: 'CTA' }]} /></Field>
      <Field label="Tuyến F"><Select value={f.f} onChange={v => setF({ ...f, f: v })} options={(['F1', 'F2', 'F3'] as FLine[]).map(x => ({ value: x, label: x }))} /></Field>
      <Field label="Persona"><Select value={f.persona} onChange={v => setF({ ...f, persona: v })} options={(['A', 'B', 'C'] as PersonaCode[]).map(p => ({ value: p, label: PERSONA_LABEL[p] }))} /></Field>
      <Field label="Kênh"><Select value={f.channel} onChange={v => setF({ ...f, channel: v })} options={['TikTok', 'Facebook', 'YouTube', 'Website'].map(x => ({ value: x, label: x }))} /></Field>
    </div><div className="row mt"><Btn kind="primary" perm="run" onClick={() => act(() => genHooks(f.f, f.persona, f.type, f.count, f.channel), 'Đã sinh')}>Sinh {f.count}</Btn><label className="row small"><input type="checkbox" checked={onlySaved} onChange={e => setOnlySaved(e.target.checked)} />Chỉ đã lưu</label></div></Card>
    {!list.length ? <Card className="mt"><Empty title="Chưa có hook" /></Card> : <div className="table-wrap mt"><table className="t"><thead><tr><th>Loại</th><th>Nội dung</th><th>Visual cue</th><th>Kênh</th><th>Tone</th><th>Hiệu quả</th><th></th></tr></thead><tbody>
      {list.map(h => <tr key={h.id}><td><Chip>{h.type}</Chip></td><td><b>{h.text}</b></td><td className="small">{h.visualCue}</td><td>{h.channel}</td><td className="small">{h.tone}</td><td className="small muted">{h.metricNote ?? 'N/A (chưa có số liệu)'}</td>
        <td><div className="row"><Btn sm perm="edit" onClick={() => act(() => mutate(d => { const x = d.hooks.find(y => y.id === h.id)!; x.saved = !x.saved; audit('SAVE_HOOK', 'hook', x.text.slice(0, 40)); }))}>{h.saved ? '★ Bỏ lưu' : '☆ Lưu'}</Btn><Btn sm kind="ghost" onClick={() => navigator.clipboard?.writeText(h.text)}>Sao chép</Btn></div></td></tr>)}
    </tbody></table></div>}
  </Page>;
}

export function IdeaReview() {
  const db = useDB(); const act = useAction();
  const cand = db.ideas.filter(i => i.score && i.status !== 'REJECTED');
  const [sel, setSel] = useState<string[]>(cand.slice(0, 3).map(i => i.id));
  const [w, setW] = useState({ fit: 30, source: 20, novelty: 20, feasibility: 20, risk: 10 });
  const picked = cand.filter(i => sel.includes(i.id));
  const wTot = Object.values(w).reduce((a, b) => a + b, 0) || 1;
  const weighted = (i: Idea) => i.score ? Math.round((i.score.fit * w.fit + i.score.source * w.source + i.score.novelty * w.novelty + i.score.feasibility * w.feasibility + i.score.risk * w.risk) / wTot) : 0;
  const crit: [keyof typeof w, string][] = [['fit', 'Phù hợp DNA/brief'], ['source', 'Có nguồn insight'], ['novelty', 'Mới lạ'], ['feasibility', 'Khả thi sản xuất'], ['risk', 'An toàn (rủi ro thấp)']];
  const [open, setOpen] = useState(false);
  return <Page id="M07-03" title="Chấm và so sánh ý tưởng" desc="Chọn 2–4 ý tưởng để so sánh; trọng số chỉnh được, điểm giải thích được. Không có điểm “dự đoán viral”.">
    <div className="split" style={{ gridTemplateColumns: '300px minmax(0,1fr)' }}>
      <Card title="Ứng viên"><div className="stack-sm" style={{ maxHeight: 520, overflow: 'auto' }}>{!cand.length ? <Empty title="Chưa có ý tưởng có điểm" /> : cand.map(i => <label key={i.id} className="row small"><input type="checkbox" checked={sel.includes(i.id)} disabled={!sel.includes(i.id) && sel.length >= 4} onChange={e => setSel(e.target.checked ? [...sel, i.id] : sel.filter(x => x !== i.id))} />{i.title}</label>)}</div>
        <b className="small mt" style={{ display: 'block' }}>Trọng số</b>{crit.map(([k, l]) => <Field key={k} label={`${l}: ${w[k]}`}><input type="range" min={0} max={50} value={w[k]} onChange={e => setW({ ...w, [k]: Number(e.target.value) })} /></Field>)}
      </Card>
      <Card title="So sánh">{picked.length < 2 ? <Empty title="Chọn ít nhất 2 ý tưởng" /> : <div className="table-wrap"><table className="t"><thead><tr><th>Tiêu chí</th>{picked.map(i => <th key={i.id}>{i.title.slice(0, 40)}</th>)}</tr></thead><tbody>
        {crit.map(([k, l]) => <tr key={k}><td>{l}</td>{picked.map(i => <td key={i.id}>{i.score![k]}<Bar value={i.score![k]} /></td>)}</tr>)}
        <tr><td><b>Điểm theo trọng số</b></td>{picked.map(i => <td key={i.id}><b>{weighted(i)}</b></td>)}</tr>
        <tr><td>Trùng lặp</td>{picked.map(i => <td key={i.id} className="small">{i.duplicateOf ? `⚠ ${i.duplicateOf}` : '—'}</td>)}</tr>
        <tr><td>Giải thích</td>{picked.map(i => <td key={i.id} className="small muted">{i.score!.explain}</td>)}</tr>
        <tr><td></td>{picked.map(i => <td key={i.id}><Btn sm kind="primary" perm="edit" disabledReason={i.status === 'SELECTED' ? 'Đã chọn' : i.duplicateOf ? 'Trùng – chọn ở Idea Factory kèm lý do' : null} onClick={() => act(() => setIdeaStatus(i.id, 'SELECTED'), 'Đã chọn')}>Chọn</Btn></td>)}</tr>
      </tbody></table></div>}
        <Btn className="mt" kind="ghost" onClick={() => setOpen(true)}>Cách tính điểm</Btn>
      </Card>
    </div>
    {open && <Modal title="Cách tính điểm" onClose={() => setOpen(false)}><ul className="small"><li>Phù hợp: khớp tuyến F/persona/trụ cột và voice.</li><li>Nguồn: có insight/observation liên kết.</li><li>Mới lạ: 100 − độ trùng Jaccard với kho hiện có.</li><li>Khả thi: không cần tài sản chưa có quyền.</li><li>An toàn: không chạm claim cấm/nhạy cảm trẻ em.</li></ul><p className="small muted">Điểm là heuristic định hướng – không dự đoán view/doanh thu.</p></Modal>}
  </Page>;
}
