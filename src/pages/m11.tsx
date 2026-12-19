import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useDB, mutate, audit, can, DomainError, addAsset, approvalState } from '../domain/store';
import type { VideoProject, SubtitleCue, RenderJob } from '../domain/types';
import { Page, Card, Btn, Field, Chip, Alert, Empty, useAction, Select, Bar, Kpi } from '../ui/kit';
import { fmtDate, uid, vnd, secToTc, download, validateUpload, isScript, hash } from '../domain/util';
import { subtitleCuesFromScenes } from '../domain/ai';
import { cuesToSrt, cuesToVtt, validateCues } from '../domain/export';

const need = () => { if (!can('edit')) throw new DomainError('FORBIDDEN', 'Không có quyền chỉnh video', 403); };
function VideoNav({ id }: { id: string }) { return <div className="row mb"><Link to={`/video/${id}/audio`}>Giọng & phụ đề</Link>·<Link to={`/video/${id}/edit`}>Dựng & QA</Link>·<Link to="/video/jobs">Hàng đợi</Link></div>; }
const useVideo = () => { const { id } = useParams(); const db = useDB(); return { v: db.videos.find(x => x.id === id), db }; };

export function VideoNew() {
  const db = useDB(); const act = useAction(); const nav = useNavigate(); const [sp] = useSearchParams();
  const scripts = db.items.filter(i => isScript(i.format) && !i.archived);
  const [f, setF] = useState({ scriptItemId: sp.get('script') ?? scripts[0]?.id ?? '', mode: 'TEXT_TO_VIDEO' as VideoProject['mode'], ratio: '9:16', budget: '', character: 'Nữ sinh 13–15 tuổi, tóc buộc gọn, đồng phục kín đáo; mẹ khoảng 40 tuổi, áo sơ mi pastel' });
  const it = db.items.find(i => i.id === f.scriptItemId); const v = it ? db.versions.find(x => x.id === it.currentVersionId) : undefined;
  const st = v ? approvalState(v.id) : null;
  const create = () => act(() => {
    need(); if (!it || !v?.payload.scenes) throw new DomainError('VALIDATION', 'Chọn kịch bản có phân cảnh', 400);
    const p: VideoProject = { id: uid('vp'), title: `Video – ${it.title}`, scriptItemId: it.id, mode: f.mode, ratio: f.ratio, durationSec: v.payload.durationSec ?? 45, budgetVnd: f.budget ? Number(f.budget) : null, character: f.character, scenes: v.payload.scenes.map(s => ({ id: uid('vs'), prompt: s.visualPrompt, status: 'PROMPT_ONLY', assetId: null, startSec: s.startSec, endSec: s.endSec, trimStart: 0, trimEnd: 0 })), cues: subtitleCuesFromScenes(v.payload.scenes).map(c => ({ ...c, id: uid('cue') })), voice: null, audioStatus: 'NONE', renderStatus: 'NOT_RENDERED', qaIssues: [], createdAt: new Date().toISOString() };
    mutate(d => { d.videos.unshift(p); audit('CREATE_VIDEO_PROJECT', 'video_project', p.title); });
    return p;
  }, 'Đã tạo dự án video');
  return <Page id="M11-01" title="Video AI Production" desc="Từ kịch bản → dự án video theo cảnh. Provider video AI chưa kết nối: mỗi cảnh xuất prompt hoặc tải clip tự quay (có quyền).">
    <div className="split" style={{ gridTemplateColumns: 'minmax(0,1fr) 340px' }}>
      <Card><div className="stack">
        <Field label="Kịch bản"><Select value={f.scriptItemId} onChange={x => setF({ ...f, scriptItemId: x })} options={[{ value: '', label: '— Chọn —' }, ...scripts.map(s => ({ value: s.id, label: `${s.code} · ${s.title}` }))]} /></Field>
        {st && !st.approved && <Alert kind="warn">Kịch bản chưa duyệt – video chỉ dùng nội bộ (nháp) cho đến khi kịch bản được duyệt.</Alert>}
        <div className="grid g3"><Field label="Chế độ"><Select value={f.mode} onChange={x => setF({ ...f, mode: x })} options={[{ value: 'TEXT_TO_VIDEO', label: 'Text → video' }, { value: 'IMAGE_TO_VIDEO', label: 'Ảnh → video' }]} /></Field><Field label="Tỷ lệ"><Select value={f.ratio} onChange={x => setF({ ...f, ratio: x })} options={['9:16', '1:1', '4:5', '16:9'].map(r => ({ value: r, label: r }))} /></Field><Field label="Ngân sách render (VND)"><input type="number" value={f.budget} onChange={e => setF({ ...f, budget: e.target.value })} placeholder="Trống = chưa đặt" /></Field></div>
        <Field label="Mô tả nhân vật nhất quán" help="Trẻ vị thành niên luôn trang phục kín đáo, không gợi cảm hóa"><textarea value={f.character} onChange={e => setF({ ...f, character: e.target.value })} /></Field>
        <div className="row"><Btn kind="primary" perm="edit" disabledReason={!v?.payload.scenes ? 'Chọn kịch bản' : null} onClick={() => { const p = create(); if (p) nav(`/video/${p.id}/edit`); }}>Tạo dự án video</Btn><Btn disabledReason="CONFIG_REQUIRED – chưa kết nối provider video AI">Render bằng AI</Btn></div>
      </div></Card>
      <Card title={`Dự án (${db.videos.length})`}>{!db.videos.length ? <Empty title="Chưa có" /> : db.videos.map(p => <Link key={p.id} to={`/video/${p.id}/edit`} className="list-item small" style={{ display: 'block', color: 'inherit' }}><b>{p.title}</b><div className="muted">{p.ratio} · {p.durationSec}s · {p.scenes.length} cảnh · {p.renderStatus}</div></Link>)}</Card>
    </div>
  </Page>;
}

export function VideoAudio() {
  const { v } = useVideo(); const act = useAction();
  const [cues, setCues] = useState<SubtitleCue[] | null>(null);
  if (!v) return <Page id="M11-02" title="Giọng đọc và phụ đề"><Empty title="Không tìm thấy dự án video" /></Page>;
  const c = cues ?? v.cues;
  const errs = validateCues(c, v.durationSec);
  const dirty = JSON.stringify(c) !== JSON.stringify(v.cues);
  return <Page id="M11-02" title="Giọng đọc và phụ đề" desc={v.title} actions={<><Btn onClick={() => download(`${v.id}.srt`, cuesToSrt(c))}>Xuất SRT</Btn><Btn onClick={() => download(`${v.id}.vtt`, cuesToVtt(c), 'text/vtt')}>Xuất VTT</Btn><Btn kind="primary" perm="edit" disabledReason={!dirty ? 'Chưa thay đổi' : errs.length ? errs[0] : null} onClick={() => act(() => { need(); mutate(d => { d.videos.find(x => x.id === v.id)!.cues = c; audit('SAVE_SUBTITLES', 'video_project', v.title); }); }, 'Đã lưu phụ đề')}>Lưu phụ đề</Btn></>}>
    <VideoNav id={v.id} />
    <div className="split" style={{ gridTemplateColumns: '320px minmax(0,1fr)' }}>
      <Card title="Giọng đọc"><div className="stack small">
        <Alert kind="warn">Text-to-speech chưa kết nối (CONFIG_REQUIRED). Không clone giọng người thật khi chưa có consent bằng văn bản.</Alert>
        <Field label="Giọng"><Select value={v.voice ?? ''} onChange={x => act(() => { need(); mutate(d => { d.videos.find(y => y.id === v.id)!.voice = x || null; }); })} options={[{ value: '', label: '— Chưa chọn —' }, { value: 'vi-female-warm', label: 'Nữ ấm (TTS)' }, { value: 'vi-female-young', label: 'Nữ trẻ (TTS)' }, { value: 'self-recorded', label: 'Tự thu âm (tải lên)' }]} /></Field>
        <Btn disabledReason="CONFIG_REQUIRED – chưa kết nối TTS">Tạo giọng đọc</Btn>
        <div>Trạng thái âm thanh: <Chip>{v.audioStatus}</Chip></div>
      </div></Card>
      <Card title={`Phụ đề (${c.length} dòng)`} actions={<Btn sm kind="ghost" onClick={() => setCues([...c, { id: uid('cue'), start: c.length ? c[c.length - 1].end : 0, end: (c.length ? c[c.length - 1].end : 0) + 2, text: '' }])}>+ Dòng</Btn>}>
        {errs.length > 0 && <Alert kind="err">{errs.join('; ')}</Alert>}
        <table className="t"><thead><tr><th>Bắt đầu (s)</th><th>Kết thúc (s)</th><th>Nội dung</th><th>CPS</th><th></th></tr></thead><tbody>{c.map((q, i) => { const cps = q.text.length / Math.max(0.1, q.end - q.start); return <tr key={q.id}><td><input type="number" step="0.1" style={{ width: 80 }} value={q.start} onChange={e => setCues(c.map((x, j) => j === i ? { ...x, start: Number(e.target.value) } : x))} /></td><td><input type="number" step="0.1" style={{ width: 80 }} value={q.end} onChange={e => setCues(c.map((x, j) => j === i ? { ...x, end: Number(e.target.value) } : x))} /></td><td><input value={q.text} onChange={e => setCues(c.map((x, j) => j === i ? { ...x, text: e.target.value } : x))} /></td><td><Chip color={cps > 20 ? 'red' : cps > 16 ? 'amber' : 'green'}>{cps.toFixed(0)}</Chip></td><td><Btn sm kind="ghost" onClick={() => setCues(c.filter((_, j) => j !== i))}>✕</Btn></td></tr>; })}</tbody></table>
        <div className="small muted mt-s">CPS = ký tự/giây (khuyến nghị ≤ 16). Mốc thời gian trong {secToTc(v.durationSec)}.</div>
      </Card>
    </div>
  </Page>;
}

export function VideoEdit() {
  const { v, db } = useVideo(); const act = useAction();
  const [ratio, setRatio] = useState<string | null>(null);
  if (!v) return <Page id="M11-03" title="Dựng, resize và QA video"><Empty title="Không tìm thấy dự án video" /></Page>;
  const r = ratio ?? v.ratio;
  const issues: { at: number; text: string; severity: 'PASS' | 'WARN' | 'BLOCK' }[] = [
    ...v.scenes.filter(s => !s.assetId).map(s => ({ at: s.startSec, text: `Cảnh ${secToTc(s.startSec)} chưa có clip (chỉ có prompt)`, severity: 'WARN' as const })),
    ...validateCues(v.cues, v.durationSec).map(t => ({ at: 0, text: t, severity: 'BLOCK' as const })),
    ...(v.cues.length ? [] : [{ at: 0, text: 'Chưa có phụ đề', severity: 'WARN' as const }]),
    ...(v.audioStatus === 'NONE' ? [{ at: 0, text: 'Chưa có giọng đọc/âm thanh', severity: 'WARN' as const }] : []),
  ];
  const upload = async (sceneId: string, file: File) => {
    const head = new Uint8Array(await file.slice(0, 64).arrayBuffer());
    const val = validateUpload(file.name, file.size, head);
    act(() => {
      if (!val.ok) throw new DomainError('UPLOAD_REJECTED', val.reason!, 422);
      if (!/\.(mp4|png|jpe?g|webp)$/i.test(file.name)) throw new DomainError('UPLOAD_REJECTED', 'Cảnh chỉ nhận mp4/ảnh', 422);
      addAsset({ name: file.name, kind: /\.mp4$/i.test(file.name) ? 'VIDEO' : 'IMAGE', mime: file.type || 'application/octet-stream', bytes: file.size, rights: 'OWNED', source: 'Tải lên cho cảnh video', consent: 'CONFIRMED', scan: 'CLEAN', placeholder: false, sha: hash(file.name + file.size) });
      mutate(d => { const a = d.assets[0]; a.usage.push({ entity: 'video_project', id: v.id, purpose: `Cảnh ${sceneId}` }); const s = d.videos.find(x => x.id === v.id)!.scenes.find(x => x.id === sceneId)!; s.assetId = a.id; s.status = 'UPLOADED'; });
    }, 'Đã gắn clip vào cảnh (DEMO chỉ lưu metadata)');
  };
  const [a, b] = r.split(':').map(Number);
  return <Page id="M11-03" title="Dựng, resize và QA video" desc={v.title} actions={<><Btn onClick={() => download(`${v.id}-edl.json`, JSON.stringify({ project: v.id, ratio: r, scenes: v.scenes, cues: v.cues }, null, 2), 'application/json')}>Xuất EDL/JSON</Btn><Btn kind="primary" disabledReason="CONFIG_REQUIRED – chưa kết nối render worker">Render</Btn></>}>
    <VideoNav id={v.id} />
    <div className="split" style={{ gridTemplateColumns: '300px minmax(0,1fr)' }}>
      <Card title="Khung xem"><div className="placeholder-media" style={{ width: 240, height: Math.round(240 * b / a), maxHeight: 430 }}>{r} · {v.durationSec}s<br />Chưa render</div>
        <Field label="Resize"><Select value={r} onChange={setRatio} options={['9:16', '1:1', '4:5', '16:9'].map(x => ({ value: x, label: x }))} /></Field>
        {r !== v.ratio && <Alert kind="info">Resize từ {v.ratio} → {r}: kiểm tra vùng an toàn chữ; lưu như cấu hình mới.</Alert>}
        <Btn sm perm="edit" disabledReason={r === v.ratio ? 'Không đổi' : null} onClick={() => act(() => { need(); mutate(d => { d.videos.find(x => x.id === v.id)!.ratio = r; audit('RESIZE_VIDEO', 'video_project', v.title, 'OK', v.ratio, r); }); setRatio(null); }, 'Đã lưu tỷ lệ')}>Lưu tỷ lệ</Btn>
      </Card>
      <div className="stack">
        <Card title="Timeline cảnh"><div style={{ display: 'flex', gap: 2, height: 34 }}>{v.scenes.map(s => <div key={s.id} title={s.prompt} style={{ flex: s.endSec - s.startSec, background: s.assetId ? 'var(--primary)' : '#cfd8d3', borderRadius: 6, color: '#fff', fontSize: 11, padding: 4, overflow: 'hidden' }}>{secToTc(s.startSec)}</div>)}</div>
          <table className="t mt"><thead><tr><th>Cảnh</th><th>Prompt</th><th>Trạng thái</th><th>Clip</th></tr></thead><tbody>{v.scenes.map(s => <tr key={s.id}><td className="mono small">{secToTc(s.startSec)}–{secToTc(s.endSec)}</td><td className="small">{s.prompt.slice(0, 120)}</td><td><Chip color={s.status === 'UPLOADED' ? 'green' : s.status === 'FAILED' ? 'red' : 'gray'}>{s.status}</Chip></td><td>{s.assetId ? <span className="small">{db.assets.find(x => x.id === s.assetId)?.name}</span> : can('edit') ? <label className="btn sm">Tải clip<input type="file" hidden accept=".mp4,.png,.jpg,.jpeg,.webp" onChange={e => e.target.files?.[0] && upload(s.id, e.target.files[0])} /></label> : '—'}</td></tr>)}</tbody></table>
        </Card>
        <Card title={`QA video (${issues.length})`}>{!issues.length ? <Alert kind="ok">Không phát hiện vấn đề</Alert> : issues.map((x, i) => <div key={i} className="list-item small row"><Chip color={x.severity === 'BLOCK' ? 'red' : 'amber'}>{x.severity}</Chip>{x.text}</div>)}<div className="small muted mt-s">QA khung hình (logo lạ, chữ méo, cảnh nhạy cảm) cần vision provider – CONFIG_REQUIRED.</div></Card>
      </div>
    </div>
  </Page>;
}

export function VideoJobs() {
  const db = useDB(); const act = useAction();
  const est = db.renderJobs.reduce((s, j) => s + j.estimateVnd, 0);
  const setSt = (j: RenderJob, status: RenderJob['status'], allowed: RenderJob['status'][]) => act(() => { need(); if (!allowed.includes(j.status)) throw new DomainError('INVALID_STATE', `Không thể chuyển từ ${j.status}`, 409); mutate(d => { const x = d.renderJobs.find(y => y.id === j.id)!; x.status = status; x.log.push(`${new Date().toLocaleTimeString('vi-VN')} → ${status}${status === 'QUEUED' ? ' (retry – provider chưa kết nối, job sẽ chờ)' : ''}`); audit('RENDER_JOB_' + status, 'render_job', j.id); }); });
  return <Page id="M11-04" title="Hàng đợi video & chi phí" desc="Job render minh họa – provider chưa kết nối nên không job nào thực sự chạy. Chi phí thực tế N/A.">
    <div className="grid g4 mb"><Kpi label="Job" value={db.renderJobs.length} /><Kpi label="Đang chờ/chạy" value={db.renderJobs.filter(j => ['QUEUED', 'RUNNING'].includes(j.status)).length} /><Kpi label="Ước tính" value={vnd(est)} /><Kpi label="Thực tế" value="N/A" note="Chưa có hóa đơn provider" /></div>
    {!db.renderJobs.length ? <Card><Empty title="Chưa có job" /></Card> : <div className="table-wrap"><table className="t"><thead><tr><th>Job</th><th>Dự án</th><th>Cảnh</th><th>Trạng thái</th><th>Tiến độ</th><th className="num">Ước tính</th><th className="num">Thực tế</th><th>Log</th><th></th></tr></thead><tbody>
      {db.renderJobs.map(j => <tr key={j.id}><td className="mono small">{j.id}</td><td className="small">{db.videos.find(v => v.id === j.projectId)?.title ?? j.projectId}</td><td className="small">{j.scene}</td><td><Chip color={j.status === 'FAILED' ? 'red' : j.status === 'SUCCEEDED' ? 'green' : j.status === 'PAUSED' ? 'amber' : 'blue'}>{j.status}</Chip></td><td style={{ minWidth: 100 }}><Bar value={j.progress} /></td><td className="num">{vnd(j.estimateVnd)}</td><td className="num">{j.actualVnd === null ? 'N/A' : vnd(j.actualVnd)}</td><td className="small muted">{j.log[j.log.length - 1]}</td>
        <td><div className="row"><Btn sm perm="edit" disabledReason={!['QUEUED', 'RUNNING'].includes(j.status) ? 'Chỉ tạm dừng job đang chờ/chạy' : null} onClick={() => setSt(j, 'PAUSED', ['QUEUED', 'RUNNING'])}>Dừng</Btn><Btn sm perm="edit" disabledReason={!['FAILED', 'PAUSED'].includes(j.status) ? 'Chỉ retry job lỗi/tạm dừng' : null} onClick={() => setSt(j, 'QUEUED', ['FAILED', 'PAUSED'])}>Retry</Btn><Btn sm kind="ghost" perm="edit" disabledReason={['SUCCEEDED', 'CANCELLED'].includes(j.status) ? 'Đã kết thúc' : null} onClick={() => setSt(j, 'CANCELLED', ['QUEUED', 'RUNNING', 'PAUSED', 'FAILED'])}>Hủy</Btn></div></td></tr>)}
    </tbody></table></div>}
    <div className="small muted mt">Cập nhật {fmtDate(new Date().toISOString(), true)}</div>
  </Page>;
}
