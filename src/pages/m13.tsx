import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useDB, latestQa, runQaFor, approveVersion, rejectVersion, revokeApproval, approvalState, activeApproval, versionsOf, autoRevise, sendToReview } from '../domain/store';
import type { ContentStatus } from '../domain/types';
import { Page, Card, Btn, Field, Chip, Alert, Empty, Tabs, useAction, Select, ContentChip, CheckChip, Confirm, highlight, Bar } from '../ui/kit';
import { fmtDate, FORMAT_LABEL, PERSONA_LABEL, shortHash } from '../domain/util';
import { payloadText, scoreBand, approvalEligibility } from '../domain/qa';
import { QaPanel } from './m08';

export function QualityQueue() {
  const db = useDB(); const nav = useNavigate();
  const [tab, setTab] = useState<'REVIEW_PENDING' | 'QA_FAILED' | 'QA_PASSED' | 'APPROVED' | 'ALL'>('REVIEW_PENDING');
  const [fmt, setFmt] = useState('ALL');
  const rows = db.items.filter(i => !i.archived).map(i => ({ i, v: db.versions.find(x => x.id === i.currentVersionId)! })).filter(({ i, v }) => (tab === 'ALL' || v.status === tab) && (fmt === 'ALL' || i.format === fmt));
  const cnt = (s: ContentStatus) => db.items.filter(i => !i.archived && db.versions.find(x => x.id === i.currentVersionId)?.status === s).length;
  return <Page id="M13-01" title="Hàng đợi kiểm duyệt" desc={`Ngưỡng duyệt ${db.workspace.qaThreshold}/100; 80–89 cần lý do reviewer; hard-block không thể duyệt.`}>
    <div className="row between mb"><Tabs value={tab} onChange={setTab} tabs={[{ id: 'REVIEW_PENDING', label: `Chờ duyệt (${cnt('REVIEW_PENDING')})` }, { id: 'QA_FAILED', label: `Bị chặn (${cnt('QA_FAILED')})` }, { id: 'QA_PASSED', label: `Qua QA (${cnt('QA_PASSED')})` }, { id: 'APPROVED', label: `Đã duyệt (${cnt('APPROVED')})` }, { id: 'ALL', label: 'Tất cả' }]} />
      <Select value={fmt} onChange={setFmt} options={[{ value: 'ALL', label: 'Mọi định dạng' }, ...Object.entries(FORMAT_LABEL).map(([k, l]) => ({ value: k, label: l }))]} /></div>
    {!rows.length ? <Card><Empty title="Hàng đợi trống" /></Card> : <div className="table-wrap"><table className="t"><thead><tr><th>Mã</th><th>Tiêu đề</th><th>Định dạng</th><th>Persona</th><th>Phiên bản</th><th>QA</th><th className="num">Điểm</th><th>Trạng thái</th><th>Cập nhật</th></tr></thead><tbody>
      {rows.map(({ i, v }) => { const qa = latestQa(v.id); const st = approvalState(v.id); return <tr key={i.id} className="clickable" onClick={() => nav(`/quality/${i.id}`)}><td className="mono small">{i.code}</td><td><b>{i.title}</b></td><td className="small">{FORMAT_LABEL[i.format]}</td><td>{i.persona}</td><td>v{v.versionNo}</td><td>{qa ? <CheckChip r={qa.decision} /> : '—'}</td><td className="num">{qa ? qa.total : '—'}</td><td><ContentChip s={v.status} />{st.stale && <Chip color="red">stale</Chip>}</td><td className="small">{fmtDate(v.createdAt, true)}</td></tr>; })}
    </tbody></table></div>}
  </Page>;
}

function useQ() { const { id } = useParams(); const db = useDB(); const item = db.items.find(i => i.id === id); const v = item ? db.versions.find(x => x.id === item.currentVersionId) : undefined; return { item, v, db }; }
function QNav({ id }: { id: string }) { return <div className="row mb"><Link to={`/quality/${id}`}>Review & nguồn</Link>·<Link to={`/quality/${id}/score`}>Rubric</Link>·<Link to={`/quality/${id}/approval`}>Phê duyệt</Link>·<Link to={`/write/${id}`}>Biên tập</Link></div>; }

export function Review() {
  const { item, v, db } = useQ(); const act = useAction();
  const [rej, setRej] = useState<'REJECT' | 'REVISION' | null>(null);
  if (!item || !v) return <Page id="M13-02" title="Review nội dung và nguồn"><Empty title="Không tìm thấy nội dung" /></Page>;
  const qa = latestQa(v.id);
  const terms = qa?.checks.filter(c => c.result !== 'PASS').map(c => c.excerpt) ?? [];
  return <Page id="M13-02" title="Review nội dung và nguồn" desc={<>{item.code} · {item.title} · v{v.versionNo} <ContentChip s={v.status} /> · #{shortHash(v.hash)}</>}
    actions={<><Btn onClick={() => act(() => runQaFor(v.id), 'Đã chạy lại QA')}>Chạy lại QA</Btn><Btn perm="edit" disabledReason={qa?.decision !== 'BLOCK' ? 'Không có hard-block' : null} onClick={() => act(() => autoRevise(v.id), 'Đã tạo bản sửa tự động')}>Auto revision</Btn>{v.status === 'QA_PASSED' && <Btn perm="edit" onClick={() => act(() => sendToReview(v.id), 'Đã gửi duyệt')}>Gửi duyệt</Btn>}<Btn perm="approve" disabledReason={v.status === 'APPROVED' ? 'Đã duyệt – thu hồi ở tab Phê duyệt' : null} onClick={() => setRej('REVISION')}>Yêu cầu sửa</Btn><Btn kind="danger" perm="approve" disabledReason={v.status === 'APPROVED' ? 'Bản đã duyệt bất biến' : null} onClick={() => setRej('REJECT')}>Từ chối</Btn></>}>
    <QNav id={item.id} />
    <div className="split" style={{ gridTemplateColumns: 'minmax(0,1fr) 380px' }}>
      <div className="stack">
        <Card title="Nội dung (đoạn bị gắn cờ được tô)"><div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.7 }}>{highlight(payloadText(v.payload), terms)}</div></Card>
        <Card title="Nguồn tham chiếu & dữ kiện">{!v.sourceRefs.length ? <Alert kind="warn">Không có nguồn tham chiếu</Alert> : <table className="t"><thead><tr><th>Nguồn</th><th>Trích</th><th>Phạm vi</th></tr></thead><tbody>{v.sourceRefs.map((r, i) => <tr key={i}><td className="small"><b>{r.label}</b><div className="mono muted">{r.sourceId}</div></td><td className="small">{r.excerpt}</td><td className="small">{r.scope}</td></tr>)}</tbody></table>}
          {v.missingInputs.length > 0 && <Alert kind="warn">Thiếu: {v.missingInputs.join('; ')}</Alert>}
          <div className="small muted mt-s">DNA {db.dnaVersions.find(d => d.id === v.dnaVersionId)?.versionNo ? `V${db.dnaVersions.find(d => d.id === v.dnaVersionId)!.versionNo}` : v.dnaVersionId} · skill {v.skillVersionId ?? '—'} · {v.createdBy} · {PERSONA_LABEL[item.persona]} · {item.f} · {item.sku}</div>
        </Card>
      </div>
      <Card title="Kết quả QA"><QaPanel qa={qa} v={v} /></Card>
    </div>
    {rej && <Confirm title={rej === 'REJECT' ? 'Từ chối phiên bản' : 'Yêu cầu sửa'} body={<p>{rej === 'REJECT' ? 'Phiên bản chuyển REJECTED.' : 'Phiên bản quay về Nháp để biên tập.'} Lý do sẽ ghi audit.</p>} confirmText={rej === 'REJECT' ? 'Từ chối' : 'Yêu cầu sửa'} danger={rej === 'REJECT'} requireReason onConfirm={r => act(() => rejectVersion(v.id, r, rej === 'REVISION'), 'Đã ghi quyết định')} onClose={() => setRej(null)} />}
  </Page>;
}

export function Score() {
  const { item, v, db } = useQ(); const act = useAction();
  if (!item || !v) return <Page id="M13-03" title="Rubric & chấm điểm"><Empty title="Không tìm thấy nội dung" /></Page>;
  const qa = latestQa(v.id);
  const hist = db.qa.filter(q => versionsOf(item.id).some(x => x.id === q.versionId)).sort((a, b) => b.evaluatedAt.localeCompare(a.evaluatedAt));
  return <Page id="M13-03" title="Rubric & chấm điểm" desc={<>{item.code} · v{v.versionNo} · rule engine {qa?.ruleVersion ?? '—'}</>} actions={<Btn onClick={() => act(() => runQaFor(v.id), 'Đã chấm lại')}>Chấm lại</Btn>}>
    <QNav id={item.id} />
    {!qa ? <Card><Empty title="Chưa có QA" /></Card> : <div className="split" style={{ gridTemplateColumns: 'minmax(0,1fr) 320px' }}>
      <Card title="Rubric /100"><table className="t"><thead><tr><th>Tiêu chí</th><th className="num">Điểm</th><th style={{ width: 160 }}></th><th>Lý do</th></tr></thead><tbody>{qa.scores.map(s => <tr key={s.key}><td>{s.label}</td><td className="num">{s.earned}/{s.max}</td><td><Bar value={s.earned} max={s.max} color={s.earned / s.max < 0.6 ? 'red' : s.earned / s.max < 0.85 ? 'amber' : ''} /></td><td className="small muted">{s.reason}</td></tr>)}
        <tr><td><b>Tổng</b></td><td className="num"><b>{qa.total}</b></td><td colSpan={2}><CheckChip r={qa.decision} /> {scoreBand(qa.total)}</td></tr></tbody></table>
        {qa.decision === 'BLOCK' && <Alert kind="err">Có hard-block → không thể duyệt dù điểm cao (Owner cũng không override).</Alert>}
      </Card>
      <Card title="Lịch sử chấm">{hist.map(h => { const hv = db.versions.find(x => x.id === h.versionId)!; return <div key={h.id} className="list-item small"><div className="row between"><span>v{hv.versionNo} · {h.total}/100</span><CheckChip r={h.decision} /></div><div className="muted">{fmtDate(h.evaluatedAt, true)} · #{shortHash(h.versionHash)} · {h.ruleVersion}</div></div>; })}</Card>
    </div>}
  </Page>;
}

export function Approval() {
  const { item, v, db } = useQ(); const act = useAction();
  const [reason, setReason] = useState(''); const [rr, setRr] = useState(''); const [hashIn, setHashIn] = useState('');
  const [revoke, setRevoke] = useState(false);
  if (!item || !v) return <Page id="M13-04" title="Phê duyệt phiên bản"><Empty title="Không tìm thấy nội dung" /></Page>;
  const qa = latestQa(v.id); const st = approvalState(v.id); const ap = activeApproval(v.id);
  const el = qa ? approvalEligibility(qa.decision, qa.total, db.workspace.qaThreshold, rr || undefined) : { ok: false, reason: 'Chưa có QA' };
  const needRR = qa && qa.decision !== 'BLOCK' && qa.total >= 80 && qa.total < db.workspace.qaThreshold;
  const qaStale = qa && qa.versionHash !== v.hash;
  const history = db.approvals.filter(a => versionsOf(item.id).some(x => x.id === a.versionId)).sort((a, b) => b.at.localeCompare(a.at));
  const disabled = v.status === 'APPROVED' ? 'Đã duyệt' : !qa ? 'Chưa có QA' : qaStale ? 'QA không khớp hash – chạy lại' : !el.ok ? el.reason : reason.trim().length < 5 ? 'Nhập lý do duyệt (≥5 ký tự)' : hashIn.trim() !== v.hash.slice(0, 8) ? 'Nhập đúng 8 ký tự đầu của hash để xác nhận' : null;
  return <Page id="M13-04" title="Phê duyệt phiên bản" desc={<>{item.code} · {item.title}</>}>
    <QNav id={item.id} />
    <div className="split" style={{ gridTemplateColumns: 'minmax(0,1fr) 360px' }}>
      <Card title={`Phiên bản hiện hành v${v.versionNo}`}>
        <div className="grid g4 small mb"><div><div className="muted">Trạng thái</div><ContentChip s={v.status} /></div><div><div className="muted">Hash</div><span className="mono">{v.hash}</span></div><div><div className="muted">QA</div>{qa ? <><CheckChip r={qa.decision} /> {qa.total}/100</> : '—'}</div><div><div className="muted">Ngưỡng</div>{db.workspace.qaThreshold}</div></div>
        {ap && <Alert kind={st.stale ? 'warn' : 'ok'}>Đã duyệt bởi {ap.actor} lúc {fmtDate(ap.at, true)} cho hash #{shortHash(ap.versionHash)}.{st.stale && <> Stale: {st.reasons.join('; ')}</>}</Alert>}
        {v.status !== 'APPROVED' && <div className="stack">
          {!el.ok && qa && <Alert kind="err">{el.reason}</Alert>}
          {needRR && <Field label="Lý do reviewer (bắt buộc cho điểm 80–89)" required><textarea value={rr} onChange={e => setRr(e.target.value)} /></Field>}
          <Field label="Ghi chú phê duyệt" required><textarea value={reason} onChange={e => setReason(e.target.value)} /></Field>
          <Field label={`Xác nhận hash: nhập “${v.hash.slice(0, 8)}”`} help="Duyệt đúng nội dung bạn đã đọc – nếu nội dung đổi, hash đổi và thao tác bị từ chối (409)"><input className="mono" value={hashIn} onChange={e => setHashIn(e.target.value)} /></Field>
          <Btn kind="primary" perm="approve" disabledReason={disabled} onClick={() => act(() => approveVersion(v.id, reason, v.hash, rr || undefined), `Đã duyệt v${v.versionNo} #${shortHash(v.hash)}`)}>Phê duyệt phiên bản này</Btn>
        </div>}
        {v.status === 'APPROVED' && <Btn kind="danger" perm="approve" onClick={() => setRevoke(true)}>Thu hồi approval</Btn>}
      </Card>
      <Card title="Lịch sử quyết định">{!history.length ? <div className="small muted">Chưa có</div> : history.map(a => { const av = db.versions.find(x => x.id === a.versionId); return <div key={a.id} className="list-item small"><div className="row between"><b>v{av?.versionNo} · {a.decision}</b>{a.revokedAt && <Chip color="red">Thu hồi</Chip>}</div><div className="muted">{a.actor} · {fmtDate(a.at, true)} · #{shortHash(a.versionHash)}</div><div>{a.reason}</div>{a.revokeReason && <div className="muted">Thu hồi: {a.revokeReason}</div>}</div>; })}</Card>
    </div>
    {revoke && <Confirm title="Thu hồi approval" body={<p>Phiên bản về QA_PASSED; lịch đăng dùng phiên bản này sẽ bị preflight chặn. Lịch sử giữ nguyên.</p>} confirmText="Thu hồi" danger requireReason onConfirm={r => act(() => revokeApproval(v.id, r), 'Đã thu hồi approval')} onClose={() => setRevoke(false)} />}
  </Page>;
}
