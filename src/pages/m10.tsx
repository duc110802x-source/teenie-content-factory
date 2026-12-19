import { useState } from 'react';
import { useDB, mutate, audit, can, DomainError } from '../domain/store';
import type { DesignProject, BrandTemplate } from '../domain/types';
import { Page, Card, Btn, Field, Chip, Alert, Empty, useAction, Select, Modal } from '../ui/kit';
import { fmtDate, uid, download, slugify } from '../domain/util';

const KIND: Record<DesignProject['kind'], string> = { IMAGE: 'Ảnh bài đăng', CAROUSEL: 'Carousel/infographic', THUMBNAIL: 'Thumbnail', BACKGROUND: 'Background' };
const RATIOS = ['1:1', '4:5', '9:16', '16:9'];
const BANNED = /(logo\s+(của\s+)?(diana|kotex|laurier|whisper|always)|máu|vết thấm thật|khỏa thân|gợi cảm|sexy|bikini)/i;
const NEG = 'không logo thương hiệu khác, không máu/vết thấm thật, không gợi cảm hóa trẻ vị thành niên, không chữ méo, không bàn tay dị dạng, không watermark lạ';

function buildPrompt(d: Pick<DesignProject, 'kind' | 'ratio' | 'context' | 'copy' | 'headlinePos'>, tpl?: BrandTemplate) {
  const tk = tpl?.tokens ?? {};
  return `${KIND[d.kind]} tỷ lệ ${d.ratio}, phong cách ấm áp, sạch sẽ, tông ${tk.primary ?? '#1C6555'} + ${tk.pink ?? '#F7DCE6'} + ${tk.lavender ?? '#EAE2F7'}; bối cảnh: ${d.context}; khoảng trống cho tiêu đề ở ${d.headlinePos === 'TOP' ? 'phía trên' : d.headlinePos === 'CENTER' ? 'giữa' : 'phía dưới'}; chữ: “${d.copy}” (font ${tk.font ?? 'Be Vietnam Pro'}); nhân vật minh họa người Việt, trang phục kín đáo; ánh sáng tự nhiên`;
}
const save = (d: DesignProject, note: string) => { if (!can('edit')) throw new DomainError('FORBIDDEN', 'Không có quyền chỉnh thiết kế', 403); if (BANNED.test(d.prompt + d.context + d.copy)) throw new DomainError('UNSAFE_PROMPT', 'Prompt chứa yếu tố bị cấm (logo đối thủ, máu thật, gợi cảm hóa trẻ em)', 422); mutate(db => { const i = db.designs.findIndex(x => x.id === d.id); const next = { ...d, versions: [...d.versions, { no: d.versions.length + 1, at: new Date().toISOString(), note }] }; if (i >= 0) db.designs[i] = next; else db.designs.unshift(next); audit('SAVE_DESIGN', 'design_project', d.title, 'OK', undefined, `v${next.versions.length}`); }); };

function Canvas({ d, w = 220 }: { d: Pick<DesignProject, 'ratio' | 'copy' | 'headlinePos' | 'title'>; w?: number }) {
  const [a, b] = d.ratio.split(':').map(Number); const h = Math.round(w * b / a);
  return <div className="placeholder-media" style={{ width: w, height: h, display: 'flex', flexDirection: 'column', justifyContent: d.headlinePos === 'TOP' ? 'flex-start' : d.headlinePos === 'CENTER' ? 'center' : 'flex-end', padding: 12, background: 'linear-gradient(160deg,#E4F2EB,#F7DCE6 60%,#EAE2F7)', position: 'relative' }}>
    <b style={{ color: '#1C6555', fontSize: Math.max(12, w / 14) }}>{d.copy || d.title}</b><span className="small muted">Placeholder · {d.ratio}</span><span style={{ position: 'absolute', top: 6, right: 8, fontWeight: 800, color: '#1C6555', fontSize: 11 }}>TEENIE</span>
  </div>;
}

export function DesignNew() {
  const db = useDB(); const act = useAction();
  const tpl = db.templates.find(t => t.status === 'ACTIVE');
  const [d, setD] = useState<DesignProject>(() => ({ id: uid('ds'), kind: 'IMAGE', title: 'Ảnh bài đăng mới', ratio: '4:5', context: 'Mẹ và con gái ngồi bên bàn học, mở túi Kit Lần Đầu', prompt: '', negative: NEG, templateId: tpl?.id ?? null, assetIds: [], pages: [], versions: [], status: 'DRAFT', headlinePos: 'TOP', copy: 'Lần đầu – mình cùng chuẩn bị', sku: 'KIT-LANDAU' }));
  const t = db.templates.find(x => x.id === d.templateId);
  const prompt = d.prompt || buildPrompt(d, t);
  const unsafe = BANNED.test(prompt + d.copy + d.context);
  return <Page id="M10-01" title="Image & Design Studio" desc="Tạo brief hình + prompt pack theo brand template. DEMO không sinh ảnh (provider chưa kết nối) – xem trước bằng placeholder có nhãn.">
    <div className="split" style={{ gridTemplateColumns: 'minmax(0,1fr) 320px' }}>
      <Card><div className="stack">
        <div className="grid g3"><Field label="Loại"><Select value={d.kind} onChange={v => setD({ ...d, kind: v })} options={(Object.keys(KIND) as DesignProject['kind'][]).map(k => ({ value: k, label: KIND[k] }))} /></Field><Field label="Tỷ lệ"><Select value={d.ratio} onChange={v => setD({ ...d, ratio: v })} options={RATIOS.map(r => ({ value: r, label: r }))} /></Field><Field label="Template"><Select value={d.templateId ?? ''} onChange={v => setD({ ...d, templateId: v || null })} options={[{ value: '', label: '—' }, ...db.templates.map(x => ({ value: x.id, label: `${x.name} v${x.version} (${x.status})` }))]} /></Field></div>
        <Field label="Tên"><input value={d.title} onChange={e => setD({ ...d, title: e.target.value })} /></Field>
        <Field label="Bối cảnh"><textarea value={d.context} onChange={e => setD({ ...d, context: e.target.value })} /></Field>
        <div className="grid g2"><Field label="Chữ trên ảnh"><input value={d.copy} onChange={e => setD({ ...d, copy: e.target.value })} /></Field><Field label="Vị trí tiêu đề"><Select value={d.headlinePos} onChange={v => setD({ ...d, headlinePos: v })} options={[{ value: 'TOP', label: 'Trên' }, { value: 'CENTER', label: 'Giữa' }, { value: 'BOTTOM', label: 'Dưới' }]} /></Field></div>
        <Field label="SKU"><Select value={d.sku} onChange={v => setD({ ...d, sku: v })} options={db.products.map(p => ({ value: p.sku, label: p.label }))} /></Field>
        <Field label="Tài sản tham chiếu (đã có quyền)"><div className="row">{db.assets.filter(a => a.rights === 'OWNED' || a.rights === 'LICENSED').map(a => <label key={a.id} className="row small"><input type="checkbox" checked={d.assetIds.includes(a.id)} onChange={e => setD({ ...d, assetIds: e.target.checked ? [...d.assetIds, a.id] : d.assetIds.filter(x => x !== a.id) })} />{a.name}</label>)}</div></Field>
        <Field label="Prompt (tự sinh – có thể sửa)"><textarea rows={5} value={prompt} onChange={e => setD({ ...d, prompt: e.target.value })} /></Field>
        <Field label="Negative prompt"><textarea value={d.negative} onChange={e => setD({ ...d, negative: e.target.value })} /></Field>
        {unsafe && <Alert kind="err">Prompt chứa yếu tố bị cấm – không thể lưu/xuất.</Alert>}
        <div className="row">
          <Btn perm="edit" disabledReason={unsafe ? 'Prompt không an toàn' : null} onClick={() => act(() => save({ ...d, prompt }, 'Lưu nháp'), 'Đã lưu thiết kế')}>Lưu</Btn>
          <Btn kind="primary" disabledReason={unsafe ? 'Prompt không an toàn' : null} onClick={() => { download(`${slugify(d.title)}-prompt.json`, JSON.stringify({ title: d.title, ratio: d.ratio, prompt, negative: d.negative, template: t?.name, copy: d.copy, label: 'BẢN NHÁP – CHƯA XUẤT BẢN' }, null, 2), 'application/json'); act(() => save({ ...d, prompt, status: 'PROMPT_EXPORTED' }, 'Xuất prompt pack')); }}>Xuất prompt pack</Btn>
          <Btn disabledReason="CONFIG_REQUIRED – chưa kết nối provider tạo ảnh">Sinh ảnh</Btn>
        </div>
      </div></Card>
      <div className="stack"><Card title="Xem trước (placeholder)"><Canvas d={d} w={260} /></Card>
        <Card title={`Thiết kế đã lưu (${db.designs.length})`}>{!db.designs.length ? <Empty title="Chưa có" /> : db.designs.map(x => <div key={x.id} className="list-item small" onClick={() => setD(structuredClone(x))}><div className="row between"><b>{x.title}</b><Chip>{x.status}</Chip></div><div className="muted">{KIND[x.kind]} · {x.ratio} · v{x.versions.length}</div></div>)}</Card></div>
    </div>
  </Page>;
}

export function Carousel() {
  const db = useDB(); const act = useAction();
  const sources = db.items.filter(i => i.format === 'CAROUSEL' && !i.archived);
  const [srcId, setSrcId] = useState(sources[0]?.id ?? '');
  const src = db.items.find(i => i.id === srcId); const v = src ? db.versions.find(x => x.id === src.currentVersionId) : undefined;
  const [pages, setPages] = useState<DesignProject['pages'] | null>(null);
  const pg = pages ?? v?.payload.pages ?? [];
  const noSource = pg.filter(p => /\d|mm|miếng|gói|cm/.test(p.body) && !p.source.trim());
  const exportSvg = () => { pg.forEach((p, i) => { const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350"><rect width="100%" height="100%" fill="#F7F8F5"/><rect x="0" y="0" width="1080" height="12" fill="#1C6555"/><text x="80" y="200" font-family="Be Vietnam Pro, Arial" font-size="64" font-weight="700" fill="#1C6555">${esc(p.title)}</text>${wrap(p.body, 34).map((l, j) => `<text x="80" y="${320 + j * 56}" font-family="Be Vietnam Pro, Arial" font-size="40" fill="#1E2A26">${esc(l)}</text>`).join('')}<text x="80" y="1270" font-family="Arial" font-size="24" fill="#6B7A75">Nguồn: ${esc(p.source || '—')} · ${i + 1}/${pg.length}${v?.status !== 'APPROVED' ? ' · BẢN NHÁP' : ''}</text><text x="900" y="1270" font-family="Arial" font-weight="800" font-size="30" fill="#1C6555">TEENIE</text></svg>`; download(`carousel-${i + 1}.svg`, svg, 'image/svg+xml'); }); };
  return <Page id="M10-02" title="Carousel & infographic" desc="Mỗi trang có số liệu phải có nguồn. Xuất SVG 1080×1350 theo brand template (không cần provider ảnh).">
    {!sources.length ? <Card><Empty title="Chưa có nội dung carousel">Tạo ở Writing Studio với định dạng Carousel.</Empty></Card> : <>
      <div className="row mb"><Select value={srcId} onChange={id => { setSrcId(id); setPages(null); }} options={sources.map(s => ({ value: s.id, label: `${s.code} · ${s.title}` }))} />{v && <Chip>{v.status}</Chip>}</div>
      {noSource.length > 0 && <Alert kind="warn">{noSource.length} trang có số liệu nhưng thiếu nguồn – bổ sung trước khi xuất READY.</Alert>}
      <div className="split-2 mt">
        <Card title="Trang"><div className="stack">{pg.map((p, i) => <div key={i} className="list-item"><b className="small">Trang {i + 1}</b><input value={p.title} onChange={e => setPages(pg.map((x, j) => j === i ? { ...x, title: e.target.value } : x))} /><textarea rows={2} value={p.body} onChange={e => setPages(pg.map((x, j) => j === i ? { ...x, body: e.target.value } : x))} /><input placeholder="Nguồn" value={p.source} onChange={e => setPages(pg.map((x, j) => j === i ? { ...x, source: e.target.value } : x))} /></div>)}
          <div className="row"><Btn perm="edit" onClick={() => act(() => save({ id: uid('ds'), kind: 'CAROUSEL', title: `Carousel ${src!.code}`, ratio: '4:5', context: src!.title, prompt: '', negative: NEG, templateId: db.templates.find(t => t.status === 'ACTIVE')?.id ?? null, assetIds: [], pages: pg, versions: [], status: 'DRAFT', headlinePos: 'TOP', copy: pg[0]?.title ?? '', sku: src!.sku }, 'Lưu carousel'), 'Đã lưu bản thiết kế carousel')}>Lưu thiết kế</Btn><Btn kind="primary" onClick={exportSvg}>Xuất SVG</Btn></div></div></Card>
        <Card title="Xem trước"><div className="grid g2">{pg.map((p, i) => <div key={i} className="preview-card" style={{ aspectRatio: '4/5', borderTop: '6px solid var(--primary)' }}><b style={{ color: 'var(--primary)' }}>{p.title}</b><p className="small">{p.body}</p><div className="small muted">Nguồn: {p.source || '—'} · {i + 1}/{pg.length}</div></div>)}</div></Card>
      </div></>}
  </Page>;
}
const esc = (s: string) => s.replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]!));
function wrap(s: string, n: number) { const out: string[] = []; let line = ''; for (const w of s.split(/\s+/)) { if ((line + ' ' + w).trim().length > n) { out.push(line.trim()); line = w; } else line += ' ' + w; } if (line.trim()) out.push(line.trim()); return out.slice(0, 16); }

export function DesignVariants() {
  const db = useDB(); const act = useAction();
  const [base, setBase] = useState({ kind: 'THUMBNAIL' as DesignProject['kind'], ratio: '9:16', context: 'Nữ sinh mỉm cười chuẩn bị cặp đi học', copy: 'Ngày đến lớp – chủ động hơn', title: 'Thumbnail F2' });
  const [picked, setPicked] = useState<number | null>(null);
  const tpl = db.templates.find(t => t.status === 'ACTIVE');
  const vars = (['TOP', 'CENTER', 'BOTTOM'] as const).map((pos, i) => ({ ...base, headlinePos: pos, prompt: buildPrompt({ ...base, headlinePos: pos }, tpl), label: String.fromCharCode(65 + i) }));
  return <Page id="M10-03" title="Thumbnail & background" desc="Sinh 3 biến thể bố cục (vị trí tiêu đề). Kiểm tra vùng an toàn UI TikTok/Reels; chọn 1 để lưu.">
    <Card><div className="grid g4"><Field label="Loại"><Select value={base.kind} onChange={v => setBase({ ...base, kind: v })} options={[{ value: 'THUMBNAIL', label: 'Thumbnail' }, { value: 'BACKGROUND', label: 'Background' }]} /></Field><Field label="Tỷ lệ"><Select value={base.ratio} onChange={v => setBase({ ...base, ratio: v })} options={RATIOS.map(r => ({ value: r, label: r }))} /></Field><Field label="Chữ"><input value={base.copy} onChange={e => setBase({ ...base, copy: e.target.value })} /></Field><Field label="Bối cảnh"><input value={base.context} onChange={e => setBase({ ...base, context: e.target.value })} /></Field></div></Card>
    <div className="grid g3 mt">{vars.map((v, i) => <Card key={v.label} title={`Biến thể ${v.label}`} actions={picked === i ? <Chip color="green">Đã chọn</Chip> : null}>
      <Canvas d={v} w={200} />
      {base.ratio === '9:16' && v.headlinePos === 'BOTTOM' && <Alert kind="warn">Tiêu đề dưới dễ bị che bởi caption/nút của TikTok/Reels.</Alert>}
      <div className="small muted mt-s">{v.prompt.slice(0, 160)}…</div>
      <Btn sm kind="primary" perm="edit" className="mt-s" onClick={() => { const ok = act(() => { save({ id: uid('ds'), kind: v.kind, title: `${base.title} – ${v.label}`, ratio: v.ratio, context: v.context, prompt: v.prompt, negative: NEG, templateId: tpl?.id ?? null, assetIds: [], pages: [], versions: [], status: 'DRAFT', headlinePos: v.headlinePos, copy: v.copy, sku: 'BVS-245' }, `Chọn biến thể ${v.label}`); return true; }, 'Đã lưu biến thể'); if (ok) setPicked(i); }}>Chọn & lưu</Btn>
    </Card>)}</div>
  </Page>;
}

export function Templates() {
  const db = useDB(); const act = useAction();
  const [edit, setEdit] = useState<BrandTemplate | null>(null);
  const [sel, setSel] = useState(db.templates[0]?.id ?? '');
  const t = db.templates.find(x => x.id === sel);
  return <Page id="M10-04" title="Brand template & xuất đa kích thước" desc="Template có phiên bản; chỉ 1 bản ACTIVE. Màu chính thức chưa có brand kit gốc → dùng token DEMO, gắn nhãn." actions={<Btn perm="edit" onClick={() => t && setEdit({ ...structuredClone(t), id: uid('tp'), version: Math.max(...db.templates.map(x => x.version)) + 1, status: 'DRAFT' })}>Tạo phiên bản mới</Btn>}>
    <Alert kind="warn">Chưa có logo/brand kit chính chủ – token màu là giá trị DEMO theo Master Prompt UI, cần chủ thương hiệu xác nhận.</Alert>
    <div className="split mt" style={{ gridTemplateColumns: '280px minmax(0,1fr)' }}>
      <Card title="Template">{db.templates.map(x => <div key={x.id} className={`list-item ${sel === x.id ? 'on' : ''}`} onClick={() => setSel(x.id)}><div className="row between"><b className="small">{x.name} v{x.version}</b><Chip color={x.status === 'ACTIVE' ? 'green' : 'gray'}>{x.status}</Chip></div>
        {x.status === 'DRAFT' && <Btn sm perm="approve" onClick={() => act(() => mutate(d => { d.templates.forEach(y => { if (y.status === 'ACTIVE') y.status = 'RETIRED'; }); d.templates.find(y => y.id === x.id)!.status = 'ACTIVE'; audit('ACTIVATE_TEMPLATE', 'brand_template', `${x.name} v${x.version}`); }), 'Đã kích hoạt template')}>Kích hoạt</Btn>}</div>)}</Card>
      {t ? <Card title={`${t.name} v${t.version}`}>
        <div className="row">{Object.entries(t.tokens).map(([k, v]) => <div key={k} className="small" style={{ textAlign: 'center' }}>{/^#/.test(v) ? <div style={{ width: 56, height: 40, background: v, borderRadius: 8, border: '1px solid #ddd' }} /> : <div style={{ height: 40, display: 'flex', alignItems: 'center' }}>{v}</div>}<div className="muted">{k}</div><div className="mono">{v}</div></div>)}</div>
        <b className="small mt" style={{ display: 'block' }}>Xem trước đa kích thước</b>
        <div className="row mt-s" style={{ alignItems: 'flex-end' }}>{t.ratios.map(r => <div key={r}><Canvas d={{ ratio: r, copy: 'Teenie – sẵn sàng từ lần đầu', headlinePos: 'TOP', title: '' }} w={r === '16:9' ? 220 : 130} /><div className="small muted">{r}</div></div>)}</div>
        <div className="small muted mt">Cập nhật {fmtDate(new Date().toISOString())} · Xuất đa kích thước thật cần provider render (CONFIG_REQUIRED).</div>
      </Card> : <Card><Empty title="Chọn template" /></Card>}
    </div>
    {edit && <Modal title={`Template mới v${edit.version}`} onClose={() => setEdit(null)} footer={<><Btn onClick={() => setEdit(null)}>Hủy</Btn><Btn kind="primary" onClick={() => { act(() => mutate(d => { if (Object.values(edit.tokens).some(v => /^#/.test(v) && !/^#[0-9a-f]{6}$/i.test(v))) throw new DomainError('VALIDATION', 'Mã màu phải dạng #RRGGBB', 400); d.templates.unshift(edit); audit('NEW_TEMPLATE_VERSION', 'brand_template', `${edit.name} v${edit.version}`, 'OK', undefined, 'DRAFT'); }), 'Đã tạo template nháp'); setEdit(null); }}>Lưu nháp</Btn></>}>
      <div className="stack">{Object.entries(edit.tokens).map(([k, v]) => <Field key={k} label={k}><input value={v} onChange={e => setEdit({ ...edit, tokens: { ...edit.tokens, [k]: e.target.value } })} /></Field>)}</div>
    </Modal>}
  </Page>;
}
