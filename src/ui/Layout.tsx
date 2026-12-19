import { useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate, Link } from 'react-router-dom';
import { useDB, setRole, resetDemo, ROLE_LABEL } from '../domain/store';
import type { Role } from '../domain/types';
import { SCREENS } from '../screens';
import { Confirm } from './kit';

const NAV: { group: string; items: { to: string; label: string; icon: string }[] }[] = [
  { group: 'Điều hành', items: [
    { to: '/dashboard', label: 'Tổng quan', icon: '◎' }, { to: '/runs/new', label: 'Tạo lệnh AI', icon: '✦' }, { to: '/runs', label: 'Tiến độ & job', icon: '▤' }, { to: '/inbox', label: 'Thông báo', icon: '✉' },
  ] },
  { group: 'Nền tảng DNA', items: [
    { to: '/dna', label: 'Bộ não DNA', icon: '❋' }, { to: '/dna/products', label: 'Sản phẩm & fact', icon: '▦' }, { to: '/dna/evidence', label: 'Bằng chứng & claim', icon: '⚖' }, { to: '/dna/versions', label: 'Phiên bản DNA', icon: '⟲' },
  ] },
  { group: 'Nghiên cứu & chiến lược', items: [
    { to: '/research', label: 'Radar thị trường', icon: '◉' }, { to: '/decode', label: 'Decode Studio', icon: '⌬' }, { to: '/insights', label: 'Insight khách hàng', icon: '♡' }, { to: '/strategy', label: 'Chiến lược', icon: '⚑' }, { to: '/calendar', label: 'Lịch nội dung', icon: '▣' },
  ] },
  { group: 'Sản xuất', items: [
    { to: '/ideas', label: 'Idea & Hook', icon: '✎' }, { to: '/write/new', label: 'Writing Studio', icon: '✍' }, { to: '/scripts/new', label: 'Video Script', icon: '🎬' }, { to: '/design/new', label: 'Image & Design', icon: '◪' }, { to: '/video/new', label: 'Video AI', icon: '▶' }, { to: '/repurpose/new', label: 'Repurpose', icon: '⇄' },
  ] },
  { group: 'Kiểm duyệt & kho', items: [
    { to: '/quality', label: 'Kiểm duyệt', icon: '✓' }, { to: '/library', label: 'Kho nội dung', icon: '▥' }, { to: '/library/media', label: 'Kho media', icon: '◫' }, { to: '/library/export', label: 'Xuất hàng loạt', icon: '⇩' },
  ] },
  { group: 'Phân phối & dữ liệu', items: [
    { to: '/publish/calendar', label: 'Lịch xuất bản', icon: '◷' }, { to: '/publish/history', label: 'Trạng thái đăng', icon: '⇪' }, { to: '/analytics', label: 'Analytics', icon: '◔' }, { to: '/analytics/actions', label: 'Đề xuất hành động', icon: '➜' },
  ] },
];

export function Layout({ children }: { children: ReactNode }) {
  const db = useDB();
  const loc = useLocation();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [q, setQ] = useState('');
  const [reset, setReset] = useState(false);
  const unread = db.notifications.filter(n => !n.read && n.roles.includes(db.currentRole)).length;
  const screen = SCREENS.find(s => s.match(loc.pathname));
  const crumbs = screen ? [screen.moduleName, screen.name] : ['Teenie'];
  const isActive = (to: string) => loc.pathname === to || (to !== '/dashboard' && loc.pathname.startsWith(to + '/') && !NAV.some(g => g.items.some(i => i.to !== to && i.to.startsWith(to + '/') && loc.pathname.startsWith(i.to))));
  return <div className="shell">
    <aside className={`sidebar ${open ? 'open' : ''}`} aria-label="Điều hướng chính">
      <Link to="/dashboard" className="brand" style={{ textDecoration: 'none', color: 'inherit' }} onClick={() => setOpen(false)}>
        <div className="brand-mark" aria-hidden>T</div>
        <div className="brand-text"><div className="brand-name">TEENIE</div><div className="brand-sub">Content Factory · {db.workspace.slug}</div></div>
      </Link>
      {NAV.map(g => <div className="nav-group" key={g.group}>
        <button className="nav-group-title" onClick={() => setCollapsed(c => ({ ...c, [g.group]: !c[g.group] }))} aria-expanded={!collapsed[g.group]}><span>{g.group}</span><span aria-hidden>{collapsed[g.group] ? '+' : '–'}</span></button>
        {!collapsed[g.group] && g.items.map(i => <NavLink key={i.to} to={i.to} end className={() => `nav-link ${isActive(i.to) ? 'active' : ''}`} onClick={() => setOpen(false)} title={i.label}>
          <span className="nav-icon" aria-hidden>{i.icon}</span><span className="nav-text">{i.label}</span>
        </NavLink>)}
      </div>)}
      <div className="sidebar-bottom">
        <NavLink to="/settings" className={() => `nav-link ${loc.pathname.startsWith('/settings') ? 'active' : ''}`} title="Thiết lập"><span className="nav-icon">⚙</span><span className="nav-text">Thiết lập</span></NavLink>
        <NavLink to="/help" className={() => `nav-link ${loc.pathname === '/help' ? 'active' : ''}`} title="Trợ giúp & sitemap"><span className="nav-icon">?</span><span className="nav-text">Trợ giúp · 67 màn hình</span></NavLink>
      </div>
    </aside>
    {open && <div className="drawer-overlay" style={{ zIndex: 55 }} onClick={() => setOpen(false)} />}
    <div className="main">
      <header className="topbar">
        <button className="icon-btn mobile-menu-btn" onClick={() => setOpen(true)} aria-label="Mở menu">☰</button>
        <div className="breadcrumb">{crumbs.map((c, i) => <span key={i}>{i > 0 && ' / '}{i === crumbs.length - 1 ? <b>{c}</b> : c}</span>)}</div>
        <form className="topbar-search" onSubmit={e => { e.preventDefault(); nav(`/search?q=${encodeURIComponent(q)}`); }} role="search">
          <input placeholder="Tìm nội dung, DNA, nguồn… (Enter)" value={q} onChange={e => setQ(e.target.value)} aria-label="Tìm kiếm toàn hệ thống" />
        </form>
        {db.workspace.mode === 'DEMO' && <span className="demo-badge" title="Dữ liệu minh họa, provider AI mock, không gọi API trả phí">DEMO</span>}
        <select value={db.currentRole} onChange={e => setRole(e.target.value as Role)} style={{ width: 150 }} aria-label="Chuyển vai trò (demo phân quyền)" title="Chuyển vai trò để thử phân quyền">
          {(Object.keys(ROLE_LABEL) as Role[]).map(r => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
        </select>
        <button className="icon-btn" onClick={() => nav('/inbox')} aria-label={`Thông báo, ${unread} chưa đọc`}>🔔{unread > 0 && <span className="dot">{unread}</span>}</button>
        <button className="icon-btn" onClick={() => setReset(true)} title="Khôi phục dữ liệu DEMO ban đầu" aria-label="Khôi phục dữ liệu demo">⟲</button>
        <div className="avatar" title={db.members[0].name}>CW</div>
      </header>
      <main>{children}</main>
    </div>
    {reset && <Confirm title="Khôi phục dữ liệu DEMO?" body={<p>Toàn bộ thay đổi bạn đã làm trong trình duyệt này sẽ bị xóa và nạp lại bộ dữ liệu minh họa ban đầu.</p>} confirmText="Khôi phục" danger onConfirm={() => { resetDemo(); nav('/dashboard'); }} onClose={() => setReset(false)} />}
  </div>;
}
