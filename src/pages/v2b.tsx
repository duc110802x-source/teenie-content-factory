// Giao diện V2 theo bộ ảnh mẫu: Phân tích video 16 lớp, Writing Studio, Video Script Studio, Image & Design Studio, Video AI Production
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useDB, mutate, audit, can, DomainError, ensureDecodeLayers, extractFormulaFrom, generateDraft, latestQa, runQaFor, sendToReview, saveNewVersion, autoRevise, versionsOf, approvalState } from '../domain/store';
import type { ContentItem, ContentPayload, DecodeRun, DesignProject, Format, FLine, PersonaCode, Scene, VideoProject } from '../domain/types';
import { Page, Btn, Alert, Empty, useAction, useToast } from '../ui/kit';
import { Icon, ChannelIcon, MockImg } from '../ui/icons';
import { Pill, ISelect, Kebab, Panel, Tile, type Tone } from '../ui/v2';
import { fmtDate, FORMAT_LABEL, WRITING_FORMATS, SCRIPT_FORMATS, PERSONA_LABEL, secToTc, isScript, download, toCsv, uid, slugify, validateUpload } from '../domain/util';
import { subtitleCuesFromScenes } from '../domain/ai';
import { scenesToSrt } from '../domain/export';

const F_BY_PERSONA: Record<PersonaCode, FLine> = { A: 'F1', B: 'F2', C: 'F3' };
const PERSONA_SHORT: Record<PersonaCode, string> = { A: 'Mẹ', B: 'Teen', C: 'Thầy cô' };
const M5 = '/mock/m5.webp', M6 = '/mock/m6.webp', M7 = '/mock/m7.webp', M9 = '/mock/m9.webp';
const SCRIPT_THUMBS: [number, number, number, number][] = [[538, 383, 631, 478], [538, 527, 631, 622], [538, 666, 631, 761], [538, 818, 631, 913]];
const VIDEO_THUMBS: [number, number, number, number][] = [[307, 423, 391, 510], [307, 545, 391, 632], [307, 667, 391, 754]];

/* ============================ M04-02 Phân tích video 16 lớp ============================ */
const LAYER_ICON: Record<string, string> = { Hook: 'play', Persona: 'user1', Insight: 'bulb', 'Pain/Need': 'heart', 'Cấu trúc': 'layers', 'Lời thoại': 'message', Nhịp: 'activity', 'Góc máy': 'video', 'Biểu cảm': 'users', 'Bối cảnh': 'image', 'Âm thanh': 'volume', 'Chữ trên màn hình': 'cc', Proof: 'layers', 'Giới thiệu sản phẩm': 'box', CTA: 'megaphone', 'Giả thuyết chuyển đổi': 'shieldPlain' };
const CONF: Record<string, [string, Tone]> = { LOW: ['Thấp', 'amber'], MEDIUM: ['Trung bình', 'peach'], HIGH: ['Cao', 'green'], UNKNOWN: ['Chưa rõ', 'gray'] };
const SEG_TONES: Tone[] = ['pink', 'mint', 'lav', 'peach', 'gray'];
function segLabels(n: number) { return Array.from({ length: n }, (_, i) => i === 0 ? 'Hook' : i === n - 1 && n > 1 ? 'CTA' : ['Lời thoại', 'Demo', 'Proof'][(i - 1) % 3]); }
function parseTranscript(t: string) { const out: { sec: number; text: string }[] = []; const re = /\[(\d{1,2}):(\d{2})\]\s*([^[]*)/g; let m; while ((m = re.exec(t))) out.push({ sec: Number(m[1]) * 60 + Number(m[2]), text: m[3].trim() }); return out; }

export function DecodeVideo() {
  const { id } = useParams(); const db = useDB(); const act = useAction(); const nav = useNavigate();
  if (id) ensureDecodeLayers(id);
  const d = db.decodes.find(x => x.id === id);
  const [mode, setMode] = useState<'obs' | 'hyp'>('obs');
  const [open, setOpen] = useState<string>('Hook');
  const [editing, setEditing] = useState<string | null>(null); const [draft, setDraft] = useState('');
  const [segN, setSegN] = useState('16');
  const [t, setT] = useState(0); const [playing, setPlaying] = useState(false);
  const dur = d ? d.durationSec ?? Math.max(10, ...d.segments.map(s => s.endSec)) : 45;
  useEffect(() => { if (!playing) return; const h = setInterval(() => setT(x => { if (x + 0.25 >= dur) { setPlaying(false); return dur; } return x + 0.25; }), 250); return () => clearInterval(h); }, [playing, dur]);
  if (!d) return <Page id="M04-02" title="Phân tích video 16 lớp"><Empty title="Không tìm thấy phiên decode"><Link to="/decode">Về Decode Studio</Link></Empty></Page>;
  const lines = parseTranscript(d.transcript);
  const segs = lines.length ? lines.map((l, i) => ({ start: l.sec, end: lines[i + 1]?.sec ?? dur, text: l.text })) : d.segments.map(s => ({ start: s.startSec, end: s.endSec, text: s.observation }));
  // gộp thành tối đa 4 phân đoạn chính (Hook / Lời thoại / Demo / CTA) như timeline mẫu
  const main = segs.length > 4 ? [segs[0], { ...segs[1], end: segs[segs.length - 3].end, text: segs.slice(1, segs.length - 2).map(s => s.text).join(' ') }, segs[segs.length - 2], segs[segs.length - 1]] : segs;
  const labels = segLabels(main.length);
  const done = d.layers.filter(l => !l.missing).length;
  const saveLayer = (name: string) => act(() => { if (!can('edit')) throw new DomainError('FORBIDDEN', 'Không có quyền sửa nhận xét', 403); mutate(x => { const L = x.decodes.find(y => y.id === d.id)!.layers.find(l => l.name === name)!; if (mode === 'obs') L.observed = draft; else L.hypothesis = draft; audit('EDIT_DECODE_LAYER', 'decode_run', `${d.sourceTitle} · ${name}`); }); setEditing(null); }, 'Đã lưu nhận xét');
  const curSeg = main.findIndex(s => t >= s.start && t < s.end);
  return <Page id="M04-02" title="Phân tích video 16 lớp" desc={d.sourceTitle.replace(/\s*–.*$/, '') || 'Video minh họa nội bộ'}
    actions={<><Kebab items={[
      { label: 'Đánh dấu đã review', onClick: () => act(() => mutate(x => { if (!can('approve')) throw new DomainError('FORBIDDEN', 'Chỉ Reviewer/Owner', 403); x.decodes.find(y => y.id === d.id)!.status = 'REVIEWED'; audit('REVIEW_DECODE', 'decode_run', d.sourceTitle, 'OK', 'DRAFT', 'REVIEWED'); }), 'Đã đánh dấu review'), disabled: d.status === 'REVIEWED' ? 'Đã review' : null },
      { label: 'Trích công thức', onClick: () => { const fm = act(() => extractFormulaFrom(d.id), 'Đã trích công thức (nháp)'); if (fm) nav(`/decode/formulas/${fm.id}`); }, disabled: d.status !== 'REVIEWED' ? 'Cần review trước' : null },
      { label: 'Xuất JSON', onClick: () => download(`decode-${d.id}.json`, JSON.stringify(d, null, 2), 'application/json') },
      { label: 'Giới hạn phân tích', onClick: () => alert(d.limitations.join('\n') || 'Không có') },
    ]} /><Btn kind="primary" perm="edit" onClick={() => act(() => mutate(x => { audit('SAVE_DECODE', 'decode_run', d.sourceTitle); x.decodes.find(y => y.id === d.id)!.createdAt = x.decodes.find(y => y.id === d.id)!.createdAt; }), 'Đã lưu phiên phân tích')}><Icon name="save" size={20} />Lưu</Btn></>}>
    {!d.metrics && <div className="note-line mb"><Icon name="info" size={18} />Chưa có số liệu hiệu quả → mọi nhận định ở chế độ “Suy luận” chỉ là giả thuyết, không kết luận vì sao video thắng.</div>}
    <div className="dec-grid">
      <section className="card panel">
        <div className="player" title="Khung hình minh họa – video gốc không tải trong bản DEMO">
          <MockImg src={M5} rect={[297, 196, 878, 512]} label="Khung hình video minh họa" style={{ width: '100%', borderRadius: 12 }} />
          <div className="pbar"><button className="pb-btn" aria-label={playing ? 'Tạm dừng' : 'Phát'} onClick={() => { if (t >= dur) setT(0); setPlaying(p => !p); }}><Icon name={playing ? 'pause' : 'play'} size={24} /></button>
            <span className="pb-time">{secToTc(t)} / {secToTc(dur)}</span>
            <input className="pb-range" type="range" min={0} max={dur} step={0.25} value={t} onChange={e => setT(Number(e.target.value))} aria-label="Vị trí phát" style={{ ['--p' as string]: `${(t / dur) * 100}%` }} />
            <Icon name="volume" size={24} /><Icon name="cc" size={24} /><Icon name="gear" size={22} /><Icon name="maximize" size={22} /></div>
        </div>
        <div className="row between mt"><h3 className="sec-h">Timeline <span>(phân đoạn)</span></h3><ISelect icon="layers" value={segN} onChange={setSegN} label="Số lớp" options={[{ value: '16', label: '16 lớp' }, { value: '8', label: '8 lớp chính' }]} /></div>
        <div className="tl">
          <div className="tl-ticks">{[...main.map(s => s.start), dur].filter((s, i, a) => i === 0 || i === a.length - 1 || (s - a[i - 1]) / dur > 0.08).map((s, i) => <span key={i} style={{ left: `${(s / dur) * 100}%` }}>{secToTc(s)}</span>)}</div>
          <div className="tl-bar">{main.map((s, i) => <button key={i} className={`tl-seg ${SEG_TONES[i % SEG_TONES.length]} ${i === curSeg ? 'cur' : ''}`} style={{ left: `${(s.start / dur) * 100}%`, width: `calc(${((s.end - s.start) / dur) * 100}% - 4px)` }} onClick={() => setT(s.start)} title={s.text}>{labels[i]}</button>)}</div>
        </div>
        <h3 className="sec-h mt">Transcript <span>(phụ đề / nội dung chính)</span></h3>
        <div className="tscript">{main.map((s, i) => <div key={i} className={`ts-row ${i === curSeg ? 'cur' : ''}`} onClick={() => setT(s.start)}><span className="ts-time">{secToTc(s.start)}</span><span className={`ts-lab ${SEG_TONES[i % SEG_TONES.length]}`}>{labels[i]}</span><span className="ts-text">{s.text}</span></div>)}</div>
      </section>
      <section className="card panel layers-panel">
        <div className="row between"><h2 className="panel-title">16 lớp phân tích</h2><span className="done-badge"><span className="ok-dot"><Icon name="check" size={14} stroke={3} /></span>{done}/{d.layers.length} hoàn thành</span></div>
        <div className="bar thick mt-s"><span style={{ width: `${(done / Math.max(1, d.layers.length)) * 100}%` }} /></div>
        <div className="seg wide mt"><button className={mode === 'obs' ? 'on' : ''} onClick={() => setMode('obs')}><Icon name="eye" size={22} />Quan sát</button><button className={mode === 'hyp' ? 'on' : ''} onClick={() => setMode('hyp')}><Icon name="brain" size={22} />Suy luận</button></div>
        <div className="acc-list">{(segN === '8' ? d.layers.filter(l => ['Hook', 'Lời thoại', 'Nhịp', 'Bối cảnh', 'Proof', 'CTA', 'Insight', 'Cấu trúc'].includes(l.name)) : d.layers).map(l => { const isOpen = open === l.name; const txt = mode === 'obs' ? l.observed : l.hypothesis; return <div key={l.name} className={`acc ${isOpen ? 'open' : ''}`}>
          <button className="acc-h" onClick={() => setOpen(isOpen ? '' : l.name)} aria-expanded={isOpen}><Icon name={LAYER_ICON[l.name] ?? 'layers'} size={24} /><span className="acc-t">{l.name}</span>
            {isOpen ? <Pill tone={CONF[l.confidence][1]}>{CONF[l.confidence][0]}</Pill> : l.missing ? <Pill tone="gray" icon="alertCircle">Thiếu dữ liệu</Pill> : <Pill tone="green" icon="checkCircle">Đã phân tích</Pill>}
            <Icon name={isOpen ? 'chevUp' : 'chevDown'} size={20} /></button>
          {isOpen && <div className="acc-b">
            {editing === l.name ? <><textarea rows={4} value={draft} onChange={e => setDraft(e.target.value)} aria-label="Nhận xét" /><div className="row mt-s"><Btn sm kind="primary" onClick={() => saveLayer(l.name)}>Lưu</Btn><Btn sm onClick={() => setEditing(null)}>Hủy</Btn></div></>
              : <div className="acc-note">{txt ? <ul><li>{txt}</li></ul> : <span className="muted">{l.missing ?? 'Chưa có nhận xét'}</span>}</div>}
            <div className="row between mt"><span className="conf"><Icon name="chart" size={20} />Độ chắc chắn: <Pill tone={CONF[l.confidence][1]}>{CONF[l.confidence][0]}</Pill></span><Btn sm className="outline-green" perm="edit" onClick={() => { setEditing(l.name); setDraft(txt); }}><Icon name="pen" size={17} />Sửa nhận xét</Btn></div>
            {mode === 'hyp' && <div className="small muted mt-s">Giả thuyết – cần số liệu để kiểm chứng.</div>}
          </div>}
        </div>; })}</div>
      </section>
    </div>
  </Page>;
}

/* ============================ M08-01 Writing Studio ============================ */
const TONES = ['Gần gũi', 'Ấm áp, rõ ràng', 'Người chị đồng hành', 'Chuyên gia nhẹ nhàng'];
const BUILTIN_FORMULA: Record<string, string> = { PAS: 'PAS (Vấn đề – Khuấy gợi – Giải pháp)', AIDA: 'AIDA (Chú ý – Quan tâm – Mong muốn – Hành động)', STORY: 'Kể chuyện (Bối cảnh – Khoảnh khắc – Bài học)' };
const SUGGEST: Record<PersonaCode, string[]> = {
  A: ['Tập trung vào sự chuẩn bị nhẹ nhàng, chu đáo cho con.', 'Khuyến khích trò chuyện cởi mở, không e ngại.', 'Giữ giọng điệu ấm áp, đồng hành.'],
  B: ['Giọng người chị, dễ hiểu, không giáo điều.', 'Gợi ý theo tình huống ở trường (thể dục, ngày học dài).', 'CTA nhẹ: lưu lại, cùng mẹ xem bảng chọn size.'],
  C: ['Hướng dẫn hỗ trợ kín đáo trong lớp.', 'Không tự tuyên bố hợp tác với trường.', 'Tôn trọng riêng tư của học sinh.'],
};
const draftLabel = (s: string): [string, Tone, string] => s === 'REVIEW_PENDING' ? ['Chờ duyệt', 'amber', 'clock'] : s === 'APPROVED' ? ['Đã duyệt', 'green', 'checkCircle'] : s === 'QA_FAILED' ? ['Bị chặn', 'red', 'xCircle'] : ['Nháp', 'lav', 'pen'];

export function WriteNew() {
  const db = useDB(); const act = useAction(); const toast = useToast(); const [sp] = useSearchParams();
  const writingItems = db.items.filter(i => !i.archived && !isScript(i.format)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const pre = db.briefs.find(b => b.id === sp.get('brief'));
  const [itemId, setItemId] = useState<string | null>(() => sp.get('item') ?? writingItems.find(i => i.format === 'FACEBOOK_POST')?.id ?? writingItems[0]?.id ?? null);
  const item = db.items.find(i => i.id === itemId);
  const [verId, setVerId] = useState<string | null>(null);
  const vers = item ? versionsOf(item.id) : [];
  const cur = item ? db.versions.find(v => v.id === item.currentVersionId) : undefined;
  const shown = vers.find(v => v.id === verId) ?? cur;
  const [f, setF] = useState(() => ({ format: (pre?.format && !isScript(pre.format) ? pre.format : item?.format ?? 'FACEBOOK_POST') as Format, sku: pre?.sku ?? item?.sku ?? 'KIT-LANDAU', persona: (pre?.persona ?? item?.persona ?? 'A') as PersonaCode, tone: 'Gần gũi', formula: 'PAS', inject: false }));
  const [draft, setDraft] = useState<ContentPayload | null>(null); const [base, setBase] = useState<string | null>(null);
  const hist = useRef<{ stack: ContentPayload[]; i: number }>({ stack: [], i: -1 });
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  if (shown && base !== shown.id) { setBase(shown.id); setDraft(structuredClone(shown.payload)); hist.current = { stack: [structuredClone(shown.payload)], i: 0 }; }
  const p = draft ?? shown?.payload;
  const qa = cur ? latestQa(cur.id) : undefined;
  const dirty = !!(p && shown && JSON.stringify(p) !== JSON.stringify(shown.payload));
  const product = db.products.find(x => x.sku === f.sku);
  const formulas = db.formulas.filter(fm => fm.versions[fm.versions.length - 1].status === 'APPROVED_ACTIVE');
  const blocked = product?.status === 'UPDATING' ? 'SKU đang cập nhật – không sinh nội dung bán hàng' : f.format === 'ADS_COPY' && f.persona === 'B' ? 'Ads không nhắm teen' : null;
  const setP = (patch: Partial<ContentPayload>) => { if (!p) return; const n = { ...p, ...patch }; setDraft(n); const h = hist.current; h.stack = [...h.stack.slice(0, h.i + 1), n].slice(-50); h.i = h.stack.length - 1; };
  const undo = (dir: -1 | 1) => { const h = hist.current; const j = h.i + dir; if (j < 0 || j >= h.stack.length) return; h.i = j; setDraft(structuredClone(h.stack[j])); };
  const wrap = (before: string, after = '', linePrefix = false) => { const el = bodyRef.current; if (!el || !p) return; const { selectionStart: a, selectionEnd: b, value } = el; let next: string; if (linePrefix) { const ls = value.lastIndexOf('\n', a - 1) + 1; next = value.slice(0, ls) + before + value.slice(ls); } else next = value.slice(0, a) + before + value.slice(a, b) + after + value.slice(b); setP({ body: next }); requestAnimationFrame(() => { el.focus(); el.selectionStart = a + before.length; el.selectionEnd = b + before.length; }); };
  const gen = () => { const r = act(() => generateDraft({ format: f.format, sku: f.sku, persona: f.persona, f: F_BY_PERSONA[f.persona], briefId: pre?.id ?? null, campaignId: pre?.campaignId ?? null, keyMessage: pre?.keyMessage, cta: pre?.cta, tone: `${f.tone}; cấu trúc ${BUILTIN_FORMULA[f.formula] ?? formulas.find(x => x.id === f.formula)?.name ?? f.formula}`, injectError: f.inject, formulaId: BUILTIN_FORMULA[f.formula] ? undefined : f.formula }), 'Đã sinh bản nháp và chạy QA'); if (r) { setItemId(r.item.id); setVerId(null); } };
  const words = p ? p.body.trim().split(/\s+/).filter(Boolean).length + p.title.trim().split(/\s+/).filter(Boolean).length : 0;
  const sendReason = !cur ? 'Chưa có bản nháp' : dirty ? 'Lưu nháp trước' : cur.status === 'APPROVED' ? 'Đã duyệt' : cur.status === 'REVIEW_PENDING' ? 'Đang chờ duyệt' : qa?.decision === 'BLOCK' && qa.versionHash === cur.hash ? 'QA hard-block – sửa trước' : null;
  const [dl, dt, di] = draftLabel(cur?.status ?? 'DRAFT');
  const g = (grp: string[]) => qa?.checks.filter(c => grp.includes(c.group) && c.result !== 'PASS') ?? [];
  const checks: [boolean, string][] = qa ? [
    [!g(['CLAIM', 'PRIVACY', 'COPYRIGHT']).length, g(['CLAIM', 'PRIVACY', 'COPYRIGHT']).length ? `Phát hiện ${g(['CLAIM', 'PRIVACY', 'COPYRIGHT']).length} claim/rủi ro cần xử lý.` : 'Không phát hiện claim chưa có nguồn.'],
    [!g(['DNA', 'PRODUCT']).length, g(['DNA', 'PRODUCT']).length ? 'Có fact sản phẩm/DNA chưa khớp.' : 'Nội dung phù hợp DNA Teenie.'],
    [!g(['VOICE', 'PLATFORM', 'SCHEMA']).length, g(['VOICE', 'PLATFORM', 'SCHEMA']).length ? 'Cần chỉnh giọng điệu/định dạng kênh.' : 'Đúng persona và tone đã chọn.'],
    [qa.decision !== 'BLOCK' && !sendReason, qa.decision === 'BLOCK' ? 'Chưa thể gửi kiểm duyệt – sửa vấn đề trên.' : sendReason ? `Chưa gửi được: ${sendReason.toLowerCase()}.` : 'Sẵn sàng gửi kiểm duyệt.'],
  ] : [];
  const review: [string, Tone] = !cur ? ['Chưa có nháp', 'gray'] : cur.status === 'APPROVED' ? ['Đã duyệt', 'green'] : cur.status === 'REVIEW_PENDING' ? ['Chờ duyệt', 'amber'] : cur.status === 'QA_FAILED' ? ['Bị chặn', 'red'] : ['Chưa kiểm duyệt', 'amber'];
  return <Page id="M08-01" title="Writing Studio" desc="Soạn thảo nội dung theo brief, bám DNA thương hiệu và chuẩn kiểm duyệt"
    actions={<><span className={`pill ${dt} big`}><Icon name={di} size={18} />{dl}</span>
      <Btn perm="edit" disabledReason={!dirty ? 'Chưa có thay đổi' : null} onClick={() => act(() => { const nv = saveNewVersion(item!.id, p!, 'Biên tập trong Writing Studio', cur!.id); runQaFor(nv.id); setVerId(null); }, 'Đã lưu nháp (phiên bản mới) và chạy QA')}><Icon name="save" size={20} />Lưu nháp</Btn>
      <Btn kind="primary" perm="edit" disabledReason={sendReason} onClick={() => act(() => sendToReview(cur!.id), 'Đã gửi kiểm duyệt')}><Icon name="send" size={20} />Gửi kiểm duyệt</Btn></>}>
    <div className="studio-grid">
      <Panel title="Brief nội dung" sub="Thiết lập nhanh yêu cầu cho bài viết" className="brief-panel">
        <div className="fld"><div className="fld-l"><Icon name="square" size={18} />Định dạng</div><ISelect iconNode={<ChannelIcon ch={FORMAT_LABEL[f.format].includes('SEO') ? 'Website' : 'Facebook'} size={22} />} value={f.format} onChange={v => setF({ ...f, format: v })} label="Định dạng" options={[...WRITING_FORMATS, 'CAROUSEL' as Format].map(x => ({ value: x, label: x === 'FACEBOOK_POST' ? 'Facebook' : FORMAT_LABEL[x] }))} /></div>
        <div className="fld"><div className="fld-l"><Icon name="layers" size={18} />Nhóm sản phẩm (SKU)</div><ISelect value={f.sku} onChange={v => setF({ ...f, sku: v })} label="SKU" options={db.products.map(x => ({ value: x.sku, label: x.type === 'KIT' ? 'Kit' : x.label + (x.status === 'UPDATING' ? ' (đang cập nhật)' : '') }))} /></div>
        <div className="fld"><div className="fld-l"><Icon name="users" size={18} />Persona (Đối tượng)</div><ISelect value={f.persona} onChange={v => setF({ ...f, persona: v })} label="Persona" options={(['A', 'B', 'C'] as PersonaCode[]).map(x => ({ value: x, label: PERSONA_SHORT[x] }))} /></div>
        <div className="fld"><div className="fld-l"><Icon name="wave" size={18} />Tone (Giọng điệu)</div><ISelect value={f.tone} onChange={v => setF({ ...f, tone: v })} label="Tone" options={TONES.map(x => ({ value: x, label: x }))} /></div>
        <div className="fld"><div className="fld-l"><Icon name="sliders" size={18} />Công thức gợi ý</div><ISelect value={f.formula} onChange={v => setF({ ...f, formula: v })} label="Công thức" options={[...Object.entries(BUILTIN_FORMULA).map(([k, l]) => ({ value: k, label: l })), ...formulas.map(x => ({ value: x.id, label: x.name }))]} /></div>
        <div className="hint-box"><div className="hint-t"><Icon name="info" size={20} />Gợi ý cho brief này</div><ul>{SUGGEST[f.persona].map(s => <li key={s}>{s}</li>)}</ul></div>
        <label className="test-mode"><input type="checkbox" checked={f.inject} onChange={e => setF({ ...f, inject: e.target.checked })} />Chế độ kiểm thử: chèn lỗi claim cố ý để xem QA chặn</label>
        {blocked && <Alert kind="err">{blocked}</Alert>}
        <Btn kind="primary" perm="run" className="w100 tall" disabledReason={blocked} onClick={gen}><Icon name="wand" size={22} />Sinh nháp</Btn>
      </Panel>
      <section className="card panel editor-panel">
        <div className="panel-head"><h2 className="panel-title">Soạn thảo nội dung</h2>{vers.length > 0 && <ISelect value={shown?.id ?? ''} onChange={v => setVerId(v)} label="Phiên bản" options={vers.map(v => ({ value: v.id, label: `V${v.versionNo}` }))} className="ver-sel" />}</div>
        <div className="toolbar">
          <button title="In đậm" onClick={() => wrap('**', '**')}><Icon name="bold" size={20} stroke={2.4} /></button><button title="In nghiêng" onClick={() => wrap('_', '_')}><Icon name="italic" size={20} /></button><i className="tb-sep" />
          <button title="Danh sách" onClick={() => wrap('• ', '', true)}><Icon name="list" size={20} /></button><button title="Danh sách số" onClick={() => wrap('1. ', '', true)}><Icon name="listNum" size={20} /></button><i className="tb-sep" />
          <button title="Tiêu đề H2" className="tb-txt" onClick={() => wrap('## ', '', true)}>H2</button><button title="Tiêu đề H3" className="tb-txt" onClick={() => wrap('### ', '', true)}>H3</button>
          <span className="grow" /><button title="Hoàn tác" onClick={() => undo(-1)}><Icon name="undo" size={20} /></button><button title="Làm lại" onClick={() => undo(1)}><Icon name="redo" size={20} /></button>
        </div>
        {!p ? <Empty title="Chưa có bản nháp">Chọn brief bên trái và bấm “Sinh nháp”.</Empty> : <div className="doc-editor">
          <textarea className="ed-title" rows={2} value={p.title} onChange={e => setP({ title: e.target.value })} aria-label="Tiêu đề" readOnly={shown?.id !== cur?.id} />
          <textarea ref={bodyRef} className="ed-body" value={p.body} onChange={e => setP({ body: e.target.value })} aria-label="Nội dung" readOnly={shown?.id !== cur?.id} />
          {p.cta && <span className="cta-chip">{p.cta.replace(/[.!]$/, '')}<Icon name="arrowRight" size={18} /></span>}
          {shown?.id !== cur?.id && <Alert kind="info">Đang xem V{shown?.versionNo} (chỉ đọc). Chọn V{cur?.versionNo} để biên tập.</Alert>}
        </div>}
        <div className="ed-foot"><span>Số từ: {words} từ</span><span className="grow" />{item && <Link className="small" to={`/write/${item.id}`}>Mở trình biên tập đầy đủ</Link>}<Btn perm="edit" disabledReason={!cur ? 'Chưa có nháp' : null} onClick={() => { if (qa?.decision === 'BLOCK') act(() => { autoRevise(cur!.id); setVerId(null); }, 'Đã viết lại (sửa theo QA) thành phiên bản mới'); else gen(); }}><Icon name="refresh" size={20} />Viết lại</Btn></div>
      </section>
      <Panel title="Nguồn & QA" sub="Nguồn tham chiếu và kiểm tra tuân thủ trước khi gửi duyệt" className="qa-panel">
        <div className="src-card"><Tile icon="file" tone="mint" size={46} iconSize={26} solid /><div><b>DNA Teenie V{db.dnaVersions.find(v => v.status === 'APPROVED_ACTIVE')?.versionNo}</b><div className="small muted">Định vị, đối tượng, giọng điệu, nguyên tắc nội dung</div><Link to="/dna" className="src-link">Xem tài liệu <Icon name="external" size={15} /></Link></div></div>
        <div className="kv-row"><Icon name="shieldPlain" size={22} />Trạng thái kiểm duyệt<span className="grow" /><Pill tone={review[1]}>{review[0]}</Pill></div>
        <button className="kv-row btnlike" disabled={!cur} onClick={() => { if (dirty) toast('info', 'Bạn có thay đổi chưa lưu – QA chạy trên phiên bản đã lưu'); act(() => runQaFor(cur!.id), 'Đã kiểm tra claim'); }}><Icon name="search" size={22} /><b>Kiểm tra claim</b><span className="grow" /><Icon name="chevRight" size={20} /></button>
        {qa && <div className={`result-box ${qa.decision === 'BLOCK' ? 'bad' : ''}`}><div className="rb-t"><Icon name={qa.decision === 'BLOCK' ? 'xCircle' : 'checkCircle'} size={24} />Kết quả kiểm tra<span className="grow" /><span className="small">QA {qa.total}/100</span></div>
          {checks.map(([ok, txt], i) => <div key={i} className={`rb-l ${ok ? 'ok' : 'no'}`}><Icon name={ok ? 'checkCircle' : 'xCircle'} size={19} />{txt}</div>)}
          {qa.decision === 'BLOCK' && <div className="rb-ex">{qa.checks.filter(c => c.result === 'BLOCK').slice(0, 3).map(c => <div key={c.id}>“{c.excerpt}” – {c.fix}</div>)}</div>}
        </div>}
        {item && <Link className="small" to={`/quality/${item.id}`}>Xem review & nguồn chi tiết →</Link>}
      </Panel>
    </div>
  </Page>;
}

/* ============================ M09-01 Video Script Studio ============================ */
const SCENE_TONE: Record<string, Tone> = { Hook: 'mint', 'Chuẩn bị': 'lav', Demo: 'pink', CTA: 'peach', 'Nội dung': 'gray' };
const sceneLabels = (n: number) => Array.from({ length: n }, (_, i) => i === 0 ? 'Hook' : i === n - 1 && n > 1 ? 'CTA' : i === 1 ? 'Chuẩn bị' : i === 2 ? 'Demo' : 'Nội dung');
export function ScriptNew() {
  const db = useDB(); const act = useAction(); const nav = useNavigate(); const [sp] = useSearchParams();
  const scripts = db.items.filter(i => !i.archived && isScript(i.format)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const [itemId, setItemId] = useState<string | null>(() => sp.get('item') ?? scripts[0]?.id ?? null);
  const item = db.items.find(i => i.id === itemId); const cur = item ? db.versions.find(v => v.id === item.currentVersionId) : undefined;
  const pre = db.briefs.find(b => b.id === sp.get('brief'));
  const initial = () => ({ format: (item?.format ?? pre?.format ?? 'TIKTOK_SCRIPT') as Format, duration: String(cur?.payload.durationSec ?? 45), sku: item?.sku ?? pre?.sku ?? 'KIT-LANDAU', persona: (item?.persona ?? pre?.persona ?? 'A') as PersonaCode, hook: cur?.payload.hook ?? 'Mẹ đã chuẩn bị gì cho con?', inject: false });
  const [f, setF] = useState(initial);
  const [dnaId, setDnaId] = useState(db.dnaVersions.find(v => v.status === 'APPROVED_ACTIVE')?.id ?? '');
  const sc = cur?.payload.scenes ?? [];
  const labels = sceneLabels(sc.length);
  const dur = cur?.payload.durationSec ?? (sc.length ? sc[sc.length - 1].endSec : 0);
  const total = sc.length ? sc[sc.length - 1].endSec - sc[0].startSec : 0;
  const qa = cur ? latestQa(cur.id) : undefined;
  const product = db.products.find(x => x.sku === f.sku);
  const blocked = product?.status === 'UPDATING' ? 'SKU đang cập nhật' : f.format === 'VIDEO_ADS_SCRIPT' && f.persona === 'B' ? 'Ads không nhắm teen' : f.hook.trim().length < 5 ? 'Nhập hook mở đầu' : null;
  const gen = () => { const r = act(() => generateDraft({ format: f.format, sku: f.sku, persona: f.persona, f: F_BY_PERSONA[f.persona], briefId: pre?.id ?? null, campaignId: pre?.campaignId ?? null, keyMessage: f.hook, cta: pre?.cta, durationSec: Number(f.duration), injectError: f.inject }), 'Đã sinh kịch bản và chạy QA'); if (r) setItemId(r.item.id); };
  const saveScenes = (next: Scene[], note: string) => act(() => { const nv = saveNewVersion(item!.id, { ...cur!.payload, scenes: next }, note, cur!.id); runQaFor(nv.id); }, `${note} – đã lưu phiên bản mới`);
  const segs = useMemo(() => { const groups: { l: string; s: number; e: number }[] = []; sc.forEach((s, i) => { const l = labels[i]; const g = groups[groups.length - 1]; if (g && g.l === l) g.e = s.endSec; else groups.push({ l, s: s.startSec, e: s.endSec }); }); return groups; }, [sc, labels]);
  const checks = qa ? [...qa.checks].sort((a, b) => (a.result === 'PASS' ? 1 : 0) - (b.result === 'PASS' ? 1 : 0)).slice(0, 3) : [];
  const lines = (t: string) => t.split(/\n|•|;|\s\|\s/).map(x => x.trim()).filter(Boolean);
  return <Page id="M09-01" title="Video Script Studio" desc="Tạo kịch bản video ngắn chuẩn platform, bám DNA thương hiệu"
    actions={<><Kebab align="right" items={[
      { label: 'Shot list (CSV)', onClick: () => download(`${item!.code}-shotlist.csv`, toCsv([['#', 'start', 'end', 'shot', 'action', 'dialogue', 'onScreen', 'props', 'audio'], ...sc.map((s, i) => [i + 1, secToTc(s.startSec), secToTc(s.endSec), s.shot, s.action, s.dialogue, s.onScreen, s.props, s.audio])]), 'text/csv;charset=utf-8'), disabled: !sc.length ? 'Chưa có kịch bản' : null },
      { label: 'Phụ đề (SRT)', onClick: () => download(`${item!.code}.srt`, scenesToSrt(sc)), disabled: !sc.length ? 'Chưa có kịch bản' : null },
      { label: 'Kịch bản (JSON)', onClick: () => download(`${item!.code}.json`, JSON.stringify(cur!.payload, null, 2), 'application/json'), disabled: !sc.length ? 'Chưa có kịch bản' : null },
    ]}><span className="btn"><Icon name="download" size={20} />Xuất kịch bản<Icon name="chevDown" size={18} /></span></Kebab>
      <Btn kind="primary" perm="run" disabledReason={blocked} onClick={gen}><Icon name="plus" size={20} />Sinh kịch bản</Btn></>}>
    <div className="script-grid">
      <Panel title="Brief kịch bản" className="brief-panel">
        <div className="fld"><div className="fld-l">Dạng video <span className="req">*</span></div><ISelect iconNode={<ChannelIcon ch={f.format === 'EDU_VIDEO' ? 'YouTube' : 'TikTok'} size={22} />} value={f.format} onChange={v => setF({ ...f, format: v })} label="Dạng video" options={SCRIPT_FORMATS.map(x => ({ value: x, label: x === 'TIKTOK_SCRIPT' ? 'TikTok' : FORMAT_LABEL[x] }))} /></div>
        <div className="fld"><div className="fld-l">Thời lượng <span className="req">*</span></div><ISelect icon="clock" value={f.duration} onChange={v => setF({ ...f, duration: v })} label="Thời lượng" options={['15', '30', '45', '60'].map(x => ({ value: x, label: `${x} giây` }))} /></div>
        <div className="fld"><div className="fld-l">SKU / Dòng sản phẩm <span className="req">*</span></div><ISelect icon="layers" value={f.sku} onChange={v => setF({ ...f, sku: v })} label="SKU" options={db.products.map(x => ({ value: x.sku, label: x.type === 'KIT' ? 'Kit' : x.label }))} /></div>
        <div className="fld"><div className="fld-l">Persona <span className="req">*</span></div><ISelect icon="users" value={f.persona} onChange={v => setF({ ...f, persona: v })} label="Persona" options={(['A', 'B', 'C'] as PersonaCode[]).map(x => ({ value: x, label: PERSONA_SHORT[x] }))} /></div>
        <div className="fld"><div className="fld-l">Hook (mở đầu) <span className="req">*</span></div><div className="ta-count"><textarea rows={4} maxLength={100} value={f.hook} onChange={e => setF({ ...f, hook: e.target.value })} aria-label="Hook mở đầu" /><span>{f.hook.length}/100</span></div></div>
        <label className="test-mode"><input type="checkbox" checked={f.inject} onChange={e => setF({ ...f, inject: e.target.checked })} />Chế độ kiểm thử: chèn lỗi claim cố ý</label>
        <span className="grow" />
        <Btn kind="primary" perm="run" className="w100 tall" disabledReason={blocked} onClick={gen}><Icon name="wand" size={22} />Sinh kịch bản mới</Btn>
        <Btn className="w100 tall mt-s" onClick={() => setF(initial())}><Icon name="refresh" size={20} />Làm mới brief</Btn>
      </Panel>
      <section className="card panel">
        <div className="panel-head"><h2 className="panel-title">{cur ? `Kịch bản video (${dur} giây)` : 'Kịch bản video'}</h2>{cur && <b className="dur-ok">{total}/{dur} giây</b>}</div>
        {!cur || !sc.length ? <Empty title="Chưa có kịch bản">Điền brief bên trái và bấm “Sinh kịch bản mới”.</Empty> : <>
          <div className="chev-bar">{segs.map((g, i) => <div key={i} className={`chev ${SCENE_TONE[g.l]} ${i === 0 ? 'first' : ''} ${i === segs.length - 1 ? 'last' : ''}`} style={{ flex: Math.max(7, g.e - g.s) }}><b>{g.l}</b><span>{secToTc(g.s).replace(/^0/, '')} – {secToTc(g.e).replace(/^0/, '')}</span></div>)}</div>
          <div className="scenes">{sc.map((s, i) => <div key={s.id} className="scene">
            <MockImg src={M7} rect={SCRIPT_THUMBS[i % SCRIPT_THUMBS.length]} className="sc-thumb" label={`Khung minh họa cảnh ${i + 1}`} />
            <div className="sc-main"><div className="sc-time"><span>{secToTc(s.startSec)} – {secToTc(s.endSec)}</span><Pill tone={SCENE_TONE[labels[i]]}>{labels[i]}</Pill></div>
            <div className="sc-cols">
              <div><div className="sc-h">Lời thoại</div><div className="sc-v">“{s.dialogue}”</div></div>
              <div><div className="sc-h">Hành động</div><div className="sc-v">{s.action}</div></div>
              <div><div className="sc-h">Chữ màn hình</div><div className={`sc-os ${SCENE_TONE[labels[i]]}`}>{lines(s.onScreen).length > 1 ? lines(s.onScreen).map((l, k) => <div key={k}>✓ {l}</div>) : s.onScreen || '—'}</div></div>
            </div></div>
            <Kebab items={[{ label: 'Sửa trong Storyboard', onClick: () => nav(`/scripts/${item!.id}/storyboard`) }, { label: 'Prompt pack', onClick: () => nav(`/scripts/${item!.id}/prompts`) }, { label: 'Xóa cảnh', onClick: () => saveScenes(sc.filter(x => x.id !== s.id), `Xóa cảnh ${i + 1}`), disabled: sc.length <= 1 ? 'Cần ít nhất 1 cảnh' : !can('edit') ? 'Không có quyền' : null, danger: true }]} />
          </div>)}</div>
          <div className="row between mt"><Btn className="outline-green" perm="edit" onClick={() => { const last = sc[sc.length - 1]; saveScenes([...sc, { ...last, id: uid('sc'), startSec: last.endSec, endSec: last.endSec + 5, dialogue: 'Lời thoại cảnh mới', action: 'Mô tả hành động', onScreen: '', claimRefs: [] }], 'Thêm cảnh'); }}><Icon name="plus" size={20} />Thêm cảnh</Btn><span className="total">Tổng thời lượng: <b>{total} giây</b></span></div>
        </>}
      </section>
      <Panel title="Nguồn & QA" className="qa-panel">
        <div className="qa-sec"><div className="qa-h"><Icon name="layers" size={22} />DNA & định hướng</div>
          <ISelect value={dnaId} onChange={setDnaId} label="DNA" options={db.dnaVersions.filter(v => v.status === 'APPROVED_ACTIVE').map(v => ({ value: v.id, label: `DNA Teenie V${v.versionNo}` }))} />
          <div className="ok-note"><Icon name="checkCircle" size={20} />Đã áp dụng DNA: giọng điệu, giá trị và nguyên tắc nội dung cho nhóm {f.persona === 'A' ? 'Mẹ & Con gái' : PERSONA_LABEL[f.persona]}.</div></div>
        <div className="qa-sec"><div className="qa-h"><Icon name="box" size={22} />Thông tin sản phẩm</div><ISelect value={f.sku} onChange={v => setF({ ...f, sku: v })} label="Sản phẩm" options={db.products.map(x => ({ value: x.sku, label: x.type === 'KIT' ? 'Kit' : x.label }))} />
          {product && <div className="small muted mt-s">{product.spec ?? 'Quy cách đang cập nhật'}{product.size ? ` · ${product.size}` : ''}</div>}</div>
        <div className="qa-sec"><div className="qa-h"><Icon name="shieldPlain" size={22} />Claim cần kiểm tra</div>
          {!qa ? <div className="small muted">Chưa chạy QA</div> : <div className={`claim-box ${qa.decision === 'BLOCK' ? 'bad' : ''}`}>{checks.map(c => <div key={c.id} className={`rb-l ${c.result === 'PASS' ? 'ok' : 'no'}`}><Icon name={c.result === 'PASS' ? 'checkCircle' : c.result === 'WARN' ? 'alertTri' : 'xCircle'} size={19} />{c.result === 'PASS' ? c.rule : `${c.rule}: “${c.excerpt}”`}</div>)}<div className="small mt-s">QA {qa.total}/100 · {qa.decision}</div></div>}</div>
        <div className="qa-sec"><div className="qa-h"><Icon name="file" size={22} />Kịch bản nháp</div>
          {item && cur ? <><Link to={`/scripts/${item.id}/storyboard`} className="file-card"><Tile icon="file" tone="lav" size={34} iconSize={18} /><span className="grow">Kịch_bản_{(item.channel || 'TikTok')}_{product?.type === 'KIT' ? 'Kit' : item.sku}_v{String(cur.versionNo).padStart(2, '0')}</span><Icon name="more" size={20} stroke={2.6} /></Link><div className="small muted">Cập nhật: {fmtDate(cur.createdAt, true).replace(',', '')}</div>
            {scripts.length > 1 && <ISelect value={item.id} onChange={setItemId} label="Chọn kịch bản khác" options={scripts.map(s => ({ value: s.id, label: `${s.code} · ${s.title}` }))} style={{ marginTop: 10 }} />}</> : <div className="small muted">Chưa có</div>}</div>
      </Panel>
    </div>
  </Page>;
}

/* ============================ M10-01 Image & Design Studio ============================ */
const KIND: Record<DesignProject['kind'], string> = { IMAGE: 'Bài social', CAROUSEL: 'Carousel/infographic', THUMBNAIL: 'Thumbnail', BACKGROUND: 'Background' };
const CONTEXTS = ['Góc chuẩn bị cá nhân', 'Bàn học pastel', 'Mẹ và con gái bên bàn học', 'Túi dự phòng trong cặp', 'Góc lớp học tôn trọng'];
const RATIO_PX: Record<string, string> = { '1:1': '1080 × 1080', '4:5': '1080 × 1350', '9:16': '1080 × 1920', '16:9': '1920 × 1080' };
const BANNED = /(logo\s+(của\s+)?(diana|kotex|laurier|whisper|always)|máu|vết thấm thật|khỏa thân|gợi cảm|sexy|bikini)/i;
const NEG = 'không logo thương hiệu khác, không máu/vết thấm thật, không gợi cảm hóa trẻ vị thành niên, không chữ méo, không watermark lạ';
export function DesignNew() {
  const db = useDB(); const act = useAction();
  const tpl = db.templates.find(t => t.status === 'ACTIVE');
  const [d, setD] = useState<DesignProject>(() => ({ id: uid('ds'), kind: 'IMAGE', title: 'Sẵn sàng mỗi ngày', ratio: '4:5', context: CONTEXTS[0], prompt: 'Nền pastel mint, ánh sáng tự nhiên, bố cục tối giản', negative: NEG, templateId: tpl?.id ?? null, assetIds: [], pages: [], versions: [], status: 'DRAFT', headlinePos: 'TOP', copy: 'Sẵn sàng mỗi ngày', sku: 'KIT-LANDAU' }));
  const [zoom, setZoom] = useState(80); const [full, setFull] = useState(false);
  const [vis, setVis] = useState({ bg: true, title: true, pack: true });
  const [editTitle, setEditTitle] = useState(false);
  const [refShown, setRefShown] = useState(true); const [uploads, setUploads] = useState<{ name: string; url: string }[]>([]); const [err, setErr] = useState<string | null>(null);
  const unsafe = BANNED.test(d.prompt + d.copy + d.context);
  const [a, b] = d.ratio.split(':').map(Number);
  const tokens = ['#1F6B4E', '#DDF1E6', '#FCE3EA', '#EEE8FB', '#FFF0DA'];
  const fullPrompt = `${KIND[d.kind]} tỷ lệ ${d.ratio}, bối cảnh: ${d.context}; ${d.prompt}; tiêu đề “${d.copy}” (Playfair Display italic, màu ${tokens[0]}); khoảng trống cho ảnh bao bì chính chủ; tông ${tokens.slice(1).join(', ')}`;
  const save = (status: DesignProject['status'], note: string) => act(() => { if (!can('edit')) throw new DomainError('FORBIDDEN', 'Không có quyền chỉnh thiết kế', 403); if (unsafe) throw new DomainError('UNSAFE_PROMPT', 'Prompt chứa yếu tố bị cấm', 422); mutate(x => { const i = x.designs.findIndex(y => y.id === d.id); const next = { ...d, status, prompt: d.prompt, versions: [...(i >= 0 ? x.designs[i].versions : []), { no: (i >= 0 ? x.designs[i].versions.length : 0) + 1, at: new Date().toISOString(), note }] }; if (i >= 0) x.designs[i] = next; else x.designs.unshift(next); audit('SAVE_DESIGN', 'design_project', d.title, 'OK', undefined, note); }); return true; }, note === 'Lưu draft' ? 'Đã lưu draft' : 'Đã xuất prompt pack');
  const onUpload = async (file: File) => { const head = new Uint8Array(await file.slice(0, 16).arrayBuffer()); const v = validateUpload(file.name, file.size, head); if (!v.ok) { setErr(v.reason!); return; } if (!file.type.startsWith('image/')) { setErr('Chỉ nhận ảnh PNG/JPG/WebP'); return; } setErr(null); setUploads(u => [...u, { name: file.name, url: URL.createObjectURL(file) }]); };
  const board = <div className={`artboard ${full ? 'full' : ''}`} style={{ aspectRatio: `${a} / ${b}`, width: full ? 'min(80vw, 70vh)' : `${zoom}%` }}>
    {vis.bg && <><div className="ab-bg" /><MockImg src={M6} rect={[626, 259, 750, 560]} style={{ position: 'absolute', left: 0, top: 0, width: '25.6%' }} /><MockImg src={M6} rect={[626, 812, 1111, 985]} style={{ position: 'absolute', left: 0, bottom: 0, width: '100%' }} /></>}
    {vis.title && <div className="ab-title" style={{ top: d.headlinePos === 'TOP' ? '12%' : d.headlinePos === 'CENTER' ? '40%' : '62%' }}>{d.copy}<svg viewBox="0 0 120 12" className="ab-swash" aria-hidden><path d="M2 9 C40 2 80 2 118 6" stroke="#F3A7C0" strokeWidth="3.5" fill="none" strokeLinecap="round" /></svg></div>}
    {vis.pack && (uploads[0] ? <img src={uploads[0].url} alt="Ảnh bao bì tải lên" className="ab-pack img" /> : <label className="ab-pack"><Icon name="image" size={40} stroke={1.4} /><span>Tải ảnh chính chủ</span><input type="file" accept="image/*" hidden onChange={e => e.target.files?.[0] && onUpload(e.target.files[0])} /></label>)}
  </div>;
  return <Page id="M10-01" title="Image & Design Studio" desc="Tạo và chỉnh sửa hình ảnh cho nội dung truyền thông"
    actions={<><Btn perm="edit" disabledReason={unsafe ? 'Prompt không an toàn' : null} onClick={() => save('DRAFT', 'Lưu draft')}><Icon name="bookmark" size={20} />Lưu draft</Btn>
      <Btn kind="primary" disabledReason={unsafe ? 'Prompt không an toàn' : null} onClick={() => { if (save('PROMPT_EXPORTED', 'Xuất prompt pack')) download(`${slugify(d.title)}-prompt.json`, JSON.stringify({ title: d.title, format: KIND[d.kind], ratio: d.ratio, size: RATIO_PX[d.ratio], prompt: fullPrompt, negative: d.negative, brandTokens: tokens, references: uploads.map(u => u.name), label: 'BẢN NHÁP – CHƯA XUẤT BẢN' }, null, 2), 'application/json'); }}><Icon name="sparkles" size={20} />Xuất prompt</Btn></>}>
    <div className="design-grid">
      <Panel title="Thiết lập ý tưởng" className="brief-panel">
        <div className="fld"><div className="fld-l">Bối cảnh</div><ISelect icon="tag" value={d.context} onChange={v => setD({ ...d, context: v })} label="Bối cảnh" options={CONTEXTS.map(x => ({ value: x, label: x }))} /></div>
        <div className="fld"><div className="fld-l">Format</div><ISelect icon="layers" value={d.kind} onChange={v => setD({ ...d, kind: v })} label="Format" options={(Object.keys(KIND) as DesignProject['kind'][]).map(k => ({ value: k, label: KIND[k] }))} /></div>
        <div className="fld"><div className="fld-l">Tỉ lệ</div><ISelect icon="crop" value={d.ratio} onChange={v => setD({ ...d, ratio: v })} label="Tỉ lệ" options={Object.keys(RATIO_PX).map(r => ({ value: r, label: r }))} /></div>
        <div className="fld"><div className="fld-l">Prompt</div><div className="ta-count"><textarea rows={4} maxLength={200} value={d.prompt} onChange={e => setD({ ...d, prompt: e.target.value })} aria-label="Prompt" /><span>{d.prompt.length}/200</span></div></div>
        {unsafe && <Alert kind="err">Prompt chứa yếu tố bị cấm (logo đối thủ, máu thật, gợi cảm hóa trẻ em) – không thể lưu/xuất.</Alert>}
        <div className="fld"><div className="fld-l">Ảnh tham chiếu <span className="muted" style={{ fontWeight: 400 }}>(tùy chọn)</span></div>
          <div className="ref-row">{refShown && <MockImg src={M6} rect={[298, 778, 435, 932]} className="ref-thumb" label="Ảnh tham chiếu: khăn trắng và hoa"><button className="ref-x" aria-label="Bỏ ảnh tham chiếu" onClick={() => setRefShown(false)}><Icon name="x" size={14} stroke={2.6} /></button></MockImg>}
            {uploads.slice(1).map(u => <img key={u.url} src={u.url} alt={u.name} className="ref-thumb" />)}
            <label className="ref-up"><Icon name="upload" size={28} /><span>Tải ảnh</span><input type="file" accept="image/*" hidden onChange={e => e.target.files?.[0] && onUpload(e.target.files[0])} /></label></div>
          {err && <Alert kind="err">{err}</Alert>}</div>
      </Panel>
      <section className="card panel canvas-panel">
        <div className="canvas-bar"><span className="ab-size">Artboard: {RATIO_PX[d.ratio]}</span><span className="grow" />
          <div className="zoom"><button aria-label="Thu nhỏ" onClick={() => setZoom(z => Math.max(40, z - 10))}><Icon name="minus" size={20} /></button><span>{zoom}%<Icon name="chevDown" size={16} /></span><button aria-label="Phóng to" onClick={() => setZoom(z => Math.min(100, z + 10))}><Icon name="plus" size={20} /></button></div>
          <button className="sq-btn" aria-label="Toàn màn hình" onClick={() => setFull(true)}><Icon name="maximize" size={20} /></button></div>
        <div className="canvas-area">{board}</div>
      </section>
      <Panel title="Lớp & tài sản" className="assets-panel">
        <div className="layer-list">
          <div className="layer"><button className="eye" aria-label="Ẩn/hiện nền" onClick={() => setVis(v => ({ ...v, bg: !v.bg }))}><Icon name="eye" size={20} style={{ opacity: vis.bg ? 1 : .3 }} /></button><span className="ly-sw" style={{ background: '#DDF1E6' }} /><span className="ly-t">Nền</span><Kebab items={[{ label: vis.bg ? 'Ẩn lớp' : 'Hiện lớp', onClick: () => setVis(v => ({ ...v, bg: !v.bg })) }]} /></div>
          <div className="layer"><button className="eye" aria-label="Ẩn/hiện tiêu đề" onClick={() => setVis(v => ({ ...v, title: !v.title }))}><Icon name="eye" size={20} style={{ opacity: vis.title ? 1 : .3 }} /></button><span className="ly-sw lav">T</span><span className="ly-t">Tiêu đề<small>{editTitle ? <input autoFocus value={d.copy} maxLength={60} onChange={e => setD({ ...d, copy: e.target.value, title: e.target.value })} onBlur={() => setEditTitle(false)} aria-label="Nội dung tiêu đề" /> : d.copy}</small></span><Kebab items={[{ label: 'Sửa chữ', onClick: () => setEditTitle(true) }, { label: 'Đặt lên trên', onClick: () => setD({ ...d, headlinePos: 'TOP' }) }, { label: 'Đặt giữa', onClick: () => setD({ ...d, headlinePos: 'CENTER' }) }, { label: 'Đặt dưới', onClick: () => setD({ ...d, headlinePos: 'BOTTOM' }) }]} /></div>
          <div className="layer"><button className="eye" aria-label="Ẩn/hiện ảnh bao bì" onClick={() => setVis(v => ({ ...v, pack: !v.pack }))}><Icon name="eye" size={20} style={{ opacity: vis.pack ? 1 : .3 }} /></button><span className="ly-sw pink"><Icon name="image" size={18} /></span><span className="ly-t">Ảnh bao bì chính chủ<small>{uploads[0] ? uploads[0].name : 'Chưa tải'}</small></span><Kebab items={[{ label: 'Gỡ ảnh', onClick: () => setUploads(u => u.slice(1)), disabled: uploads.length ? null : 'Chưa có ảnh' }]} /></div>
        </div>
        <h3 className="sub-h">Brand tokens</h3>
        <div className="tokens">{tokens.map(t => <span key={t} className="token" style={{ background: t }} title={t} />)}</div>
        <div className="row between sub-h2"><h3 className="sub-h" style={{ margin: 0 }}>Tài sản của dự án</h3><label className="btn sm outline-green"><Icon name="upload" size={17} />Upload<input type="file" accept="image/*" hidden onChange={e => e.target.files?.[0] && onUpload(e.target.files[0])} /></label></div>
        <div className="prov-box"><Icon name="plug" size={28} /><div><b>Chưa kết nối nhà cung cấp</b><div>Để xuất hình ảnh bằng AI, vui lòng kết nối nhà cung cấp trong <Link to="/settings/integrations">Cài đặt</Link>.</div></div></div>
        {db.designs.length > 0 && <div className="saved"><div className="small muted">Thiết kế đã lưu</div>{db.designs.slice(0, 4).map(x => <button key={x.id} className="saved-item" onClick={() => setD(structuredClone({ ...x, copy: x.copy || x.title }))}><span>{x.title}</span><span className="small muted">{x.ratio} · v{x.versions.length}</span></button>)}</div>}
      </Panel>
    </div>
    {full && <div className="overlay" onMouseDown={e => e.target === e.currentTarget && setFull(false)}><div style={{ position: 'relative' }}>{board}<button className="x-btn float" aria-label="Đóng" onClick={() => setFull(false)}><Icon name="x" size={22} /></button></div></div>}
  </Page>;
}

/* ============================ M11-01 Video AI Production ============================ */
const SC_TONES: Tone[] = ['mint', 'lav', 'pink', 'peach'];
export function VideoNew() {
  const db = useDB(); const act = useAction(); const nav = useNavigate(); const [sp] = useSearchParams();
  const scripts = db.items.filter(i => isScript(i.format) && !i.archived);
  const [scriptId, setScriptId] = useState(() => sp.get('script') ?? db.videos[0]?.scriptItemId ?? scripts[0]?.id ?? '');
  const it = db.items.find(i => i.id === scriptId); const v = it ? db.versions.find(x => x.id === it.currentVersionId) : undefined;
  const proj = db.videos.find(p => p.scriptItemId === scriptId);
  const st = v ? approvalState(v.id) : null;
  const scenes = proj ? proj.scenes.map(s => ({ id: s.id, prompt: s.prompt, start: s.startSec, end: s.endSec })) : (v?.payload.scenes ?? []).map(s => ({ id: s.id, prompt: s.visualPrompt || s.action, start: s.startSec, end: s.endSec }));
  const dur = proj?.durationSec ?? v?.payload.durationSec ?? (scenes.length ? scenes[scenes.length - 1].end : 0);
  const [selIdx, setSelIdx] = useState(0); const sel = scenes[Math.min(selIdx, Math.max(0, scenes.length - 1))];
  const [mode, setMode] = useState<VideoProject['mode']>(proj?.mode ?? 'TEXT_TO_VIDEO');
  const [cfg, setCfg] = useState({ character: '', clip: '8', ratio: proj?.ratio ?? '9:16' });
  const [t, setT] = useState(0); const [playing, setPlaying] = useState(false); const [refs, setRefs] = useState<string[]>([]); const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (!playing) return; const h = setInterval(() => setT(x => { const n = x + 0.25; if (n >= dur) { setPlaying(false); return dur; } return n; }), 250); return () => clearInterval(h); }, [playing, dur]);
  useEffect(() => { const i = scenes.findIndex(s => t >= s.start && t < s.end); if (playing && i >= 0 && i !== selIdx) setSelIdx(i); }, [t]); // eslint-disable-line
  const chars = ['Nữ sinh 13–15 tuổi, tóc buộc gọn, đồng phục kín đáo', 'Mẹ khoảng 40 tuổi, áo sơ mi pastel', 'Không dùng nhân vật (chỉ tay & đồ vật)'];
  const saveProject = () => act(() => {
    if (!can('edit')) throw new DomainError('FORBIDDEN', 'Không có quyền chỉnh video', 403);
    if (!it || !v?.payload.scenes) throw new DomainError('VALIDATION', 'Chọn kịch bản có phân cảnh', 400);
    mutate(d => {
      const ex = d.videos.find(p => p.scriptItemId === it.id);
      if (ex) { ex.mode = mode; ex.ratio = cfg.ratio; if (cfg.character) ex.character = cfg.character; audit('SAVE_VIDEO_PROJECT', 'video_project', ex.title); return; }
      const p: VideoProject = { id: uid('vp'), title: `Video – ${it.title}`, scriptItemId: it.id, mode, ratio: cfg.ratio, durationSec: v.payload.durationSec ?? 45, budgetVnd: null, character: cfg.character || chars[2], scenes: v.payload.scenes!.map(s => ({ id: uid('vs'), prompt: s.visualPrompt, status: 'PROMPT_ONLY', assetId: null, startSec: s.startSec, endSec: s.endSec, trimStart: 0, trimEnd: 0 })), cues: subtitleCuesFromScenes(v.payload.scenes!).map(c => ({ ...c, id: uid('cue') })), voice: null, audioStatus: 'NONE', renderStatus: 'NOT_RENDERED', qaIssues: [], createdAt: new Date().toISOString() };
      d.videos.unshift(p); audit('CREATE_VIDEO_PROJECT', 'video_project', p.title);
    });
  }, proj ? 'Đã lưu dự án video' : 'Đã tạo dự án video');
  const exportPrompt = () => { if (!scenes.length) return; download(`video-prompt-${slugify(it?.title ?? 'video')}.json`, JSON.stringify({ title: proj?.title ?? it?.title, mode, ratio: cfg.ratio, character: cfg.character || proj?.character || chars[2], negative: 'không gợi cảm hóa trẻ vị thành niên, không máu/vết thấm thật, không logo thương hiệu khác', scenes: scenes.map((s, i) => ({ scene: i + 1, start: s.start, end: s.end, clipSec: Number(cfg.clip), prompt: s.prompt })), label: 'BẢN NHÁP – xuất prompt thủ công, provider chưa kết nối' }, null, 2), 'application/json'); act(() => audit('EXPORT_VIDEO_PROMPT', 'video_project', it?.title ?? ''), 'Đã xuất prompt pack'); };
  const onRef = async (file: File) => { const head = new Uint8Array(await file.slice(0, 16).arrayBuffer()); const r = validateUpload(file.name, file.size, head); if (!r.ok) { setErr(r.reason!); return; } if (file.size > 200 * 1024 * 1024) { setErr('Tối đa 200 MB'); return; } setErr(null); setRefs(x => [...x, file.name]); };
  return <Page id="M11-01" title="Video AI Production" desc="Tạo video bằng AI từ script đã duyệt, quản lý cảnh và xuất prompt"
    actions={<><Btn perm="edit" disabledReason={!v?.payload.scenes ? 'Chọn kịch bản' : null} onClick={saveProject}><Icon name="bookmark" size={20} />Lưu dự án</Btn><Btn kind="primary" disabledReason={!scenes.length ? 'Chưa có cảnh' : null} onClick={exportPrompt}><Icon name="wand" size={20} />Xuất prompt</Btn></>}>
    <div className="warn-banner"><Icon name="alertCircle" size={28} stroke={1.7} /><b>Chưa kết nối nhà cung cấp – có thể xuất prompt thủ công</b>{st && !st.approved && <span className="small">· Kịch bản chưa duyệt: video chỉ dùng nội bộ</span>}</div>
    <div className="video-grid">
      <section className="card panel scenes-panel">
        <div className="vp-head"><Icon name="file" size={24} /><ISelect value={scriptId} onChange={x => { setScriptId(x); setSelIdx(0); setT(0); }} label="Chọn kịch bản" options={scripts.length ? scripts.map(s => ({ value: s.id, label: s.title })) : [{ value: '', label: 'Chưa có kịch bản' }]} className="plain" /></div>
        <div className="row"><span className="pill mint"><Icon name="clock" size={16} />{dur} giây</span>{st && <span className={`pill ${st.approved ? 'green' : 'amber'}`}>{st.approved ? 'Đã duyệt' : 'Chưa duyệt'}</span>}</div>
        <div className="hr" />
        <h3 className="sub-h" style={{ marginTop: 4 }}>Danh sách cảnh ({scenes.length})</h3>
        {!scenes.length ? <Empty title="Kịch bản chưa có phân cảnh"><Link to="/scripts/new">Tạo kịch bản</Link></Empty> : <div className="scene-list">{scenes.map((s, i) => <button key={s.id} className={`scene-card ${sel?.id === s.id ? 'on' : ''}`} onClick={() => { setSelIdx(i); setT(s.start); }}>
          <MockImg src={M9} rect={VIDEO_THUMBS[i % VIDEO_THUMBS.length]} className="sc-thumb sm" label={`Khung minh họa cảnh ${i + 1}`} />
          <span className="scc-b"><span className="row between"><b>Cảnh {i + 1}</b><span className="pill mint sm">{secToTc(s.start)}</span></span><span className="scc-t">{s.prompt}</span></span>
        </button>)}</div>}
      </section>
      <section className="card panel player-panel">
        <div className="vplayer"><MockImg src={M9} rect={[600, 259, 1079, 748]} label="Khung xem trước – chưa tạo video" style={{ width: '100%', borderRadius: 12 }} />
          <div className="pbar"><button className="pb-btn" aria-label={playing ? 'Tạm dừng' : 'Phát'} onClick={() => { if (t >= dur) setT(0); setPlaying(p => !p); }} disabled={!dur}><Icon name={playing ? 'pause' : 'play'} size={22} /></button><span className="pb-time">{secToTc(t).replace(/^0/, '')} / {secToTc(dur).replace(/^0/, '')}</span><input className="pb-range" type="range" min={0} max={dur || 1} step={0.25} value={t} onChange={e => setT(Number(e.target.value))} aria-label="Vị trí xem trước" style={{ ['--p' as string]: `${dur ? (t / dur) * 100 : 0}%` }} /><Icon name="volume" size={22} /><Icon name="maximize" size={22} /></div></div>
      </section>
      <Panel title="Cấu hình cảnh" icon="sliders" className="cfg-panel">
        <div className="seg wide"><button className={mode === 'TEXT_TO_VIDEO' ? 'on' : ''} onClick={() => setMode('TEXT_TO_VIDEO')}><Icon name="video" size={20} />Text-to-video</button><button className={mode === 'IMAGE_TO_VIDEO' ? 'on' : ''} onClick={() => setMode('IMAGE_TO_VIDEO')}><Icon name="image" size={20} />Image-to-video</button></div>
        <div className="cfg-rows">
          <div className="cfg-row"><Icon name="user1" size={20} /><span>Character</span><ISelect value={cfg.character} onChange={x => setCfg({ ...cfg, character: x })} label="Nhân vật" options={[{ value: '', label: '–' }, ...chars.map(c => ({ value: c, label: c }))]} /></div>
          <div className="cfg-row"><Icon name="clock" size={20} /><span>Thời lượng</span><ISelect value={cfg.clip} onChange={x => setCfg({ ...cfg, clip: x })} label="Thời lượng clip" options={['4', '6', '8', '10'].map(x => ({ value: x, label: `${x} giây` }))} /></div>
          <div className="cfg-row"><Icon name="square" size={20} /><span>Tỷ lệ khung hình</span><ISelect value={cfg.ratio} onChange={x => setCfg({ ...cfg, ratio: x })} label="Tỷ lệ" options={[{ value: '9:16', label: '9:16 (Dọc)' }, { value: '1:1', label: '1:1 (Vuông)' }, { value: '4:5', label: '4:5' }, { value: '16:9', label: '16:9 (Ngang)' }]} /></div>
          <div className="cfg-row"><Icon name="coins" size={20} /><span>Ngân sách (ước tính)</span><b className="cfg-v">{proj?.budgetVnd ? new Intl.NumberFormat('vi-VN').format(proj.budgetVnd) + 'đ' : '—'}</b></div>
        </div>
        <Btn className="w100 tall gen-btn" disabledReason="CONFIG_REQUIRED – chưa kết nối provider video AI"><Icon name="sparkles" size={20} />Tạo cảnh</Btn>
        <div className="small muted row" style={{ gap: 6, flexWrap: 'nowrap' }}><Icon name="info" size={17} />Chưa kết nối nhà cung cấp, không thể tạo video.</div>
        <h3 className="sub-h"><Icon name="image" size={20} /> Nguồn tham chiếu</h3>
        <label className="drop2"><Icon name="cloudUp" size={30} /><b>Tải ảnh / video tham chiếu</b><span>PNG, JPG, MP4 (tối đa 200 MB)</span><input type="file" accept="image/png,image/jpeg,video/mp4" hidden onChange={e => e.target.files?.[0] && onRef(e.target.files[0])} /></label>
        {refs.length > 0 && <div className="small mt-s">{refs.map(r => <div key={r}>• {r} (chỉ trong phiên này)</div>)}</div>}
        {err && <Alert kind="err">{err}</Alert>}
        {proj && <Link className="small" to={`/video/${proj.id}/edit`}>Mở dựng & QA →</Link>}
      </Panel>
    </div>
    <Panel title="Timeline" className="tl-panel" icon="film" actions={<span className="pill mint">{scenes.length} cảnh • {dur} giây</span>}>
      {!scenes.length ? <Empty title="Chưa có cảnh" /> : <div className="vtl">
        <div className="vtl-ticks">{[...scenes.map(s => s.start), dur].map((s, i) => <span key={i} style={{ left: `${(s / Math.max(1, dur)) * 100}%` }}>{secToTc(s)}</span>)}</div>
        <div className="vtl-bar">{scenes.map((s, i) => <button key={s.id} className={`vtl-seg ${SC_TONES[i % SC_TONES.length]} ${sel?.id === s.id ? 'on' : ''}`} style={{ left: `${(s.start / Math.max(1, dur)) * 100}%`, width: `calc(${((s.end - s.start) / Math.max(1, dur)) * 100}% - 6px)` }} onClick={() => { setSelIdx(i); setT(s.start); }}>
          <MockImg src={M9} rect={VIDEO_THUMBS[i % VIDEO_THUMBS.length]} className="vtl-thumb" /><span><b>Cảnh {i + 1}</b><small>{secToTc(s.start)} – {secToTc(s.end)} ({s.end - s.start} giây)</small></span>
        </button>)}</div>
        <div className="vtl-head" style={{ left: `${(t / Math.max(1, dur)) * 100}%` }} />
      </div>}
    </Panel>
  </Page>;
}
