import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useDB, mutate, audit, can, DomainError, generateDraft, approvalState, latestQa, checkBudget } from '../domain/store';
import type { Format, RepurposeRun, Clip } from '../domain/types';
import { Page, Card, Btn, Field, Chip, Alert, Empty, useAction, Select, ContentChip, CheckChip } from '../ui/kit';
import { fmtDate, uid, vnd, FORMAT_LABEL, RATE_CARD_DEMO, secToTc, download } from '../domain/util';

const TARGETS: Format[] = ['FACEBOOK_POST', 'TIKTOK_SCRIPT', 'CAROUSEL', 'EMAIL_ZALO', 'SEO_ARTICLE', 'UGC_SCRIPT', 'EDU_POST'];

export function RepurposeNew() {
  const db = useDB(); const act = useAction(); const nav = useNavigate();
  const src = db.items.filter(i => !i.archived);
  const [srcId, setSrcId] = useState(src.find(i => approvalState(i.currentVersionId).approved)?.id ?? src[0]?.id ?? '');
  const [outs, setOuts] = useState<Record<string, number>>({ TIKTOK_SCRIPT: 1, CAROUSEL: 1 });
  const item = db.items.find(i => i.id === srcId); const v = item ? db.versions.find(x => x.id === item.currentVersionId) : undefined;
  const st = v ? approvalState(v.id) : null;
  const list = Object.entries(outs).filter(([, n]) => n > 0).map(([f, n]) => ({ format: f as Format, count: n }));
  const total = list.reduce((s, o) => s + o.count, 0); const est = list.reduce((s, o) => s + RATE_CARD_DEMO[o.format] * o.count, 0);
  const run = () => act(() => {
    if (!item || !v) throw new DomainError('VALIDATION', 'Chọn nội dung nguồn', 400);
    if (!st?.approved || st.stale) throw new DomainError('SOURCE_NOT_APPROVED', 'Chỉ repurpose từ phiên bản đã duyệt còn hiệu lực (giữ lineage sạch)', 422);
    checkBudget(est);
    const derived: string[] = []; let failed = 0;
    for (const o of list) for (let k = 0; k < o.count; k++) {
      try { const r = generateDraft({ format: o.format, sku: item.sku, persona: item.persona, f: item.f, briefId: item.briefId, campaignId: item.campaignId, keyMessage: v.payload.hook, cta: v.payload.cta, derivedFrom: item.id, title: `${FORMAT_LABEL[o.format]} từ ${item.code}`, tags: [item.f, o.format, 'repurpose'] }); derived.push(r.item.id); }
      catch { failed++; }
    }
    const rr: RepurposeRun = { id: uid('rp'), sourceItemId: item.id, sourceVersionId: v.id, outputs: list, derivedItemIds: derived, createdAt: new Date().toISOString(), status: failed ? 'PARTIAL' : 'SUCCEEDED', failed };
    mutate(d => { d.repurposes.unshift(rr); audit('REPURPOSE', 'repurpose_run', item.code, 'OK', undefined, `${derived.length} phái sinh, ${failed} lỗi`); });
    return rr;
  }, 'Đã tạo nội dung phái sinh (nháp + QA)');
  return <Page id="M12-01" title="Repurpose Factory" desc="1 nội dung đã duyệt → nhiều định dạng. Mỗi bản phái sinh là nháp mới, chạy QA riêng và giữ lineage về nguồn.">
    <div className="split" style={{ gridTemplateColumns: 'minmax(0,1fr) 320px' }}>
      <Card><div className="stack">
        <Field label="Nội dung nguồn"><Select value={srcId} onChange={setSrcId} options={src.map(i => ({ value: i.id, label: `${i.code} · ${FORMAT_LABEL[i.format]} · ${i.title.slice(0, 50)}${approvalState(i.currentVersionId).approved ? ' ✓' : ''}` }))} /></Field>
        {v && <div className="preview-card small"><div className="row between"><b>{v.payload.title}</b><ContentChip s={v.status} /></div><p>{v.payload.hook}</p></div>}
        {st && (!st.approved || st.stale) && <Alert kind="err">{!st.approved ? 'Nguồn chưa duyệt – chọn nội dung có ✓' : `Approval stale: ${st.reasons.join('; ')}`}</Alert>}
        <b className="small">Định dạng đầu ra</b>
        <div className="grid g2">{TARGETS.map(f => <label key={f} className="row small" style={{ justifyContent: 'space-between' }}>{FORMAT_LABEL[f]}<input type="number" min={0} max={5} style={{ width: 64 }} value={outs[f] ?? 0} onChange={e => setOuts({ ...outs, [f]: Math.max(0, Math.min(5, Number(e.target.value))) })} /></label>)}</div>
        <Btn kind="primary" perm="run" disabledReason={!total ? 'Chọn ít nhất 1 đầu ra' : !st?.approved || st.stale ? 'Nguồn phải đã duyệt' : null} onClick={() => { const rr = run(); if (rr) nav(`/repurpose/${rr.id}`); }}>Tạo {total} bản phái sinh</Btn>
      </div></Card>
      <div className="stack"><Card title="Dự toán"><div className="small">{total} đầu ra · {vnd(est)} (DEMO 0₫)</div></Card>
        <Card title="Lịch sử">{!db.repurposes.length ? <Empty title="Chưa có" /> : db.repurposes.map(r => <Link key={r.id} to={`/repurpose/${r.id}`} className="list-item small" style={{ display: 'block', color: 'inherit' }}><b>{db.items.find(i => i.id === r.sourceItemId)?.code}</b> → {r.derivedItemIds.length} bản <Chip color={r.status === 'SUCCEEDED' ? 'green' : 'amber'}>{r.status}</Chip><div className="muted">{fmtDate(r.createdAt, true)}</div></Link>)}</Card></div>
    </div>
  </Page>;
}

const SAMPLE_LIVE = `[00:00] Chào các mẹ, hôm nay mình nói về chuẩn bị cho con lần đầu.
[02:10] Câu hỏi hay gặp: con nên dùng miếng dài bao nhiêu khi đi học?
[02:55] Mình gợi ý: ngày học dài có thể chọn 245 mm, mang thêm miếng 185 mm dự phòng.
[05:30] Một mẹ hỏi về quần size L/XL – quần L/XL dùng cạp co giãn, vòng hông 90–115 cm.
[07:40] Cách mở lời với con: bắt đầu từ chuyện của chính mẹ.
[09:15] Kết: mẹ có thể xem bảng chọn size trên website.`;

export function Clips() {
  const db = useDB(); const act = useAction();
  const vids = db.assets.filter(a => a.kind === 'VIDEO' && !a.archived);
  const [assetId, setAssetId] = useState(vids[0]?.id ?? '');
  const [tx, setTx] = useState('');
  const suggest = () => act(() => {
    if (!can('edit')) throw new DomainError('FORBIDDEN', 'Không có quyền', 403);
    const lines = tx.split('\n').map(l => { const m = l.match(/^\[(\d{1,2}):(\d{2})\]\s*(.*)$/); return m ? { t: Number(m[1]) * 60 + Number(m[2]), text: m[3] } : null; }).filter((x): x is { t: number; text: string } => !!x);
    if (lines.length < 2) throw new DomainError('VALIDATION', 'Cần transcript có timestamp [mm:ss] (≥2 dòng) – ASR chưa kết nối', 400);
    const picks = lines.slice(0, -1).map((l, i) => ({ l, end: lines[i + 1].t, score: (/\?|gợi ý|cách|size|mm/i.test(l.text) ? 2 : 0) + (lines[i + 1].t - l.t <= 90 ? 1 : 0) })).filter(p => p.score >= 2).slice(0, 5);
    const clips: Clip[] = picks.map(p => ({ id: uid('clip'), sourceAssetId: assetId, title: p.l.text.slice(0, 60), start: p.l.t, end: Math.min(p.end, p.l.t + 60), reason: /\?/.test(p.l.text) ? 'Câu hỏi thường gặp – tự đứng được' : 'Mẹo/fact cụ thể', keepsContext: !/^(và|nhưng|còn|thì)\b/i.test(p.l.text), crop: '9:16 center', status: 'SUGGESTED' }));
    mutate(d => { d.clips.unshift(...clips); audit('SUGGEST_CLIPS', 'clip', assetId, 'OK', undefined, `${clips.length} clip`); });
    return clips.length;
  }, 'Đã đề xuất clip');
  const mine = db.clips.filter(c => !assetId || c.sourceAssetId === assetId);
  return <Page id="M12-02" title="Cắt clip video dài/live" desc="Đề xuất đoạn cắt từ transcript có timestamp. Clip phải giữ đủ ngữ cảnh, không cắt méo ý (không bỏ câu điều kiện).">
    <div className="split-2">
      <Card title="Nguồn"><div className="stack">
        <Field label="Video dài/live (tài sản)"><Select value={assetId} onChange={setAssetId} options={[{ value: '', label: '— Chưa chọn —' }, ...vids.map(a => ({ value: a.id, label: `${a.name}${a.placeholder ? ' (placeholder)' : ''}` }))]} /></Field>
        <Field label="Transcript có timestamp" help="ASR chưa kết nối – dán transcript"><textarea rows={10} value={tx} onChange={e => setTx(e.target.value)} /></Field>
        <div className="row"><Btn kind="ghost" onClick={() => setTx(SAMPLE_LIVE)}>Dùng mẫu</Btn><Btn kind="primary" perm="edit" disabledReason={!assetId ? 'Chọn video nguồn' : null} onClick={suggest}>Đề xuất clip</Btn></div>
      </div></Card>
      <Card title={`Clip (${mine.length})`}>{!mine.length ? <Empty title="Chưa có clip" /> : <div className="stack-sm">{mine.map(c => <div key={c.id} className="list-item"><div className="row between"><b className="small">{c.title}</b><Chip>{c.status}</Chip></div><div className="small mono">{secToTc(c.start)} → {secToTc(c.end)} ({c.end - c.start}s) · {c.crop}</div><div className="small muted">{c.reason}</div>{!c.keepsContext && <Alert kind="warn">Có thể thiếu ngữ cảnh – kiểm tra câu trước.</Alert>}
        <div className="row mt-s"><Btn sm perm="edit" onClick={() => act(() => mutate(d => { const x = d.clips.find(y => y.id === c.id)!; x.status = 'QA_PENDING'; audit('CLIP_TO_QA', 'clip', c.title); }), 'Đã chuyển QA')}>Gửi QA</Btn><Btn sm onClick={() => { download(`clip-${c.id}.json`, JSON.stringify({ source: c.sourceAssetId, start: c.start, end: c.end, crop: c.crop, note: 'Cắt bằng công cụ dựng; DEMO không xử lý video' }, null, 2), 'application/json'); act(() => mutate(d => { d.clips.find(y => y.id === c.id)!.status = 'EXPORTED_PROMPT'; })); }}>Xuất lệnh cắt</Btn></div></div>)}</div>}</Card>
    </div>
  </Page>;
}

export function RepurposeResult() {
  const { id } = useParams(); const db = useDB();
  const rr = db.repurposes.find(r => r.id === id);
  if (!rr) return <Page id="M12-03" title="Kết quả phái sinh & lineage"><Empty title="Không tìm thấy lần repurpose"><Link to="/repurpose/new">Tạo mới</Link></Empty></Page>;
  const src = db.items.find(i => i.id === rr.sourceItemId)!; const sv = db.versions.find(v => v.id === rr.sourceVersionId);
  const derived = rr.derivedItemIds.map(i => db.items.find(x => x.id === i)).filter(Boolean) as typeof db.items;
  return <Page id="M12-03" title="Kết quả phái sinh & lineage" desc={<>{fmtDate(rr.createdAt, true)} · <Chip color={rr.status === 'SUCCEEDED' ? 'green' : 'amber'}>{rr.status}</Chip>{rr.failed > 0 && ` · ${rr.failed} lỗi`}</>}>
    {src.archived && <Alert kind="err">Nguồn đã bị lưu trữ/thu hồi → mọi bản phái sinh đã duyệt bị đánh dấu stale, preflight sẽ chặn.</Alert>}
    <div className="split" style={{ gridTemplateColumns: '300px minmax(0,1fr)' }}>
      <Card title="Nguồn"><Link to={`/write/${src.id}`}><b>{src.code}</b></Link><div className="small">{src.title}</div><div className="small muted">v{sv?.versionNo} · #{sv?.hash.slice(0, 8)} · {FORMAT_LABEL[src.format]}</div></Card>
      <Card title={`Phái sinh (${derived.length})`}><table className="t"><thead><tr><th>Mã</th><th>Định dạng</th><th>Trạng thái</th><th>QA</th><th>Lineage</th></tr></thead><tbody>{derived.map(d => { const v = db.versions.find(x => x.id === d.currentVersionId)!; const qa = latestQa(v.id); const st = approvalState(v.id); return <tr key={d.id}><td><Link to={`/write/${d.id}`}>{d.code}</Link></td><td>{FORMAT_LABEL[d.format]}</td><td><ContentChip s={v.status} />{st.stale && <Chip color="red">stale</Chip>}</td><td>{qa ? <><CheckChip r={qa.decision} /> {qa.total}</> : '—'}</td><td className="small muted">{src.code} → {d.code}</td></tr>; })}</tbody></table></Card>
    </div>
  </Page>;
}
