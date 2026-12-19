import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDB, mutate, audit, can, DomainError, addAsset, approvalState, latestQa, exportEligibility } from '../domain/store';
import type { MediaAsset, ExportJob, FLine } from '../domain/types';
import { Page, Card, Btn, Field, Chip, Alert, Empty, Tabs, Drawer, useAction, Select, ContentChip, CheckChip, Confirm } from '../ui/kit';
import { fmtDate, FORMAT_LABEL, validateUpload, hash, num, isScript } from '../domain/util';
import { exportPack } from '../domain/export';

export function Library() {
  const db = useDB(); const nav = useNavigate();
  const [q, setQ] = useState(''); const [f, setF] = useState<'ALL' | FLine>('ALL'); const [st, setSt] = useState('ALL'); const [arch, setArch] = useState(false);
  const rows = db.items.filter(i => i.archived === arch).map(i => ({ i, v: db.versions.find(x => x.id === i.currentVersionId)! })).filter(({ i, v }) => (f === 'ALL' || i.f === f) && (st === 'ALL' || v.status === st) && (!q || (i.code + i.title + i.tags.join(' ') + v.payload.body).toLowerCase().includes(q.toLowerCase())));
  return <Page id="M14-01" title="Kho nội dung và tìm kiếm" desc="Tìm theo mã, tiêu đề, tag, nội dung. Lưu trữ không xóa lịch sử duyệt.">
    <div className="row mb"><input placeholder="Tìm…" value={q} onChange={e => setQ(e.target.value)} style={{ maxWidth: 280 }} />
      <Select value={f} onChange={setF} options={[{ value: 'ALL', label: 'Mọi tuyến' }, { value: 'F1', label: 'F1' }, { value: 'F2', label: 'F2' }, { value: 'F3', label: 'F3' }]} />
      <Select value={st} onChange={setSt} options={[{ value: 'ALL', label: 'Mọi trạng thái' }, ...['DRAFT', 'QA_FAILED', 'QA_PASSED', 'REVIEW_PENDING', 'APPROVED', 'REJECTED'].map(s => ({ value: s, label: s }))]} />
      <label className="row small"><input type="checkbox" checked={arch} onChange={e => setArch(e.target.checked)} />Đã lưu trữ</label><span className="small muted">{rows.length} kết quả</span></div>
    {!rows.length ? <Card><Empty title="Không có nội dung phù hợp" /></Card> : <div className="table-wrap"><table className="t"><thead><tr><th>Mã</th><th>Tiêu đề</th><th>Định dạng</th><th>Tuyến</th><th>SKU</th><th>Tag</th><th>Phiên bản</th><th>Trạng thái</th><th>Đăng</th><th>Nguồn</th></tr></thead><tbody>
      {rows.map(({ i, v }) => <tr key={i.id} className="clickable" onClick={() => nav(isScript(i.format) ? `/scripts/${i.id}/storyboard` : `/write/${i.id}`)}><td className="mono small">{i.code}</td><td><b>{i.title}</b></td><td className="small">{FORMAT_LABEL[i.format]}</td><td>{i.f}</td><td className="small">{i.sku}</td><td>{i.tags.slice(0, 3).map(t => <Chip key={t} color="outline">{t}</Chip>)}</td><td>v{v.versionNo}</td><td><ContentChip s={v.status} /></td><td className="small">{i.publishState}</td><td className="small">{i.derivedFrom ? db.items.find(x => x.id === i.derivedFrom)?.code : '—'}</td></tr>)}
    </tbody></table></div>}
  </Page>;
}

const RIGHTS: Record<MediaAsset['rights'], [string, string]> = { OWNED: ['Sở hữu', 'green'], LICENSED: ['Có license', 'green'], PENDING: ['Chờ xác nhận', 'amber'], REVOKED: ['Thu hồi', 'red'] };
export function Media() {
  const db = useDB(); const act = useAction();
  const [sel, setSel] = useState<MediaAsset | null>(null); const [kind, setKind] = useState('ALL');
  const [rights, setRights] = useState<MediaAsset['rights']>('OWNED'); const [consent, setConsent] = useState(false);
  const [err, setErr] = useState<string | null>(null); const [arc, setArc] = useState<MediaAsset | null>(null);
  const list = db.assets.filter(a => !a.archived && (kind === 'ALL' || a.kind === kind));
  const onFile = async (file: File) => {
    const head = new Uint8Array(await file.slice(0, 64).arrayBuffer()); const v = validateUpload(file.name, file.size, head);
    if (!v.ok) { setErr(v.reason!); act(() => mutate(d => { audit('UPLOAD_REJECTED', 'media_asset', file.name, 'DENIED', undefined, v.reason); })); return; }
    setErr(null);
    act(() => { if (!consent) throw new DomainError('CONSENT_REQUIRED', 'Xác nhận quyền/consent (người xuất hiện trong ảnh/video) trước khi tải', 422); const ext = file.name.split('.').pop()!.toLowerCase(); addAsset({ name: file.name, kind: ['mp4'].includes(ext) ? 'VIDEO' : ['mp3', 'wav'].includes(ext) ? 'AUDIO' : ['png', 'jpg', 'jpeg', 'webp'].includes(ext) ? 'IMAGE' : 'FILE', mime: file.type || 'application/octet-stream', bytes: file.size, rights, source: 'Tải lên thủ công (DEMO: chỉ lưu metadata)', consent: 'CONFIRMED', scan: 'CLEAN', placeholder: false, sha: hash(file.name + file.size + file.lastModified) }); }, 'Đã tải lên (quarantine → quét OK)');
  };
  return <Page id="M14-02" title="Kho tài sản Media" desc="Allowlist định dạng, kiểm tra magic bytes, quarantine trước khi dùng; quyền sử dụng và consent bắt buộc. DEMO chỉ lưu metadata trong trình duyệt.">
    <div className="split" style={{ gridTemplateColumns: '300px minmax(0,1fr)' }}>
      <Card title="Tải lên"><div className="stack">
        <Field label="Quyền sử dụng"><Select value={rights} onChange={setRights} options={(Object.keys(RIGHTS) as MediaAsset['rights'][]).filter(r => r !== 'REVOKED').map(r => ({ value: r, label: RIGHTS[r][0] }))} /></Field>
        <label className="row small"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />Đã có consent của người xuất hiện (trẻ vị thành niên cần phụ huynh đồng ý)</label>
        <label className={`dropzone ${!can('edit') ? 'disabled' : ''}`}>Chọn file (png/jpg/webp/mp4/mp3/wav/pdf… ≤ 50 MB)<input type="file" hidden disabled={!can('edit')} onChange={e => e.target.files?.[0] && onFile(e.target.files[0])} /></label>
        {err && <Alert kind="err">{err}</Alert>}
      </div></Card>
      <div><div className="row mb"><Tabs value={kind} onChange={setKind} tabs={[{ id: 'ALL', label: 'Tất cả' }, { id: 'IMAGE', label: 'Ảnh' }, { id: 'VIDEO', label: 'Video' }, { id: 'AUDIO', label: 'Âm thanh' }, { id: 'FILE', label: 'Tệp' }]} /></div>
        {!list.length ? <Card><Empty title="Chưa có tài sản" /></Card> : <div className="grid g3">{list.map(a => <Card key={a.id} className="clickable"><div onClick={() => setSel(a)}><div className="placeholder-media" style={{ height: 120 }}>{a.kind}{a.placeholder ? ' · placeholder' : ''}</div><b className="small">{a.name}</b><div className="row mt-s"><Chip color={RIGHTS[a.rights][1]}>{RIGHTS[a.rights][0]}</Chip><Chip color={a.scan === 'CLEAN' ? 'green' : 'amber'}>{a.scan}</Chip></div><div className="small muted">{num(a.bytes / 1024)} KB · dùng {a.usage.length} nơi</div></div></Card>)}</div>}
      </div>
    </div>
    {sel && <Drawer title={sel.name} onClose={() => setSel(null)}><div className="stack small">
      <div>Loại: {sel.kind} · {sel.mime}</div><div>SHA: <span className="mono">{sel.sha}</span></div><div>Nguồn: {sel.source}</div><div>Consent: {sel.consent}</div><div>Tạo: {fmtDate(sel.createdAt, true)}</div>
      <b>Đang được dùng</b>{!sel.usage.length ? <div className="muted">Chưa dùng</div> : sel.usage.map((u, i) => <div key={i}>{u.entity} · {u.id} · {u.purpose}</div>)}
      <div className="row"><Btn perm="edit" disabledReason={sel.rights === 'REVOKED' ? 'Đã thu hồi' : null} onClick={() => act(() => mutate(d => { const x = d.assets.find(y => y.id === sel.id)!; x.rights = 'REVOKED'; audit('REVOKE_ASSET_RIGHTS', 'media_asset', x.name, 'OK', sel.rights, 'REVOKED'); }), 'Đã thu hồi quyền – nội dung dùng tài sản cần kiểm tra')}>Thu hồi quyền</Btn><Btn kind="danger" perm="edit" onClick={() => setArc(sel)}>Lưu trữ</Btn></div>
    </div></Drawer>}
    {arc && <Confirm title="Lưu trữ tài sản" body={<p>{arc.usage.length ? `Tài sản đang được dùng ở ${arc.usage.length} nơi – các nơi đó sẽ hiển thị thiếu tài sản.` : 'Tài sản chưa được dùng.'} Không xóa vĩnh viễn.</p>} confirmText="Lưu trữ" danger onConfirm={() => { act(() => mutate(d => { d.assets.find(y => y.id === arc.id)!.archived = true; audit('ARCHIVE_ASSET', 'media_asset', arc.name); }), 'Đã lưu trữ'); setSel(null); }} onClose={() => setArc(null)} />}
  </Page>;
}

export function Winners() {
  const db = useDB();
  const [tab, setTab] = useState<'hooks' | 'scripts' | 'formulas'>('hooks');
  const approvedScripts = db.items.filter(i => isScript(i.format) && approvalState(i.currentVersionId).approved && !i.archived);
  const confirmed = db.experiments.filter(e => e.status === 'WINNER_CONFIRMED');
  return <Page id="M14-03" title="Hook, kịch bản và công thức thắng" desc="“Thắng” chỉ khi có thử nghiệm đủ mẫu được xác nhận; phần còn lại là “đã lưu/đã duyệt”, không gắn nhãn thắng.">
    {!confirmed.length && <Alert kind="info">Chưa có winner được xác nhận (thử nghiệm DEMO đang INCONCLUSIVE). Hiển thị mục đã lưu/đã duyệt, chỉ số N/A.</Alert>}
    <Tabs value={tab} onChange={setTab} tabs={[{ id: 'hooks', label: `Hook đã lưu (${db.hooks.filter(h => h.saved).length})` }, { id: 'scripts', label: `Kịch bản đã duyệt (${approvedScripts.length})` }, { id: 'formulas', label: `Công thức (${db.formulas.length})` }]} />
    {tab === 'hooks' && <div className="grid g3">{db.hooks.filter(h => h.saved).map(h => <Card key={h.id}><Chip>{h.type}</Chip><b style={{ display: 'block' }} className="mt-s">{h.text}</b><div className="small muted">{h.visualCue}</div><div className="small mt-s">Hiệu quả: {h.metricNote ?? 'N/A'}</div></Card>)}{!db.hooks.some(h => h.saved) && <Empty title="Chưa lưu hook nào"><Link to="/ideas/hooks">Mở Hook Factory</Link></Empty>}</div>}
    {tab === 'scripts' && (!approvedScripts.length ? <Card><Empty title="Chưa có kịch bản được duyệt" /></Card> : <div className="grid g3">{approvedScripts.map(i => { const v = db.versions.find(x => x.id === i.currentVersionId)!; const qa = latestQa(v.id); const win = confirmed.find(e => e.winner && e.variants.some(x => x.itemId === i.id && x.label === e.winner)); return <Card key={i.id}><div className="row between"><b className="small">{i.code}</b>{win ? <Chip color="green">Winner ({win.name})</Chip> : <Chip>Đã duyệt</Chip>}</div><div className="small mt-s">{v.payload.hook}</div><div className="row small mt-s">{qa && <><CheckChip r={qa.decision} />{qa.total}</>}</div><Link className="small" to={`/scripts/${i.id}/storyboard`}>Mở</Link></Card>; })}</div>)}
    {tab === 'formulas' && <div className="grid g2">{db.formulas.map(f => { const v = f.versions[f.versions.length - 1]; return <Card key={f.id}><div className="row between"><b className="small">{f.name}</b><Chip color={v.status === 'APPROVED_ACTIVE' ? 'green' : 'gray'}>{v.status}</Chip></div><div className="small mt-s">{v.pattern}</div><Link className="small" to={`/decode/formulas/${f.id}`}>Mở</Link></Card>; })}</div>}
  </Page>;
}

const PURPOSE: Record<ExportJob['purpose'], string> = { DRAFT: 'Bản nháp nội bộ (watermark)', READY: 'Sẵn sàng đăng (chỉ bản đã duyệt)', AFFILIATE: 'Gói affiliate (đã duyệt + công bố)', TIKTOK: 'Gói TikTok thủ công', PROMPT_PACK: 'Prompt pack', REPORT: 'Báo cáo' };
export function ExportPage() {
  const db = useDB(); const act = useAction();
  const [purpose, setPurpose] = useState<ExportJob['purpose']>('READY');
  const [sel, setSel] = useState<string[]>([]);
  const [fmts, setFmts] = useState<string[]>(['MD', 'JSON', 'CSV']);
  const [busy, setBusy] = useState(false);
  const items = db.items.filter(i => !i.archived);
  const elig = exportEligibility(sel, purpose);
  const go = async () => { setBusy(true); try { const r = await exportPack(sel, purpose, fmts); act(() => 0, `Đã xuất ${r.ok} phiên bản; loại ${r.excluded.length}`); } catch (e) { act(() => { throw e; }); } finally { setBusy(false); } };
  return <Page id="M14-04" title="Lịch sử & xuất hàng loạt" desc="Gói ZIP có manifest.json (hash, approval, nguồn). Gói READY tự loại bản chưa duyệt/stale và ghi lý do.">
    <div className="split" style={{ gridTemplateColumns: 'minmax(0,1fr) 340px' }}>
      <Card title="Chọn phiên bản" actions={<><Btn sm kind="ghost" onClick={() => setSel(items.map(i => i.currentVersionId))}>Chọn tất cả</Btn><Btn sm kind="ghost" onClick={() => setSel([])}>Bỏ chọn</Btn></>}>
        <div className="table-wrap" style={{ maxHeight: 480 }}><table className="t"><thead><tr><th></th><th>Mã</th><th>Tiêu đề</th><th>Trạng thái</th><th>Đủ điều kiện</th></tr></thead><tbody>{items.map(i => { const v = db.versions.find(x => x.id === i.currentVersionId)!; const e = exportEligibility([v.id], purpose); return <tr key={i.id}><td><input type="checkbox" checked={sel.includes(v.id)} onChange={ev => setSel(ev.target.checked ? [...sel, v.id] : sel.filter(x => x !== v.id))} /></td><td className="mono small">{i.code}</td><td className="small">{i.title}</td><td><ContentChip s={v.status} /></td><td className="small">{e.ok.length ? <Chip color="green">OK</Chip> : <span className="muted">{e.excluded[0]?.reason}</span>}</td></tr>; })}</tbody></table></div>
      </Card>
      <div className="stack">
        <Card title="Cấu hình"><div className="stack">
          <Field label="Mục đích"><Select value={purpose} onChange={setPurpose} options={(Object.keys(PURPOSE) as ExportJob['purpose'][]).map(p => ({ value: p, label: PURPOSE[p] }))} /></Field>
          <Field label="Định dạng"><div className="row">{['MD', 'TXT', 'SRT', 'JSON', 'CSV'].map(f => <label key={f} className="row small"><input type="checkbox" checked={fmts.includes(f)} onChange={e => setFmts(e.target.checked ? [...fmts, f] : fmts.filter(x => x !== f))} />{f}</label>)}</div></Field>
          <div className="small">Sẽ xuất <b>{elig.ok.length}</b> · loại <b>{elig.excluded.length}</b></div>
          {elig.excluded.length > 0 && <Alert kind="warn">{elig.excluded.slice(0, 4).map(x => `${db.items.find(i => i.currentVersionId === x.id)?.code ?? x.id}: ${x.reason}`).join('; ')}{elig.excluded.length > 4 ? '…' : ''}</Alert>}
          <Btn kind="primary" disabledReason={busy ? 'Đang xuất…' : !sel.length ? 'Chọn phiên bản' : !fmts.length ? 'Chọn định dạng' : !elig.ok.length ? 'Không có phiên bản đủ điều kiện' : null} onClick={go}>Xuất ZIP</Btn>
        </div></Card>
        <Card title="Lịch sử xuất">{!db.exports.length ? <div className="small muted">Chưa có</div> : db.exports.slice(0, 12).map(e => <div key={e.id} className="list-item small"><b>{e.fileName}</b><div className="muted">{PURPOSE[e.purpose]} · {e.versionIds.length} bản · loại {e.excluded.length} · {fmtDate(e.createdAt, true)}</div></div>)}</Card>
      </div>
    </div>
  </Page>;
}
