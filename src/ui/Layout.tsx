import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useDB, setRole, resetDemo, ROLE_LABEL } from '../domain/store';
import type { Role } from '../domain/types';
import { SCREENS } from '../screens';
import { Confirm } from './kit';
import { Icon } from './icons';

// Điều hướng chính – đúng theo bộ giao diện mẫu. `match` = các tiền tố đường dẫn thuộc mục đó.
const NAV: { group: string; items: { to: string; label: string; icon: string; match: string[] }[] }[] = [
  { group: 'Điều hành', items: [{ to: '/dashboard', label: 'Tổng quan', icon: 'home', match: ['/dashboard', '/runs', '/inbox', '/search', '/onboarding'] }] },
  { group: 'Nền tảng', items: [{ to: '/dna', label: 'Bộ não DNA', icon: 'brain', match: ['/dna'] }] },
  { group: 'Chiến lược', items: [
    { to: '/research', label: 'Radar thị trường', icon: 'radar', match: ['/research', '/insights'] },
    { to: '/decode', label: 'Decode', icon: 'wand', match: ['/decode'] },
    { to: '/calendar', label: 'Lịch nội dung', icon: 'calendar', match: ['/calendar', '/strategy', '/briefs'] },
  ] },
  { group: 'Sản xuất', items: [
    { to: '/ideas', label: 'Idea Factory', icon: 'bulb', match: ['/ideas'] },
    { to: '/write/new', label: 'Writing Studio', icon: 'pen', match: ['/write'] },
    { to: '/scripts/new', label: 'Video Script', icon: 'clapper', match: ['/scripts'] },
    { to: '/design/new', label: 'Image Studio', icon: 'image', match: ['/design'] },
    { to: '/video/new', label: 'Video AI', icon: 'video', match: ['/video'] },
  ] },
  { group: 'Kiểm duyệt & kho', items: [
    { to: '/quality', label: 'Kiểm duyệt', icon: 'shieldPlain', match: ['/quality'] },
    { to: '/library', label: 'Kho nội dung', icon: 'box', match: ['/library', '/repurpose'] },
  ] },
  { group: 'Phân phối & dữ liệu', items: [
    { to: '/publish/calendar', label: 'Xuất bản', icon: 'send', match: ['/publish'] },
    { to: '/analytics', label: 'Analytics', icon: 'chart', match: ['/analytics'] },
  ] },
];

// Toàn bộ chức năng (menu "Teenie Studio") để mọi màn hình đều truy cập được
const ALL: { group: string; items: [string, string][] }[] = [
  { group: 'Điều hành', items: [['/dashboard', 'Tổng quan'], ['/runs/new', 'Tạo lệnh AI'], ['/runs', 'Tiến độ & job'], ['/inbox', 'Thông báo']] },
  { group: 'Bộ não DNA', items: [['/dna', 'Bộ não DNA'], ['/dna/products', 'Sản phẩm & fact'], ['/dna/evidence', 'Bằng chứng & claim'], ['/dna/versions', 'Phiên bản DNA']] },
  { group: 'Nghiên cứu & chiến lược', items: [['/research', 'Radar thị trường'], ['/decode', 'Decode Studio'], ['/insights', 'Insight khách hàng'], ['/insights/personas', 'Persona'], ['/strategy', 'Chiến lược & campaign'], ['/calendar', 'Lịch nội dung']] },
  { group: 'Sản xuất', items: [['/ideas', 'Idea Factory'], ['/ideas/hooks', 'Hook & headline'], ['/write/new', 'Writing Studio'], ['/write/batch', 'Viết hàng loạt'], ['/scripts/new', 'Video Script'], ['/design/new', 'Image Studio'], ['/design/carousel', 'Carousel'], ['/video/new', 'Video AI'], ['/repurpose/new', 'Repurpose']] },
  { group: 'Kiểm duyệt & kho', items: [['/quality', 'Kiểm duyệt'], ['/library', 'Kho nội dung'], ['/library/media', 'Kho media'], ['/library/winners', 'Winner'], ['/library/export', 'Xuất hàng loạt']] },
  { group: 'Phân phối & dữ liệu', items: [['/publish/calendar', 'Lịch xuất bản'], ['/publish/new', 'Chuẩn bị đăng'], ['/publish/history', 'Trạng thái đăng'], ['/analytics', 'Analytics'], ['/analytics/experiments', 'Thử nghiệm A/B'], ['/analytics/actions', 'Đề xuất hành động']] },
  { group: 'Hệ thống', items: [['/settings', 'Cài đặt'], ['/settings/integrations', 'Kết nối'], ['/settings/audit', 'Nhật ký audit'], ['/help', 'Sơ đồ 67 màn hình']] },
];

const CRUMB: Record<string, string> = { '/dashboard': 'Tổng quan', '/analytics': 'Analytics Dashboard', '/dna': 'Bộ não DNA', '/calendar': 'Lịch nội dung', '/design/new': 'Image & Design Studio', '/scripts/new': 'Video Script Studio', '/write/new': 'Writing Studio', '/video/new': 'Video AI Production' };

function useOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!open) return; const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) close(); }; document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, [open, close]);
  return ref;
}

export function Layout({ children }: { children: ReactNode }) {
  const db = useDB();
  const loc = useLocation();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [wsMenu, setWsMenu] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
  const [q, setQ] = useState('');
  const [reset, setReset] = useState(false);
  const wsRef = useOutside(wsMenu, () => setWsMenu(false));
  const userRef = useOutside(userMenu, () => setUserMenu(false));
  useEffect(() => { setOpen(false); setWsMenu(false); setUserMenu(false); }, [loc.pathname]);
  const unread = db.notifications.filter(n => !n.read && n.roles.includes(db.currentRole)).length;
  const screen = SCREENS.find(s => s.match(loc.pathname));
  const crumb = CRUMB[loc.pathname] ?? screen?.name ?? 'Teenie';
  const isActive = (m: string[]) => m.some(p => loc.pathname === p || loc.pathname.startsWith(p + '/'));
  const settingsActive = ['/settings', '/help'].some(p => loc.pathname === p || loc.pathname.startsWith(p + '/'));
  return <div className="shell">
    <aside className={`sidebar ${open ? 'open' : ''}`} aria-label="Điều hướng chính">
      <Link to="/dashboard" className="brand" aria-label="Teenie Content Factory – về Tổng quan">
        <div className="brand-name">TEENIE</div><div className="brand-sub">CONTENT FACTORY</div>
      </Link>
      <div className="ws-wrap" ref={wsRef}>
        <button className="ws-switch" onClick={() => setWsMenu(v => !v)} aria-expanded={wsMenu} aria-haspopup="menu"><Icon name="layers" size={22} /><span>Teenie Studio</span><Icon name="chevDown" size={18} /></button>
        {wsMenu && <div className="pop-menu ws-menu" role="menu">
          <div className="pop-head">Tất cả chức năng · {db.workspace.slug}</div>
          <div className="ws-grid">{ALL.map(g => <div key={g.group}><div className="pop-group">{g.group}</div>{g.items.map(([to, l]) => <Link key={to} to={to} className={`pop-item ${loc.pathname === to ? 'on' : ''}`} role="menuitem">{l}</Link>)}</div>)}</div>
        </div>}
      </div>
      <nav className="nav">
        {NAV.map(g => <div className="nav-group" key={g.group}>
          <div className="nav-group-title">{g.group}</div>
          {g.items.map(i => <Link key={i.to} to={i.to} className={`nav-link ${isActive(i.match) ? 'active' : ''}`} aria-current={isActive(i.match) ? 'page' : undefined}>
            <Icon name={i.icon} size={21} /><span className="nav-text">{i.label}</span>
          </Link>)}
        </div>)}
      </nav>
      <div className="sidebar-bottom">
        <Link to="/settings" className={`nav-link ${settingsActive ? 'active' : ''}`}><Icon name="gear" size={21} /><span className="nav-text">Cài đặt</span></Link>
        <div className="user-wrap" ref={userRef}>
          <button className="user-switch" onClick={() => setUserMenu(v => !v)} aria-expanded={userMenu} aria-haspopup="menu">
            <span className="avatar sm"><Icon name="user1" size={20} /><i className="online" /></span><span className="nav-text">Teenie Admin</span><Icon name="chevDown" size={18} />
          </button>
          {userMenu && <div className="pop-menu user-menu" role="menu">
            <div className="pop-head">Teenie Admin · {ROLE_LABEL[db.currentRole]}</div>
            <div className="pop-group">Vai trò (thử phân quyền DEMO)</div>
            {(Object.keys(ROLE_LABEL) as Role[]).map(r => <button key={r} className={`pop-item ${db.currentRole === r ? 'on' : ''}`} role="menuitemradio" aria-checked={db.currentRole === r} onClick={() => { setRole(r); setUserMenu(false); }}>{db.currentRole === r ? '● ' : '○ '}{ROLE_LABEL[r]}</button>)}
            <div className="pop-sep" />
            <button className="pop-item" onClick={() => { setUserMenu(false); setReset(true); }}><Icon name="refresh" size={16} /> Khôi phục dữ liệu DEMO</button>
            <Link className="pop-item" to="/help"><Icon name="help" size={16} /> Trợ giúp · 67 màn hình</Link>
            <Link className="pop-item" to="/login"><Icon name="logout" size={16} /> Màn hình đăng nhập</Link>
          </div>}
        </div>
      </div>
    </aside>
    {open && <div className="drawer-overlay" style={{ zIndex: 55 }} onClick={() => setOpen(false)} />}
    <div className="main">
      <header className="topbar">
        <button className="icon-btn mobile-menu-btn" onClick={() => setOpen(true)} aria-label="Mở menu"><Icon name="menu" /></button>
        <nav className="breadcrumb" aria-label="Breadcrumb">
          <Link to="/dashboard" aria-label="Trang chủ" className="crumb-home"><Icon name="home" size={22} /></Link>
          <Icon name="chevRight" size={16} className="crumb-sep" />
          <Link to="/dashboard" className="crumb-link">Teenie Studio</Link>
          <Icon name="chevRight" size={16} className="crumb-sep" />
          <b>{crumb}</b>
        </nav>
        <div className="topbar-right">
          {db.workspace.mode === 'DEMO' && <span className="demo-text" title="Dữ liệu minh họa, provider AI mock, không gọi API trả phí">DEMO – Dữ liệu minh họa</span>}
          <form className="topbar-search" onSubmit={e => { e.preventDefault(); nav(`/search?q=${encodeURIComponent(q)}`); }} role="search">
            <Icon name="search" size={20} />
            <input placeholder="Tìm kiếm..." value={q} onChange={e => setQ(e.target.value)} aria-label="Tìm kiếm toàn hệ thống" />
          </form>
          <button className="bell" onClick={() => nav('/inbox')} aria-label={`Thông báo, ${unread} chưa đọc`} title={`${unread} thông báo chưa đọc`}><Icon name="bell" size={24} />{unread > 0 && <span className="dot" />}</button>
          <button className="avatar top" onClick={() => setUserMenu(true)} aria-label="Tài khoản"><Icon name="user1" size={24} /></button>
        </div>
      </header>
      <main>{children}</main>
    </div>
    {reset && <Confirm title="Khôi phục dữ liệu DEMO?" body={<p>Toàn bộ thay đổi bạn đã làm trong trình duyệt này sẽ bị xóa và nạp lại bộ dữ liệu minh họa ban đầu.</p>} confirmText="Khôi phục" danger onConfirm={() => { resetDemo(); nav('/dashboard'); }} onClose={() => setReset(false)} />}
  </div>;
}
