import { useEffect, useRef, useState, type ReactNode, type CSSProperties } from 'react';
import { Icon } from './icons';
import type { ContentStatus } from '../domain/types';

export type Tone = 'mint' | 'pink' | 'lav' | 'peach' | 'green' | 'red' | 'amber' | 'gray';

// Ô icon pastel (KPI, danh sách, tiêu đề)
export function Tile({ icon, tone = 'mint', size = 64, iconSize, solid, style }: { icon: string; tone?: Tone; size?: number; iconSize?: number; solid?: boolean; style?: CSSProperties }) {
  return <span className={`tile ${tone} ${solid ? 'solid' : ''}`} style={{ width: size, height: size, borderRadius: size > 44 ? 14 : 10, ...style }}><Icon name={icon} size={iconSize ?? Math.round(size * 0.48)} /></span>;
}

export function StatCard({ icon, tone, label, value, note, onClick }: { icon: string; tone: Tone; label: string; value: ReactNode; note?: ReactNode; onClick?: () => void }) {
  return <div className={`card stat ${onClick ? 'clickable' : ''}`} onClick={onClick} role={onClick ? 'button' : undefined} tabIndex={onClick ? 0 : undefined} onKeyDown={e => onClick && e.key === 'Enter' && onClick()}>
    <Tile icon={icon} tone={tone} size={66} />
    <div className="stat-body"><div className="stat-label">{label}</div><div className="stat-value">{value}</div>{note && <div className="stat-note">{note}</div>}</div>
  </div>;
}

// Chip trạng thái có icon như bản mẫu
export function Pill({ tone = 'gray', icon, children, title }: { tone?: Tone; icon?: string; children: ReactNode; title?: string }) {
  return <span className={`pill ${tone}`} title={title}>{icon && <Icon name={icon} size={16} />}{children}</span>;
}
const CS: Record<ContentStatus, [Tone, string, string]> = {
  DRAFT: ['lav', 'pen', 'Nháp'], GENERATING: ['mint', 'clock', 'Đang sinh'], QA_PENDING: ['amber', 'clock', 'Chờ QA'], QA_FAILED: ['red', 'xCircle', 'Bị chặn'],
  QA_PASSED: ['mint', 'calendar', 'Đang sản xuất'], REVIEW_PENDING: ['amber', 'clock', 'Chờ duyệt'], APPROVED: ['green', 'checkCircle', 'Đã duyệt'], REJECTED: ['red', 'xCircle', 'Từ chối'], ARCHIVED: ['gray', 'box', 'Lưu trữ'],
};
export function StatusPill({ s, published }: { s: ContentStatus; published?: boolean }) {
  if (published) return <Pill tone="green" icon="checkCircle">Đã đăng</Pill>;
  const [t, i, l] = CS[s]; return <Pill tone={t} icon={i}>{l}</Pill>;
}

// Select có icon đầu dòng + mũi tên, giữ <select> gốc để truy cập bàn phím
export function ISelect<T extends string>({ icon, iconNode, value, onChange, options, label, className = '', style, prefix }: { icon?: string; iconNode?: ReactNode; value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label?: string; className?: string; style?: CSSProperties; prefix?: string }) {
  const cur = options.find(o => o.value === value);
  return <label className={`isel ${className}`} style={style}>
    {iconNode ?? (icon && <Icon name={icon} size={20} />)}
    <span className="isel-text">{prefix}{cur?.label ?? '—'}</span>
    <Icon name="chevDown" size={18} className="isel-chev" />
    <select aria-label={label} value={value} onChange={e => onChange(e.target.value as T)}>{options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
  </label>;
}

// Menu "⋯"
export function Kebab({ items, label = 'Thêm thao tác', icon = 'more', align = 'right', children }: { items: { label: string; onClick: () => void; disabled?: string | null; danger?: boolean }[]; label?: string; icon?: string; align?: 'left' | 'right'; children?: ReactNode }) {
  const [open, setOpen] = useState(false); const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!open) return; const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); }; document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, [open]);
  return <div className="kebab" ref={ref} onClick={e => e.stopPropagation()}>
    {children ? <span onClick={() => setOpen(o => !o)}>{children}</span> : <button type="button" className="kebab-btn" aria-label={label} aria-expanded={open} onClick={() => setOpen(o => !o)}><Icon name={icon} size={22} stroke={2.6} /></button>}
    {open && <div className={`pop-menu kebab-menu ${align}`} role="menu">{items.map((it, i) => <button key={i} type="button" role="menuitem" className={`pop-item ${it.danger ? 'danger' : ''}`} disabled={!!it.disabled} title={it.disabled ?? undefined} onClick={() => { setOpen(false); it.onClick(); }}>{it.label}{it.disabled && <span className="small muted"> · {it.disabled}</span>}</button>)}</div>}
  </div>;
}

export function Panel({ title, sub, actions, children, className = '', style, icon }: { title?: ReactNode; sub?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; style?: CSSProperties; icon?: string }) {
  return <section className={`card panel ${className}`} style={style}>
    {(title || actions) && <div className="panel-head"><div>{title && <h2 className="panel-title">{icon && <Icon name={icon} size={24} />}{title}</h2>}{sub && <div className="panel-sub">{sub}</div>}</div>{actions && <div className="row">{actions}</div>}</div>}
    {children}
  </section>;
}

// Biểu đồ đường SVG (nhiều series, nhãn điểm tùy chọn)
export function LineChart({ labels, series, height = 230, yLabel, showValues, legend = true }: { labels: string[]; series: { name: string; color: string; values: (number | null)[]; area?: boolean }[]; height?: number; yLabel?: string; showValues?: boolean; legend?: boolean }) {
  const W = 640, H = height, padL = yLabel ? 62 : 44, padR = 18, padT = yLabel ? 30 : showValues ? 34 : 14, padB = 34;
  const all = series.flatMap(s => s.values.filter((v): v is number => v !== null));
  const rawMax = Math.max(1, ...all);
  const step = niceStep(rawMax / 5); const max = Math.ceil(rawMax / step) * step || step;
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  const x = (i: number) => padL + 16 + (labels.length <= 1 ? 0 : (i * (W - padL - padR - 32)) / (labels.length - 1));
  const y = (v: number) => padT + (H - padT - padB) * (1 - v / max);
  const fmt = (n: number) => new Intl.NumberFormat('vi-VN').format(n);
  return <div className="linechart">
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Biểu đồ ${series.map(s => s.name).join(', ')}`}>
      <defs>{series.map((s, si) => <linearGradient key={si} id={`lg${si}${s.color.slice(1)}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={s.color} stopOpacity=".22" /><stop offset="1" stopColor={s.color} stopOpacity=".02" /></linearGradient>)}</defs>
      {yLabel && <text x={padL - 50} y={14} fontSize="14" fill="#33433F">{yLabel}</text>}
      {ticks.map(t => <g key={t}><line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke="#E6ECE9" strokeWidth="1" /><text x={padL - 10} y={y(t) + 5} fontSize="14" textAnchor="end" fill="#33433F">{fmt(t)}</text></g>)}
      <line x1={padL} x2={padL} y1={padT} y2={H - padB} stroke="#C9D3CF" /><line x1={padL} x2={W - padR} y1={H - padB} y2={H - padB} stroke="#C9D3CF" />
      {labels.map((l, i) => <text key={l + i} x={x(i)} y={H - 10} fontSize="14" textAnchor="middle" fill="#33433F">{l}</text>)}
      {series.map((s, si) => {
        const pts = s.values.map((v, i) => v === null ? null : [x(i), y(v)] as const).filter(Boolean) as (readonly [number, number])[];
        if (!pts.length) return null;
        const path = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]},${p[1]}`).join(' ');
        const area = `${path} L${pts[pts.length - 1][0]},${y(0)} L${pts[0][0]},${y(0)} Z`;
        return <g key={si}>
          {s.area !== false && <path d={area} fill={`url(#lg${si}${s.color.slice(1)})`} />}
          <path d={path} fill="none" stroke={s.color} strokeWidth="2.6" strokeLinejoin="round" />
          {s.values.map((v, i) => v === null ? null : <g key={i}><circle cx={x(i)} cy={y(v)} r="5.5" fill="#fff" stroke={s.color} strokeWidth="2.4"><title>{`${labels[i]} · ${s.name}: ${fmt(v)}`}</title></circle>
            {showValues && <g><rect x={x(i) - 13} y={y(v) - 30} width="26" height="20" rx="5" fill={si === 0 ? '#E3F4EC' : '#FCE3EA'} /><text x={x(i)} y={y(v) - 15} fontSize="13" fontWeight="600" textAnchor="middle" fill={si === 0 ? '#15332A' : '#C2185B'}>{fmt(v)}</text></g>}</g>)}
        </g>;
      })}
    </svg>
    {legend && <div className="lc-legend">{series.map(s => <span key={s.name}><svg width="34" height="12" aria-hidden><line x1="1" x2="33" y1="6" y2="6" stroke={s.color} strokeWidth="2.6" /><circle cx="17" cy="6" r="4.5" fill="#fff" stroke={s.color} strokeWidth="2.2" /></svg>{s.name}</span>)}</div>}
  </div>;
}
function niceStep(raw: number) { const p = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1e-9)))); const n = raw / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; }

// Khoảng ngày "13–19/12/2026"
export function rangeLabel(days: number) {
  const end = new Date(); const start = new Date(Date.now() - (days - 1) * 864e5);
  const p = (d: Date) => new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' }).formatToParts(d).reduce((o, x) => ({ ...o, [x.type]: x.value }), {} as Record<string, string>);
  const a = p(start), b = p(end);
  if (a.month === b.month && a.year === b.year) return `${a.day}–${b.day}/${b.month}/${b.year}`;
  return `${a.day}/${a.month}–${b.day}/${b.month}/${b.year}`;
}
export const ddmm = (iso: string) => { const d = new Date(iso); return new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit' }).format(d); };

// Kiểu nội dung → icon nhỏ (play hồng / ảnh mint / tài liệu lavender)
export function TypeIcon({ kind }: { kind: 'video' | 'image' | 'doc' }) {
  return kind === 'video' ? <span className="ticon pink"><Icon name="play" size={14} /></span> : kind === 'image' ? <span className="ticon mint"><Icon name="image" size={17} /></span> : <span className="ticon lav"><Icon name="file" size={17} /></span>;
}
