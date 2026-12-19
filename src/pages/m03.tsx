import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDB, mutate, audit, can } from '../domain/store';
import type { ResearchItem, Observation, PersonaCode } from '../domain/types';
import { Page, Card, Btn, Field, Chip, Alert, Empty, Tabs, Drawer, Modal, useAction, Select, DemoNote, Kpi } from '../ui/kit';
import { fmtDate, num, pct, uid, ratio, validateSourceUrl, validateUpload, parseCsv, redactPII, download, PERSONA_LABEL, hash } from '../domain/util';
import { clusterObservations } from '../domain/ai';

const KIND_LABEL: Record<ResearchItem['kind'], string> = { TREND: 'Xu hướng', KEYWORD: 'Từ khóa', COMPETITOR: 'Đối thủ', VIDEO: 'Video', VIRAL: 'Viral' };

export function Research() {
  const db = useDB(); const act = useAction();
  const [kind, setKind] = useState<'ALL' | ResearchItem['kind']>('ALL');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<ResearchItem | null>(null);
  const [add, setAdd] = useState(false);
  const [f, setF] = useState({ title: '', channel: 'TikTok', kind: 'TREND' as ResearchItem['kind'], url: '', keyword: '' });
  const [urlErr, setUrlErr] = useState<string | null>(null);
  const rows = db.research.filter(r => (kind === 'ALL' || r.kind === kind) && (!q || (r.title + (r.keyword ?? '')).toLowerCase().includes(q.toLowerCase())));
  const growth = (r: ResearchItem) => r.views !== null && r.prevViews ? ratio(r.views - r.prevViews, r.prevViews) : null;
  return <Page id="M03-01" title="Radar thị trường" desc={<>Xu hướng, từ khóa, đối thủ và video tham khảo. Mọi số liệu có provenance; thiếu dữ liệu hiển thị N/A. <DemoNote /></>} actions={<Btn kind="primary" perm="edit" onClick={() => setAdd(true)}>Thêm nguồn</Btn>}>
    <Alert kind="info">Kalodata/TikTok chưa kết nối API – dữ liệu là bản nhập tay/CSV minh họa. Không crawl trái điều khoản; không tự suy GMV đối thủ.</Alert>
    <div className="row mt mb"><Tabs value={kind} onChange={setKind} tabs={[{ id: 'ALL', label: 'Tất cả' }, ...(Object.keys(KIND_LABEL) as ResearchItem['kind'][]).map(k => ({ id: k, label: KIND_LABEL[k] }))]} /><input placeholder="Tìm chủ đề/từ khóa…" value={q} onChange={e => setQ(e.target.value)} style={{ maxWidth: 260 }} /></div>
    {!rows.length ? <Card><Empty title="Không có nguồn phù hợp bộ lọc" /></Card> :
      <div className="table-wrap"><table className="t"><thead><tr><th>Loại</th><th>Chủ đề</th><th>Kênh</th><th className="num">Lượt xem</th><th className="num">Tăng trưởng</th><th className="num">GMV</th><th>Kỳ</th><th>Nguồn</th><th></th></tr></thead><tbody>
        {rows.map(r => <tr key={r.id} className="clickable" onClick={() => setSel(r)}><td><Chip color="lav">{KIND_LABEL[r.kind]}</Chip></td><td><b>{r.title}</b>{r.keyword && <div className="small muted">#{r.keyword}{r.intent ? ` · ý định ${r.intent}` : ''}</div>}</td><td>{r.channel}</td><td className="num">{num(r.views)}</td><td className="num">{pct(growth(r))}</td><td className="num">{r.gmvVnd === null ? 'N/A' : num(r.gmvVnd)}</td><td className="small">{r.period}</td><td className="small muted">{r.provenance}</td><td>{r.savedAt ? <Chip color="green">Đã lưu</Chip> : null}</td></tr>)}
      </tbody></table></div>}
    {sel && <Drawer title={sel.title} onClose={() => setSel(null)}><div className="stack">
      <div className="grid g2">
        <Kpi label="Lượt xem" value={num(sel.views)} /><Kpi label="Kỳ trước" value={num(sel.prevViews)} />
        <Kpi label="CTR" value={pct(sel.ctr)} /><Kpi label="Volume" value={num(sel.volume)} />
      </div>
      <div className="small">Provenance: <b>{sel.provenance}</b> · kỳ {sel.period}</div>
      {sel.sourceUrl && <div className="small">URL: <a href={sel.sourceUrl} target="_blank" rel="noreferrer noopener">{sel.sourceUrl}</a></div>}
      <Alert kind="warn">Tương quan ≠ nhân quả. Không sao chép nội dung đối thủ – chỉ dùng làm tín hiệu để decode cấu trúc.</Alert>
      <div className="row">
        <Btn perm="edit" disabledReason={sel.savedAt ? 'Đã lưu vào kho' : null} onClick={() => act(() => mutate(d => { const x = d.research.find(y => y.id === sel.id)!; x.savedAt = new Date().toISOString(); audit('SAVE_RESEARCH', 'research', x.title); }), 'Đã lưu vào kho nghiên cứu')}>Lưu nguồn</Btn>
        <Btn kind="primary" perm="run" onClick={() => { location.href = `/decode/new?title=${encodeURIComponent(sel.title)}`; }}>Decode nguồn này</Btn>
      </div>
    </div></Drawer>}
    {add && <Modal title="Thêm nguồn nghiên cứu" onClose={() => setAdd(false)} footer={<><Btn onClick={() => setAdd(false)}>Hủy</Btn><Btn kind="primary" disabledReason={!f.title ? 'Cần tiêu đề' : null} onClick={() => {
      if (f.url) { const v = validateSourceUrl(f.url); if (!v.ok) { setUrlErr(v.reason!); return; } }
      act(() => mutate(d => { d.research.unshift({ id: uid('rs'), kind: f.kind, title: f.title, channel: f.channel, keyword: f.keyword || undefined, views: null, prevViews: null, gmvVnd: null, ctr: null, volume: null, period: 'Nhập tay', provenance: 'Người dùng nhập (chưa xác minh)', sourceUrl: f.url || undefined }); audit('ADD_RESEARCH', 'research', f.title); }), 'Đã thêm nguồn – số liệu N/A cho đến khi nhập'); setAdd(false);
    }}>Thêm</Btn></>}>
      <div className="stack">
        <Field label="Tiêu đề" required><input value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></Field>
        <div className="grid g2"><Field label="Loại"><Select value={f.kind} onChange={v => setF({ ...f, kind: v })} options={(Object.keys(KIND_LABEL) as ResearchItem['kind'][]).map(k => ({ value: k, label: KIND_LABEL[k] }))} /></Field><Field label="Kênh"><Select value={f.channel} onChange={v => setF({ ...f, channel: v })} options={['TikTok', 'Facebook', 'YouTube', 'Google', 'Shopee', 'Khác'].map(x => ({ value: x, label: x }))} /></Field></div>
        <Field label="Từ khóa"><input value={f.keyword} onChange={e => setF({ ...f, keyword: e.target.value })} /></Field>
        <Field label="URL nguồn (https, chặn địa chỉ nội bộ)" error={urlErr}><input value={f.url} onChange={e => { setF({ ...f, url: e.target.value }); setUrlErr(null); }} placeholder="https://…" /></Field>
      </div>
    </Modal>}
  </Page>;
}

const SAMPLE_FEEDBACK = `text,persona,channel
"Con em sắp dậy thì, em không biết nói chuyện với con thế nào cho khỏi ngại",A,Facebook
"Em sợ bị lộ trong giờ thể dục, liên hệ 0912345678 nhé",B,TikTok
"Mua bộ nào cho con lần đầu? Có hướng dẫn dùng không ạ",A,Facebook
"Ở lớp có bạn bị trêu khi tới tháng, cô nên làm gì",C,Zalo
"Quần size L có chỉnh eo không shop?",A,Shopee
"Mang theo trong cặp thì để đâu cho kín",B,TikTok`;

export function ResearchImport() {
  const db = useDB(); const act = useAction();
  const [rows, setRows] = useState<string[][] | null>(null);
  const [fileName, setFileName] = useState('');
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [source, setSource] = useState('Bình luận Facebook (xuất thủ công)');
  const clusters = clusterObservations(db.observations);
  const load = (text: string, name: string) => { const r = parseCsv(text); if (r.length < 2) { setErr('File không có dòng dữ liệu'); return; } setRows(r); setFileName(name); setErr(null); };
  const onFile = async (file: File) => {
    const head = new Uint8Array(await file.slice(0, 64).arrayBuffer());
    const v = validateUpload(file.name, file.size, head); if (!v.ok) { setErr(v.reason!); return; }
    if (!/\.csv$/i.test(file.name)) { setErr('Màn này nhận CSV (cột text, persona, channel)'); return; }
    load(await file.text(), file.name);
  };
  const ti = rows ? rows[0].findIndex(h => /text|nội dung|binh luan|bình luận/i.test(h)) : -1;
  const pi = rows ? rows[0].findIndex(h => /persona/i.test(h)) : -1;
  const preview = rows ? rows.slice(1).map((r, i) => { const red = redactPII(r[ti] ?? ''); return { row: i + 2, text: red.text, redacted: red.count, persona: (['A', 'B', 'C'].includes((r[pi] ?? '').trim()) ? r[pi].trim() : 'A') as PersonaCode, ok: !!(r[ti] ?? '').trim() }; }) : [];
  const commit = () => act(() => {
    if (!can('edit')) throw new Error('Không có quyền');
    const checksum = hash(JSON.stringify(rows));
    mutate(d => {
      if (d.imports.some(i => i.checksum === checksum)) throw new Error('File đã nhập trước đó (checksum trùng) – không nhân đôi');
      const ok = preview.filter(p => p.ok);
      const obs: Observation[] = ok.map(p => ({ id: uid('ob'), sourceId: fileName, text: p.text, kind: 'OBSERVATION', category: /sợ|ngại|lộ|trêu/i.test(p.text) ? 'PAIN' : /\?|không ạ|thế nào|nào/i.test(p.text) ? 'QUESTION' : 'DESIRE', confidence: 'LOW', persona: p.persona, createdAt: new Date().toISOString() }));
      d.observations.unshift(...obs);
      d.imports.unshift({ id: uid('imp'), fileName, source, period: new Date().toISOString().slice(0, 7), consent, total: preview.length, imported: ok.length, rejected: preview.filter(p => !p.ok).map(p => ({ row: p.row, reason: 'Dòng trống' })), checksum, createdAt: new Date().toISOString(), kind: 'FEEDBACK' });
      audit('IMPORT_FEEDBACK', 'import_batch', fileName, 'OK', undefined, `${ok.length} quan sát, che ${preview.reduce((s, p) => s + p.redacted, 0)} PII`);
    });
    setRows(null);
  }, 'Đã nhập phản hồi – PII đã được che');
  return <Page id="M03-02" title="Nhập nguồn và khai thác phản hồi" desc="CSV phản hồi/bình luận → che PII → quan sát (observation) tách khỏi giả thuyết → cụm insight.">
    <div className="split-2">
      <Card title="1. Tải file">
        <div className="stack">
          <label className="dropzone">Kéo thả hoặc chọn CSV (≤ 50 MB; allowlist + kiểm tra magic bytes)<input type="file" accept=".csv" hidden onChange={e => e.target.files?.[0] && onFile(e.target.files[0])} /></label>
          <Btn kind="ghost" onClick={() => load(SAMPLE_FEEDBACK, 'mau-phan-hoi-demo.csv')}>Dùng file mẫu DEMO</Btn>
          {err && <Alert kind="err">{err}</Alert>}
          <Field label="Nguồn"><input value={source} onChange={e => setSource(e.target.value)} /></Field>
          <label className="row small"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /> Tôi xác nhận dữ liệu được thu thập hợp pháp, không chứa hồ sơ kỳ dâu cá nhân/dữ liệu trẻ em định danh</label>
        </div>
      </Card>
      <Card title="2. Xem trước & che PII">
        {!rows ? <Empty title="Chưa có file" /> : <div className="stack">
          {ti < 0 && <Alert kind="err">Không tìm thấy cột text/nội dung</Alert>}
          <div className="small">{preview.length} dòng · {preview.filter(p => p.redacted).length} dòng có PII đã che</div>
          <div className="table-wrap" style={{ maxHeight: 260 }}><table className="t"><thead><tr><th>#</th><th>Nội dung (đã che)</th><th>Persona</th></tr></thead><tbody>{preview.map(p => <tr key={p.row}><td>{p.row}</td><td className="small">{p.text}{p.redacted > 0 && <Chip color="amber">PII che {p.redacted}</Chip>}</td><td>{p.persona}</td></tr>)}</tbody></table></div>
          <Btn kind="primary" perm="edit" disabledReason={!consent ? 'Cần xác nhận consent/quyền dữ liệu' : ti < 0 ? 'Thiếu cột nội dung' : null} onClick={commit}>Nhập {preview.filter(p => p.ok).length} quan sát</Btn>
        </div>}
      </Card>
    </div>
    <div className="grid g2 mt">
      <Card title="Cụm quan sát (tự động, cần người kiểm)">
        {!clusters.length ? <Empty title="Chưa có quan sát" /> : <div className="stack-sm">{clusters.map(c => <div key={c.label} className="list-item"><div className="row between"><b>{c.label}</b><Chip>{c.ids.length} quan sát</Chip></div><div className="small muted">{c.ids.slice(0, 3).map(id => db.observations.find(o => o.id === id)?.text).filter(Boolean).join(' · ').slice(0, 220)}</div></div>)}</div>}
      </Card>
      <Card title="Lịch sử nhập">
        <table className="t"><thead><tr><th>File</th><th>Loại</th><th className="num">Nhập/Tổng</th><th>Loại bỏ</th><th>Ngày</th></tr></thead><tbody>{db.imports.map(i => <tr key={i.id}><td className="small">{i.fileName}</td><td><Chip>{i.kind}</Chip></td><td className="num">{i.imported}/{i.total}</td><td className="small">{i.rejected.length}</td><td className="small">{fmtDate(i.createdAt)}</td></tr>)}</tbody></table>
      </Card>
    </div>
  </Page>;
}

export function ResearchReport() {
  const db = useDB(); const nav = useNavigate();
  const opps = db.insights.map(ins => {
    const related = db.research.filter(r => r.keyword && ins.theme.toLowerCase().split(/\s+/).some(w => w.length > 3 && (r.title + r.keyword).toLowerCase().includes(w)));
    const obs = ins.observationIds.length;
    const score = Math.min(100, 40 + obs * 8 + related.length * 10 + (ins.status === 'VERIFIED' ? 20 : 0));
    return { ins, related, obs, score };
  }).sort((a, b) => b.score - a.score);
  const md = () => ['# Báo cáo cơ hội nội dung – Teenie (DEMO)', `Ngày: ${fmtDate(new Date().toISOString())}`, '', '> Điểm cơ hội là heuristic minh họa (số quan sát + tín hiệu xu hướng + trạng thái kiểm chứng). Không phải dự báo doanh thu.', '', ...opps.map((o, i) => `## ${i + 1}. ${o.ins.theme}\n- Persona: ${PERSONA_LABEL[o.ins.persona]}\n- Giả thuyết: ${o.ins.hypothesis}\n- Trạng thái: ${o.ins.status}\n- Quan sát: ${o.obs} · Nguồn xu hướng: ${o.related.map(r => r.title).join(', ') || 'N/A'}\n- Điểm: ${o.score}/100\n`)].join('\n');
  return <Page id="M03-03" title="Báo cáo cơ hội nội dung" desc="Tổng hợp insight + tín hiệu thị trường thành cơ hội có thứ tự ưu tiên – mỗi cơ hội ghi rõ quan sát và giả thuyết." actions={<Btn onClick={() => download('bao-cao-co-hoi.md', md(), 'text/markdown;charset=utf-8')}>Xuất Markdown</Btn>}>
    <Alert kind="info">Điểm cơ hội là heuristic minh họa, không phải dự báo. Insight chưa kiểm chứng được gắn nhãn “Giả thuyết”.</Alert>
    <div className="stack mt">{!opps.length ? <Card><Empty title="Chưa có insight" /></Card> : opps.map((o, i) => <Card key={o.ins.id} title={<div className="row"><b>#{i + 1} {o.ins.theme}</b><Chip color={o.ins.status === 'VERIFIED' ? 'green' : 'amber'}>{o.ins.status === 'VERIFIED' ? 'Đã kiểm chứng' : 'Giả thuyết'}</Chip></div>} actions={<><Chip color="outline">{o.score}/100</Chip><Btn sm onClick={() => nav(`/insights/${o.ins.id}`)}>Mở insight</Btn><Btn sm kind="primary" perm="edit" onClick={() => nav(`/briefs/new?insight=${o.ins.id}`)}>Tạo brief</Btn></>}>
      <div className="grid g3 small"><div><div className="muted">Persona</div>{PERSONA_LABEL[o.ins.persona]}</div><div><div className="muted">Quan sát</div>{o.obs}</div><div><div className="muted">Tín hiệu xu hướng</div>{o.related.map(r => r.title).join(', ') || 'N/A'}</div></div>
      <p className="small mt-s"><b>Giả thuyết:</b> {o.ins.hypothesis}</p>
    </Card>)}</div>
  </Page>;
}
