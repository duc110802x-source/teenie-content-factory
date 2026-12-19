import type { CSSProperties, ReactNode } from 'react';

// Bộ icon nét mảnh (phong cách line-icon 24×24) dùng chung toàn app
const P: Record<string, string> = {
  home: 'M3 10.5 12 3l9 7.5M5 9.5V20h5v-6h4v6h5V9.5',
  brain: 'M9.5 3.5a3 3 0 0 0-3 3 3 3 0 0 0-2.5 4.5A3 3 0 0 0 5 16a3 3 0 0 0 3 3.5 2.5 2.5 0 0 0 4-.5V5a2.5 2.5 0 0 0-2.5-1.5ZM14.5 3.5a3 3 0 0 1 3 3 3 3 0 0 1 2.5 4.5A3 3 0 0 1 19 16a3 3 0 0 1-3 3.5 2.5 2.5 0 0 1-4-.5M8 9h2M14 9h2M8 14h2M14 14h2',
  radar: 'M12 12m-9 0a9 9 0 1 0 18 0 9 9 0 1 0-18 0M12 12m-5 0a5 5 0 1 0 10 0 5 5 0 1 0-10 0M12 12m-1 0a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
  wand: 'M4 20 14 10M14 10l2-2M12.5 4.5l.5-1.5.5 1.5L15 5l-1.5.5L13 7l-.5-1.5L11 5ZM18.5 9.5l.4-1 .4 1 1 .4-1 .4-.4 1-.4-1-1-.4ZM6 4l.4 1 1 .4-1 .4L6 7l-.4-1.2-1-.4 1-.4Z',
  calendar: 'M4 6.5A1.5 1.5 0 0 1 5.5 5h13A1.5 1.5 0 0 1 20 6.5v12a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5ZM4 10h16M8 3v4M16 3v4',
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z',
  pen: 'M15.5 4.5l4 4L8 20H4v-4ZM13.5 6.5l4 4',
  clapper: 'M4 9h16v10.5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1ZM4 9l1-4.5 15 0L20 9M8.5 4.5 7 9M13.5 4.5 12 9M18.5 4.5 17 9',
  image: 'M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5ZM9 10m-1.5 0a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0M20 15l-4.5-4.5L6 20',
  video: 'M3.5 7A1.5 1.5 0 0 1 5 5.5h9A1.5 1.5 0 0 1 15.5 7v10a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 17ZM15.5 10.5l5-3v9l-5-3',
  shield: 'M12 3 5 6v5.5c0 4.3 3 7.7 7 9.5 4-1.8 7-5.2 7-9.5V6ZM9 12l2 2 4-4',
  shieldPlain: 'M12 3 5 6v5.5c0 4.3 3 7.7 7 9.5 4-1.8 7-5.2 7-9.5V6Z',
  box: 'M12 3 4 7.5v9L12 21l8-4.5v-9ZM4 7.5 12 12l8-4.5M12 12v9',
  send: 'M21 3 3 10.5l7 2.5 2.5 7ZM10 13l4.5-4.5',
  chart: 'M5 20V12M10 20V7M15 20v-9M20 20V4',
  settings: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.5-2-3.4-2.3.9a7.5 7.5 0 0 0-2.6-1.5L14.2 2.5h-4.4l-.4 2.5a7.5 7.5 0 0 0-2.6 1.5l-2.3-.9-2 3.4 2 1.5a7.6 7.6 0 0 0 0 3l-2 1.5 2 3.4 2.3-.9a7.5 7.5 0 0 0 2.6 1.5l.4 2.5h4.4l.4-2.5a7.5 7.5 0 0 0 2.6-1.5l2.3.9 2-3.4Z',
  layers: 'M12 3 3 8l9 5 9-5ZM3 12.5l9 5 9-5M3 16.5l9 5 9-5',
  search: 'M11 11m-6.5 0a6.5 6.5 0 1 0 13 0 6.5 6.5 0 1 0-13 0M20 20l-4.3-4.3',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15ZM10 20.5a2 2 0 0 0 4 0',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20.5a7.5 7.5 0 0 1 15 0',
  chevDown: 'M6 9l6 6 6-6',
  chevUp: 'M6 15l6-6 6 6',
  chevRight: 'M9 6l6 6-6 6',
  chevLeft: 'M15 6l-6 6 6 6',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  download: 'M12 4v11M7 10.5l5 5 5-5M5 20h14',
  upload: 'M12 16V5M7 9.5l5-5 5 5M5 20h14',
  cloudUp: 'M7 18.5a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 9a4 4 0 0 1-.5 9.5M12 12v8M9 14.5l3-3 3 3',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12ZM12 12m-3 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  pointer: 'M5 3.5l13 6.5-5.5 1.8L10.5 18Z M12.5 11.8 18 17.5',
  filter: 'M4 5h16l-6 7.5V19l-4 1.5v-8Z',
  coins: 'M9 7.5c0-1.4 2.7-2.5 6-2.5s6 1.1 6 2.5-2.7 2.5-6 2.5-6-1.1-6-2.5ZM21 7.5v4c0 1.4-2.7 2.5-6 2.5M3 12c0-1.4 2.7-2.5 6-2.5s6 1.1 6 2.5-2.7 2.5-6 2.5S3 13.4 3 12ZM3 12v4.5C3 17.9 5.7 19 9 19s6-1.1 6-2.5V12M21 11.5v4c0 1.4-2.7 2.5-6 2.5',
  bag: 'M5 8h14l-1 12H6ZM9 8V6.5a3 3 0 0 1 6 0V8',
  clock: 'M12 12m-8.5 0a8.5 8.5 0 1 0 17 0 8.5 8.5 0 1 0-17 0M12 7.5V12l3 2',
  checkCircle: 'M12 12m-8.5 0a8.5 8.5 0 1 0 17 0 8.5 8.5 0 1 0-17 0M8.5 12.2l2.4 2.4 4.6-4.8',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  alertTri: 'M12 4 2.5 20h19ZM12 10v4.5M12 17.2v.3',
  alertCircle: 'M12 12m-8.5 0a8.5 8.5 0 1 0 17 0 8.5 8.5 0 1 0-17 0M12 7.5v5.5M12 16.2v.3',
  info: 'M12 12m-8.5 0a8.5 8.5 0 1 0 17 0 8.5 8.5 0 1 0-17 0M12 11v5.5M12 7.8v.3',
  xCircle: 'M12 12m-8.5 0a8.5 8.5 0 1 0 17 0 8.5 8.5 0 1 0-17 0M9 9l6 6M15 9l-6 6',
  x: 'M6 6l12 12M18 6 6 18',
  file: 'M14 3H7a1.5 1.5 0 0 0-1.5 1.5v15A1.5 1.5 0 0 0 7 21h10a1.5 1.5 0 0 0 1.5-1.5V7.5ZM14 3v4.5h4.5M9 12.5h6M9 16h6',
  building: 'M4 20.5V5.5L12 3v17.5M12 8.5h7.5v12M2.5 20.5h19M7 8h2M7 11.5h2M7 15h2M15 12h2M15 15.5h2',
  tag: 'M3.5 12.5V4.5a1 1 0 0 1 1-1h8l8 8-9 9ZM8 8m-1.2 0a1.2 1.2 0 1 0 2.4 0 1.2 1.2 0 1 0-2.4 0',
  users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14a6.5 6.5 0 0 1 3.5 6',
  user1: 'M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM5 20.5a7 7 0 0 1 14 0',
  wave: 'M3 12h1.5M7 8.5v7M10.5 5v14M14 8v8M17.5 10v4M21 12h-1.5',
  refresh: 'M20 11.5A8 8 0 0 0 5.6 7M4 4v4h4M4 12.5A8 8 0 0 0 18.4 17M20 20v-4h-4',
  undo: 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
  redo: 'M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13',
  book: 'M3.5 5.5c2.5-1.5 5.5-1.5 8.5.5 3-2 6-2 8.5-.5V19c-2.5-1.5-5.5-1.5-8.5.5-3-2-6-2-8.5-.5ZM12 6v13.5',
  plug: 'M9 3v5M15 3v5M6.5 8h11v3a5.5 5.5 0 0 1-11 0ZM12 16.5V21',
  sparkles: 'M10 3.5l1.6 4.4L16 9.5l-4.4 1.6L10 15.5l-1.6-4.4L4 9.5l4.4-1.6ZM18 14l.8 2.2L21 17l-2.2.8L18 20l-.8-2.2L15 17l2.2-.8Z',
  bookmark: 'M6.5 3.5h11v17L12 16.5l-5.5 4Z',
  save: 'M5 4h11.5L20 7.5V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM7.5 4v5h8V4M7.5 20v-6h9v6',
  play: 'M7 4.5v15l12-7.5Z',
  playCircle: 'M12 12m-9 0a9 9 0 1 0 18 0 9 9 0 1 0-18 0M10 8.5v7l5.5-3.5Z',
  pause: 'M7 5h3.5v14H7ZM13.5 5H17v14h-3.5Z',
  volume: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4ZM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11',
  cc: 'M3.5 6.5a1.5 1.5 0 0 1 1.5-1.5h14a1.5 1.5 0 0 1 1.5 1.5v11a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5ZM10.5 10a2.2 2.2 0 1 0 0 4M16.5 10a2.2 2.2 0 1 0 0 4',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.5-2-3.4-2.3.9a7.5 7.5 0 0 0-2.6-1.5L14.2 2.5h-4.4l-.4 2.5a7.5 7.5 0 0 0-2.6 1.5l-2.3-.9-2 3.4 2 1.5a7.6 7.6 0 0 0 0 3l-2 1.5 2 3.4 2.3-.9a7.5 7.5 0 0 0 2.6 1.5l.4 2.5h4.4l.4-2.5a7.5 7.5 0 0 0 2.6-1.5l2.3.9 2-3.4Z',
  maximize: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  heart: 'M12 20s-7.5-4.5-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.5-7.5 10-7.5 10Z',
  message: 'M4 12a8 7 0 1 1 4 6l-4.5 1.5L5 16a6.6 6.6 0 0 1-1-4Z',
  activity: 'M2.5 12h4l2.5-6 4 13 3-7h5.5',
  megaphone: 'M3.5 10v4h3l8 4.5v-13L6.5 10ZM6.5 14l1.5 5.5h2.5L9.5 14M18 9a3.5 3.5 0 0 1 0 6',
  crop: 'M6 2.5V18h15.5M2.5 6H18v15.5',
  sun: 'M12 12m-4 0a4 4 0 1 0 8 0 4 4 0 1 0-8 0M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4',
  list: 'M9 6h11.5M9 12h11.5M9 18h11.5M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  listNum: 'M10 6h10.5M10 12h10.5M10 18h10.5M4 4.5h1.5V9M4 9h3M4 14.5c.5-.6 2.8-.8 2.8.7 0 1-2.8 2-2.8 3.3h3',
  external: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  share: 'M18 6m-2.5 0a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M6 12m-2.5 0a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M18 18m-2.5 0a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M8.2 10.8l7.6-3.6M8.2 13.2l7.6 3.6',
  film: 'M3.5 5.5A1.5 1.5 0 0 1 5 4h14a1.5 1.5 0 0 1 1.5 1.5v13A1.5 1.5 0 0 1 19 20H5a1.5 1.5 0 0 1-1.5-1.5ZM7.5 4v16M16.5 4v16M3.5 9h4M3.5 15h4M16.5 9h4M16.5 15h4',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  arrowRight: 'M5 12h14M13 6l6 6-6 6',
  arrowUp: 'M12 19V5M6 11l6-6 6 6',
  compare: 'M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4',
  sliders: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  bold: 'M7 5h6a3.5 3.5 0 0 1 0 7H7ZM7 12h7a3.5 3.5 0 0 1 0 7H7Z',
  italic: 'M14 5h-4M14 19h-4M14 5l-4 14M10 5h5M9 19h5',
  pulse: 'M3 12h4l2-4 3 9 3-11 2 6h4',
  target: 'M12 12m-8.5 0a8.5 8.5 0 1 0 17 0 8.5 8.5 0 1 0-17 0M12 12m-4 0a4 4 0 1 0 8 0 4 4 0 1 0-8 0M12 12h.01',
  square: 'M5 5h14v14H5Z',
  grid: 'M4 4h7v7H4ZM13 4h7v7h-7ZM4 13h7v7H4ZM13 13h7v7h-7Z',
  lock: 'M6 10.5h12V20H6ZM8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3',
  logout: 'M15 4h3.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H15M10 16l-4-4 4-4M6 12h10',
  help: 'M12 12m-8.5 0a8.5 8.5 0 1 0 17 0 8.5 8.5 0 1 0-17 0M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.5M12 16.8v.3',
  menu: 'M4 6h16M4 12h16M4 18h16',
  move: 'M12 3v18M3 12h18',
};

export type IconName = keyof typeof P;
export function Icon({ name, size = 20, stroke = 1.8, style, className }: { name: IconName | string; size?: number; stroke?: number; style?: CSSProperties; className?: string }) {
  const d = P[name] ?? P.square;
  const filled = name === 'play' || name === 'pause';
  return <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ flexShrink: 0, ...style }} className={className}><path d={d} /></svg>;
}

// Logo kênh (màu thương hiệu kênh, đơn giản hóa)
export function ChannelIcon({ ch, size = 20 }: { ch: string; size?: number }) {
  const c = ch.toLowerCase();
  if (c.includes('facebook')) return <svg width={size} height={size} viewBox="0 0 24 24" aria-label="Facebook"><circle cx="12" cy="12" r="11" fill="#1877F2" /><path d="M13.3 19.5v-6h2l.3-2.4h-2.3V9.6c0-.7.2-1.1 1.2-1.1h1.2V6.3c-.2 0-1-.1-1.8-.1-1.8 0-3 1.1-3 3.1v1.8H8.8v2.4h2v6Z" fill="#fff" /></svg>;
  if (c.includes('tiktok')) return <svg width={size} height={size} viewBox="0 0 24 24" aria-label="TikTok"><path d="M16.6 3.5c.4 2 1.6 3.3 3.6 3.5v2.8c-1.3.1-2.5-.3-3.6-1v6.3c0 3.4-2.6 5.4-5.4 5.4a5.3 5.3 0 0 1-5.3-5.4c0-3.3 2.9-5.7 6.2-5.2v2.9c-1.6-.4-3.2.6-3.2 2.3 0 1.4 1.1 2.5 2.4 2.5 1.5 0 2.5-1 2.5-2.7V3.5Z" fill="#25F4EE" transform="translate(-.6 -.4)" /><path d="M16.6 3.5c.4 2 1.6 3.3 3.6 3.5v2.8c-1.3.1-2.5-.3-3.6-1v6.3c0 3.4-2.6 5.4-5.4 5.4a5.3 5.3 0 0 1-5.3-5.4c0-3.3 2.9-5.7 6.2-5.2v2.9c-1.6-.4-3.2.6-3.2 2.3 0 1.4 1.1 2.5 2.4 2.5 1.5 0 2.5-1 2.5-2.7V3.5Z" fill="#FE2C55" transform="translate(.6 .4)" /><path d="M16.6 3.5c.4 2 1.6 3.3 3.6 3.5v2.8c-1.3.1-2.5-.3-3.6-1v6.3c0 3.4-2.6 5.4-5.4 5.4a5.3 5.3 0 0 1-5.3-5.4c0-3.3 2.9-5.7 6.2-5.2v2.9c-1.6-.4-3.2.6-3.2 2.3 0 1.4 1.1 2.5 2.4 2.5 1.5 0 2.5-1 2.5-2.7V3.5Z" fill="#111" /></svg>;
  if (c.includes('instagram')) return <svg width={size} height={size} viewBox="0 0 24 24" aria-label="Instagram"><defs><linearGradient id="igg" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#FEDA75" /><stop offset=".35" stopColor="#FA7E1E" /><stop offset=".6" stopColor="#D62976" /><stop offset="1" stopColor="#4F5BD5" /></linearGradient></defs><rect x="2.5" y="2.5" width="19" height="19" rx="5.5" fill="url(#igg)" /><rect x="6.5" y="6.5" width="11" height="11" rx="5.5" fill="none" stroke="#fff" strokeWidth="1.8" /><circle cx="17" cy="7" r="1.1" fill="#fff" /></svg>;
  if (c.includes('youtube')) return <svg width={size} height={size} viewBox="0 0 24 24" aria-label="YouTube"><rect x="2" y="5" width="20" height="14" rx="4" fill="#FF0000" /><path d="M10 9v6l5-3Z" fill="#fff" /></svg>;
  if (c.includes('website') || c.includes('web')) return <Icon name="external" size={size} style={{ color: '#1F6B4E' }} />;
  if (c.includes('email')) return <Icon name="send" size={size} style={{ color: '#1F6B4E' }} />;
  return <Icon name="share" size={size} style={{ color: '#1F6B4E' }} />;
}

// Ảnh minh họa trích từ bộ ảnh giao diện mẫu (public/mock). rect = [x0,y0,x1,y1] theo khung 1487×1058.
const MW = 1487, MH = 1058;
export function MockImg({ src, rect, style, className, children, label }: { src: string; rect: [number, number, number, number]; style?: CSSProperties; className?: string; children?: ReactNode; label?: string }) {
  const [x0, y0, x1, y1] = rect; const w = x1 - x0, h = y1 - y0;
  return <div role={label ? 'img' : undefined} aria-label={label} className={className} style={{
    backgroundImage: `url(${src})`, backgroundRepeat: 'no-repeat',
    backgroundSize: `${(MW / w) * 100}% ${(MH / h) * 100}%`,
    backgroundPosition: `${(x0 / (MW - w)) * 100}% ${(y0 / (MH - h)) * 100}%`,
    aspectRatio: `${w} / ${h}`, position: 'relative', ...style,
  }}>{children}</div>;
}
