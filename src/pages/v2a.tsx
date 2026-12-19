// Giao diện V2 theo bộ ảnh mẫu: Tổng quan, Analytics, Bộ não DNA, Review nội dung & nguồn, Lịch nội dung
import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useDB, mutate, audit, can, DomainError, monthSpend, analyticsSummary, generateBriefing, createDnaDraft, latestQa, runQaFor, autoRevise, sendToReview, rejectVersion, approvalState } from '../domain/store';
import type { CalendarItem, ContentItem, DnaDocument, DnaTab, FLine, PersonaCode, QaCheck, LifecycleStatus } from '../domain/types';
import { Page, Btn, Field, Alert, Empty, Modal, Confirm, useAction, Select } from '../ui/kit';
import { Icon, ChannelIcon } from '../ui/icons';
import { StatCard, Pill, StatusPill, ISelect, Kebab, Panel, LineChart, Tile, TypeIcon, rangeLabel, ddmm, type Tone } from '../ui/v2';
import { fmtDate, vnd, num, pct, FORMAT_LABEL, F_LABEL, PERSONA_LABEL, vnDateKey, isScript, download, toCsv, uid, redactPII, shortHash } from '../domain/util';
import { payloadText } from '../domain/qa';

const kindOf = (i: ContentItem): 'video' | 'image' | 'doc' => isScript(i.format) ? 'video' : i.format === 'CAROUSEL' ? 'image' : 'doc';
const KIND_CHIP: Record<'video' | 'image' | 'doc', [string, Tone]> = { video: ['Video ngắn', 'lav'], image: ['Hình ảnh', 'peach'], doc: ['Bài viết', 'mint'] };
const curOf = (db: ReturnType<typeof useDB>, i: ContentItem) => db.versions.find(v => v.id === i.currentVersionId)!;

/* ============================ M01-01 Tổng quan ============================ */
export function Dashboard() {
  const db = useDB(); const nav = useNavigate(); const act = useAction();
  const [days, setDays] = useState('7');
  const nDays = Number(days);
  const live = db.items.filter(i => !i.archived);
  const cur = live.map(i => ({ i, v: curOf(db, i) }));
  const pubOk = db.publications.filter(p => ['PUBLISHED_CONFIRMED', 'MANUAL_CONFIRMED'].includes(p.status));
  const producing = cur.filter(x => ['DRAFT', 'GENERATING', 'QA_PENDING', 'QA_FAILED', 'QA_PASSED'].includes(x.v.status)).length + db.runs.flatMap(r => r.items).filter(i => ['QUEUED', 'RUNNING'].includes(i.status)).length;
  const review = cur.filter(x => x.v.status === 'REVIEW_PENDING').length;
  const drafts = cur.filter(x => ['DRAFT', 'GENERATING', 'QA_PENDING', 'QA_FAILED', 'QA_PASSED'].includes(x.v.status)).length;
  const spend = monthSpend();
  const keys = useMemo(() => Array.from({ length: nDays }, (_, k) => vnDateKey(new Date(Date.now() - (nDays - 1 - k) * 864e5))), [nDays]);
  const created = keys.map(k => db.versions.filter(v => vnDateKey(new Date(v.createdAt)) === k).length);
  const posted = keys.map(k => pubOk.filter(p => vnDateKey(new Date(p.attempts[p.attempts.length - 1]?.at ?? p.scheduledAt)) === k).length);
  const blocked = cur.filter(x => x.v.status === 'QA_FAILED');
  const pendingRev = cur.filter(x => x.v.status === 'REVIEW_PENDING');
  const manual = db.publications.filter(p => p.status === 'MANUAL_PENDING');
  const failedJobs = db.runs.flatMap(r => r.items.map(it => ({ r, it }))).filter(x => x.it.status === 'FAILED');
  const todo: { icon: string; title: string; chip: [string, Tone]; to: string }[] = [
    ...(blocked.length ? [{ icon: 'shieldPlain', title: blocked.length > 1 ? `Kiểm tra claim (${blocked.length} nội dung)` : 'Kiểm tra claim', chip: ['Bị chặn', 'red'] as [string, Tone], to: `/quality/${blocked[0].i.id}` }] : []),
    ...pendingRev.slice(0, 2).map(x => ({ icon: 'file', title: `Duyệt ${isScript(x.i.format) ? 'kịch bản' : 'bài'} ${x.i.f}`, chip: ['Chờ duyệt', 'amber'] as [string, Tone], to: `/quality/${x.i.id}/approval` })),
    ...manual.slice(0, 1).map(p => ({ icon: 'layers', title: `Chuẩn bị gói ${p.channel}`, chip: ['Thủ công', 'lav'] as [string, Tone], to: '/publish/history' })),
    ...(failedJobs.length ? [{ icon: 'refresh', title: `Chạy lại ${failedJobs.length} item lỗi`, chip: ['Lỗi', 'red'] as [string, Tone], to: `/runs/${failedJobs[0].r.id}` }] : []),
  ].slice(0, 3);
  const briefing = db.briefings.find(b => b.dateKey === vnDateKey());
  const prevPosted = db.publications.filter(p => ['PUBLISHED_CONFIRMED', 'MANUAL_CONFIRMED'].includes(p.status) && new Date(p.scheduledAt).getTime() < Date.now() - nDays * 864e5).length;
  const recent = [...cur].sort((a, b) => b.v.createdAt.localeCompare(a.v.createdAt)).slice(0, 5);
  const stages: { label: string; n: number; icon: string; tone: string; to: string }[] = [
    { label: 'Ý tưởng', n: db.ideas.filter(x => x.status !== 'REJECTED').length, icon: 'bulb', tone: 'mint', to: '/ideas' },
    { label: 'Nháp', n: drafts, icon: 'file', tone: 'lav', to: '/library' },
    { label: 'Chờ duyệt', n: review, icon: 'clock', tone: 'pink', to: '/quality' },
    { label: 'Đã đăng', n: pubOk.length, icon: 'checkCircle', tone: 'dark', to: '/publish/history' },
  ];
  return <Page id="M01-01" title="Tổng quan Content Factory" desc="Theo dõi toàn bộ dây chuyền sản xuất nội dung"
    actions={<><ISelect icon="calendar" value={days} onChange={setDays} label="Kỳ báo cáo" options={[{ value: '7', label: rangeLabel(7) }, { value: '14', label: rangeLabel(14) }]} style={{ minWidth: 238 }} /><Btn kind="primary" perm="run" onClick={() => nav('/runs/new')}><Icon name="plus" size={20} />Tạo lệnh</Btn></>}>
    <div className="grid g4 mb">
      <StatCard icon="clapper" tone="mint" label="Đang sản xuất" value={num(producing)} onClick={() => nav('/runs')} />
      <StatCard icon="clock" tone="pink" label="Chờ duyệt" value={num(review)} onClick={() => nav('/quality')} />
      <StatCard icon="checkCircle" tone="lav" label="Đã đăng" value={num(pubOk.length)} onClick={() => nav('/publish/history')} />
      <StatCard icon="coins" tone="peach" label="Chi phí AI" value={vnd(spend.estimated).replace('₫', 'đ')} onClick={() => nav('/settings')} />
    </div>
    <div className="dash-grid mb">
      <Panel title="Tiến độ sản xuất">
        <div className="pipeline">{stages.map((s, i) => <button key={s.label} className={`pipe ${s.tone} ${i === 0 ? 'first' : ''} ${i === stages.length - 1 ? 'last' : ''}`} onClick={() => nav(s.to)}>
          <Icon name={s.icon} size={30} /><span><span className="pipe-l">{s.label}</span><b className="pipe-n">{s.n}</b></span>
        </button>)}</div>
      </Panel>
      <Panel title="Việc cần xử lý">
        {!todo.length ? <Empty title="Không có việc tồn đọng" /> : <div className="todo">{todo.map((t, i) => <Link key={i} to={t.to} className="todo-row">
          <Tile icon={t.icon} tone={t.chip[1] === 'red' ? 'pink' : 'gray'} size={38} iconSize={20} /><span className="todo-t">{t.title}</span><Pill tone={t.chip[1]}>{t.chip[0]}</Pill><Icon name="chevRight" size={20} />
        </Link>)}</div>}
        <Link to="/inbox" className="see-all">Xem tất cả <Icon name="arrowRight" size={18} /></Link>
      </Panel>
    </div>
    <div className="dash-grid mb">
      <Panel title="Nội dung theo ngày">
        <LineChart labels={keys.map(k => `${k.slice(8)}/${k.slice(5, 7)}`)} series={[{ name: 'Đã tạo', color: '#1F6B4E', values: created }, { name: 'Đã đăng', color: '#E2557A', values: posted }]} showValues height={250} />
      </Panel>
      <Panel title={<span className="row" style={{ gap: 14 }}><Tile icon="sun" tone="peach" size={46} iconSize={28} /> Báo cáo sáng</span>} actions={<Btn sm kind="ghost" title={briefing ? 'Làm mới bản tin hôm nay' : 'Tạo bản tin hôm nay'} onClick={() => act(() => generateBriefing(), briefing ? 'Đã làm mới bản tin hôm nay (không nhân đôi)' : 'Đã tạo bản tin hôm nay')}><Icon name="refresh" size={18} /></Btn>}>
        <ul className="brief-box">
          <li><b>{pubOk.length}</b> nội dung đã đăng trong kỳ{prevPosted ? '' : ' (chưa có kỳ trước để so sánh)'}.</li>
          <li><b>{review}</b> nội dung đang chờ duyệt, ưu tiên xử lý trong hôm nay.</li>
          <li><b>Tiếp theo:</b> {briefing?.priorities.length ? briefing.priorities.slice(0, 3).map(p => p.title.toLowerCase()).join(', ') : todo.length ? todo.map(t => t.title.toLowerCase()).join(', ') : 'không có việc ưu tiên'}.</li>
        </ul>
        <div className="small muted mt-s">{briefing ? `Bản tin ${fmtDate(briefing.createdAt, true)} · lịch 07:00 giờ VN` : 'Chưa có bản tin hôm nay – bấm ↻ để tạo (lịch 07:00 giờ VN)'}</div>
      </Panel>
    </div>
    <Panel title="Nội dung gần đây">
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Tên nội dung</th><th>Kênh</th><th>Loại nội dung</th><th>Trạng thái</th><th>Cập nhật</th><th aria-label="Thao tác" /></tr></thead><tbody>
        {recent.map(({ i, v }) => { const k = kindOf(i); return <tr key={i.id} className="clickable" onClick={() => nav(isScript(i.format) ? `/scripts/${i.id}/storyboard` : `/write/${i.id}`)}>
          <td><span className="cell-title"><TypeIcon kind={k} />{i.title}</span></td>
          <td><span className="cell-ch"><ChannelIcon ch={i.channel} size={21} />{i.channel}</span></td>
          <td><Pill tone={KIND_CHIP[k][1]}>{KIND_CHIP[k][0]}</Pill></td>
          <td><StatusPill s={v.status} published={i.publishState === 'PUBLISHED'} /></td>
          <td className="num">{fmtDate(v.createdAt, true).replace(',', '')}</td>
          <td><Kebab items={[{ label: 'Mở biên tập', onClick: () => nav(`/write/${i.id}`) }, { label: 'Review & nguồn', onClick: () => nav(`/quality/${i.id}`) }, { label: 'Xem trước kênh', onClick: () => nav(`/write/${i.id}/preview`) }]} /></td>
        </tr>; })}
      </tbody></table></div>
    </Panel>
  </Page>;
}

/* ============================ M16-01 Analytics ============================ */
export function Analytics() {
  const db = useDB(); const nav = useNavigate();
  const [days, setDays] = useState('7'); const [ch, setCh] = useState('ALL');
  const nDays = Number(days);
  const keys = Array.from({ length: nDays }, (_, k) => vnDateKey(new Date(Date.now() - (nDays - 1 - k) * 864e5)));
  const rows = db.metrics.filter(m => m.date >= keys[0] && (ch === 'ALL' || m.channel === ch));
  const s = analyticsSummary(rows, 'views');
  const channels = [...new Set(db.metrics.map(m => m.channel))];
  const byDay = keys.map(k => { const r = rows.filter(m => m.date === k && m.views !== null); return r.length ? r.reduce((a, m) => a + (m.views ?? 0), 0) : null; });
  const byCh = channels.map(c => ({ c, v: rows.filter(r => r.channel === c).reduce((a, m) => a + (m.views ?? 0), 0) })).filter(x => x.v > 0).sort((a, b) => b.v - a.v);
  const totV = byCh.reduce((a, x) => a + x.v, 0) || 1;
  const posts = [...new Set(rows.map(r => r.postId))].map(pid => { const r = rows.filter(x => x.postId === pid); const it = db.items.find(i => i.id === r[0].itemId); const sm = analyticsSummary(r, 'views'); return { pid, r, it, sm, ch: r[0].channel }; }).sort((a, b) => (b.sm.views ?? 0) - (a.sm.views ?? 0)).slice(0, 5);
  const isNA = (v: number | null) => v === null;
  const missing = [['CTR', s.ctr], ['CVR', s.cvr], ['GMV', s.gmv], ['Doanh thu thuần', s.net], ['Lãi góp', s.contribution]].filter(x => x[1] === null).map(x => x[0]);
  const exportCsv = () => download(`bao-cao-analytics-${keys[0]}_${keys[keys.length - 1]}.csv`, toCsv([['postId', 'channel', 'date', 'views', 'likes', 'comments', 'shares', 'saves', 'clicks', 'impressions', 'orders', 'gmvVnd', 'demo'], ...rows.map(r => [r.postId, r.channel, r.date, r.views, r.likes, r.comments, r.shares, r.saves, r.clicks, r.impressions, r.orders, r.gmvVnd, r.demo ? 'DEMO' : ''])]), 'text/csv;charset=utf-8');
  const Val = ({ v, f }: { v: number | null; f: (n: number) => string }) => isNA(v) ? <>—</> : <>{f(v!)}</>;
  const note = (v: number | null) => isNA(v) ? 'Chưa có dữ liệu' : undefined;
  const demo = rows.some(r => r.demo);
  return <Page id="M16-01" title="Analytics Dashboard" desc={<>{demo ? 'DEMO – dữ liệu minh họa' : 'Dữ liệu đã nhập'} • {missing.length ? 'Phạm vi chưa đầy đủ' : 'Đủ chỉ số'}</>}
    actions={<><ISelect icon="calendar" value={days} onChange={setDays} label="Kỳ" options={[{ value: '7', label: rangeLabel(7) }, { value: '30', label: rangeLabel(30) }, { value: '90', label: rangeLabel(90) }]} style={{ minWidth: 226 }} />
      <ISelect value={ch} onChange={setCh} label="Kênh" prefix="Kênh: " options={[{ value: 'ALL', label: 'Tất cả' }, ...channels.map(c => ({ value: c, label: c }))]} style={{ minWidth: 210 }} />
      <Btn kind="primary" onClick={exportCsv} disabledReason={!rows.length ? 'Không có số liệu trong kỳ' : null}><Icon name="download" size={20} />Xuất báo cáo</Btn></>}>
    <div className="grid g3 mb">
      <StatCard icon="eye" tone="mint" label="Lượt xem (Views)" value={<Val v={s.views} f={n => num(n)} />} note={note(s.views)} />
      <StatCard icon="pointer" tone="pink" label="CTR" value={<Val v={s.ctr} f={n => pct(n)} />} note={note(s.ctr)} />
      <StatCard icon="filter" tone="lav" label="CVR" value={<Val v={s.cvr} f={n => pct(n)} />} note={note(s.cvr)} />
      <StatCard icon="coins" tone="peach" label="GMV" value={<Val v={s.gmv} f={n => vnd(n)} />} note={note(s.gmv)} />
      <StatCard icon="bag" tone="mint" label="Doanh thu thuần" value={<Val v={s.net} f={n => vnd(n)} />} note={note(s.net)} />
      <StatCard icon="chart" tone="lav" label="Lãi góp" value={<Val v={s.contribution} f={n => vnd(n)} />} note={note(s.contribution)} />
    </div>
    <div className="ana-grid mb">
      <Panel title="Lượt xem theo ngày">
        {byDay.every(v => v === null) ? <Empty title="Không có số liệu trong kỳ"><Link to="/analytics/import">Nhập số liệu CSV</Link></Empty> : <LineChart labels={keys.map(k => `${k.slice(8)}/${k.slice(5, 7)}`)} series={[{ name: 'Lượt xem', color: '#1F6B4E', values: nDays > 14 ? byDay : byDay.map(v => v) }]} yLabel="Lượt xem" height={260} />}
      </Panel>
      <Panel title="Theo kênh">
        {!byCh.length ? <Empty title="Chưa có dữ liệu kênh" /> : <div className="ch-bars">{byCh.map(x => <div key={x.c} className="ch-bar"><ChannelIcon ch={x.c} size={30} /><div className="grow"><div className="ch-name">{x.c}</div><div className="bar thick"><span style={{ width: `${(x.v / totV) * 100}%` }} /></div></div><b className="ch-pct">{Math.round((x.v / totV) * 100)}%</b></div>)}</div>}
        <div className="small muted mt">Tỷ trọng theo lượt xem trong kỳ.</div>
      </Panel>
    </div>
    <Panel title="Nội dung nổi bật" actions={<Link to="/analytics/import" className="hint-link"><Icon name="info" size={20} />Cập nhật dữ liệu: {demo ? 'chưa có nguồn thật' : 'nhập thủ công'}</Link>}>
      {!posts.length ? <Empty title="Chưa có bài có số liệu" /> : <div className="tbl-wrap"><table className="tbl"><thead><tr><th style={{ width: 54 }}>#</th><th>Tên nội dung</th><th>Kênh</th><th className="num">Lượt xem</th><th>CTR</th><th>Trạng thái</th><th aria-label="Thao tác" /></tr></thead><tbody>
        {posts.map((p, i) => { const it = p.it; const cv = it ? curOf(db, it) : null; return <tr key={p.pid}>
          <td><span className="rank">{i + 1}</span></td>
          <td><span className="cell-title"><TypeIcon kind={it ? (p.ch === 'TikTok' ? 'video' : kindOf(it)) : 'doc'} />{it ? it.title : p.pid} <span className="muted small">· {p.pid}</span></span></td>
          <td><span className="cell-ch"><ChannelIcon ch={p.ch} size={21} />{p.ch}</span></td>
          <td className="num">{num(p.sm.views)}</td>
          <td>{p.sm.ctr === null ? '—' : pct(p.sm.ctr)}</td>
          <td>{cv ? <StatusPill s={cv.status} published={it?.publishState === 'PUBLISHED'} /> : '—'}</td>
          <td><Kebab items={[{ label: 'Mở nội dung', onClick: () => it && nav(`/write/${it.id}`), disabled: it ? null : 'Không gắn nội dung' }, { label: 'Thử nghiệm A/B', onClick: () => nav('/analytics/experiments') }, { label: 'Đề xuất hành động', onClick: () => nav('/analytics/actions') }]} /></td>
        </tr>; })}
      </tbody></table></div>}
      {missing.length > 0 && <div className="foot-note"><Icon name="info" size={20} />N/A: Chưa có dữ liệu cho chỉ số {missing.join(', ')}.</div>}
    </Panel>
  </Page>;
}

/* ============================ M02-01 Bộ não DNA ============================ */
const TABS: { id: DnaTab; label: string; icon: string }[] = [{ id: 'BUSINESS', label: 'Doanh nghiệp', icon: 'building' }, { id: 'BRAND', label: 'Thương hiệu', icon: 'tag' }, { id: 'CUSTOMER', label: 'Khách hàng', icon: 'users' }, { id: 'VOICE', label: 'Voice', icon: 'wave' }, { id: 'VISUAL', label: 'Visual', icon: 'image' }];
const PILLARS: { f: FLine; title: string; body: string; icon: string; tone: Tone }[] = [
  { f: 'F1', title: 'F1. Sẵn sàng từ lần đầu', body: 'Kit Lần Đầu, mẹ trò chuyện cùng con, chuẩn bị trước – nhẹ nhàng và tin cậy để các bạn nữ tự tin hơn với những thay đổi đầu tiên.', icon: 'heart', tone: 'mint' },
  { f: 'F2', title: 'F2. Chủ động cho ngày đến lớp', body: 'Băng miếng/quần theo tình huống, túi dự phòng đi học – tiện lợi, kín đáo, phù hợp nhịp sống học đường năng động.', icon: 'calendar', tone: 'pink' },
  { f: 'F3', title: 'F3. Cả lớp cùng sẵn sàng', body: 'Bạn giúp bạn kín đáo, thầy cô hỗ trợ; lan tỏa văn hóa lớp tôn trọng – không tự tuyên bố hợp tác trường đã diễn ra.', icon: 'users', tone: 'lav' },
];
const LIFE: Record<LifecycleStatus, [string, Tone, string]> = { DRAFT: ['Chờ duyệt', 'amber', 'clock'], REVIEW_PENDING: ['Chờ duyệt', 'amber', 'clock'], APPROVED_ACTIVE: ['Đang dùng', 'green', 'checkCircle'], RETIRED: ['Đã thay thế', 'gray', 'box'], REVOKED: ['Thu hồi', 'red', 'xCircle'], NEEDS_REVIEW: ['Cần review', 'amber', 'alertTri'] };

export function Dna() {
  const db = useDB(); const act = useAction(); const nav = useNavigate();
  const [tab, setTab] = useState<DnaTab>('BUSINESS');
  const [sel, setSel] = useState<string | null>(null);
  const [q, setQ] = useState(''); const [searching, setSearching] = useState(false);
  const [edit, setEdit] = useState<DnaDocument | null>(null);
  const [imp, setImp] = useState(false); const [cmp, setCmp] = useState(false);
  const docs = db.dnaDocs.filter(d => d.tab === tab && (!q || (d.title + d.body).toLowerCase().includes(q.toLowerCase())));
  const cur = docs.find(d => d.id === sel) ?? docs[0];
  const active = db.dnaVersions.find(v => v.status === 'APPROVED_ACTIVE');
  const approveDoc = (d: DnaDocument) => act(() => { if (!can('approve')) throw new DomainError('FORBIDDEN', 'Chỉ Reviewer/Owner được kích hoạt tài liệu DNA', 403); mutate(x => { const y = x.dnaDocs.find(z => z.id === d.id)!; y.status = 'APPROVED_ACTIVE'; y.updatedAt = new Date().toISOString(); audit('APPROVE_DNA_DOC', 'dna_document', y.title, 'OK', 'DRAFT', 'APPROVED_ACTIVE'); }); }, 'Đã kích hoạt tài liệu DNA');
  const docMenu = (d: DnaDocument) => [
    { label: 'Sửa nháp', onClick: () => setEdit({ ...d }), disabled: can('edit') ? null : 'Không có quyền' },
    { label: 'Kích hoạt', onClick: () => approveDoc(d), disabled: d.status === 'APPROVED_ACTIVE' ? 'Đang dùng' : null },
    { label: 'Tạo bản DNA mới (snapshot)', onClick: () => act(() => createDnaDraft(`Cập nhật từ “${d.title}”`), 'Đã tạo bản DNA nháp – vào Phiên bản DNA để gửi duyệt'), disabled: can('edit') ? null : 'Không có quyền' },
    { label: 'Phiên bản DNA', onClick: () => nav('/dna/versions') },
  ];
  const [tagline, rest] = cur ? splitFirst(cur.body) : ['', ''];
  const showPillars = cur && (cur.tab === 'BUSINESS' || cur.tab === 'BRAND');
  return <Page id="M02-01" title="Bộ não DNA" desc="Kho tri thức cốt lõi về doanh nghiệp, thương hiệu, khách hàng và định hướng nội dung"
    actions={<Btn kind="primary" perm="edit" onClick={() => setImp(true)}><Icon name="plus" size={20} />Import</Btn>}>
    <div className="card seg-tabs mb" role="tablist">{TABS.map(t => <button key={t.id} role="tab" aria-selected={tab === t.id} className={`seg-tab ${tab === t.id ? 'on' : ''}`} onClick={() => { setTab(t.id); setSel(null); }}><Icon name={t.icon} size={26} />{t.label}</button>)}</div>
    <div className="dna-grid">
      <Panel className="list-panel" title={<span className="fs18">Danh sách tài liệu DNA</span>} actions={<button className="sq-btn" aria-label="Tìm tài liệu" onClick={() => { setSearching(s => !s); setQ(''); }}><Icon name="search" size={20} /></button>}>
        {searching && <input autoFocus className="mb" placeholder="Tìm trong tài liệu…" value={q} onChange={e => setQ(e.target.value)} aria-label="Tìm tài liệu DNA" />}
        {!docs.length ? <Empty title="Chưa có tài liệu ở tab này" /> : <div className="doc-list">{docs.map(d => <div key={d.id} className={`doc-item ${cur?.id === d.id ? 'on' : ''}`} onClick={() => setSel(d.id)} role="button" tabIndex={0} onKeyDown={e => e.key === 'Enter' && setSel(d.id)}>
          <Icon name="file" size={30} stroke={1.5} /><div className="grow"><div className="doc-t">{d.title}</div><div className="doc-s">Cập nhật: {fmtDate(d.updatedAt)}</div></div><Kebab items={docMenu(d)} />
        </div>)}</div>}
        {tab === 'VISUAL' && <Alert kind="warn">Chưa có logo/brand kit chính chủ – dùng wordmark “TEENIE”, không tự đoán màu chính thức.</Alert>}
        {tab === 'CUSTOMER' && <Alert kind="info">Chỉ persona tổng hợp – không nhập hồ sơ kỳ dâu cá nhân hay dữ liệu trẻ.</Alert>}
      </Panel>
      {cur ? <section className="card panel doc-view">
        <div className="doc-head"><Tile icon="file" tone="mint" size={62} iconSize={32} /><h2 className="doc-title">{cur.title}</h2><Kebab items={docMenu(cur)} /></div>
        <h3 className="doc-tag">{tagline}</h3>
        {rest && <p className="doc-body">{rest}</p>}
        {showPillars && <><h3 className="doc-sec">Các trụ cột nội dung (DNA)</h3>
          <div className="stack">{PILLARS.map(p => <div key={p.f} className={`pillar ${p.tone}`}><span className="pillar-ic"><Icon name={p.icon} size={30} /></span><div><div className="pillar-t">{p.title}</div><div className="pillar-b">{p.body}</div></div></div>)}</div></>}
        {cur.status !== 'APPROVED_ACTIVE' && <Alert kind="warn">Tài liệu nháp không dùng cho production – chỉ snapshot đã duyệt được truy xuất.</Alert>}
      </section> : <Panel><Empty title="Chọn tài liệu" /></Panel>}
      <Panel className="src-panel" title={<span className="fs22">Thông tin nguồn</span>}>
        {cur && <><div className="info-rows">
          <div className="info-row"><Icon name="layers" size={22} /><span className="ir-l">Phiên bản</span><span className="ir-v">V{active?.versionNo ?? '—'}</span></div>
          <div className="info-row"><Icon name="file" size={22} /><span className="ir-l">Nguồn</span><span className="ir-v">{cur.source}</span></div>
          <div className="info-row"><Icon name="target" size={22} /><span className="ir-l">Phạm vi</span><span className="ir-v">{cur.scope}</span></div>
          <div className="info-row"><Icon name="pulse" size={22} /><span className="ir-l">Trạng thái</span><span className="ir-v"><Pill tone={LIFE[cur.status][1]} icon={LIFE[cur.status][2]}>{LIFE[cur.status][0]}</Pill></span></div>
          <div className="info-row"><Icon name="calendar" size={22} /><span className="ir-l">Ngày duyệt</span><span className="ir-v">{cur.status === 'APPROVED_ACTIVE' ? fmtDate(active?.reviewedAt ?? cur.updatedAt) : '—'}</span></div>
        </div>
          <div className="row mt" style={{ gap: 14 }}><Btn className="grow" onClick={() => setCmp(true)}><Icon name="compare" size={20} />So sánh</Btn><Btn className="grow" perm="approve" disabledReason={cur.status === 'APPROVED_ACTIVE' ? 'Tài liệu đang được dùng' : null} onClick={() => approveDoc(cur)}><Icon name="play" size={16} />Kích hoạt</Btn></div>
          <div className="small muted mt">Snapshot active V{active?.versionNo} · hash <span className="mono">{active?.hash.slice(0, 8)}</span> · {cur.classification}</div></>}
      </Panel>
    </div>
    {edit && <Modal title="Sửa tài liệu (nháp)" onClose={() => setEdit(null)} wide footer={<><Btn onClick={() => setEdit(null)}>Hủy</Btn><Btn kind="primary" onClick={() => { act(() => mutate(d => { if (!can('edit')) throw new DomainError('FORBIDDEN', 'Không có quyền', 403); const i = d.dnaDocs.findIndex(x => x.id === edit.id); const red = redactPII(edit.body); d.dnaDocs[i] = { ...edit, body: red.text, status: 'DRAFT', updatedAt: new Date().toISOString() }; audit('EDIT_DNA_DOC', 'dna_document', edit.title, 'OK', undefined, `DRAFT; redact ${red.count}`); }), 'Đã lưu nháp – cần kích hoạt lại'); setEdit(null); }}>Lưu nháp</Btn></>}>
      <div className="stack"><Field label="Tiêu đề"><input value={edit.title} onChange={e => setEdit({ ...edit, title: e.target.value })} /></Field><Field label="Nội dung" help="PII sẽ được che trước khi lưu"><textarea rows={10} value={edit.body} onChange={e => setEdit({ ...edit, body: e.target.value })} /></Field></div>
    </Modal>}
    {imp && <ImportDoc tab={tab} onClose={() => setImp(false)} />}
    {cmp && <Modal title="So sánh DNA active với phiên bản trước" onClose={() => setCmp(false)} wide><DnaDiff /></Modal>}
  </Page>;
}
function splitFirst(body: string): [string, string] { const m = body.match(/^(.{8,140}?[.:!?])\s+([\s\S]*)$/); return m ? [m[1].replace(/[.:]$/, ''), m[2]] : [body, '']; }
function ImportDoc({ tab, onClose }: { tab: DnaTab; onClose: () => void }) {
  const act = useAction();
  const [f, setF] = useState({ title: '', source: '', body: '', classification: 'INTERNAL' as DnaDocument['classification'] });
  const [err, setErr] = useState<string | null>(null);
  const onFile = async (file: File) => {
    if (file.size > 50 * 1024 * 1024) { setErr('File vượt 50 MB'); return; }
    if (!/\.(txt|md|csv)$/i.test(file.name)) { setErr('DEMO chỉ trích văn bản từ .txt/.md/.csv (PDF cần worker extract)'); return; }
    setErr(null); const text = await file.text(); setF(x => ({ ...x, title: x.title || file.name, source: file.name, body: text.slice(0, 20000) }));
  };
  return <Modal title={`Import nguồn DNA → ${TABS.find(t => t.id === tab)!.label}`} onClose={onClose} wide footer={<><Btn onClick={onClose}>Hủy</Btn><Btn kind="primary" disabledReason={!f.title || !f.body ? 'Cần tiêu đề và nội dung' : null} onClick={() => { act(() => mutate(d => { if (!can('edit')) throw new DomainError('FORBIDDEN', 'Không có quyền', 403); const red = redactPII(f.body); d.dnaDocs.unshift({ id: uid('doc'), title: f.title, tab, source: f.source || 'Nhập tay', classification: f.classification, scope: 'Chờ phân loại', body: red.text, status: 'DRAFT', updatedAt: new Date().toISOString() }); audit('IMPORT_DNA_DOC', 'dna_document', f.title, 'OK', undefined, `DRAFT · redact ${red.count}`); }), 'Đã nhập (nháp, cần kích hoạt)'); onClose(); }}>Nhập</Btn></>}>
    <div className="stack">
      <label className="dropzone"><Icon name="cloudUp" size={30} /><div>Chọn file .txt/.md/.csv (≤ 50 MB)</div><input type="file" hidden onChange={e => e.target.files?.[0] && onFile(e.target.files[0])} /></label>
      {err && <Alert kind="err">{err}</Alert>}
      <div className="grid g2"><Field label="Tiêu đề" required><input value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></Field><Field label="Nhãn mật"><Select value={f.classification} onChange={v => setF({ ...f, classification: v })} options={[{ value: 'PUBLIC', label: 'PUBLIC' }, { value: 'INTERNAL', label: 'INTERNAL' }, { value: 'RESTRICTED', label: 'RESTRICTED' }]} /></Field></div>
      <Field label="Nguồn/link"><input value={f.source} onChange={e => setF({ ...f, source: e.target.value })} /></Field>
      <Field label="Nội dung (dán text)"><textarea rows={8} value={f.body} onChange={e => setF({ ...f, body: e.target.value })} /></Field>
    </div>
  </Modal>;
}
function DnaDiff() {
  const db = useDB();
  const a = db.dnaVersions.find(v => v.status === 'RETIRED'); const b = db.dnaVersions.find(v => v.status === 'APPROVED_ACTIVE');
  if (!a || !b) return <Empty title="Cần 2 phiên bản để so sánh" />;
  const keys = [...new Set([...Object.keys(a.facts), ...Object.keys(b.facts)])]; const changed = keys.filter(k => a.facts[k] !== b.facts[k]);
  return <div className="stack"><div className="small">So sánh V{a.versionNo} → V{b.versionNo}: {changed.length} fact thay đổi</div>
    {!changed.length ? <Alert kind="ok">Không có fact thay đổi</Alert> : <table className="t"><thead><tr><th>Fact</th><th>V{a.versionNo}</th><th>V{b.versionNo}</th></tr></thead><tbody>{changed.map(k => <tr key={k}><td className="mono small">{k}</td><td><span className="diff-del">{a.facts[k] ?? '—'}</span></td><td><span className="diff-add">{b.facts[k] ?? '—'}</span></td></tr>)}</tbody></table>}
    <div className="small muted">Lý do V{b.versionNo}: {b.reason}</div></div>;
}

/* ============================ M13-02 Review nội dung và nguồn ============================ */
export function Review() {
  const { id } = useParams(); const db = useDB(); const act = useAction(); const nav = useNavigate();
  const item = db.items.find(i => i.id === id); const v = item ? curOf(db, item) : undefined;
  const [selIdx, setSelIdx] = useState(0);
  const [rej, setRej] = useState<'REJECT' | 'REVISION' | null>(null);
  if (!item || !v) return <Page id="M13-02" title="Review nội dung và nguồn"><Empty title="Không tìm thấy nội dung"><Link to="/quality">Về hàng đợi kiểm duyệt</Link></Empty></Page>;
  const qa = latestQa(v.id);
  const issues = (qa?.checks.filter(c => c.result !== 'PASS') ?? []).sort((a, b) => (a.result === 'BLOCK' ? 0 : 1) - (b.result === 'BLOCK' ? 0 : 1));
  const nBlock = issues.filter(c => c.result === 'BLOCK').length, nWarn = issues.filter(c => c.result === 'WARN').length;
  const sel: QaCheck | undefined = issues[Math.min(selIdx, issues.length - 1)];
  const rule = sel ? db.claimRules.find(r => r.label === sel.rule || sel.rule.includes(r.label)) : undefined;
  const ev = sel?.evidenceId ? db.evidence.find(e => e.id === sel.evidenceId) : rule?.evidenceId ? db.evidence.find(e => e.id === rule.evidenceId) : undefined;
  const st = approvalState(v.id);
  const stale = qa && qa.versionHash !== v.hash;
  const banner = !qa ? { tone: 'amber', icon: 'alertTri', t: 'Chưa chạy QA', s: 'Chạy kiểm tra trước khi gửi duyệt.' }
    : qa.decision === 'BLOCK' ? { tone: 'red', icon: 'shieldPlain', t: 'Bị chặn – sửa trước khi duyệt', s: `Nội dung có ${nBlock} vấn đề nghiêm trọng${nWarn ? ` và ${nWarn} cảnh báo` : ''}. Vui lòng chỉnh sửa theo đề xuất bên dưới.` }
    : v.status === 'APPROVED' ? { tone: 'green', icon: 'shield', t: 'Đã duyệt', s: `Phiên bản v${v.versionNo} đã duyệt theo hash #${shortHash(v.hash)}. Mọi chỉnh sửa sẽ tạo phiên bản mới.` }
    : { tone: nWarn ? 'amber' : 'green', icon: 'shield', t: `Đạt QA ${qa.total}/100${nWarn ? ` – còn ${nWarn} cảnh báo` : ''}`, s: qa.total >= db.workspace.qaThreshold ? 'Có thể gửi duyệt.' : `Điểm 80–89: reviewer phải ghi lý do khi duyệt (ngưỡng ${db.workspace.qaThreshold}).` };
  const text = payloadText(v.payload);
  return <Page id="M13-02" title="Review nội dung và nguồn" desc="Kiểm tra tuân thủ, xác thực thông tin và đề xuất chỉnh sửa trước khi duyệt">
    <div className={`banner ${banner.tone}`}>
      <Icon name={banner.icon} size={40} stroke={1.6} />
      <div className="grow"><div className="banner-t">{banner.t}{stale && ' · QA thuộc phiên bản cũ'}</div><div className="banner-s">{banner.s}</div></div>
      {qa?.decision === 'BLOCK' && <Btn kind="primary" perm="edit" onClick={() => act(() => autoRevise(v.id), 'Đã tạo bản sửa tự động (phiên bản mới, đã chạy QA)')}><Icon name="pen" size={20} />Tạo bản sửa</Btn>}
      {v.status === 'QA_PASSED' && qa?.decision !== 'BLOCK' && <Btn kind="primary" perm="edit" onClick={() => act(() => sendToReview(v.id), 'Đã gửi duyệt')}><Icon name="send" size={20} />Gửi duyệt</Btn>}
      {v.status === 'REVIEW_PENDING' && <Btn kind="primary" perm="approve" onClick={() => nav(`/quality/${item.id}/approval`)}><Icon name="shield" size={20} />Phê duyệt</Btn>}
      <Btn onClick={() => act(() => runQaFor(v.id), 'Đã chạy lại QA')}><Icon name="refresh" size={20} />Kiểm tra lại</Btn>
    </div>
    <div className="card meta-strip">
      <div className="ms-cell"><Icon name="file" size={28} stroke={1.5} /><div><div className="ms-l">Tiêu đề nội dung</div><div className="ms-v">{item.title}</div></div></div>
      <div className="ms-cell"><Icon name="clapper" size={28} stroke={1.5} /><div><div className="ms-l">Loại nội dung</div><Pill tone="mint">{FORMAT_LABEL[item.format]}</Pill></div></div>
      <div className="ms-cell"><Icon name="layers" size={28} stroke={1.5} /><div><div className="ms-l">Từ khóa chính</div><Pill tone="lav">{item.tags.find(t => !/^F\d$/.test(t)) ?? item.sku}</Pill></div></div>
      <div className="ms-cell"><Icon name="calendar" size={28} stroke={1.5} /><div><div className="ms-l">Cập nhật</div><div className="ms-d">{fmtDate(v.createdAt, true).replace(',', '')}</div></div></div>
    </div>
    <div className="rev-grid">
      <Panel title="Nội dung nháp" sub="Xem và rà soát nội dung gốc">
        <div className="draft-box">
          <h3 className="draft-title">{v.payload.title || item.title}</h3>
          <Marked text={text.replace(v.payload.title, '').trim()} issues={issues} onPick={i => setSelIdx(i)} />
        </div>
        <div className="draft-foot"><Icon name="info" size={20} />Trạng thái hiện tại<span className="grow" /><StatusPill s={v.status} /></div>
      </Panel>
      <Panel title="Vấn đề cần xử lý" sub="Các vi phạm, rủi ro hoặc điểm cần bổ sung">
        <div className="count-row"><div className="count-box red"><Icon name="alertCircle" size={34} stroke={1.6} /><div><b>{nBlock}</b><span>Nghiêm trọng</span></div></div><div className="count-box amber"><Icon name="alertTri" size={34} stroke={1.6} /><div><b>{nWarn}</b><span>Cảnh báo</span></div></div></div>
        {!issues.length ? <Empty icon="✓" title={qa ? 'Không có vấn đề' : 'Chưa chạy QA'} /> : <div className="issue-tbl">
          <div className="it-head"><span /><span>Đoạn trích</span><span>Rule</span><span>Severity</span><span>Trạng thái</span></div>
          {issues.map((c, i) => <label key={c.id} className={`it-row ${sel?.id === c.id ? 'on' : ''}`}>
            <input type="radio" name="issue" checked={sel?.id === c.id} onChange={() => setSelIdx(i)} />
            <span className="it-ex">{c.excerpt && c.excerpt !== '—' ? `“${c.excerpt}”` : '—'}</span>
            <span className="it-rule">{c.rule}</span>
            <span>{c.result === 'BLOCK' ? <Pill tone="red">Nghiêm trọng</Pill> : <Pill tone="amber">Cảnh báo</Pill>}</span>
            <span>{c.result === 'BLOCK' ? <Pill tone="red">Bị chặn</Pill> : <Pill tone="amber">Cần sửa</Pill>}</span>
          </label>)}
        </div>}
        {qa && <div className="small muted mt">QA {qa.total}/100 · rule {qa.ruleVersion} · hash #{shortHash(qa.versionHash)}</div>}
      </Panel>
      <Panel title="Bằng chứng & đề xuất sửa" sub="Thông tin xác thực, phương án chỉnh sửa và nguồn tham khảo">
        {!sel ? <Empty title="Không có mục cần xử lý" /> : <div className="ev-col">
          <div className="ev-h"><Icon name="file" size={22} />Bằng chứng (Evidence)</div>
          {ev && ev.hasOriginal && ev.status === 'APPROVED_ACTIVE' ? <div className="ev-box ok"><Icon name="checkCircle" size={22} /><div><b>{ev.title}</b><div className="small">{ev.issuer} · phạm vi {ev.scopeSku} · được nói: “{ev.allowedPhrase}”</div></div></div>
            : <div className="ev-box bad"><Icon name="xCircle" size={22} /><div><b>Chưa có nguồn xác thực</b><div className="small">{ev ? `Evidence “${ev.title}” ${ev.hasOriginal ? 'chưa được duyệt' : 'thiếu hồ sơ gốc'} – không dùng được claim này.` : `Không tìm thấy tài liệu, nghiên cứu hoặc chứng cứ đáng tin cậy để chứng minh ${sel.excerpt && sel.excerpt !== '—' ? `“${sel.excerpt}”` : 'nội dung này'}.`}</div></div></div>}
          <div className="ev-h"><Icon name="pen" size={22} />Đề xuất sửa</div>
          <div className="ev-box fix"><Icon name="checkCircle" size={22} /><b>{sel.fix}</b></div>
          <div className="ev-h"><Icon name="layers" size={22} />Trạng thái rule</div>
          <div className="rule-box"><div className="row between"><b>{sel.rule}</b>{sel.result === 'BLOCK' ? <Pill tone="red">Vi phạm</Pill> : <Pill tone="amber">Cảnh báo</Pill>}</div><div className="small muted mt-s">{rule?.reason ?? `Nhóm kiểm tra ${sel.group} · mức ${sel.severity}.`}</div></div>
          <div className="ev-h"><Icon name="book" size={22} />Nguồn tham khảo</div>
          <ul className="refs">{v.sourceRefs.length ? v.sourceRefs.map((r, i) => <li key={i}>{r.label} <span className="muted">({r.scope})</span></li>) : <li className="muted">Chưa có nguồn tham chiếu</li>}<li>Bộ luật claim {qa?.ruleVersion} – Teenie Content Factory</li></ul>
        </div>}
      </Panel>
    </div>
    <div className="card decide-bar">
      <span className="small muted">{item.code} · v{v.versionNo} · #{shortHash(v.hash)}{st.stale ? ' · approval stale' : ''}</span>
      <span className="grow" />
      <Link className="btn sm" to={`/quality/${item.id}/score`}>Rubric điểm</Link>
      <Link className="btn sm" to={`/quality/${item.id}/approval`}>Phê duyệt</Link>
      <Link className="btn sm" to={`/write/${item.id}`}>Biên tập</Link>
      <Btn sm perm="approve" disabledReason={v.status === 'APPROVED' ? 'Đã duyệt – thu hồi ở Phê duyệt' : null} onClick={() => setRej('REVISION')}>Yêu cầu sửa</Btn>
      <Btn sm kind="danger" perm="approve" disabledReason={v.status === 'APPROVED' ? 'Bản đã duyệt bất biến' : null} onClick={() => setRej('REJECT')}>Từ chối</Btn>
    </div>
    {rej && <Confirm title={rej === 'REJECT' ? 'Từ chối phiên bản' : 'Yêu cầu sửa'} body={<p>{rej === 'REJECT' ? 'Phiên bản chuyển REJECTED.' : 'Phiên bản quay về Nháp để biên tập.'} Lý do sẽ ghi audit.</p>} confirmText={rej === 'REJECT' ? 'Từ chối' : 'Yêu cầu sửa'} danger={rej === 'REJECT'} requireReason onConfirm={r => act(() => rejectVersion(v.id, r, rej === 'REVISION'), 'Đã ghi quyết định')} onClose={() => setRej(null)} />}
  </Page>;
}
// Nội dung với đoạn vi phạm: BLOCK gạch đỏ + icon, WARN gạch chân vàng
function Marked({ text, issues, onPick }: { text: string; issues: QaCheck[]; onPick: (i: number) => void }) {
  const terms = issues.map((c, i) => ({ t: c.excerpt.replace(/^…|…$/g, '').trim(), i, block: c.result === 'BLOCK' })).filter(x => x.t.length > 2 && x.t !== '—');
  const paras = text.split(/\n+/).filter(Boolean);
  const render = (p: string): ReactNode => {
    if (!terms.length) return p;
    const esc = terms.map(x => x.t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return p.split(new RegExp(`(${esc.join('|')})`, 'gi')).map((s, k) => { const hit = terms.find(x => x.t.toLowerCase() === s.toLowerCase()); return hit ? <span key={k} className={hit.block ? 'flag-block' : 'flag-warn'} onClick={() => onPick(hit.i)} title="Xem vấn đề">{s}{hit.block && <Icon name="alertCircle" size={17} />}</span> : <Fragment key={k}>{s}</Fragment>; });
  };
  return <div className="draft-text">{paras.map((p, i) => { const flagged = terms.some(x => x.block && p.toLowerCase().includes(x.t.toLowerCase())); return <p key={i} className={flagged ? 'flag-para' : ''}>{render(p)}</p>; })}</div>;
}

/* ============================ M06-03 Lịch nội dung ============================ */
const STATE: Record<CalendarItem['state'], [string, Tone, string]> = { PRODUCTION: ['Sản xuất', 'mint', 'playCircle'], REVIEW: ['Chờ duyệt', 'peach', 'clock'], APPROVED: ['Đã duyệt', 'lav', 'checkCircle'] };
const DOW = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const mondayOf = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const dm = (d: Date) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
export function CalendarPage() {
  const db = useDB(); const act = useAction(); const nav = useNavigate();
  const [view, setView] = useState<'MONTH' | 'WEEK' | 'LIST'>('WEEK');
  const [anchor, setAnchor] = useState(() => mondayOf(new Date()));
  const [fCh, setFCh] = useState('ALL'); const [fSt, setFSt] = useState('ALL');
  const [sel, setSel] = useState<string | null>(null); const [drag, setDrag] = useState<string | null>(null);
  const [add, setAdd] = useState(false);
  const items = db.calendar.filter(c => (fCh === 'ALL' || c.channel === fCh) && (fSt === 'ALL' || c.state === fSt));
  const channels = [...new Set(db.calendar.map(c => c.channel))];
  const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(anchor); d.setDate(anchor.getDate() + i); return d; });
  const monthStart = new Date(anchor.getFullYear(), anchor.getMonth() + (view === 'MONTH' && anchor.getDate() > 7 ? 1 : 0), 1);
  const monthDays = Array.from({ length: 42 }, (_, i) => { const s = mondayOf(monthStart); s.setDate(s.getDate() + i); return s; });
  const unscheduled = items.filter(c => !c.date);
  const cur = db.calendar.find(c => c.id === sel) ?? items.filter(c => c.date && week.some(d => vnDateKey(d) === c.date!.slice(0, 10)))[0];
  const move = (id: string, day: string | null) => act(() => { if (!can('edit')) throw new DomainError('FORBIDDEN', 'Không có quyền chỉnh lịch', 403); mutate(d => { const x = d.calendar.find(c => c.id === id)!; if (x.locked) throw new DomainError('LOCKED', 'Mục đã khóa (đã duyệt/lên lịch đăng) – không kéo', 409); x.date = day ? day + (x.date && x.date.length > 10 ? x.date.slice(10) : '') : null; audit('MOVE_CALENDAR', 'calendar_item', x.title, 'OK', undefined, day ?? 'unscheduled'); }); });
  const shift = (n: number) => { const d = new Date(anchor); if (view === 'MONTH') { d.setMonth(d.getMonth() + n, 1); setAnchor(d); } else { d.setDate(d.getDate() + 7 * n); setAnchor(d); } };
  const rangeTxt = view === 'MONTH' ? `Tháng ${monthStart.getMonth() + 1}/${monthStart.getFullYear()}` : `${String(week[0].getDate()).padStart(2, '0')} – ${dm(week[6])}/${week[6].getFullYear()}`;
  const brief = (c: CalendarItem) => db.briefs.find(b => b.id === c.briefId);
  const pillarOf = (c: CalendarItem) => { const b = brief(c); const p = b && db.pillars.find(x => x.id === b.pillarId); return p ? `${c.f} – ${p.title}` : F_LABEL[c.f].replace(' · ', ' – '); };
  const typeOf = (c: CalendarItem) => { const b = brief(c); return b ? FORMAT_LABEL[b.format] : c.channel === 'TikTok' ? 'Kịch bản video' : c.channel === 'Website' ? 'Bài SEO' : 'Bài viết'; };
  const timeOf = (c: CalendarItem) => c.date && c.date.length > 10 ? c.date.slice(11, 16) : '';
  const Ev = ({ c }: { c: CalendarItem }) => <div className={`ev ${STATE[c.state][1]} ${cur?.id === c.id ? 'sel' : ''}`} draggable={!c.locked} onDragStart={() => setDrag(c.id)} onClick={() => setSel(c.id)} title={`${c.title} · ${c.channel} · ${STATE[c.state][0]}${c.locked ? ' · đã khóa' : ''}`}>
    {timeOf(c) && <div className="ev-time">{timeOf(c)}</div>}<div className="ev-title">{c.locked && <Icon name="lock" size={13} />} {c.title}</div>
    <div className="ev-ch"><ChannelIcon ch={c.channel} size={16} /><span className="ev-cn">{c.channel}</span><span className="ev-f">{c.f}</span></div>
  </div>;
  return <Page id="M06-03" title="Lịch nội dung" desc="Lập kế hoạch, phân bổ và theo dõi nội dung đa kênh theo lịch." actions={<Btn kind="primary" perm="edit" onClick={() => setAdd(true)}><Icon name="plus" size={20} />Thêm lịch</Btn>}>
    <div className="cal-toolbar mb">
      <div className="card cal-tools">
        <div className="seg">{([['MONTH', 'Tháng', 'calendar'], ['WEEK', 'Tuần', 'calendar'], ['LIST', 'Danh sách', 'list']] as const).map(([k, l, ic]) => <button key={k} className={view === k ? 'on' : ''} onClick={() => setView(k)}><Icon name={ic} size={20} />{l}</button>)}</div>
        <button className="sq-btn" aria-label="Kỳ trước" onClick={() => shift(-1)}><Icon name="chevLeft" size={20} /></button>
        <span className="range-pill"><Icon name="calendar" size={20} />{rangeTxt}</span>
        <button className="sq-btn" aria-label="Kỳ sau" onClick={() => shift(1)}><Icon name="chevRight" size={20} /></button>
        <button className="today-btn" onClick={() => setAnchor(mondayOf(new Date()))}>Hôm nay</button>
      </div>
      <div className="card cal-filters">
        <ISelect value={fCh} onChange={setFCh} label="Lọc kênh" options={[{ value: 'ALL', label: 'Kênh' }, ...channels.map(c => ({ value: c, label: c }))]} />
        <ISelect value={fSt} onChange={setFSt} label="Lọc trạng thái" options={[{ value: 'ALL', label: 'Trạng thái' }, ...(Object.keys(STATE) as CalendarItem['state'][]).map(s => ({ value: s, label: STATE[s][0] }))]} />
      </div>
    </div>
    <div className="cal-grid">
      <Panel title={view === 'MONTH' ? `Lịch ${rangeTxt.toLowerCase()}` : view === 'WEEK' ? `Lịch tuần ${rangeTxt}` : 'Danh sách lịch'} actions={<div className="legend2">{(Object.keys(STATE) as CalendarItem['state'][]).map(s => <span key={s}><i className={`sw ${STATE[s][1]}`} />{STATE[s][0]}</span>)}</div>}>
        {view === 'WEEK' && <div className="week">{week.map((d, i) => { const k = vnDateKey(d); const evs = items.filter(c => c.date?.slice(0, 10) === k).sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '')); return <div key={k} className={`wcol ${k === vnDateKey() ? 'today' : ''}`} onDragOver={e => e.preventDefault()} onDrop={() => { if (drag) move(drag, k); setDrag(null); }}>
          <div className="wday"><b>{DOW[i]}</b><span>{dm(d)}</span></div>
          <div className="wbody" style={{ paddingTop: evs.length ? 0 : 0 }}>{evs.map((c, j) => <div key={c.id} style={{ marginTop: j === 0 ? (timeOf(c) ? Math.max(0, (Number(timeOf(c).slice(0, 2)) - 9) * 22) : 0) : 10 }}><Ev c={c} /></div>)}</div>
        </div>; })}</div>}
        {view === 'MONTH' && <div className="mgrid">{DOW.map(d => <div key={d} className="mh">{d}</div>)}{monthDays.map(d => { const k = vnDateKey(d); const evs = items.filter(c => c.date?.slice(0, 10) === k); return <div key={k} className={`mcell ${d.getMonth() !== monthStart.getMonth() ? 'other' : ''} ${k === vnDateKey() ? 'today' : ''}`} onDragOver={e => e.preventDefault()} onDrop={() => { if (drag) move(drag, k); setDrag(null); }}><div className="mnum">{d.getDate()}</div>{evs.map(c => <div key={c.id} className={`mev ${STATE[c.state][1]}`} draggable={!c.locked} onDragStart={() => setDrag(c.id)} onClick={() => setSel(c.id)}>{c.title}</div>)}</div>; })}</div>}
        {view === 'LIST' && <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Ngày</th><th>Tên nội dung</th><th>Kênh</th><th>Pillar</th><th>Trạng thái</th></tr></thead><tbody>{items.filter(c => c.date).sort((a, b) => a.date!.localeCompare(b.date!)).map(c => <tr key={c.id} className="clickable" onClick={() => setSel(c.id)}><td className="num">{fmtDate(c.date!)} {timeOf(c)}</td><td><b>{c.title}</b></td><td><span className="cell-ch"><ChannelIcon ch={c.channel} size={20} />{c.channel}</span></td><td><Pill tone={c.f === 'F1' ? 'pink' : c.f === 'F2' ? 'lav' : 'mint'}>{pillarOf(c)}</Pill></td><td><Pill tone={STATE[c.state][1]} icon={STATE[c.state][2]}>{STATE[c.state][0]}</Pill></td></tr>)}</tbody></table></div>}
        <div className="small muted mt-s">Kéo thả để đổi ngày; mục đã duyệt bị khóa. Giờ Việt Nam.</div>
      </Panel>
      <Panel className="detail-panel" title={<span className="fs22">Chi tiết nội dung</span>} actions={cur ? <button className="x-btn" aria-label="Đóng chi tiết" onClick={() => setSel('__none')}><Icon name="x" size={22} /></button> : undefined}>
        {!cur ? <Empty title="Chọn một mục trên lịch" /> : <>
          <div className="det-head"><Tile icon="file" tone="pink" size={70} iconSize={34} /><div><div className="det-t">{cur.title}</div><Pill tone={cur.state === 'REVIEW' ? 'amber' : STATE[cur.state][1]} icon={STATE[cur.state][2]}>{STATE[cur.state][0]}</Pill></div></div>
          <div className="info-rows compact">
            <div className="info-row"><Icon name="calendar" size={20} /><span className="ir-l">Thời gian</span><span className="ir-v strong">{cur.date ? `${timeOf(cur) ? timeOf(cur) + ', ' : ''}${fmtDate(cur.date)}` : 'Chưa lên lịch'}</span></div>
            <div className="info-row"><Icon name="layers" size={20} /><span className="ir-l">Pillar</span><span className="ir-v">{pillarOf(cur)}</span></div>
            <div className="info-row"><Icon name="share" size={20} /><span className="ir-l">Kênh</span><span className="ir-v cell-ch"><ChannelIcon ch={cur.channel} size={20} />{cur.channel}</span></div>
            <div className="info-row"><Icon name="file" size={20} /><span className="ir-l">Loại nội dung</span><span className="ir-v">{typeOf(cur)}</span></div>
            <div className="info-row top"><Icon name="list" size={20} /><span className="ir-l">Mô tả</span><span className="ir-v">{brief(cur)?.keyMessage ?? `${PERSONA_LABEL[cur.persona]} · ${F_LABEL[cur.f]}`}</span></div>
          </div>
          <Btn className="w100 mt outline-green" onClick={() => cur.briefId ? nav(`/briefs/${cur.briefId}`) : nav(`/briefs/new`)}><Icon name="external" size={20} />{cur.briefId ? 'Xem chi tiết' : 'Tạo brief cho mục này'}</Btn>
        </>}
      </Panel>
    </div>
    <Panel title={`Chưa lên lịch (${unscheduled.length})`} className="mt" style={{ marginTop: 18 }}>
      {!unscheduled.length ? <Empty title="Mọi nội dung đã có lịch" /> : <div className="tbl-wrap" onDragOver={e => e.preventDefault()} onDrop={() => { if (drag) move(drag, null); setDrag(null); }}><table className="tbl"><thead><tr><th>Tên nội dung</th><th>Kênh</th><th>Pillar</th><th>Trạng thái</th><th aria-label="Thao tác" /></tr></thead><tbody>
        {unscheduled.map(c => <tr key={c.id} draggable={!c.locked} onDragStart={() => setDrag(c.id)} className="clickable" onClick={() => setSel(c.id)}>
          <td><span className="cell-title"><TypeIcon kind={c.channel === 'TikTok' ? 'video' : 'image'} />{c.title}</span></td>
          <td><span className="cell-ch"><ChannelIcon ch={c.channel} size={21} />{c.channel}</span></td>
          <td><Pill tone={c.f === 'F1' ? 'pink' : c.f === 'F2' ? 'lav' : 'mint'}>{pillarOf(c)}</Pill></td>
          <td><Pill tone="green" icon="playCircle">{STATE[c.state][0]}</Pill></td>
          <td onClick={e => e.stopPropagation()}><Kebab items={week.map((d, i) => ({ label: `Xếp vào ${DOW[i]} ${dm(d)}`, onClick: () => move(c.id, vnDateKey(d)) }))} /></td>
        </tr>)}
      </tbody></table></div>}
    </Panel>
    {add && <AddCal onClose={() => setAdd(false)} />}
  </Page>;
}
function AddCal({ onClose }: { onClose: () => void }) {
  const act = useAction(); const db = useDB();
  const [f, setF] = useState({ title: '', date: vnDateKey(), time: '09:00', channel: 'Facebook', f: 'F1' as FLine, persona: 'A' as PersonaCode, briefId: '' });
  return <Modal title="Thêm lịch nội dung" onClose={onClose} footer={<><Btn onClick={onClose}>Hủy</Btn><Btn kind="primary" disabledReason={f.title.trim().length < 3 ? 'Nhập tên nội dung' : null} onClick={() => { const ok = act(() => { if (!can('edit')) throw new DomainError('FORBIDDEN', 'Không có quyền chỉnh lịch', 403); mutate(d => { d.calendar.push({ id: uid('cl'), briefId: f.briefId || null, title: f.title.trim(), date: f.date ? `${f.date}T${f.time || '09:00'}` : null, channel: f.channel, state: 'PRODUCTION', f: f.f, persona: f.persona, locked: false }); audit('ADD_CALENDAR', 'calendar_item', f.title); }); return true; }, 'Đã thêm vào lịch'); if (ok) onClose(); }}>Thêm</Btn></>}>
    <div className="stack">
      <Field label="Tên nội dung" required><input value={f.title} onChange={e => setF({ ...f, title: e.target.value })} placeholder="VD: Mẹo chuẩn bị túi dự phòng" /></Field>
      <div className="grid g3"><Field label="Ngày (trống = chưa lên lịch)"><input type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></Field><Field label="Giờ"><input type="time" value={f.time} onChange={e => setF({ ...f, time: e.target.value })} /></Field><Field label="Kênh"><Select value={f.channel} onChange={v => setF({ ...f, channel: v })} options={['Facebook', 'TikTok', 'Instagram', 'YouTube', 'Website', 'Email'].map(x => ({ value: x, label: x }))} /></Field></div>
      <div className="grid g3"><Field label="Tuyến F"><Select value={f.f} onChange={v => setF({ ...f, f: v })} options={(['F1', 'F2', 'F3'] as FLine[]).map(x => ({ value: x, label: F_LABEL[x] }))} /></Field><Field label="Persona"><Select value={f.persona} onChange={v => setF({ ...f, persona: v })} options={(['A', 'B', 'C'] as PersonaCode[]).map(x => ({ value: x, label: PERSONA_LABEL[x] }))} /></Field><Field label="Brief"><Select value={f.briefId} onChange={v => setF({ ...f, briefId: v })} options={[{ value: '', label: '— Không —' }, ...db.briefs.map(b => ({ value: b.id, label: b.code }))]} /></Field></div>
    </div>
  </Modal>;
}
