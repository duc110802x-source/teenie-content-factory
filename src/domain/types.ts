// Domain types – Teenie AI Content Factory (SRS mục 15–18)
export type Role = 'OWNER' | 'EDITOR' | 'REVIEWER' | 'ANALYST' | 'VIEWER';
export type FLine = 'F1' | 'F2' | 'F3';
export type PersonaCode = 'A' | 'B' | 'C';
export type Severity = 'BLOCK' | 'CONDITIONAL' | 'ALLOW';
export type CheckResult = 'PASS' | 'WARN' | 'BLOCK';

export type ContentStatus =
  | 'DRAFT' | 'GENERATING' | 'QA_PENDING' | 'QA_FAILED' | 'QA_PASSED'
  | 'REVIEW_PENDING' | 'APPROVED' | 'REJECTED' | 'ARCHIVED';
export type RunStatus = 'PLANNED' | 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'PARTIAL' | 'FAILED' | 'CANCELLED' | 'PAUSED';
export type ItemStatus = 'QUEUED' | 'RUNNING' | 'QA' | 'SUCCEEDED' | 'FAILED' | 'PAUSED' | 'CANCELLED';
export type PublishStatus =
  | 'DRAFT_SCHEDULE' | 'SCHEDULED' | 'PREFLIGHT' | 'MANUAL_PENDING' | 'SENDING'
  | 'PUBLISHED_CONFIRMED' | 'MANUAL_CONFIRMED' | 'FAILED' | 'UNKNOWN' | 'CANCELLED';
export type LifecycleStatus = 'DRAFT' | 'REVIEW_PENDING' | 'APPROVED_ACTIVE' | 'RETIRED' | 'REVOKED' | 'NEEDS_REVIEW';

export type Format =
  | 'FACEBOOK_POST' | 'SALES_POST' | 'STORY_POST' | 'EDU_POST' | 'SEO_ARTICLE' | 'PRODUCT_DESC'
  | 'ADS_COPY' | 'EMAIL_ZALO' | 'VIRAL_BUSINESS' | 'TIKTOK_SCRIPT' | 'AFFILIATE_SCRIPT' | 'UGC_SCRIPT'
  | 'VIDEO_ADS_SCRIPT' | 'DEMO_SCRIPT' | 'EDU_VIDEO' | 'CAROUSEL';

export interface Workspace {
  id: string; name: string; slug: string; locale: string; timezone: string; mode: 'DEMO' | 'REAL';
  budgetMonthVnd: number | null; batchCap: number; retentionLogsDays: number; retentionQuarantineDays: number;
  onboardingDone: boolean; qaThreshold: number; alertPct: number;
}
export interface Member { id: string; name: string; email: string; role: Role; status: 'ACTIVE' | 'INVITED' | 'REVOKED' }
export interface Persona {
  id: string; code: PersonaCode; name: string; description: string; goals: string[]; barriers: string[];
  touchpoints: string[]; cta: string; mainF: FLine[]; privacy: string; status: LifecycleStatus;
  journey: Record<string, string[]>;
}
export interface Pillar { id: string; code: string; title: string; f: FLine; weight: number }
export interface Product {
  id: string; sku: string; label: string; type: 'PAD' | 'PANT' | 'KIT'; spec: string | null; size: string | null;
  situation: string; status: 'ON_SALE' | 'UPDATING'; sourceUrl: string; priceVnd: null;
}
export interface ProductFact {
  id: string; productId: string; key: string; value: string; sourceUrl: string; status: 'VERIFIED' | 'DRAFT' | 'NEEDS_REVIEW';
  effectiveFrom: string; note?: string;
}
export interface Evidence {
  id: string; title: string; issuer: string; holder: string; subject: string; sample: string; scopeSku: string;
  effectiveFrom: string | null; effectiveTo: string | null; allowedPhrase: string; forbiddenInference: string;
  logoPermission: boolean; status: LifecycleStatus; hasOriginal: boolean; reviewer?: string; revokeReason?: string;
}
export interface ClaimRule {
  id: string; label: string; pattern: string; severity: Severity; reason: string; evidenceId?: string; scopeSku?: string;
  fix: string; version: number; status: 'ACTIVE' | 'DRAFT';
}
export type DnaTab = 'BUSINESS' | 'BRAND' | 'CUSTOMER' | 'VOICE' | 'VISUAL';
export interface DnaDocument {
  id: string; title: string; tab: DnaTab; source: string; classification: 'PUBLIC' | 'INTERNAL' | 'RESTRICTED';
  scope: string; body: string; status: LifecycleStatus; updatedAt: string;
}
export interface DnaChunk { id: string; docId: string; text: string; tags: string[] }
export interface DnaVersion {
  id: string; versionNo: number; status: LifecycleStatus; reason: string; facts: Record<string, string>;
  chunks: DnaChunk[]; hash: string; reviewedBy: string | null; reviewedAt: string | null; createdAt: string;
}
export interface ResearchItem {
  id: string; kind: 'TREND' | 'KEYWORD' | 'COMPETITOR' | 'VIDEO' | 'VIRAL'; title: string; channel: string;
  keyword?: string; views: number | null; prevViews: number | null; gmvVnd: number | null; ctr: number | null;
  intent?: string; volume: number | null; period: string; provenance: string; sourceUrl?: string; savedAt?: string;
}
export interface Observation {
  id: string; sourceId: string; text: string; kind: 'OBSERVATION' | 'HYPOTHESIS';
  category: 'PAIN' | 'DESIRE' | 'OBJECTION' | 'TRIGGER' | 'QUESTION'; confidence: 'LOW' | 'MEDIUM' | 'HIGH';
  persona: PersonaCode; createdAt: string;
}
export interface ImportBatch {
  id: string; fileName: string; source: string; period: string; consent: boolean; total: number; imported: number;
  rejected: { row: number; reason: string }[]; checksum: string; createdAt: string; kind: 'FEEDBACK' | 'METRICS';
}
export interface InsightValidation { id: string; period: string; method: string; sample: number | null; result: 'VERIFIED' | 'REJECTED' | 'INCONCLUSIVE'; reason: string; at: string }
export interface Insight {
  id: string; persona: PersonaCode; type: 'PAIN' | 'DESIRE' | 'OBJECTION' | 'TRIGGER'; theme: string; situation: string;
  hypothesis: string; status: 'UNVERIFIED' | 'VERIFIED' | 'REJECTED' | 'INCONCLUSIVE'; sample: number | null;
  observationIds: string[]; clusterLabel: string; pillar: string; pinned: boolean; validations: InsightValidation[];
}
export interface DecodeLayer { name: string; observed: string; hypothesis: string; confidence: 'LOW' | 'MEDIUM' | 'HIGH' | 'UNKNOWN'; missing: string | null }
export interface DecodeSegment { id: string; startSec: number; endSec: number; observation: string; hypothesis: string }
export interface DecodeRun {
  id: string; sourceTitle: string; sourceType: 'VIDEO' | 'TRANSCRIPT' | 'POST' | 'ADS' | 'CAMPAIGN' | 'SALES_POST';
  analysisType: string; modalities: string[]; rightsConfirmed: boolean; metrics: string | null; durationSec: number | null;
  transcript: string; layers: DecodeLayer[]; segments: DecodeSegment[]; limitations: string[]; status: 'DRAFT' | 'REVIEWED';
  createdAt: string; outline?: { part: string; text: string; kind: 'OBSERVATION' | 'HYPOTHESIS' }[];
}
export interface FormulaVersion {
  version: number; pattern: string; variables: string[]; constraints: string[]; antiPatterns: string[]; counterexample: string;
  example: string; status: LifecycleStatus; sourceRefs: string[];
}
export interface Formula { id: string; name: string; originDecodeId: string | null; versions: FormulaVersion[] }
export interface EvalCase { id: string; name: string; critical: boolean; input: string; expect: 'BLOCK' | 'PASS' }
export interface EvalResult { id: string; at: string; passed: number; total: number; criticalFailures: number; details: { caseId: string; ok: boolean; got: string }[]; latencyMs: number; costVnd: number | null }
export interface SkillVersion {
  id: string; templateKey: string; name: string; version: number; prompt: string; status: LifecycleStatus;
  sourceFormulaId: string | null; evalResult: EvalResult | null; reviewer: string | null; changes: string; createdAt: string;
}
export interface Kpi { key: string; target: string; denominator: string; definition: string }
export interface Campaign {
  id: string; name: string; objective: string; mainF: FLine; personas: PersonaCode[]; channels: string[]; pillarIds: string[];
  kpis: Kpi[]; budgetVnd: number | null; start: string; end: string; status: 'DRAFT' | 'APPROVED' | 'ARCHIVED'; funnel: string; season?: string;
}
export interface MatrixCell { id: string; campaignId: string; sku: string; persona: PersonaCode; pillarId: string; angle: string; format: Format; count: number }
export interface Brief {
  id: string; code: string; campaignId: string | null; version: number; sku: string; persona: PersonaCode; mainF: FLine;
  pillarId: string; insightIds: string[]; goal: string; keyMessage: string; proof: string; cta: string; format: Format;
  channel: string; deadline: string; quantity: number; status: 'DRAFT' | 'APPROVED'; funnel: string; createdAt: string;
  history: { version: number; at: string; note: string }[];
}
export interface CalendarItem { id: string; briefId: string | null; title: string; date: string | null; channel: string; state: 'PRODUCTION' | 'REVIEW' | 'APPROVED'; f: FLine; persona: PersonaCode; locked: boolean }
export interface IdeaScore { fit: number; source: number; novelty: number; feasibility: number; risk: number; total: number; explain: string }
export interface Idea {
  id: string; briefId: string | null; title: string; angle: string; hypothesis: string; pillarId: string; persona: PersonaCode;
  kind: 'IDEA' | 'BIG_IDEA' | 'STORY' | 'TREND'; score: IdeaScore | null; status: 'NEW' | 'SELECTED' | 'REJECTED' | 'SENT';
  fingerprint: string; duplicateOf: string | null; overrideReason?: string; fiction?: boolean; createdAt: string;
}
export interface HookItem { id: string; ideaId: string | null; type: 'HOOK' | 'HEADLINE' | 'CTA'; text: string; visualCue: string; channel: string; tone: string; saved: boolean; metricNote: string | null; createdAt: string }
export interface Scene {
  id: string; startSec: number; endSec: number; dialogue: string; action: string; shot: string; props: string;
  onScreen: string; audio: string; visualPrompt: string; negative: string; motion: string; claimRefs: string[]; owner?: string;
}
export interface ContentPayload {
  hook: string; title: string; body: string; cta: string; hashtags: string[];
  meta?: { slug: string; title: string; description: string };
  scenes?: Scene[]; durationSec?: number; aspect?: string; disclosure?: string; fictionLabel?: boolean;
  pages?: { title: string; body: string; source: string }[];
}
export interface SourceRef { sourceId: string; label: string; excerpt: string; scope: string }
export interface ContentVersion {
  id: string; itemId: string; versionNo: number; payload: ContentPayload; hash: string; status: ContentStatus;
  dnaVersionId: string; skillVersionId: string | null; runId: string | null; createdAt: string; createdBy: string;
  parentVersionId: string | null; sourceRefs: SourceRef[]; missingInputs: string[]; note: string;
}
export interface ContentItem {
  id: string; code: string; campaignId: string | null; briefId: string | null; format: Format; channel: string; title: string;
  sku: string; f: FLine; persona: PersonaCode; currentVersionId: string; tags: string[]; archived: boolean;
  publishState: 'NONE' | 'SCHEDULED' | 'PUBLISHED'; derivedFrom: string | null; createdAt: string; experimentId?: string; variantLabel?: string;
}
export interface QaCheck { id: string; group: 'DNA' | 'PRODUCT' | 'CLAIM' | 'PLATFORM' | 'VOICE' | 'COPYRIGHT' | 'PRIVACY' | 'SCHEMA'; rule: string; excerpt: string; evidenceId?: string; result: CheckResult; fix: string; severity: 'CRITICAL' | 'MAJOR' | 'MINOR' }
export interface QaScore { key: string; label: string; earned: number; max: number; reason: string }
export interface QaReport {
  id: string; versionId: string; versionHash: string; ruleVersion: string; checks: QaCheck[]; scores: QaScore[];
  total: number; decision: CheckResult; evaluatedAt: string; missingEvidence: string[]; dependencyHash: string;
}
export interface Approval {
  id: string; versionId: string; versionHash: string; qaReportId: string; actor: string; decision: 'APPROVED' | 'REJECTED' | 'REVISION';
  reason: string; dependencyHash: string; at: string; revokedAt: string | null; revokeReason?: string;
}
export interface JobAttempt { no: number; at: string; status: 'SUCCEEDED' | 'FAILED'; errorCode?: string; usageTokens: number; costVnd: number }
export interface JobItem {
  id: string; runId: string; ordinal: number; format: Format; status: ItemStatus; attempts: JobAttempt[];
  resultItemId: string | null; errorCode: string | null; estimateVnd: number; log: string[];
}
export interface Run {
  id: string; code: string; briefId: string; outputs: { format: Format; count: number }[]; maxCostVnd: number;
  estimatedVnd: number; status: RunStatus; mode: 'DEMO'; idempotencyKey: string; planHash: string; items: JobItem[];
  createdAt: string; dnaVersionId: string; title: string;
}
export interface CostEvent { id: string; runId: string | null; itemId: string | null; provider: string; tokens: number; estimatedVnd: number; actualVnd: number | null; at: string; kind: string }
export interface Task { id: string; title: string; owner: Role; status: 'TODO' | 'DOING' | 'DONE'; deadline: string | null; dependsOn: string[]; link: string; source: string; createdAt: string }
export interface Notification { id: string; eventId: string; severity: 'ERROR' | 'WARNING' | 'INFO' | 'REVIEW'; title: string; body: string; link: string; read: boolean; at: string; roles: Role[] }
export interface AuditEvent { id: string; at: string; actor: string; action: string; entity: string; entityId: string; requestId: string; result: 'OK' | 'DENIED' | 'FAILED'; before?: string; after?: string }
export interface Integration {
  id: string; provider: string; group: 'AI' | 'MEDIA' | 'SOCIAL' | 'ANALYTICS'; status: 'NOT_CONNECTED' | 'MANUAL' | 'CONNECTED' | 'REVOKED';
  scopes: string[]; capabilities: string[]; checkedAt: string | null; docs: string; note: string; testMode: boolean;
}
export interface MediaAsset {
  id: string; name: string; kind: 'IMAGE' | 'VIDEO' | 'AUDIO' | 'FILE'; mime: string; bytes: number; rights: 'OWNED' | 'LICENSED' | 'PENDING' | 'REVOKED';
  source: string; consent: 'NOT_NEEDED' | 'CONFIRMED' | 'MISSING'; scan: 'CLEAN' | 'QUARANTINE' | 'REJECTED'; placeholder: boolean;
  usage: { entity: string; id: string; purpose: string }[]; archived: boolean; createdAt: string; sha: string; durationSec?: number;
}
export interface DesignProject {
  id: string; kind: 'IMAGE' | 'CAROUSEL' | 'THUMBNAIL' | 'BACKGROUND'; title: string; ratio: string; context: string; prompt: string;
  negative: string; templateId: string | null; assetIds: string[]; pages: { title: string; body: string; source: string }[];
  versions: { no: number; at: string; note: string }[]; status: 'DRAFT' | 'PROMPT_EXPORTED' | 'APPROVED'; headlinePos: 'TOP' | 'CENTER' | 'BOTTOM'; copy: string; sku: string;
}
export interface BrandTemplate { id: string; name: string; version: number; tokens: Record<string, string>; status: 'ACTIVE' | 'DRAFT' | 'RETIRED'; ratios: string[] }
export interface SubtitleCue { id: string; start: number; end: number; text: string }
export interface VideoProject {
  id: string; title: string; scriptItemId: string; mode: 'TEXT_TO_VIDEO' | 'IMAGE_TO_VIDEO'; ratio: string; durationSec: number;
  budgetVnd: number | null; character: string; scenes: { id: string; prompt: string; status: 'PROMPT_ONLY' | 'QUEUED' | 'FAILED' | 'UPLOADED'; assetId: string | null; startSec: number; endSec: number; trimStart: number; trimEnd: number }[];
  cues: SubtitleCue[]; voice: string | null; audioStatus: 'NONE' | 'CONFIG_REQUIRED'; renderStatus: 'NOT_RENDERED' | 'CONFIG_REQUIRED' | 'RENDERED';
  qaIssues: { at: number; text: string; severity: CheckResult }[]; createdAt: string;
}
export interface RenderJob { id: string; projectId: string; scene: string; status: 'QUEUED' | 'RUNNING' | 'FAILED' | 'SUCCEEDED' | 'PAUSED' | 'CANCELLED'; progress: number; estimateVnd: number; actualVnd: number | null; log: string[]; providerRef: string | null; createdAt: string }
export interface RepurposeRun { id: string; sourceItemId: string; sourceVersionId: string; outputs: { format: Format; count: number }[]; derivedItemIds: string[]; createdAt: string; status: 'SUCCEEDED' | 'PARTIAL'; failed: number }
export interface Clip { id: string; sourceAssetId: string; title: string; start: number; end: number; reason: string; keepsContext: boolean; crop: string; status: 'SUGGESTED' | 'EXPORTED_PROMPT' | 'QA_PENDING' }
export interface ExportJob { id: string; purpose: 'DRAFT' | 'READY' | 'AFFILIATE' | 'TIKTOK' | 'PROMPT_PACK' | 'REPORT'; versionIds: string[]; formats: string[]; manifest: unknown; createdAt: string; fileName: string; excluded: { id: string; reason: string }[] }
export interface Publication {
  id: string; itemId: string; versionId: string; approvedHash: string; channel: string; account: string; scheduledAt: string;
  status: PublishStatus; remoteUrl: string | null; idempotencyKey: string; attempts: { no: number; at: string; status: string; note: string }[];
  caption: string; alt: string; preflight: { check: string; ok: boolean; note: string }[]; createdAt: string;
}
export interface MetricRow {
  id: string; postId: string; publicationId: string | null; itemId: string | null; channel: string; date: string; views: number | null;
  reach: number | null; likes: number | null; comments: number | null; shares: number | null; saves: number | null; clicks: number | null;
  impressions: number | null; orders: number | null; orderIds: string[]; gmvVnd: number | null; refundVnd: number | null; feeVnd: number | null;
  cogsVnd: number | null; adsVnd: number | null; watchTimeAvg: number | null; durationSec: number | null; datasetVersion: string; demo: boolean; hour: number | null;
}
export interface ExperimentVariant { label: string; itemId: string | null; variable: string; sample: number | null; numerator: number | null; denominator: number | null }
export interface Experiment {
  id: string; name: string; hypothesis: string; primaryMetric: string; method: 'RANDOMIZED' | 'OBSERVATIONAL'; start: string; end: string;
  stopRule: string; minSample: number; status: 'DRAFT' | 'RUNNING' | 'INCONCLUSIVE' | 'WINNER_PROPOSED' | 'WINNER_CONFIRMED' | 'CLOSED';
  variants: ExperimentVariant[]; winner: string | null; winnerReason: string | null; baseline: string; createdAt: string;
}
export interface Recommendation { id: string; title: string; hypothesis: string; evidence: string; priority: 'HIGH' | 'MEDIUM' | 'LOW'; impact: string; effort: string; confidence: 'LOW' | 'MEDIUM' | 'HIGH'; status: 'OPEN' | 'TASKED' | 'DISMISSED'; dismissReason?: string; link: string }
export interface Briefing { id: string; dateKey: string; createdAt: string; priorities: { title: string; reason: string; link: string }[]; summary: string }
export interface ChatMessage { id: string; role: 'user' | 'assistant'; text: string; refs: string[]; actionDraft?: { label: string; link: string } }

export interface DB {
  schemaVersion: number;
  workspace: Workspace; members: Member[]; currentRole: Role; personas: Persona[]; pillars: Pillar[];
  products: Product[]; facts: ProductFact[]; evidence: Evidence[]; claimRules: ClaimRule[];
  dnaDocs: DnaDocument[]; dnaVersions: DnaVersion[]; research: ResearchItem[]; observations: Observation[]; imports: ImportBatch[];
  insights: Insight[]; decodes: DecodeRun[]; formulas: Formula[]; skills: SkillVersion[]; evalCases: EvalCase[];
  campaigns: Campaign[]; matrix: MatrixCell[]; briefs: Brief[]; calendar: CalendarItem[]; ideas: Idea[]; hooks: HookItem[];
  items: ContentItem[]; versions: ContentVersion[]; qa: QaReport[]; approvals: Approval[]; runs: Run[]; costs: CostEvent[];
  tasks: Task[]; notifications: Notification[]; audit: AuditEvent[]; integrations: Integration[]; assets: MediaAsset[];
  designs: DesignProject[]; templates: BrandTemplate[]; videos: VideoProject[]; renderJobs: RenderJob[]; repurposes: RepurposeRun[];
  clips: Clip[]; exports: ExportJob[]; publications: Publication[]; metrics: MetricRow[]; experiments: Experiment[];
  recommendations: Recommendation[]; briefings: Briefing[]; chat: ChatMessage[]; idempotency: Record<string, string>; seq: number;
}
