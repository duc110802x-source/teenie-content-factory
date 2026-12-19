import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useDB, preflight, schedulePublication, manualConfirm, reconcile, retryPublication, cancelPublication, approvalState, exportEligibility } from '../domain/store';
import type { Publication } from '../domain/types';
import { Page, Card, Btn, Field, Chip, Alert, Empty, Modal, useAction, Select, PublishChip, Drawer } from '../ui/kit';
import { fmtDate, uid, FORMAT_LABEL, vnDateKey, download } from '../domain/util';
import { exportPack, versionToMarkdown } from '../domain/export';

const CHANNELS = ['Facebook', 'TikTok', 'YouTube', 'Website', 'Instagram'];

export function PublishCalendar() {
  const db = useDB(); const nav = useNavigate();
  const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i - 3); return vnDateKey(d); });
  const social = db.integrations.filter(i => i.group === 'SOCIAL');
  return <Page id="M15-01" title="Lịch xuất bản & kênh" desc="Giờ Việt Nam. Kênh chưa kết nối → chỉ xuất gói thủ công; không có auto-post ngầm." actions={<Btn kind="primary" perm="publish" onClick={() => nav('/publish/new')}>Lên lịch đăng</Btn>}>
    <div className="grid g4 mb">{social.map(i => <Card key={i.id}><div className="row between"><b className="small">{i.provider}</b><Chip color={i.status === 'CONNECTED' ? 'green' : i.status === 'MANUAL' ? 'amber' : 'gray'}>{i.status === 'CONNECTED' ? 'Kết nối' : i.status === 'MANUAL' ? 'Thủ công' : 'Chưa kết nối'}</Chip></div><div className="small muted">{i.note}</div></Card>)}</div>
    <div className="table-wrap"><table className="t"><thead><tr><th style={{ width: 120 }}>Ngày</th><th>Bài đăng</th></tr></thead><tbody>{days.map(k => { const ps = db.publications.filter(p => vnDateKey(new Date(p.scheduledAt)) === k); return <tr key={k} style={k === vnDateKey() ? { background: 'var(--primary-soft, #E4F2EB)' } : undefined}><td className="small"><b>{fmtDate(k)}</b></td><td>{!ps.length ? <span className="small muted">—</span> : <div className="row">{ps.map(p => { const it = db.items.find(i => i.id === p.itemId); return <Link key={p.id} to="/publish/history" className="list-item small" style={{ color: 'inherit' }}>{new Date(p.scheduledAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' })} · {p.channel} · {it?.code} <PublishChip s={p.status} /></Link>; })}</div>}</td></tr>; })}</tbody></table></div>
  </Page>;
}

export function PublishNew() {
  const db = useDB(); const act = useAction(); const nav = useNavigate(); const [sp] = useSearchParams();
  const approved = db.items.filter(i => !i.archived && approvalState(i.currentVersionId).approved);
  const all = db.items.filter(i => !i.archived);
  const [itemId, setItemId] = useState(sp.get('item') ?? approved[0]?.id ?? '');
  const item = db.items.find(i => i.id === itemId); const v = item ? db.versions.find(x => x.id === item.currentVersionId) : undefined;
  const [channel, setChannel] = useState(item?.channel && CHANNELS.includes(item.channel) ? item.channel : 'Facebook');
  const [account, setAccount] = useState('Teenie Official');
  const [when, setWhen] = useState(() => { const d = new Date(Date.now() + 864e5); d.setHours(19, 30, 0, 0); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); });
  const [caption, setCaption] = useState(''); const [alt, setAlt] = useState('');
  const idem = useMemo(() => uid('pub'), [itemId, channel]);
  const iso = when ? new Date(when).toISOString() : '';
  const pf = v ? preflight(v.id, channel, iso) : [];
  const blocking = pf.filter(c => !c.ok && c.check !== 'Kênh/khả năng adapter');
  const cap = caption || (v ? `${v.payload.hook}\n\n${v.payload.body}\n\n${v.payload.cta}\n${v.payload.hashtags.join(' ')}${v.payload.disclosure ? '\n' + v.payload.disclosure : ''}` : '');
  const submit = () => { const p = act(() => schedulePublication(v!.id, channel, account, iso, cap, alt, idem)); if (p) { if (p.status === 'MANUAL_PENDING') { download(`goi-dang-${item!.code}-${channel}.md`, `# Gói đăng thủ công – ${channel}\nTài khoản: ${account}\nGiờ đăng (VN): ${fmtDate(iso, true)}\nHash duyệt: ${v!.hash}\n\n## Caption\n${cap}\n\n## Alt text\n${alt || '—'}\n\n---\n${versionToMarkdown(item!, v!, false)}`, 'text/markdown;charset=utf-8'); act(() => 0, 'Kênh chưa kết nối → đã tạo gói đăng thủ công. Sau khi đăng, nhập URL ở Trạng thái đăng.'); } else act(() => 0, 'Đã lên lịch'); nav('/publish/history'); } };
  return <Page id="M15-02" title="Trình chuẩn bị đăng đa kênh" desc="Preflight fail-closed: chỉ phiên bản đã duyệt đúng hash, QA không hard-block, bằng chứng còn hiệu lực.">
    <div className="split" style={{ gridTemplateColumns: 'minmax(0,1fr) 360px' }}>
      <Card><div className="stack">
        <Field label="Nội dung"><Select value={itemId} onChange={setItemId} options={[{ value: '', label: '— Chọn —' }, ...all.map(i => ({ value: i.id, label: `${approvalState(i.currentVersionId).approved ? '✓' : '✗'} ${i.code} · ${FORMAT_LABEL[i.format]} · ${i.title.slice(0, 50)}` }))]} /></Field>
        <div className="grid g3"><Field label="Kênh"><Select value={channel} onChange={setChannel} options={CHANNELS.map(c => ({ value: c, label: c }))} /></Field><Field label="Tài khoản"><input value={account} onChange={e => setAccount(e.target.value)} /></Field><Field label="Thời gian (giờ VN)"><input type="datetime-local" value={when} onChange={e => setWhen(e.target.value)} /></Field></div>
        <Field label={`Caption (${cap.length} ký tự)`} help="Mặc định lấy từ phiên bản đã duyệt. Sửa caption ở đây không đổi nội dung duyệt."><textarea rows={8} value={cap} onChange={e => setCaption(e.target.value)} /></Field>
        {caption && caption !== '' && v && !cap.includes(v.payload.hook.slice(0, 20)) && <Alert kind="warn">Caption khác đáng kể so với bản duyệt – nên sửa nội dung và duyệt lại.</Alert>}
        <Field label="Alt text (ảnh)"><input value={alt} onChange={e => setAlt(e.target.value)} /></Field>
        {channel === 'TikTok' && <Alert kind="info">TikTok mặc định xuất gói thủ công (Content Posting API cần app được duyệt).</Alert>}
        <Btn kind="primary" perm="publish" disabledReason={!v ? 'Chọn nội dung' : blocking.length ? `Preflight chặn: ${blocking[0].check}` : null} onClick={submit}>Lên lịch / Tạo gói đăng</Btn>
      </div></Card>
      <Card title="Preflight">{!v ? <Empty title="Chọn nội dung" /> : <div className="stack-sm">{pf.map(c => <div key={c.check} className="row small" style={{ alignItems: 'flex-start' }}><Chip color={c.ok ? 'green' : c.check === 'Kênh/khả năng adapter' ? 'amber' : 'red'}>{c.ok ? '✓' : c.check === 'Kênh/khả năng adapter' ? '!' : '✕'}</Chip><div><b>{c.check}</b><div className="muted">{c.note}</div></div></div>)}</div>}</Card>
    </div>
  </Page>;
}

export function Affiliate() {
  const db = useDB(); const act = useAction();
  const aff = db.items.filter(i => !i.archived && (i.format === 'AFFILIATE_SCRIPT' || i.format === 'UGC_SCRIPT'));
  const [sel, setSel] = useState<string[]>([]);
  const elig = exportEligibility(sel, 'AFFILIATE');
  const brief = `# Brief cho KOC/Affiliate – Teenie (DEMO)\n\n- Bắt buộc công bố hợp tác (#hợptác #quảngcáo) ở đầu caption/video.\n- KHÔNG nói: chống tràn 100%, an toàn tuyệt đối, không kích ứng, điều trị, dùng cả ngày/cả kỳ, FDA phê duyệt.\n- Kit Lần Đầu gồm 7 sản phẩm thấm hút (2 quần S/M, 2×185 mm, 2×245 mm, 1×300 mm) + quần lót dùng 1 lần + cẩm nang + túi.\n- Quần L/XL dùng cạp co giãn (không nói chỉnh eo).\n- Không quay trẻ vị thành niên khi chưa có phụ huynh đồng ý bằng văn bản; không cảnh gợi cảm/nhạy cảm.\n- Không ghi giá khi chưa có offer được duyệt.\n`;
  return <Page id="M15-03" title="Affiliate Content Pack" desc="Gói cho KOC/affiliate: chỉ kịch bản đã duyệt, kèm công bố hợp tác và danh sách claim cấm." actions={<Btn onClick={() => download('brief-koc.md', brief, 'text/markdown;charset=utf-8')}>Tải brief KOC</Btn>}>
    <Alert kind="info">Không có số liệu hoa hồng/GMV affiliate (chưa kết nối) – hiển thị N/A.</Alert>
    {!aff.length ? <Card className="mt"><Empty title="Chưa có kịch bản affiliate/UGC"><Link to="/scripts/new">Tạo kịch bản</Link></Empty></Card> : <div className="table-wrap mt"><table className="t"><thead><tr><th></th><th>Mã</th><th>Tiêu đề</th><th>Công bố</th><th>Duyệt</th><th>Hoa hồng</th></tr></thead><tbody>{aff.map(i => { const v = db.versions.find(x => x.id === i.currentVersionId)!; const st = approvalState(v.id); return <tr key={i.id}><td><input type="checkbox" checked={sel.includes(v.id)} onChange={e => setSel(e.target.checked ? [...sel, v.id] : sel.filter(x => x !== v.id))} /></td><td className="mono small">{i.code}</td><td className="small">{i.title}</td><td className="small">{v.payload.disclosure ?? <Chip color="red">Thiếu</Chip>}</td><td>{st.approved && !st.stale ? <Chip color="green">✓</Chip> : <Chip color="amber">Chưa</Chip>}</td><td className="muted">N/A</td></tr>; })}</tbody></table></div>}
    <div className="row mt"><span className="small">Đủ điều kiện {elig.ok.length}/{sel.length}</span><Btn kind="primary" disabledReason={!elig.ok.length ? 'Chọn kịch bản đã duyệt' : null} onClick={async () => { const r = await exportPack(sel, 'AFFILIATE', ['MD', 'SRT', 'JSON'], [{ name: 'brief-koc.md', content: brief }]); act(() => 0, `Đã xuất gói affiliate (${r.ok} kịch bản, loại ${r.excluded.length})`); }}>Xuất gói affiliate</Btn></div>
  </Page>;
}

export function PublishHistory() {
  const db = useDB(); const act = useAction();
  const [confirmP, setConfirmP] = useState<Publication | null>(null); const [url, setUrl] = useState('');
  const [rec, setRec] = useState<Publication | null>(null); const [recUrl, setRecUrl] = useState('');
  const [sel, setSel] = useState<Publication | null>(null);
  return <Page id="M15-04" title="Trạng thái đăng & đối soát" desc="UNKNOWN không retry mù – đối soát trước. Retry chỉ khi xác minh chưa gửi (FAILED). Nhập URL sau khi đăng thủ công.">
    {!db.publications.length ? <Card><Empty title="Chưa có lịch đăng" /></Card> : <div className="table-wrap"><table className="t"><thead><tr><th>Nội dung</th><th>Kênh</th><th>Giờ (VN)</th><th>Trạng thái</th><th>Hash duyệt</th><th>URL</th><th>Lần thử</th><th></th></tr></thead><tbody>
      {db.publications.map(p => { const it = db.items.find(i => i.id === p.itemId); return <tr key={p.id}><td><b className="small">{it?.code}</b><div className="small muted">{it?.title.slice(0, 50)}</div></td><td>{p.channel}<div className="small muted">{p.account}</div></td><td className="small">{fmtDate(p.scheduledAt, true)}</td><td><PublishChip s={p.status} /></td><td className="mono small">#{p.approvedHash.slice(0, 8)}</td><td className="small">{p.remoteUrl ? <a href={p.remoteUrl} target="_blank" rel="noreferrer noopener">Mở</a> : '—'}</td><td><Btn sm kind="ghost" onClick={() => setSel(p)}>{p.attempts.length}</Btn></td>
        <td><div className="row">
          {p.status === 'MANUAL_PENDING' && <Btn sm kind="primary" perm="publish" onClick={() => { setConfirmP(p); setUrl(''); }}>Nhập URL đã đăng</Btn>}
          {p.status === 'UNKNOWN' && <Btn sm kind="primary" perm="publish" onClick={() => { setRec(p); setRecUrl(''); }}>Đối soát</Btn>}
          {p.status === 'FAILED' && <Btn sm perm="publish" onClick={() => act(() => retryPublication(p.id), 'Đã retry (gói thủ công)')}>Retry</Btn>}
          {['SCHEDULED', 'MANUAL_PENDING', 'DRAFT_SCHEDULE'].includes(p.status) && <Btn sm kind="ghost" perm="publish" onClick={() => act(() => cancelPublication(p.id), 'Đã hủy lịch')}>Hủy</Btn>}
          {p.status === 'UNKNOWN' && <Btn sm disabledReason="UNKNOWN – phải đối soát trước, không retry mù">Retry</Btn>}
        </div></td></tr>; })}
    </tbody></table></div>}
    {confirmP && <Modal title="Xác nhận đã đăng thủ công" onClose={() => setConfirmP(null)} footer={<><Btn onClick={() => setConfirmP(null)}>Hủy</Btn><Btn kind="primary" onClick={() => { const ok = act(() => { manualConfirm(confirmP.id, url.trim()); return true; }, 'Đã ghi nhận URL – trạng thái MANUAL_CONFIRMED'); if (ok) setConfirmP(null); }}>Xác nhận</Btn></>}>
      <Field label="URL bài đăng (https)" required><input value={url} onChange={e => setUrl(e.target.value)} placeholder="https://www.facebook.com/…" /></Field>
    </Modal>}
    {rec && <Modal title="Đối soát bài UNKNOWN" onClose={() => setRec(null)} footer={<><Btn onClick={() => setRec(null)}>Đóng</Btn><Btn kind="danger" perm="publish" onClick={() => { act(() => reconcile(rec.id, false), 'Đã xác nhận CHƯA gửi → FAILED, có thể retry an toàn'); setRec(null); }}>Không tìm thấy bài trên kênh</Btn><Btn kind="primary" perm="publish" onClick={() => { const ok = act(() => { reconcile(rec.id, true, recUrl.trim()); return true; }, 'Đã xác nhận có bài'); if (ok) setRec(null); }}>Đã có bài (nhập URL)</Btn></>}>
      <div className="stack"><Alert kind="warn">Kiểm tra trên kênh {rec.channel} xem bài đã lên chưa. Retry khi chưa xác minh có thể gây đăng trùng.</Alert><Field label="URL nếu tìm thấy"><input value={recUrl} onChange={e => setRecUrl(e.target.value)} placeholder="https://…" /></Field></div>
    </Modal>}
    {sel && <Drawer title="Lịch sử lần thử" onClose={() => setSel(null)}><div className="stack-sm">{sel.attempts.map(a => <div key={a.no} className="list-item small"><b>#{a.no} {a.status}</b><div className="muted">{fmtDate(a.at, true)}</div><div>{a.note}</div></div>)}<b className="small">Preflight lúc lên lịch</b>{sel.preflight.map(c => <div key={c.check} className="small">{c.ok ? '✓' : '✕'} {c.check} – {c.note}</div>)}<div className="small muted">Idempotency key: {sel.idempotencyKey}</div></div></Drawer>}
  </Page>;
}
