import { useState } from 'react';
import { useDB, mutate, audit, createDnaDraft, submitDna, activateDna, rollbackDna, revokeEvidence, reviewEvidence, addEvidence, affectedApprovals, can, DomainError } from '../domain/store';
import type { DnaTab, DnaDocument, Product, ProductFact, Evidence, ClaimRule } from '../domain/types';
import { Page, Card, Btn, Field, Chip, Alert, Empty, Tabs, Drawer, Modal, Confirm, useAction, LifeChip, Select } from '../ui/kit';
import { fmtDate, uid, redactPII, validateUpload } from '../domain/util';
import { retrieve } from '../domain/ai';

const TAB_LABEL: Record<DnaTab, string> = { BUSINESS: 'Doanh nghiệp', BRAND: 'Thương hiệu', CUSTOMER: 'Khách hàng', VOICE: 'Voice', VISUAL: 'Visual' };

export function Dna() {
  const db = useDB(); const act = useAction();
  const [tab, setTab] = useState<DnaTab>('BRAND');
  const docs = db.dnaDocs.filter(d => d.tab === tab);
  const [sel, setSel] = useState<string | null>(null);
  const cur = db.dnaDocs.find(d => d.id === sel) ?? docs[0];
  const [edit, setEdit] = useState<DnaDocument | null>(null);
  const [imp, setImp] = useState(false);
  const [cmp, setCmp] = useState(false);
  const active = db.dnaVersions.find(v => v.status === 'APPROVED_ACTIVE');
  return <Page id="M02-01" title="Bộ não DNA" desc={<>Nguồn dữ kiện có phiên bản và phạm vi. Snapshot active: <b>V{active?.versionNo ?? '—'}</b> · hash <span className="mono">{active?.hash.slice(0, 8)}</span></>}
    actions={<><Btn perm="edit" onClick={() => setImp(true)}>Import</Btn><Btn onClick={() => setCmp(true)}>So sánh</Btn><Btn kind="primary" perm="edit" onClick={() => act(() => createDnaDraft('Cập nhật từ tài liệu DNA'), 'Đã tạo bản DNA nháp – vào Phiên bản DNA để gửi duyệt/kích hoạt')}>Tạo bản DNA mới</Btn></>}>
    <Tabs value={tab} onChange={t => { setTab(t); setSel(null); }} tabs={(Object.keys(TAB_LABEL) as DnaTab[]).map(t => ({ id: t, label: TAB_LABEL[t] }))} />
    {tab === 'VISUAL' && <div className="mb"><Alert kind="warn">Chưa có logo/brand kit chính chủ – dùng wordmark “TEENIE” và placeholder có nhãn; không tự đoán màu chính thức (AC-016).</Alert></div>}
    {tab === 'CUSTOMER' && <div className="mb"><Alert kind="info">Không nhập hồ sơ kỳ dâu cá nhân hoặc dữ liệu trẻ – chỉ persona tổng hợp (AC-014).</Alert></div>}
    <div className="split-l">
      <div className="stack-sm">{!docs.length ? <Card><Empty title="Chưa có tài liệu ở tab này" /></Card> : docs.map(d => <div key={d.id} className={`list-item ${cur?.id === d.id ? 'on' : ''}`} onClick={() => setSel(d.id)}><b className="small">{d.title}</b><div className="row mt-s"><LifeChip s={d.status} /><Chip color="outline">{d.classification}</Chip></div></div>)}</div>
      {cur ? <Card title={cur.title} actions={<><Btn sm perm="edit" onClick={() => setEdit({ ...cur })}>Sửa nháp</Btn>{cur.status === 'DRAFT' && <Btn sm perm="approve" onClick={() => act(() => mutate(d => { const x = d.dnaDocs.find(y => y.id === cur.id)!; x.status = 'APPROVED_ACTIVE'; audit('APPROVE_DNA_DOC', 'dna_document', x.title, 'OK', 'DRAFT', 'APPROVED_ACTIVE'); }), 'Đã duyệt tài liệu')}>Duyệt</Btn>}</>}>
        <div className="grid g4 mb small">
          <div><div className="muted">Nguồn</div>{cur.source}</div><div><div className="muted">Trạng thái</div><LifeChip s={cur.status} /></div><div><div className="muted">Phạm vi</div>{cur.scope}</div><div><div className="muted">Cập nhật</div>{fmtDate(cur.updatedAt)}</div>
        </div>
        <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.7 }}>{cur.body}</p>
        {cur.status === 'DRAFT' && <Alert kind="warn">Nháp không dùng cho production (AC-011) – chỉ snapshot đã duyệt được truy xuất.</Alert>}
        <div className="small muted mt">Provenance: {cur.source} · phân loại {cur.classification} · đổi phiên bản không sửa nội dung cũ ngầm (AC-012).</div>
      </Card> : <Card><Empty title="Chọn tài liệu" /></Card>}
    </div>
    {edit && <Modal title="Sửa tài liệu (nháp)" onClose={() => setEdit(null)} wide footer={<><Btn onClick={() => setEdit(null)}>Hủy</Btn><Btn kind="primary" onClick={() => { act(() => mutate(d => { const i = d.dnaDocs.findIndex(x => x.id === edit.id); const red = redactPII(edit.body); d.dnaDocs[i] = { ...edit, body: red.text, status: 'DRAFT', updatedAt: new Date().toISOString() }; audit('EDIT_DNA_DOC', 'dna_document', edit.title, 'OK', undefined, `DRAFT; redact ${red.count}`); }), 'Đã lưu nháp – cần duyệt lại'); setEdit(null); }}>Lưu nháp</Btn></>}>
      <div className="stack"><Field label="Tiêu đề"><input value={edit.title} onChange={e => setEdit({ ...edit, title: e.target.value })} /></Field><Field label="Nội dung" help="PII sẽ được che trước khi lưu"><textarea rows={10} value={edit.body} onChange={e => setEdit({ ...edit, body: e.target.value })} /></Field></div>
    </Modal>}
    {imp && <ImportDoc tab={tab} onClose={() => setImp(false)} />}
    {cmp && <Modal title="So sánh DNA active với phiên bản trước" onClose={() => setCmp(false)} wide><DnaDiff /></Modal>}
  </Page>;
}
function ImportDoc({ tab, onClose }: { tab: DnaTab; onClose: () => void }) {
  const act = useAction();
  const [f, setF] = useState({ title: '', source: '', body: '', classification: 'INTERNAL' as DnaDocument['classification'] });
  const [err, setErr] = useState<string | null>(null);
  const onFile = async (file: File) => {
    const head = new Uint8Array(await file.slice(0, 64).arrayBuffer());
    const v = validateUpload(file.name, file.size, head); if (!v.ok) { setErr(v.reason!); return; }
    if (!/\.(txt|md|csv)$/i.test(file.name)) { setErr('DEMO chỉ trích văn bản từ .txt/.md/.csv (PDF cần worker extract)'); return; }
    setErr(null); setF(x => ({ ...x, title: x.title || file.name, source: file.name, body: (file.size > 200000 ? '' : '') + '' }));
    const text = await file.text(); setF(x => ({ ...x, body: text.slice(0, 20000) }));
  };
  return <Modal title={`Import nguồn DNA → ${TAB_LABEL[tab]}`} onClose={onClose} wide footer={<><Btn onClick={onClose}>Hủy</Btn><Btn kind="primary" disabledReason={!f.title || !f.body ? 'Cần tiêu đề và nội dung' : null} onClick={() => { act(() => mutate(d => { const red = redactPII(f.body); d.dnaDocs.unshift({ id: uid('doc'), title: f.title, tab, source: f.source || 'Nhập tay', classification: f.classification, scope: 'Chờ phân loại', body: red.text, status: 'DRAFT', updatedAt: new Date().toISOString() }); audit('IMPORT_DNA_DOC', 'dna_document', f.title, 'OK', undefined, `DRAFT · quarantine→scan OK · redact ${red.count}`); }), 'Đã nhập (nháp, cần duyệt)'); onClose(); }}>Nhập</Btn></>}>
    <div className="stack">
      <label className="dropzone">Chọn file .txt/.md/.csv (≤ 50 MB, allowlist + magic bytes)<input type="file" hidden onChange={e => e.target.files?.[0] && onFile(e.target.files[0])} /></label>
      {err && <Alert kind="err">{err}</Alert>}
      <div className="grid g2"><Field label="Tiêu đề" required><input value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></Field><Field label="Nhãn mật"><Select value={f.classification} onChange={v => setF({ ...f, classification: v })} options={[{ value: 'PUBLIC', label: 'PUBLIC' }, { value: 'INTERNAL', label: 'INTERNAL' }, { value: 'RESTRICTED', label: 'RESTRICTED' }]} /></Field></div>
      <Field label="Nguồn/link"><input value={f.source} onChange={e => setF({ ...f, source: e.target.value })} /></Field>
      <Field label="Nội dung (dán text)"><textarea rows={8} value={f.body} onChange={e => setF({ ...f, body: e.target.value })} /></Field>
    </div>
  </Modal>;
}
function DnaDiff({ aId, bId }: { aId?: string; bId?: string }) {
  const db = useDB();
  const a = db.dnaVersions.find(v => v.id === aId) ?? db.dnaVersions.find(v => v.status === 'RETIRED');
  const b = db.dnaVersions.find(v => v.id === bId) ?? db.dnaVersions.find(v => v.status === 'APPROVED_ACTIVE');
  if (!a || !b) return <Empty title="Cần 2 phiên bản để so sánh" />;
  const keys = [...new Set([...Object.keys(a.facts), ...Object.keys(b.facts)])];
  const changed = keys.filter(k => a.facts[k] !== b.facts[k]);
  return <div className="stack"><div className="small">So sánh V{a.versionNo} → V{b.versionNo}: {changed.length} fact thay đổi</div>
    {!changed.length ? <Alert kind="ok">Không có fact thay đổi</Alert> : <table className="t"><thead><tr><th>Fact</th><th>V{a.versionNo}</th><th>V{b.versionNo}</th></tr></thead><tbody>{changed.map(k => <tr key={k}><td className="mono small">{k}</td><td><span className="diff-del">{a.facts[k] ?? '—'}</span></td><td><span className="diff-add">{b.facts[k] ?? '—'}</span></td></tr>)}</tbody></table>}
    <div className="small muted">Lý do V{b.versionNo}: {b.reason}</div></div>;
}

export function Products() {
  const db = useDB(); const act = useAction();
  const [sel, setSel] = useState<Product | null>(null);
  const [nf, setNf] = useState({ key: '', value: '', sourceUrl: '' });
  const [np, setNp] = useState(false);
  const [prod, setProd] = useState({ sku: '', label: '', size: '' });
  return <Page id="M02-02" title="Danh mục sản phẩm & fact" desc="SKU master và fact có nguồn. Dữ liệu biến động (giá, tồn, khuyến mại) giữ null." actions={<Btn perm="edit" onClick={() => setNp(true)}>Thêm SKU (nháp)</Btn>}>
    <div className="table-wrap"><table className="t"><thead><tr><th>SKU</th><th>Tên</th><th>Quy cách</th><th>Size</th><th>Tình huống</th><th>Trạng thái bán</th><th>Giá</th><th>Fact</th></tr></thead><tbody>
      {db.products.map(p => <tr key={p.id} className="clickable" onClick={() => setSel(p)}><td className="mono">{p.sku}</td><td>{p.label}</td><td>{p.spec ?? <span className="muted">Đang cập nhật</span>}</td><td>{p.size ?? '—'}</td><td className="small">{p.situation}</td><td><Chip color={p.status === 'ON_SALE' ? 'green' : 'amber'}>{p.status === 'ON_SALE' ? 'Đang bán' : 'Đang cập nhật'}</Chip></td><td className="muted">—</td><td>{db.facts.filter(f => f.productId === p.id).length}</td></tr>)}
    </tbody></table></div>
    <p className="small muted mt-s">Nguồn: hồ sơ website 18/12/2026 (không coi là kiểm nghiệm độc lập). Không có size M/L đang bán.</p>
    {sel && <Drawer title={sel.label} onClose={() => setSel(null)}><div className="stack">
      {sel.status === 'UPDATING' && <Alert kind="warn">SKU đang cập nhật – không đưa quy cách hoặc giá (AC-013).</Alert>}
      <div className="small">Nguồn: <a href={sel.sourceUrl} target="_blank" rel="noreferrer">{sel.sourceUrl}</a></div>
      <table className="t"><thead><tr><th>Fact</th><th>Giá trị</th><th>Trạng thái</th></tr></thead><tbody>{db.facts.filter(f => f.productId === sel.id).map(f => <tr key={f.id}><td>{f.key}</td><td>{f.value}{f.note && <div className="small muted">{f.note}</div>}</td><td><Chip color={f.status === 'VERIFIED' ? 'green' : 'amber'}>{f.status}</Chip>{f.status !== 'VERIFIED' && can('approve') && <Btn sm kind="ghost" disabledReason={sel.status === 'UPDATING' ? 'SKU đang cập nhật' : null} onClick={() => act(() => mutate(d => { d.facts.find(x => x.id === f.id)!.status = 'VERIFIED'; audit('VERIFY_FACT', 'product_fact', f.id); }), 'Đã xác minh fact')}>Xác minh</Btn>}</td></tr>)}</tbody></table>
      <Card title="Thêm fact (nháp)"><div className="stack">
        <Field label="Khóa" required><input value={nf.key} onChange={e => setNf({ ...nf, key: e.target.value })} placeholder="VD: Chất liệu bề mặt" /></Field>
        <Field label="Giá trị" required><input value={nf.value} onChange={e => setNf({ ...nf, value: e.target.value })} /></Field>
        <Field label="URL nguồn" required><input value={nf.sourceUrl} onChange={e => setNf({ ...nf, sourceUrl: e.target.value })} placeholder="https://teenie.com.vn/..." /></Field>
        <Btn kind="primary" perm="edit" disabledReason={!nf.key || !nf.value || !/^https:\/\//.test(nf.sourceUrl) ? 'Cần khóa, giá trị và URL nguồn https' : null} onClick={() => act(() => { if (/(giá|price|tồn|voucher)/i.test(nf.key)) throw new DomainError('VOLATILE', 'Giá/tồn/khuyến mại là dữ liệu biến động – không lưu như fact cố định', 422); if (/\bm\/l\b/i.test(nf.value)) throw new DomainError('SKU_INVALID', 'Không có size M/L đang bán', 422); mutate(d => { d.facts.push({ id: uid('f'), productId: sel.id, key: nf.key, value: nf.value, sourceUrl: nf.sourceUrl, status: 'DRAFT', effectiveFrom: new Date().toISOString().slice(0, 10) }); audit('ADD_FACT', 'product_fact', `${sel.sku}.${nf.key}`, 'OK', undefined, 'DRAFT'); }); setNf({ key: '', value: '', sourceUrl: '' }); }, 'Đã thêm fact nháp – cần review')}>Thêm fact</Btn>
      </div></Card>
    </div></Drawer>}
    {np && <Modal title="Thêm SKU (nháp)" onClose={() => setNp(false)} footer={<><Btn onClick={() => setNp(false)}>Hủy</Btn><Btn kind="primary" onClick={() => { act(() => { if (/\bm\s*\/\s*l\b/i.test(prod.size + prod.label)) throw new DomainError('SKU_INVALID', 'M/L không được tạo như đang bán (AC-013)', 422); if (!prod.sku || !prod.label) throw new DomainError('VALIDATION', 'Cần mã SKU và tên', 400); mutate(d => { d.products.push({ id: uid('p'), sku: prod.sku.toUpperCase(), label: prod.label, type: 'PAD', spec: null, size: prod.size || null, situation: 'Chờ xác minh', status: 'UPDATING', sourceUrl: 'https://teenie.com.vn/san-pham/', priceVnd: null }); audit('ADD_SKU', 'product', prod.sku, 'OK', undefined, 'UPDATING'); }); setNp(false); }, 'Đã thêm SKU ở trạng thái Đang cập nhật'); }}>Lưu nháp</Btn></>}>
      <div className="stack"><Field label="Mã SKU" required><input value={prod.sku} onChange={e => setProd({ ...prod, sku: e.target.value })} /></Field><Field label="Tên" required><input value={prod.label} onChange={e => setProd({ ...prod, label: e.target.value })} /></Field><Field label="Size"><input value={prod.size} onChange={e => setProd({ ...prod, size: e.target.value })} /></Field></div>
    </Modal>}
  </Page>;
}

export function EvidencePage() {
  const db = useDB(); const act = useAction();
  const [sel, setSel] = useState<Evidence | null>(null);
  const [revoke, setRevoke] = useState<Evidence | null>(null);
  const [add, setAdd] = useState(false);
  const [q, setQ] = useState(''); const [onlyExpired, setOnlyExpired] = useState(false);
  const now = new Date().toISOString().slice(0, 10);
  const evs = db.evidence.filter(e => (!q || e.title.toLowerCase().includes(q.toLowerCase())) && (!onlyExpired || (e.effectiveTo !== null && e.effectiveTo < now) || e.status === 'REVOKED'));
  const sevColor = (s: ClaimRule['severity']) => s === 'BLOCK' ? 'red' : s === 'CONDITIONAL' ? 'amber' : 'green';
  const [ne, setNe] = useState({ title: '', issuer: '', holder: '', subject: '', sample: '', scopeSku: '', effectiveFrom: '', effectiveTo: '', allowedPhrase: '', forbiddenInference: '', logoPermission: false, hasOriginal: false });
  return <Page id="M02-03" title="Kho bằng chứng và Claim" desc="Thiếu hồ sơ gốc → NEEDS_REVIEW; hết hạn/thu hồi vô hiệu approval phụ thuộc. Owner không override hard-block." actions={<Btn kind="primary" perm="evidence" onClick={() => setAdd(true)}>Thêm bằng chứng</Btn>}>
    <div className="grid g2">
      <Card title="Hồ sơ bằng chứng" actions={<><input placeholder="Tìm…" value={q} onChange={e => setQ(e.target.value)} style={{ width: 140 }} /><label className="row small"><input type="checkbox" checked={onlyExpired} onChange={e => setOnlyExpired(e.target.checked)} />Hết hạn/thu hồi</label></>}>
        <div className="stack-sm">{!evs.length ? <Empty title="Không có hồ sơ" /> : evs.map(e => <div key={e.id} className="list-item" onClick={() => setSel(e)}><div className="row between"><b className="small">{e.title}</b><LifeChip s={e.status} /></div><div className="small muted">{e.subject} · phạm vi {e.scopeSku} · hiệu lực {e.effectiveTo ? fmtDate(e.effectiveTo) : '—'} · logo {e.logoPermission ? 'được phép' : 'không'}</div>{!e.hasOriginal && <div className="small" style={{ color: 'var(--warn)' }}>⚠ Cần hồ sơ gốc</div>}</div>)}</div>
      </Card>
      <Card title="Claim rules (Allowed / Conditional / Blocked)">
        <div className="table-wrap"><table className="t"><thead><tr><th>Claim</th><th>Mức</th><th>Lý do</th><th>Bằng chứng</th></tr></thead><tbody>
          {db.claimRules.map(r => <tr key={r.id}><td><b className="small">{r.label}</b><div className="mono small muted">/{r.pattern.slice(0, 40)}/</div></td><td><Chip color={sevColor(r.severity)}>{r.severity === 'BLOCK' ? 'Blocked' : r.severity === 'CONDITIONAL' ? 'Conditional' : 'Allowed'}</Chip></td><td className="small">{r.reason}</td><td className="small">{r.evidenceId ? db.evidence.find(e => e.id === r.evidenceId)?.title : '—'}</td></tr>)}
        </tbody></table></div>
      </Card>
    </div>
    {sel && <Drawer title={sel.title} onClose={() => setSel(null)}><div className="stack">
      <div className="placeholder-media" style={{ height: 180 }}>{sel.hasOriginal ? 'Bản xem trước hồ sơ gốc (DEMO không lưu file)' : 'Chưa có hồ sơ gốc – không thể xác minh phạm vi'}</div>
      <table className="t"><tbody>{([['Tổ chức cấp', sel.issuer], ['Chủ thể nắm giữ', sel.holder], ['Đối tượng test', sel.subject], ['Mẫu', sel.sample], ['Phạm vi SKU', sel.scopeSku], ['Hiệu lực', `${sel.effectiveFrom ? fmtDate(sel.effectiveFrom) : '—'} → ${sel.effectiveTo ? fmtDate(sel.effectiveTo) : '—'}`], ['Cụm được phép', sel.allowedPhrase], ['Cấm suy luận', sel.forbiddenInference], ['Quyền dùng logo', sel.logoPermission ? 'Có' : 'Không'], ['Reviewer', sel.reviewer ?? '—']] as [string, string][]).map(([k, v]) => <tr key={k}><td className="muted small">{k}</td><td className="small">{v}</td></tr>)}</tbody></table>
      {sel.status === 'REVOKED' && <Alert kind="err">Đã thu hồi: {sel.revokeReason}</Alert>}
      <div className="row">
        <Btn kind="primary" perm="evidence" disabledReason={!sel.hasOriginal ? 'Thiếu hồ sơ gốc – không thể duyệt (FR-018)' : sel.status === 'APPROVED_ACTIVE' ? 'Đã duyệt' : null} onClick={() => { act(() => reviewEvidence(sel.id, true, sel.hasOriginal, sel.effectiveTo), 'Đã xác nhận bằng chứng'); setSel(null); }}>Reviewer xác nhận</Btn>
        <Btn kind="danger" perm="evidence" disabledReason={sel.status === 'REVOKED' ? 'Đã thu hồi' : null} onClick={() => setRevoke(sel)}>Thu hồi</Btn>
      </div>
    </div></Drawer>}
    {revoke && <Confirm title="Thu hồi bằng chứng" body={<div className="stack-sm"><p>Phạm vi ảnh hưởng: <b>{affectedApprovals(revoke.id).length}</b> phiên bản đã duyệt dùng bằng chứng này sẽ bị đánh dấu stale; preflight xuất bản sẽ chặn. Lịch sử không bị sửa.</p></div>} confirmText="Thu hồi" danger requireReason onConfirm={reason => { act(() => revokeEvidence(revoke.id, reason), 'Đã thu hồi bằng chứng'); setSel(null); }} onClose={() => setRevoke(null)} />}
    {add && <Modal title="Thêm bằng chứng" wide onClose={() => setAdd(false)} footer={<><Btn onClick={() => setAdd(false)}>Hủy</Btn><Btn kind="primary" disabledReason={!ne.title || !ne.issuer || !ne.scopeSku ? 'Cần tên, tổ chức cấp, phạm vi' : null} onClick={() => { const r = act(() => addEvidence({ ...ne, effectiveFrom: ne.effectiveFrom || null, effectiveTo: ne.effectiveTo || null }), ne.hasOriginal ? 'Đã thêm – chờ reviewer' : 'Đã thêm – NEEDS_REVIEW (thiếu hồ sơ gốc)'); if (r !== undefined || true) setAdd(false); }}>Lưu</Btn></>}>
      <div className="grid g2">
        {(['title', 'issuer', 'holder', 'subject', 'sample', 'scopeSku', 'allowedPhrase', 'forbiddenInference'] as const).map(k => <Field key={k} label={{ title: 'Tài liệu', issuer: 'Tổ chức cấp', holder: 'Chủ thể', subject: 'Đối tượng test', sample: 'Mẫu', scopeSku: 'Phạm vi SKU/nhà máy', allowedPhrase: 'Cụm được phép', forbiddenInference: 'Cấm suy luận' }[k]}><input value={ne[k]} onChange={e => setNe({ ...ne, [k]: e.target.value })} /></Field>)}
        <Field label="Hiệu lực từ"><input type="date" value={ne.effectiveFrom} onChange={e => setNe({ ...ne, effectiveFrom: e.target.value })} /></Field>
        <Field label="Hiệu lực đến"><input type="date" value={ne.effectiveTo} onChange={e => setNe({ ...ne, effectiveTo: e.target.value })} /></Field>
        <label className="row"><input type="checkbox" checked={ne.hasOriginal} onChange={e => setNe({ ...ne, hasOriginal: e.target.checked })} /> Có hồ sơ gốc (raw document)</label>
        <label className="row"><input type="checkbox" checked={ne.logoPermission} onChange={e => setNe({ ...ne, logoPermission: e.target.checked })} /> Được phép dùng logo</label>
      </div>
    </Modal>}
  </Page>;
}

export function DnaVersions() {
  const db = useDB(); const act = useAction();
  const sorted = [...db.dnaVersions].sort((a, b) => b.versionNo - a.versionNo);
  const [a, setA] = useState(sorted[1]?.id ?? ''); const [b, setB] = useState(sorted[0]?.id ?? '');
  const [q, setQ] = useState('size L/XL có miếng dán eo?');
  const [rb, setRb] = useState<string | null>(null);
  const active = db.dnaVersions.find(v => v.status === 'APPROVED_ACTIVE');
  const hits = active ? retrieve(q, active.chunks) : [];
  return <Page id="M02-04" title="Phiên bản DNA & kiểm tra truy xuất" desc="Đúng 1 bản active; rollback tạo phiên bản mới kèm lý do; audit không sửa.">
    <div className="split" style={{ gridTemplateColumns: '260px minmax(0,1fr) 340px' }}>
      <Card title="Timeline phiên bản"><div className="stack-sm">{sorted.map(v => <div key={v.id} className="list-item"><div className="row between"><b>V{v.versionNo}</b><LifeChip s={v.status} /></div><div className="small muted">{fmtDate(v.createdAt, true)}</div><div className="small">{v.reason}</div>
        <div className="row mt-s">
          {v.status === 'DRAFT' && <Btn sm perm="edit" onClick={() => act(() => submitDna(v.id), 'Đã gửi duyệt')}>Gửi duyệt</Btn>}
          {v.status === 'REVIEW_PENDING' && <Btn sm kind="primary" perm="approve" onClick={() => act(() => activateDna(v.id), `Đã kích hoạt V${v.versionNo}`)}>Kích hoạt</Btn>}
          {v.status === 'RETIRED' && <Btn sm perm="approve" onClick={() => setRb(v.id)}>Khôi phục tạo bản mới</Btn>}
        </div></div>)}</div></Card>
      <Card title="So sánh 2 phiên bản">
        <div className="row mb"><Select value={a} onChange={setA} options={sorted.map(v => ({ value: v.id, label: `V${v.versionNo} – ${v.status}` }))} /><span>→</span><Select value={b} onChange={setB} options={sorted.map(v => ({ value: v.id, label: `V${v.versionNo} – ${v.status}` }))} /></div>
        <DnaDiff aId={a} bId={b} />
      </Card>
      <Card title="Test context (truy xuất)">
        <div className="stack"><Field label="Câu hỏi"><input value={q} onChange={e => setQ(e.target.value)} /></Field>
          <div className="small muted">Chỉ truy xuất snapshot active V{active?.versionNo}; nháp không được truy xuất.</div>
          {!hits.length ? <Alert kind="warn">Không tìm thấy fact → missing_inputs, không tự suy.</Alert> : hits.map(h => <div key={h.chunk.id} className="card" style={{ padding: 10, boxShadow: 'none' }}><div className="row between small"><span className="mono">{h.chunk.id}</span><span className="muted">score {h.score.toFixed(2)}</span></div><div className="small">{h.chunk.text}</div><div className="small muted">Nguồn: {db.dnaDocs.find(d => d.id === h.chunk.docId)?.title}</div></div>)}
        </div>
      </Card>
    </div>
    {rb && <Confirm title="Khôi phục thành phiên bản mới" body={<p>Tạo phiên bản mới (REVIEW_PENDING) từ bản đã chọn. Không sửa lịch sử.</p>} confirmText="Tạo bản khôi phục" requireReason onConfirm={reason => act(() => rollbackDna(rb, reason), 'Đã tạo bản khôi phục – cần kích hoạt')} onClose={() => setRb(null)} />}
  </Page>;
}
export type { ProductFact };
