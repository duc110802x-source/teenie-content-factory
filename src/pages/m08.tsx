import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useDB, generateDraft, versionsOf, latestQa, runQaFor, sendToReview, saveNewVersion, restoreAsDraft, autoRevise, approvalState, archiveItem, monthSpend, type CreateContentInput } from '../domain/store';
import type { Format, FLine, PersonaCode, ContentPayload, ContentVersion, ContentItem, QaReport } from '../domain/types';
import { Page, Card, Btn, Field, Chip, Alert, Empty, Tabs, useAction, Select, ContentChip, CheckChip, Confirm, highlight, Bar } from '../ui/kit';
import { fmtDate, vnd, FORMAT_LABEL, WRITING_FORMATS, F_LABEL, PERSONA_LABEL, RATE_CARD_DEMO, isScript, shortHash } from '../domain/util';
import { payloadText } from '../domain/qa';

export function formatOptions(list: Format[]) { return list.map(f => ({ value: f, label: FORMAT_LABEL[f] })); }

export function GenForm({ formats, onDone, title, scriptMode }: { formats: Format[]; onDone: (itemId: string) => void; title: string; scriptMode?: boolean }) {
  const db = useDB(); const act = useAction(); const [sp] = useSearchParams();
  const pre = db.briefs.find(b => b.id === sp.get('brief'));
  const [f, setF] = useState<CreateContentInput & { briefId: string | null }>({ format: pre && formats.includes(pre.format) ? pre.format : formats[0], sku: pre?.sku ?? 'KIT-LANDAU', persona: pre?.persona ?? 'A', f: pre?.mainF ?? 'F1', briefId: pre?.id ?? null, campaignId: pre?.campaignId ?? null, keyMessage: pre?.keyMessage ?? '', cta: pre?.cta ?? '', tone: 'Ấm áp, rõ ràng', injectError: false, durationSec: 45, keyword: '', formulaId: '' });
  const brief = db.briefs.find(b => b.id === f.briefId);
  const product = db.products.find(p => p.sku === f.sku);
  const formulas = db.formulas.filter(fm => fm.versions[fm.versions.length - 1].status === 'APPROVED_ACTIVE');
  const est = RATE_CARD_DEMO[f.format];
  const spent = monthSpend().estimated; const cap = db.workspace.budgetMonthVnd;
  const blocked = product?.status === 'UPDATING' ? 'SKU đang cập nhật – không sinh nội dung bán hàng' : (f.format === 'ADS_COPY' || f.format === 'VIDEO_ADS_SCRIPT') && f.persona === 'B' ? 'Ads không nhắm teen' : null;
  const go = () => { const r = act(() => generateDraft({ ...f, formulaId: f.formulaId || undefined, keyword: f.keyword || undefined }), 'Đã tạo bản nháp và chạy QA'); if (r) onDone(r.item.id); };
  return <div className="split" style={{ gridTemplateColumns: 'minmax(0,1fr) 320px' }}>
    <Card title={title}><div className="stack">
      <Field label="Brief (khuyến nghị)"><Select value={f.briefId ?? ''} onChange={v => { const b = db.briefs.find(x => x.id === v); setF({ ...f, briefId: v || null, ...(b ? { sku: b.sku, persona: b.persona, f: b.mainF, keyMessage: b.keyMessage, cta: b.cta, campaignId: b.campaignId, format: formats.includes(b.format) ? b.format : f.format } : {}) }); }} options={[{ value: '', label: '— Nhập tay (không brief) —' }, ...db.briefs.map(b => ({ value: b.id, label: `${b.code} · ${b.status === 'APPROVED' ? 'Ready' : 'Nháp'} · ${b.keyMessage.slice(0, 50)}` }))]} /></Field>
      {brief && brief.status !== 'APPROVED' && <Alert kind="warn">Brief chưa duyệt – vẫn tạo nháp được nhưng lệnh hàng loạt yêu cầu brief Ready.</Alert>}
      <div className="grid g4">
        <Field label="Định dạng"><Select value={f.format} onChange={v => setF({ ...f, format: v })} options={formatOptions(formats)} /></Field>
        <Field label="SKU"><Select value={f.sku} onChange={v => setF({ ...f, sku: v })} options={db.products.map(p => ({ value: p.sku, label: p.label + (p.status === 'UPDATING' ? ' (đang cập nhật)' : '') }))} /></Field>
        <Field label="Persona"><Select value={f.persona} onChange={v => setF({ ...f, persona: v })} options={(['A', 'B', 'C'] as PersonaCode[]).map(p => ({ value: p, label: PERSONA_LABEL[p] }))} /></Field>
        <Field label="Tuyến F"><Select value={f.f} onChange={v => setF({ ...f, f: v as FLine })} options={(['F1', 'F2', 'F3'] as FLine[]).map(x => ({ value: x, label: F_LABEL[x] }))} /></Field>
      </div>
      <Field label="Thông điệp chính"><textarea value={f.keyMessage} onChange={e => setF({ ...f, keyMessage: e.target.value })} /></Field>
      <div className="grid g2"><Field label="CTA"><input value={f.cta} onChange={e => setF({ ...f, cta: e.target.value })} /></Field><Field label="Tone"><input value={f.tone} onChange={e => setF({ ...f, tone: e.target.value })} /></Field></div>
      {f.format === 'SEO_ARTICLE' && <Field label="Từ khóa SEO"><input value={f.keyword} onChange={e => setF({ ...f, keyword: e.target.value })} placeholder="VD: chuẩn bị kỳ kinh đầu tiên cho con" /></Field>}
      {scriptMode && <Field label="Thời lượng (giây)"><Select value={String(f.durationSec)} onChange={v => setF({ ...f, durationSec: Number(v) })} options={['15', '30', '45', '60'].map(x => ({ value: x, label: `${x}s` }))} /></Field>}
      <Field label="Công thức đã duyệt (tùy chọn)"><Select value={f.formulaId ?? ''} onChange={v => setF({ ...f, formulaId: v })} options={[{ value: '', label: '— Không —' }, ...formulas.map(fm => ({ value: fm.id, label: fm.name }))]} /></Field>
      <label className="row small" style={{ background: 'var(--pink, #F7DCE6)', padding: 8, borderRadius: 8 }}><input type="checkbox" checked={!!f.injectError} onChange={e => setF({ ...f, injectError: e.target.checked })} /> Chế độ kiểm thử: chèn lỗi claim cố ý (“đủ dùng cả kỳ, chống tràn 100%”) để xem QA chặn</label>
      {blocked && <Alert kind="err">{blocked}</Alert>}
      <Btn kind="primary" perm="run" disabledReason={blocked} onClick={go}>Sinh bản nháp</Btn>
    </div></Card>
    <div className="stack">
      <Card title="Dự toán"><div className="small stack-sm"><div>Provider: <b>mock-text-ai</b> (DEMO, không gọi API trả phí)</div><div>Ước tính rate card: <b>{vnd(est)}</b> (thực tế 0₫)</div><div>Đã dùng tháng: {vnd(spent)} / {cap === null ? 'chưa đặt' : vnd(cap)}</div>{cap !== null && <Bar value={spent} max={cap} color={spent / cap > 0.8 ? 'amber' : ''} />}</div></Card>
      <Card title="Fact SKU sẽ dùng">{product ? <div className="small stack-sm"><b>{product.label}</b><div>{product.spec ?? 'Quy cách đang cập nhật'}</div><div>{product.size}</div>{db.facts.filter(x => x.productId === product.id).map(x => <div key={x.id}>• {x.key}: {x.value}</div>)}<div className="muted">Giá: không dùng (chưa có offer duyệt)</div></div> : <Empty title="Chọn SKU" />}</Card>
    </div>
  </div>;
}

export function WriteNew() {
  const nav = useNavigate();
  return <Page id="M08-01" title="Writing Studio" desc="Sinh bài viết theo brief, DNA active và fact SKU. Mọi bản sinh ra là nháp và tự chạy QA.">
    <GenForm title="Tạo bài viết" formats={[...WRITING_FORMATS, 'CAROUSEL']} onDone={id => nav(`/write/${id}`)} />
  </Page>;
}

export function WriteBatch() {
  const db = useDB(); const act = useAction(); const nav = useNavigate();
  const [briefIds, setBriefIds] = useState<string[]>([]);
  const [fmts, setFmts] = useState<Format[]>(['FACEBOOK_POST']);
  const [res, setRes] = useState<{ label: string; ok: boolean; note: string; itemId?: string }[]>([]);
  const ready = db.briefs.filter(b => b.status === 'APPROVED');
  const jobs = briefIds.flatMap(id => fmts.map(f => ({ id, f })));
  const est = jobs.reduce((s, j) => s + RATE_CARD_DEMO[j.f], 0);
  const run = () => {
    const out: typeof res = [];
    for (const j of jobs) {
      const b = db.briefs.find(x => x.id === j.id)!;
      try { const r = generateDraft({ format: j.f, sku: b.sku, persona: b.persona, f: b.mainF, briefId: b.id, campaignId: b.campaignId, keyMessage: b.keyMessage, cta: b.cta }); const qa = latestQa(r.version.id); out.push({ label: `${b.code} · ${FORMAT_LABEL[j.f]}`, ok: true, note: qa ? `QA ${qa.decision} ${qa.total}/100` : 'OK', itemId: r.item.id }); }
      catch (e) { out.push({ label: `${b.code} · ${FORMAT_LABEL[j.f]}`, ok: false, note: (e as Error).message }); }
    }
    setRes(out); act(() => 0, `Hoàn tất: ${out.filter(o => o.ok).length}/${out.length} thành công`);
  };
  return <Page id="M08-02" title="Sản xuất bài hàng loạt" desc="Chọn brief Ready × định dạng. Mỗi item độc lập: lỗi 1 item không làm hỏng cả lô. Lô lớn dùng Tạo lệnh (hàng đợi, pause/resume)." actions={<Btn onClick={() => nav('/runs/new')}>Tạo lệnh có hàng đợi</Btn>}>
    <div className="split-2">
      <Card title={`Brief Ready (${ready.length})`}>{!ready.length ? <Empty title="Chưa có brief đã duyệt" /> : <div className="stack-sm">{ready.map(b => <label key={b.id} className="row small"><input type="checkbox" checked={briefIds.includes(b.id)} onChange={e => setBriefIds(e.target.checked ? [...briefIds, b.id] : briefIds.filter(x => x !== b.id))} /><b>{b.code}</b> {b.sku} · {b.mainF} · {b.persona} · {b.keyMessage.slice(0, 60)}</label>)}</div>}</Card>
      <Card title="Định dạng"><div className="grid g2">{WRITING_FORMATS.map(f => <label key={f} className="row small"><input type="checkbox" checked={fmts.includes(f)} onChange={e => setFmts(e.target.checked ? [...fmts, f] : fmts.filter(x => x !== f))} />{FORMAT_LABEL[f]}</label>)}</div>
        <div className="small mt">{jobs.length} bài · ước tính {vnd(est)} (DEMO 0₫) · giới hạn {db.workspace.batchCap}</div>
        <Btn kind="primary" perm="run" className="mt" disabledReason={!jobs.length ? 'Chọn brief và định dạng' : jobs.length > db.workspace.batchCap ? `Vượt giới hạn ${db.workspace.batchCap}` : null} onClick={run}>Sản xuất {jobs.length} bài</Btn>
      </Card>
    </div>
    {res.length > 0 && <Card title="Kết quả" className="mt"><table className="t"><thead><tr><th>Item</th><th>Kết quả</th><th>Ghi chú</th><th></th></tr></thead><tbody>{res.map((r, i) => <tr key={i}><td>{r.label}</td><td><Chip color={r.ok ? 'green' : 'red'}>{r.ok ? 'Thành công' : 'Lỗi'}</Chip></td><td className="small">{r.note}</td><td>{r.itemId && <Link to={`/write/${r.itemId}`}>Mở</Link>}</td></tr>)}</tbody></table></Card>}
  </Page>;
}

// ---- diff (word-level LCS, đủ cho DEMO) ----
export function wordDiff(a: string, b: string): ReactNode[] {
  const A = a.split(/(\s+)/), B = b.split(/(\s+)/);
  if (A.length * B.length > 250000) return [<span key="x" className="small muted">Văn bản quá dài để so từng từ – hiển thị bản mới.</span>, b];
  const dp = Array.from({ length: A.length + 1 }, () => new Uint16Array(B.length + 1));
  for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out: ReactNode[] = []; let i = 0, j = 0, k = 0;
  while (i < A.length && j < B.length) {
    if (A[i] === B[j]) { out.push(A[i]); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { out.push(<span key={k++} className="diff-del">{A[i]}</span>); i++; }
    else { out.push(<span key={k++} className="diff-add">{B[j]}</span>); j++; }
  }
  while (i < A.length) out.push(<span key={k++} className="diff-del">{A[i++]}</span>);
  while (j < B.length) out.push(<span key={k++} className="diff-add">{B[j++]}</span>);
  return out;
}

export function QaPanel({ qa, v }: { qa: QaReport | undefined; v: ContentVersion }) {
  if (!qa) return <Empty title="Chưa chạy QA" />;
  const stale = qa.versionHash !== v.hash;
  const order = { BLOCK: 0, WARN: 1, PASS: 2 } as const;
  return <div className="stack-sm">
    <div className="row between"><div><span style={{ fontSize: 28, fontWeight: 700 }}>{qa.total}</span><span className="muted">/100</span></div><CheckChip r={qa.decision} /></div>
    {stale && <Alert kind="warn">QA thuộc hash cũ – chạy lại.</Alert>}
    <div className="small muted">Rule {qa.ruleVersion} · {fmtDate(qa.evaluatedAt, true)} · hash #{shortHash(qa.versionHash)}</div>
    {qa.missingEvidence.length > 0 && <Alert kind="warn">Thiếu bằng chứng: {qa.missingEvidence.join(', ')}</Alert>}
    {[...qa.checks].sort((a, b) => order[a.result] - order[b.result]).map(c => <div key={c.id} className="list-item small" style={{ borderLeft: `3px solid ${c.result === 'BLOCK' ? 'var(--danger, #c0392b)' : c.result === 'WARN' ? '#d4a017' : '#2e8b57'}` }}><div className="row between"><b>{c.rule}</b><CheckChip r={c.result} /></div>{c.excerpt && c.excerpt !== '—' && <div className="mono">“{c.excerpt}”</div>}{c.result !== 'PASS' && <div className="muted">Sửa: {c.fix}</div>}</div>)}
  </div>;
}

function useItem() {
  const { id } = useParams(); const db = useDB();
  const item = db.items.find(i => i.id === id) ?? db.items.find(i => i.currentVersionId === id || db.versions.some(v => v.id === id && v.itemId === i.id));
  const cur = item ? db.versions.find(v => v.id === item.currentVersionId) : undefined;
  return { item, cur, db };
}

export function WriteEdit() {
  const { item, cur } = useItem(); const act = useAction(); const nav = useNavigate();
  const [draft, setDraft] = useState<ContentPayload | null>(null);
  const [baseId, setBaseId] = useState<string | null>(null);
  const [cmp, setCmp] = useState<string | null>(null);
  const [tab, setTab] = useState<'edit' | 'history'>('edit');
  const [arch, setArch] = useState(false);
  if (!item || !cur) return <Page id="M08-03" title="Biên tập và so phiên bản"><Empty title="Không tìm thấy nội dung" /></Page>;
  if (baseId !== cur.id) { setBaseId(cur.id); setDraft(structuredClone(cur.payload)); }
  const p = draft ?? cur.payload;
  const qa = latestQa(cur.id);
  const vers = versionsOf(item.id);
  const st = approvalState(cur.id);
  const dirty = JSON.stringify(p) !== JSON.stringify(cur.payload);
  const set = (patch: Partial<ContentPayload>) => setDraft({ ...p, ...patch });
  const terms = qa?.checks.filter(c => c.result !== 'PASS').map(c => c.excerpt) ?? [];
  const cmpV = vers.find(v => v.id === cmp);
  return <Page id="M08-03" title={item.title} desc={<>{item.code} · {FORMAT_LABEL[item.format]} · v{cur.versionNo} <ContentChip s={cur.status} /> · hash <span className="mono">#{shortHash(cur.hash)}</span>{item.archived && <Chip color="gray">Đã lưu trữ</Chip>}</>}
    actions={<>
      <Btn onClick={() => nav(`/write/${item.id}/preview`)}>Xem trước kênh</Btn>
      {isScript(item.format) && <Btn onClick={() => nav(`/scripts/${item.id}/storyboard`)}>Storyboard</Btn>}
      <Btn perm="edit" disabledReason={!dirty ? 'Chưa có thay đổi' : null} onClick={() => act(() => { const nv = saveNewVersion(item.id, p, 'Biên tập thủ công', cur.id); runQaFor(nv.id); }, 'Đã lưu thành phiên bản mới và chạy QA')}>Lưu phiên bản mới</Btn>
      <Btn kind="primary" perm="edit" disabledReason={dirty ? 'Lưu thay đổi trước' : cur.status === 'APPROVED' ? 'Đã duyệt' : cur.status === 'REVIEW_PENDING' ? 'Đang chờ duyệt' : qa?.decision === 'BLOCK' && qa.versionHash === cur.hash ? 'QA hard-block – sửa trước' : null} onClick={() => act(() => sendToReview(cur.id), 'Đã gửi duyệt')}>Gửi duyệt</Btn>
    </>}>
    {cur.status === 'APPROVED' && <Alert kind="ok">Phiên bản đã duyệt là bất biến. Mọi chỉnh sửa sẽ tạo phiên bản mới (về Nháp, cần duyệt lại).{st.stale && <> ⚠ Approval stale: {st.reasons.join('; ')}</>}</Alert>}
    {cur.missingInputs.length > 0 && <Alert kind="warn">Thiếu dữ liệu đầu vào: {cur.missingInputs.join('; ')}</Alert>}
    <Tabs value={tab} onChange={setTab} tabs={[{ id: 'edit', label: 'Biên tập' }, { id: 'history', label: `Lịch sử (${vers.length})` }]} />
    {tab === 'edit' ? <div className="split" style={{ gridTemplateColumns: 'minmax(0,1fr) 360px' }}>
      <Card><div className="stack">
        <Field label="Hook"><input value={p.hook} onChange={e => set({ hook: e.target.value })} /></Field>
        <Field label="Tiêu đề"><input value={p.title} onChange={e => set({ title: e.target.value })} /></Field>
        <Field label={`Nội dung (${p.body.length} ký tự)`}><textarea className="editor-area" rows={14} value={p.body} onChange={e => set({ body: e.target.value })} /></Field>
        {terms.length > 0 && <div className="small preview-card" style={{ whiteSpace: 'pre-wrap' }}><b>Đoạn bị gắn cờ:</b><br />{highlight(payloadText(cur.payload), terms)}</div>}
        <div className="grid g2"><Field label="CTA"><input value={p.cta} onChange={e => set({ cta: e.target.value })} /></Field><Field label="Hashtag (cách nhau dấu cách)"><input value={p.hashtags.join(' ')} onChange={e => set({ hashtags: e.target.value.split(/\s+/).filter(Boolean) })} /></Field></div>
        {p.meta && <div className="grid g3"><Field label="Slug"><input value={p.meta.slug} onChange={e => set({ meta: { ...p.meta!, slug: e.target.value } })} /></Field><Field label={`Meta title (${p.meta.title.length}/60)`}><input value={p.meta.title} onChange={e => set({ meta: { ...p.meta!, title: e.target.value } })} /></Field><Field label={`Meta description (${p.meta.description.length}/160)`}><input value={p.meta.description} onChange={e => set({ meta: { ...p.meta!, description: e.target.value } })} /></Field></div>}
        {p.disclosure !== undefined && <Field label="Công bố hợp tác"><input value={p.disclosure} onChange={e => set({ disclosure: e.target.value })} /></Field>}
        {p.pages && <div className="stack-sm"><b className="small">Trang carousel</b>{p.pages.map((pg, i) => <div key={i} className="grid g3"><input value={pg.title} onChange={e => set({ pages: p.pages!.map((x, j) => j === i ? { ...x, title: e.target.value } : x) })} /><input value={pg.body} onChange={e => set({ pages: p.pages!.map((x, j) => j === i ? { ...x, body: e.target.value } : x) })} /><span className="small muted">{pg.source}</span></div>)}</div>}
        {p.scenes && <div className="small muted">Kịch bản có {p.scenes.length} cảnh – sửa lời thoại ở Storyboard.</div>}
        <div className="row"><Btn perm="edit" disabledReason={dirty ? null : 'Không có thay đổi'} onClick={() => setDraft(structuredClone(cur.payload))}>Hoàn tác thay đổi</Btn><Btn perm="edit" onClick={() => setArch(true)} disabledReason={item.archived ? 'Đã lưu trữ' : null}>Lưu trữ</Btn></div>
        <div className="small muted">Nguồn tham chiếu: {cur.sourceRefs.map(r => r.label).join(' · ') || '—'} · DNA {cur.dnaVersionId} · tạo bởi {cur.createdBy}</div>
      </div></Card>
      <Card title="QA tự động" actions={<><Btn sm onClick={() => act(() => runQaFor(cur.id), 'Đã chạy lại QA')}>Chạy lại</Btn><Btn sm perm="edit" disabledReason={qa?.decision !== 'BLOCK' ? 'Không có hard-block' : null} onClick={() => act(() => autoRevise(cur.id), 'Đã tạo bản sửa tự động (nháp mới)')}>Auto revision</Btn></>}><QaPanel qa={qa} v={cur} /></Card>
    </div> : <div className="split" style={{ gridTemplateColumns: '300px minmax(0,1fr)' }}>
      <Card title="Phiên bản"><div className="stack-sm">{vers.map(v => <div key={v.id} className={`list-item ${cmp === v.id ? 'on' : ''}`} onClick={() => setCmp(v.id)}><div className="row between"><b>v{v.versionNo}</b><ContentChip s={v.status} /></div><div className="small muted">{fmtDate(v.createdAt, true)} · #{shortHash(v.hash)}</div><div className="small">{v.note}</div></div>)}</div></Card>
      <Card title={cmpV ? `So sánh v${cmpV.versionNo} → v${cur.versionNo} (hiện hành)` : 'Chọn phiên bản để so sánh'} actions={cmpV && cmpV.id !== cur.id ? <Btn sm perm="edit" onClick={() => act(() => restoreAsDraft(cmpV.id), `Đã khôi phục v${cmpV.versionNo} thành nháp mới`)}>Khôi phục thành nháp mới</Btn> : null}>
        {cmpV ? <div className="small" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.7 }}>{wordDiff(payloadText(cmpV.payload), payloadText(cur.payload))}</div> : <Empty title="Chưa chọn" />}
      </Card>
    </div>}
    {arch && <Confirm title="Lưu trữ nội dung" body={<p>Ẩn khỏi danh sách hoạt động; lịch sử duyệt và audit giữ nguyên. Nội dung phái sinh sẽ bị đánh dấu stale.</p>} confirmText="Lưu trữ" onConfirm={() => act(() => archiveItem(item.id), 'Đã lưu trữ')} onClose={() => setArch(false)} />}
  </Page>;
}

export function ChannelPreview({ item, v }: { item: ContentItem; v: ContentVersion }) {
  const [ch, setCh] = useState<'fb' | 'tt' | 'web' | 'zalo'>(item.channel === 'TikTok' ? 'tt' : item.channel === 'Website' ? 'web' : 'fb');
  const p = v.payload;
  const draft = v.status !== 'APPROVED';
  const limits = useMemo(() => ({ fb: 63206, tt: 2200, web: 100000, zalo: 2000 }), []);
  const text = `${p.hook}\n\n${p.body}\n\n${p.cta}\n${p.hashtags.join(' ')}`;
  return <div className="stack">
    <Tabs value={ch} onChange={setCh} tabs={[{ id: 'fb', label: 'Facebook' }, { id: 'tt', label: 'TikTok' }, { id: 'web', label: 'Website/SEO' }, { id: 'zalo', label: 'Zalo/Email' }]} />
    <div className="small">{text.length}/{limits[ch]} ký tự {text.length > limits[ch] && <Chip color="red">Vượt giới hạn</Chip>}</div>
    {draft && <Alert kind="warn">BẢN NHÁP – CHƯA XUẤT BẢN (chưa duyệt đúng hash)</Alert>}
    {ch === 'fb' && <div className="preview-card" style={{ maxWidth: 520 }}><div className="pc-head row"><span className="pc-avatar">T</span><div><b>Teenie</b><div className="small muted">Vừa xong · 🌐</div></div></div><p style={{ whiteSpace: 'pre-wrap' }}>{p.hook}{'\n\n'}{p.body}{'\n\n'}{p.cta}</p><div className="small" style={{ color: 'var(--primary)' }}>{p.hashtags.join(' ')}</div>{p.pages ? <div className="row" style={{ overflowX: 'auto' }}>{p.pages.map((pg, i) => <div key={i} className="placeholder-media" style={{ minWidth: 160, height: 160 }}><b>{pg.title}</b><div className="small">{pg.body}</div></div>)}</div> : <div className="placeholder-media" style={{ height: 220 }}>Ảnh minh họa (placeholder – chưa có tài sản)</div>}</div>}
    {ch === 'tt' && <div className="phone"><div className="placeholder-media" style={{ height: '100%' }}><div style={{ position: 'absolute', bottom: 16, left: 12, right: 50, textAlign: 'left', color: '#fff', textShadow: '0 1px 2px #000' }}><b>@teenie.official</b><div className="small">{p.hook}</div><div className="small">{p.hashtags.slice(0, 4).join(' ')}</div>{p.disclosure && <div className="small">{p.disclosure}</div>}</div></div></div>}
    {ch === 'web' && <div className="preview-card" style={{ maxWidth: 620 }}><div className="small" style={{ color: '#1a7f37' }}>teenie.com.vn › blog › {p.meta?.slug ?? 'bai-viet'}</div><div style={{ color: '#1a0dab', fontSize: 18 }}>{p.meta?.title ?? p.title}</div><div className="small">{p.meta?.description ?? p.body.slice(0, 155)}</div><hr /><h2>{p.title}</h2><p style={{ whiteSpace: 'pre-wrap' }}>{p.body}</p></div>}
    {ch === 'zalo' && <div className="preview-card" style={{ maxWidth: 420 }}><b>Teenie</b><p style={{ whiteSpace: 'pre-wrap' }}>{p.hook}{'\n\n'}{p.body.slice(0, 600)}{p.body.length > 600 ? '…' : ''}</p><Btn sm kind="primary">{p.cta.slice(0, 30) || 'Xem thêm'}</Btn></div>}
  </div>;
}

export function WritePreview() {
  const { item, cur } = useItem(); const nav = useNavigate();
  if (!item || !cur) return <Page id="M08-04" title="Xem trước từng kênh"><Empty title="Không tìm thấy nội dung" /></Page>;
  return <Page id="M08-04" title="Xem trước từng kênh" desc={<>{item.code} · v{cur.versionNo} <ContentChip s={cur.status} /></>} actions={<Btn onClick={() => nav(`/write/${item.id}`)}>← Biên tập</Btn>}>
    <ChannelPreview item={item} v={cur} />
  </Page>;
}
