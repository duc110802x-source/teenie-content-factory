import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Component, type ReactNode } from 'react';
import { Layout } from './ui/Layout';
import { Dashboard, Analytics, Dna, Review, CalendarPage } from './pages/v2a';
import { DecodeVideo, WriteNew, ScriptNew, DesignNew, VideoNew } from './pages/v2b';
import { Login, Onboarding, Search, Settings, Integrations, Audit, Inbox, Help } from './pages/sys';
import { RunNew, RunList, RunDetail } from './pages/m01';
import { Products, EvidencePage, DnaVersions } from './pages/m02';
import { Research, ResearchImport, ResearchReport } from './pages/m03';
import { DecodeList, DecodeNew, DecodeText, FormulaLab } from './pages/m04';
import { Personas, Insights, InsightDetail } from './pages/m05';
import { Strategy, Matrix, BriefDetail } from './pages/m06';
import { Ideas, Hooks, IdeaReview } from './pages/m07';
import { WriteBatch, WriteEdit, WritePreview } from './pages/m08';
import { Storyboard, Prompts, Variants } from './pages/m09';
import { Carousel, DesignVariants, Templates } from './pages/m10';
import { VideoAudio, VideoEdit, VideoJobs } from './pages/m11';
import { RepurposeNew, Clips, RepurposeResult } from './pages/m12';
import { QualityQueue, Score, Approval } from './pages/m13';
import { Library, Media, Winners, ExportPage } from './pages/m14';
import { PublishCalendar, PublishNew, Affiliate, PublishHistory } from './pages/m15';
import { AnalyticsImport, Experiments, Skills, Actions } from './pages/m16';

class Boundary extends Component<{ children: ReactNode; k: string }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) { return { err }; }
  componentDidUpdate(prev: { k: string }) { if (prev.k !== this.props.k && this.state.err) this.setState({ err: null }); }
  render() {
    if (!this.state.err) return this.props.children;
    return <div className="page"><div className="alert err" role="alert"><span className="a-icon">⛔</span><div><b>Màn hình gặp lỗi</b><div className="small">{this.state.err.message}</div><div className="small mt-s">Dữ liệu không bị mất. Thử tải lại trang hoặc dùng nút “Đặt lại DEMO” trên thanh trên cùng.</div></div></div></div>;
  }
}

// Route tĩnh khai báo trước route động (React Router v6 tự xếp hạng, giữ thứ tự cho dễ đọc)
const R: [string, JSX.Element][] = [
  ['/dashboard', <Dashboard />], ['/runs', <RunList />], ['/runs/new', <RunNew />], ['/runs/:id', <RunDetail />],
  ['/dna', <Dna />], ['/dna/products', <Products />], ['/dna/evidence', <EvidencePage />], ['/dna/versions', <DnaVersions />],
  ['/research', <Research />], ['/research/import', <ResearchImport />], ['/research/report', <ResearchReport />],
  ['/decode', <DecodeList />], ['/decode/new', <DecodeNew />], ['/decode/formulas/:id', <FormulaLab />], ['/decode/:id', <DecodeVideo />], ['/decode/:id/text', <DecodeText />],
  ['/insights/personas', <Personas />], ['/insights', <Insights />], ['/insights/:id', <InsightDetail />],
  ['/strategy', <Strategy />], ['/strategy/:id/matrix', <Matrix />], ['/calendar', <CalendarPage />], ['/briefs/:id', <BriefDetail />],
  ['/ideas', <Ideas />], ['/ideas/hooks', <Hooks />], ['/ideas/review', <IdeaReview />],
  ['/write/new', <WriteNew />], ['/write/batch', <WriteBatch />], ['/write/:id', <WriteEdit />], ['/write/:id/preview', <WritePreview />],
  ['/scripts/new', <ScriptNew />], ['/scripts/:id/storyboard', <Storyboard />], ['/scripts/:id/prompts', <Prompts />], ['/scripts/:id/variants', <Variants />],
  ['/design/new', <DesignNew />], ['/design/carousel', <Carousel />], ['/design/variants', <DesignVariants />], ['/design/templates', <Templates />],
  ['/video/new', <VideoNew />], ['/video/jobs', <VideoJobs />], ['/video/:id/audio', <VideoAudio />], ['/video/:id/edit', <VideoEdit />],
  ['/repurpose/new', <RepurposeNew />], ['/repurpose/clips', <Clips />], ['/repurpose/:id', <RepurposeResult />],
  ['/quality', <QualityQueue />], ['/quality/:id', <Review />], ['/quality/:id/score', <Score />], ['/quality/:id/approval', <Approval />],
  ['/library', <Library />], ['/library/media', <Media />], ['/library/winners', <Winners />], ['/library/export', <ExportPage />],
  ['/publish/calendar', <PublishCalendar />], ['/publish/new', <PublishNew />], ['/publish/affiliate', <Affiliate />], ['/publish/history', <PublishHistory />],
  ['/analytics', <Analytics />], ['/analytics/import', <AnalyticsImport />], ['/analytics/experiments', <Experiments />], ['/analytics/skills', <Skills />], ['/analytics/actions', <Actions />],
  ['/onboarding', <Onboarding />], ['/search', <Search />], ['/settings', <Settings />], ['/settings/integrations', <Integrations />], ['/settings/audit', <Audit />], ['/inbox', <Inbox />], ['/help', <Help />],
];

export default function App() {
  const loc = useLocation();
  return <Routes>
    <Route path="/login" element={<Login />} />
    <Route path="/" element={<Navigate to="/dashboard" replace />} />
    {R.map(([path, el]) => <Route key={path} path={path} element={<Layout><Boundary k={loc.pathname}>{el}</Boundary></Layout>} />)}
    <Route path="*" element={<Layout><div className="page"><div className="empty"><div className="e-icon">404</div><div style={{ fontWeight: 600 }}>Không tìm thấy màn hình “{loc.pathname}”</div><div className="mt-s"><a href="/dashboard">Về Tổng quan</a> · <a href="/help">Sơ đồ 67 màn hình</a></div></div></div></Layout>} />
  </Routes>;
}
