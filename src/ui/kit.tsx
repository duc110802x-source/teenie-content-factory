import React, { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { DomainError, can, permReason, type Perm } from '../domain/store';
import type { ContentStatus, PublishStatus, RunStatus, ItemStatus, LifecycleStatus, CheckResult } from '../domain/types';
import { CONTENT_STATUS_LABEL, PUBLISH_STATUS_LABEL, RUN_STATUS_LABEL, ITEM_STATUS_LABEL } from '../domain/util';

// ---------- Toast ----------
type Toast = { id: number; kind: 'ok' | 'err' | 'info'; text: string };
const ToastCtx = createContext<(kind: Toast['kind'], text: string) => void>(() => {});
export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([]);
  const push = (kind: Toast['kind'], text: string) => {
    const id = Date.now() + Math.random();
    setList(l => [...l, { id, kind, text }]);
    setTimeout(() => setList(l => l.filter(t => t.id !== id)), kind === 'err' ? 7000 : 3500);
  };
  return <ToastCtx.Provider value={push}>{children}<div className="toasts" role="status" aria-live="polite">{list.map(t => <div key={t.id} className={`toast ${t.kind}`}>{t.text}</div>)}</div></ToastCtx.Provider>;
}
export const useToast = () => useContext(ToastCtx);
// Chạy action domain: toast thành công chỉ khi server-side (domain) xác nhận; lỗi hiển thị code + request id
export function useAction() {
  const toast = useToast();
  return function run<T>(fn: () => T, okText?: string): T | undefined {
    try { const r = fn(); if (okText) toast('ok', okText); return r; }
    catch (e) {
      const msg = e instanceof DomainError ? `${e.message} [${e.code}·${e.httpStatus}]` : (e as Error).message;
      toast('err', msg); return undefined;
    }
  };
}

// ---------- Basic components ----------
export function Page({ title, id, desc, actions, children }: { title: string; id: string; desc?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  useEffect(() => { document.title = `${title} · Teenie Content Factory`; }, [title]);
  return <div className="page">
    <div className="page-header"><div><h1>{title}<span className="screen-id">{id}</span></h1>{desc && <div className="desc">{desc}</div>}</div>{actions && <div className="actions">{actions}</div>}</div>
    {children}
  </div>;
}
export function Card({ title, actions, children, className = '', style }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; style?: React.CSSProperties }) {
  return <section className={`card ${className}`} style={style}>{(title || actions) && <div className="card-title">{typeof title === 'string' ? <h3>{title}</h3> : title}{actions && <div className="row">{actions}</div>}</div>}{children}</section>;
}
type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'primary' | 'ghost' | 'danger' | 'default'; sm?: boolean; perm?: Perm; disabledReason?: string | null };
export function Btn({ kind = 'default', sm, perm, disabledReason, className = '', children, disabled, ...rest }: BtnProps) {
  const permDenied = perm && !can(perm);
  const reason = permDenied ? permReason(perm!) : disabledReason || null;
  const isDisabled = disabled || !!permDenied || !!disabledReason;
  const btn = <button type="button" className={`btn ${kind !== 'default' ? kind : ''} ${sm ? 'sm' : ''} ${className}`} disabled={isDisabled} title={reason ?? rest.title} aria-describedby={undefined} {...rest}>{children}</button>;
  return btn;
}
export function Reason({ text }: { text: string | null | undefined }) { return text ? <span className="disabled-reason">🔒 {text}</span> : null; }
export function Field({ label, help, error, required, children }: { label: string; help?: string; error?: string | null; required?: boolean; children: ReactNode }) {
  return <label className="field"><span>{label}{required && <span className="req"> *</span>}</span>{children}{error ? <span className="err">{error}</span> : help ? <span className="help">{help}</span> : null}</label>;
}
export function Chip({ color = 'gray', children, title }: { color?: string; children: ReactNode; title?: string }) { return <span className={`chip ${color}`} title={title}>{children}</span>; }
export function Alert({ kind = 'info', children }: { kind?: 'info' | 'warn' | 'err' | 'ok'; children: ReactNode }) {
  const icon = { info: 'ⓘ', warn: '⚠', err: '⛔', ok: '✓' }[kind];
  return <div className={`alert ${kind}`} role={kind === 'err' ? 'alert' : undefined}><span className="a-icon" aria-hidden>{icon}</span><div>{children}</div></div>;
}
export function Empty({ icon = '∅', title, children }: { icon?: string; title: string; children?: ReactNode }) {
  return <div className="empty"><div className="e-icon" aria-hidden>{icon}</div><div style={{ fontWeight: 600, color: 'var(--text)' }}>{title}</div>{children && <div className="mt-s">{children}</div>}</div>;
}
export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: ReactNode }[]; value: T; onChange: (t: T) => void }) {
  return <div className="tabs" role="tablist">{tabs.map(t => <button key={t.id} role="tab" aria-selected={value === t.id} className={`tab ${value === t.id ? 'on' : ''}`} onClick={() => onChange(t.id)}>{t.label}</button>)}</div>;
}
export function Modal({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  return <div className="overlay" onMouseDown={e => e.target === e.currentTarget && onClose()}><div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
    <div className="modal-head"><h2 style={{ margin: 0 }}>{title}</h2><button className="btn ghost sm" onClick={onClose} aria-label="Đóng">✕</button></div>
    {children}{footer && <div className="modal-foot">{footer}</div>}
  </div></div>;
}
export function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  return <><div className="drawer-overlay" onClick={onClose} /><aside className="drawer" role="dialog" aria-label={title}><div className="modal-head"><h2 style={{ margin: 0, fontSize: 18 }}>{title}</h2><button className="btn ghost sm" onClick={onClose} aria-label="Đóng">✕</button></div>{children}</aside></>;
}
export function Kpi({ label, value, delta, onClick, note }: { label: string; value: ReactNode; delta?: ReactNode; onClick?: () => void; note?: string }) {
  return <div className={`card kpi ${onClick ? 'clickable' : ''}`} onClick={onClick} role={onClick ? 'button' : undefined} tabIndex={onClick ? 0 : undefined} onKeyDown={e => onClick && e.key === 'Enter' && onClick()}>
    <div className="label">{label}</div><div className="value">{value}</div>{delta && <div className="delta">{delta}</div>}{note && <div className="small muted">{note}</div>}
  </div>;
}
export function Bar({ value, max = 100, color }: { value: number; max?: number; color?: '' | 'amber' | 'red' }) {
  return <div className={`bar ${color ?? ''}`} role="progressbar" aria-valuenow={value} aria-valuemax={max}><span style={{ width: `${Math.max(0, Math.min(100, (value / max) * 100))}%` }} /></div>;
}
export function Confirm({ title, body, confirmText, danger, requireReason, onConfirm, onClose }: { title: string; body: ReactNode; confirmText: string; danger?: boolean; requireReason?: boolean; onConfirm: (reason: string) => void; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const invalid = requireReason && reason.trim().length < 5;
  return <Modal title={title} onClose={onClose} footer={<><Btn onClick={onClose}>Quay lại</Btn><Btn kind={danger ? 'danger' : 'primary'} className={danger ? 'solid' : ''} disabled={invalid} onClick={() => { onConfirm(reason); onClose(); }}>{confirmText}</Btn></>}>
    <div className="stack">{body}{requireReason && <Field label="Lý do" required help="Bắt buộc, tối thiểu 5 ký tự – ghi vào audit"><textarea value={reason} onChange={e => setReason(e.target.value)} /></Field>}</div>
  </Modal>;
}

// ---------- Status chips ----------
const CS_COLOR: Record<ContentStatus, string> = { DRAFT: 'gray', GENERATING: 'blue', QA_PENDING: 'amber', QA_FAILED: 'red', QA_PASSED: 'blue', REVIEW_PENDING: 'amber', APPROVED: 'green', REJECTED: 'red', ARCHIVED: 'gray' };
export function ContentChip({ s }: { s: ContentStatus }) { return <Chip color={CS_COLOR[s]}>{s === 'APPROVED' ? '✓ ' : s === 'QA_FAILED' || s === 'REJECTED' ? '⛔ ' : ''}{CONTENT_STATUS_LABEL[s]}</Chip>; }
const PS_COLOR: Record<PublishStatus, string> = { DRAFT_SCHEDULE: 'gray', SCHEDULED: 'blue', PREFLIGHT: 'blue', MANUAL_PENDING: 'amber', SENDING: 'blue', PUBLISHED_CONFIRMED: 'green', MANUAL_CONFIRMED: 'green', FAILED: 'red', UNKNOWN: 'amber', CANCELLED: 'gray' };
export function PublishChip({ s }: { s: PublishStatus }) { return <Chip color={PS_COLOR[s]}>{s === 'UNKNOWN' ? '? ' : s.includes('CONFIRMED') ? '✓ ' : ''}{PUBLISH_STATUS_LABEL[s]}</Chip>; }
const RS_COLOR: Record<RunStatus, string> = { PLANNED: 'gray', QUEUED: 'blue', RUNNING: 'blue', SUCCEEDED: 'green', PARTIAL: 'amber', FAILED: 'red', CANCELLED: 'gray', PAUSED: 'amber' };
export function RunChip({ s }: { s: RunStatus }) { return <Chip color={RS_COLOR[s]}>{RUN_STATUS_LABEL[s]}</Chip>; }
const IS_COLOR: Record<ItemStatus, string> = { QUEUED: 'blue', RUNNING: 'blue', QA: 'amber', SUCCEEDED: 'green', FAILED: 'red', PAUSED: 'amber', CANCELLED: 'gray' };
export function ItemChip({ s }: { s: ItemStatus }) { return <Chip color={IS_COLOR[s]}>{ITEM_STATUS_LABEL[s]}</Chip>; }
const LS_LABEL: Record<LifecycleStatus, [string, string]> = { DRAFT: ['Nháp', 'gray'], REVIEW_PENDING: ['Chờ duyệt', 'amber'], APPROVED_ACTIVE: ['Đang dùng', 'green'], RETIRED: ['Đã thay thế', 'gray'], REVOKED: ['Thu hồi', 'red'], NEEDS_REVIEW: ['Cần review', 'amber'] };
export function LifeChip({ s }: { s: LifecycleStatus }) { const [l, c] = LS_LABEL[s]; return <Chip color={c}>{l}</Chip>; }
export function CheckChip({ r }: { r: CheckResult }) { return <Chip color={r === 'PASS' ? 'green' : r === 'WARN' ? 'amber' : 'red'}>{r === 'PASS' ? '✓ PASS' : r === 'WARN' ? '⚠ WARN' : '⛔ BLOCK'}</Chip>; }
export function DemoNote({ children = 'DEMO – Dữ liệu minh họa' }: { children?: ReactNode }) { return <span className="watermark">{children}</span>; }

export function Select<T extends string>({ value, onChange, options, ...rest }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] } & Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'onChange' | 'value'>) {
  return <select value={value} onChange={e => onChange(e.target.value as T)} {...rest}>{options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>;
}
export function highlight(text: string, terms: string[], cls = ''): ReactNode {
  const ts = terms.map(t => t.replace(/^…|…$/g, '').trim()).filter(t => t.length > 2);
  if (!ts.length) return text;
  const esc = ts.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const parts = text.split(new RegExp(`(${esc.join('|')})`, 'gi'));
  return parts.map((p, i) => ts.some(t => t.toLowerCase() === p.toLowerCase()) ? <mark key={i} className={cls}>{p}</mark> : <React.Fragment key={i}>{p}</React.Fragment>);
}
