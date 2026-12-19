import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useDB, mutate, saveNewVersion, runQaFor, generateDraft, latestQa } from '../domain/store';
import type { Scene, ContentItem, ContentVersion } from '../domain/types';
import { Page, Card, Btn, Chip, Alert, Empty, useAction, ContentChip, CheckChip } from '../ui/kit';
import { SCRIPT_FORMATS, FORMAT_LABEL, secToTc, download, toCsv, shortHash, uid } from '../domain/util';
import { scenesToSrt } from '../domain/export';
import { GenForm } from './m08';

export function ScriptNew() {
  const nav = useNavigate();
  return <Page id="M09-01" title="Video Script Studio" desc="Kịch bản 15–60s theo đúng 1 tuyến F: hook 3 giây, phân cảnh có timecode, lời thoại, hành động, shot, on-screen text. Affiliate tự thêm công bố hợp tác.">
    <GenForm title="Tạo kịch bản" formats={SCRIPT_FORMATS} scriptMode onDone={id => nav(`/scripts/${id}/storyboard`)} />
  </Page>;
}

function useScript() {
  const { id } = useParams(); const db = useDB();
  const item = db.items.find(i => i.id === id);
  const cur = item ? db.versions.find(v => v.id === item.currentVersionId) : undefined;
  return { item, cur, db };
}
function NotScript({ id, title }: { id: string; title: string }) { return <Page id={id} title={title}><Empty title="Không tìm thấy kịch bản (hoặc nội dung không phải kịch bản)"><Link to="/scripts/new">Tạo kịch bản</Link></Empty></Page>; }
function ScriptHeader({ item, cur }: { item: ContentItem; cur: ContentVersion }) {
  return <>{item.code} · {FORMAT_LABEL[item.format]} · v{cur.versionNo} <ContentChip s={cur.status} /> · {cur.payload.durationSec ?? '?'}s · {cur.payload.aspect ?? '9:16'} · #{shortHash(cur.hash)}</>;
}
function SubNav({ id }: { id: string }) {
  return <div className="row mb"><Link to={`/scripts/${id}/storyboard`}>Storyboard</Link>·<Link to={`/scripts/${id}/prompts`}>Prompt pack</Link>·<Link to={`/scripts/${id}/variants`}>Biến thể A/B</Link>·<Link to={`/write/${id}`}>Biên tập & QA</Link>·<Link to={`/video/new?script=${id}`}>→ Video</Link></div>;
}

export function Storyboard() {
  const { item, cur } = useScript(); const act = useAction();
  const [scenes, setScenes] = useState<Scene[] | null>(null);
  const [base, setBase] = useState<string | null>(null);
  if (!item || !cur || !cur.payload.scenes) return <NotScript id="M09-02" title="Storyboard & shot list" />;
  if (base !== cur.id) { setBase(cur.id); setScenes(structuredClone(cur.payload.scenes)); }
  const sc = scenes ?? cur.payload.scenes;
  const dirty = JSON.stringify(sc) !== JSON.stringify(cur.payload.scenes);
  const upd = (i: number, p: Partial<Scene>) => setScenes(sc.map((s, j) => j === i ? { ...s, ...p } : s));
  const errs: string[] = [];
  sc.forEach((s, i) => { if (s.endSec <= s.startSec) errs.push(`Cảnh ${i + 1}: kết thúc phải sau bắt đầu`); if (i > 0 && s.startSec < sc[i - 1].endSec) errs.push(`Cảnh ${i + 1} chồng lấn cảnh trước`); });
  const qa = latestQa(cur.id);
  return <Page id="M09-02" title="Storyboard & shot list" desc={<ScriptHeader item={item} cur={cur} />} actions={<>
    <Btn onClick={() => download(`${item.code}-shotlist.csv`, toCsv([['#', 'start', 'end', 'shot', 'action', 'dialogue', 'onScreen', 'props', 'audio'], ...sc.map((s, i) => [i + 1, secToTc(s.startSec), secToTc(s.endSec), s.shot, s.action, s.dialogue, s.onScreen, s.props, s.audio])]), 'text/csv;charset=utf-8')}>Xuất shot list CSV</Btn>
    <Btn onClick={() => download(`${item.code}.srt`, scenesToSrt(sc))}>Xuất SRT</Btn>
    <Btn kind="primary" perm="edit" disabledReason={!dirty ? 'Chưa có thay đổi' : errs.length ? errs[0] : null} onClick={() => act(() => { const nv = saveNewVersion(item.id, { ...cur.payload, scenes: sc }, 'Sửa storyboard', cur.id); runQaFor(nv.id); }, 'Đã lưu phiên bản mới + QA')}>Lưu phiên bản mới</Btn></>}>
    <SubNav id={item.id} />
    {cur.payload.disclosure && <Alert kind="info">Công bố hợp tác: {cur.payload.disclosure}</Alert>}
    {errs.length > 0 && <Alert kind="err">{errs.join('; ')}</Alert>}
    {qa && <div className="row mb small">QA: <CheckChip r={qa.decision} /> {qa.total}/100 {qa.versionHash !== cur.hash && <Chip color="amber">QA cũ</Chip>}</div>}
    <div className="stack">{sc.map((s, i) => <Card key={s.id}>
      <div className="split" style={{ gridTemplateColumns: '180px minmax(0,1fr)' }}>
        <div><div className="placeholder-media" style={{ height: 160, aspectRatio: '9/16', width: 'auto' }}>Khung {i + 1}<br />{s.shot}</div>
          <div className="row mt-s small"><input type="number" style={{ width: 60 }} value={s.startSec} onChange={e => upd(i, { startSec: Number(e.target.value) })} />→<input type="number" style={{ width: 60 }} value={s.endSec} onChange={e => upd(i, { endSec: Number(e.target.value) })} />s</div></div>
        <div className="grid g2">
          <label className="field"><span>Lời thoại</span><textarea rows={2} value={s.dialogue} onChange={e => upd(i, { dialogue: e.target.value })} /></label>
          <label className="field"><span>Hành động</span><textarea rows={2} value={s.action} onChange={e => upd(i, { action: e.target.value })} /></label>
          <label className="field"><span>Góc máy/shot</span><input value={s.shot} onChange={e => upd(i, { shot: e.target.value })} /></label>
          <label className="field"><span>Chữ trên màn hình</span><input value={s.onScreen} onChange={e => upd(i, { onScreen: e.target.value })} /></label>
          <label className="field"><span>Đạo cụ</span><input value={s.props} onChange={e => upd(i, { props: e.target.value })} /></label>
          <label className="field"><span>Âm thanh</span><input value={s.audio} onChange={e => upd(i, { audio: e.target.value })} /></label>
        </div>
      </div>
      {s.claimRefs.length > 0 && <div className="small muted mt-s">Fact: {s.claimRefs.join(', ')}</div>}
    </Card>)}</div>
  </Page>;
}

export function Prompts() {
  const { item, cur } = useScript();
  if (!item || !cur || !cur.payload.scenes) return <NotScript id="M09-03" title="AI video prompt pack" />;
  const sc = cur.payload.scenes;
  const pack = { content: item.code, version: cur.versionNo, hash: cur.hash, aspect: cur.payload.aspect ?? '9:16', character: 'Nhân vật minh họa – nữ sinh/phụ huynh người Việt, trang phục kín đáo, không gợi cảm hóa trẻ vị thành niên', scenes: sc.map((s, i) => ({ no: i + 1, start: s.startSec, end: s.endSec, prompt: s.visualPrompt, negative: s.negative, motion: s.motion })) };
  const txt = pack.scenes.map(s => `# Cảnh ${s.no} (${secToTc(s.start)}–${secToTc(s.end)})\nPROMPT: ${s.prompt}\nNEGATIVE: ${s.negative}\nMOTION: ${s.motion}\n`).join('\n');
  return <Page id="M09-03" title="AI video prompt pack" desc={<ScriptHeader item={item} cur={cur} />} actions={<><Btn onClick={() => download(`${item.code}-prompts.txt`, `${cur.status !== 'APPROVED' ? 'BẢN NHÁP – CHƯA XUẤT BẢN\n\n' : ''}${txt}`)}>Xuất TXT</Btn><Btn kind="primary" onClick={() => download(`${item.code}-prompts.json`, JSON.stringify(pack, null, 2), 'application/json')}>Xuất JSON</Btn></>}>
    <SubNav id={item.id} />
    <Alert kind="info">Prompt dùng cho công cụ video AI bên ngoài (chưa kết nối provider). Không dùng logo/nhân vật của bên thứ ba; trẻ vị thành niên luôn trang phục kín đáo; không cảnh máu/thấm thật.</Alert>
    <Card title="Nhân vật nhất quán" className="mt"><div className="small">{pack.character}</div></Card>
    <div className="stack mt">{pack.scenes.map(s => <Card key={s.no} title={`Cảnh ${s.no} · ${secToTc(s.start)}–${secToTc(s.end)}`} actions={<Btn sm kind="ghost" onClick={() => navigator.clipboard?.writeText(s.prompt)}>Sao chép</Btn>}>
      <div className="small"><b>Prompt:</b> {s.prompt}</div><div className="small"><b>Negative:</b> <span className="muted">{s.negative}</span></div><div className="small"><b>Motion:</b> {s.motion}</div>
    </Card>)}</div>
  </Page>;
}

export function Variants() {
  const { item, cur, db } = useScript(); const act = useAction(); const nav = useNavigate();
  if (!item || !cur || !cur.payload.scenes) return <NotScript id="M09-04" title="Biến thể kịch bản A/B" />;
  const variants = db.items.filter(i => i.derivedFrom === item.id && i.variantLabel);
  const mk = () => act(() => {
    const r = generateDraft({ format: item.format, sku: item.sku, persona: item.persona, f: item.f, briefId: item.briefId, campaignId: item.campaignId, durationSec: cur.payload.durationSec, derivedFrom: item.id, seed: uid('var'), title: `${item.title} – biến thể ${String.fromCharCode(66 + variants.length)}` });
    mutate(d => { const it = d.items.find(i => i.id === r.item.id)!; it.variantLabel = String.fromCharCode(66 + variants.length); const src = d.items.find(i => i.id === item.id)!; if (!src.variantLabel) src.variantLabel = 'A'; });
    return r;
  }, 'Đã tạo biến thể – chỉ đổi 1 biến (hook)');
  const all = [item, ...variants];
  return <Page id="M09-04" title="Biến thể kịch bản A/B" desc="Mỗi biến thể chỉ thay đổi một biến chính (hook) để so sánh công bằng. Winner chỉ xác nhận khi đủ mẫu ở Analytics." actions={<><Btn kind="primary" perm="run" disabledReason={variants.length >= 3 ? 'Tối đa 4 biến thể' : null} onClick={mk}>Tạo biến thể</Btn><Btn onClick={() => nav('/analytics/experiments')}>Thiết lập thử nghiệm</Btn></>}>
    <SubNav id={item.id} />
    <div className={`grid ${all.length > 2 ? 'g3' : 'g2'}`}>{all.map(it => { const v = db.versions.find(x => x.id === it.currentVersionId)!; const qa = latestQa(v.id); return <Card key={it.id} title={<div className="row"><Chip color="lav">{it.variantLabel ?? 'A'}</Chip><b className="small">{it.code}</b></div>} actions={<ContentChip s={v.status} />}>
      <div className="small"><b>Hook:</b> {v.payload.hook}</div>
      <div className="small mt-s"><b>Cảnh 1:</b> {v.payload.scenes?.[0]?.dialogue}</div>
      <div className="small mt-s"><b>CTA:</b> {v.payload.cta}</div>
      <div className="row mt-s small">{qa ? <><CheckChip r={qa.decision} />{qa.total}/100</> : 'Chưa QA'}</div>
      <Link className="small" to={`/scripts/${it.id}/storyboard`}>Mở storyboard</Link>
    </Card>; })}</div>
  </Page>;
}
