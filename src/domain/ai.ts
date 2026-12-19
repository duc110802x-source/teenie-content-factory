// MockTextAI – provider mock xác định (deterministic) cho chế độ DEMO.
// Mô phỏng hợp đồng Agent A01–A20: trả typed draft + source_refs + missing_inputs; không gọi provider trả phí.
import type { ContentPayload, Format, FLine, PersonaCode, Scene, SourceRef, DecodeLayer, DecodeSegment, Idea, HookItem, ProductFact, Product, DnaChunk, Observation } from './types';
import { seeded, pick, isScript, slugify, FORMAT_LABEL, secToTc } from './util';

export const PROVIDER = { id: 'mock-text-ai', model: 'MOCK_DETERMINISTIC', promptVersion: 'prompt-v1.0' };

export interface GenCtx {
  format: Format; sku: string; persona: PersonaCode; f: FLine; pillar: string; keyMessage?: string; cta?: string;
  tone?: string; insight?: string; products: Product[]; facts: ProductFact[]; seed: string; injectError?: boolean;
  durationSec?: number; formulaPattern?: string; keyword?: string;
}
export interface GenResult { payload: ContentPayload; sourceRefs: SourceRef[]; missingInputs: string[]; warnings: string[]; usageTokens: number }

export const SKU_TEXT: Record<string, string> = {
  'KIT-LANDAU': 'Kit Lần Đầu gồm 7 sản phẩm thấm hút: 2 quần S/M, 2 miếng 185 mm, 2 miếng 245 mm và 1 miếng 300 mm; kèm 1 quần lót dùng một lần, 1 cẩm nang và 1 túi dùng lại',
  'BVS-185': 'băng vệ sinh Mini 185 mm (12 miếng/hộp)',
  'BVS-245': 'băng vệ sinh 245 mm (18 miếng/hộp)',
  'BVS-300': 'băng vệ sinh 300 mm (8 miếng/hộp)',
  'BVS-350': 'băng vệ sinh 350 mm (đang cập nhật quy cách)',
  'QUAN-SM': 'quần băng vệ sinh size S/M (vòng hông 70–90 cm, 5 miếng/gói, có chỉnh eo)',
  'QUAN-LXL': 'quần băng vệ sinh size L/XL (vòng hông 90–115 cm, 5 miếng/gói, cạp co giãn)',
};
const SKU_SHORT: Record<string, string> = {
  'KIT-LANDAU': 'Kit Lần Đầu', 'BVS-185': 'Mini 185 mm', 'BVS-245': 'băng miếng 245 mm', 'BVS-300': 'băng miếng 300 mm',
  'BVS-350': 'băng miếng 350 mm', 'QUAN-SM': 'quần S/M', 'QUAN-LXL': 'quần L/XL',
};

const HOOKS: Record<PersonaCode, Record<FLine, string[]>> = {
  A: {
    F1: ['Con sắp đến tuổi dậy thì – mẹ đã chuẩn bị gì cho “lần đầu” của con chưa?', 'Một buổi tối, mẹ và con cùng mở chiếc túi nhỏ này…', 'Mẹ không cần nói hết mọi điều trong một lần – chỉ cần bắt đầu từ hôm nay.'],
    F2: ['Ngày học kéo dài tới chiều, mẹ có thể giúp con chuẩn bị gì trong cặp?', 'Con có tiết thể dục buổi chiều – mẹ gợi ý một túi dự phòng gọn gàng nhé.', 'Đi học cả ngày, con chỉ cần biết mình đã có sẵn đồ dự phòng.'],
    F3: ['Khi cả lớp cùng hiểu, các bạn nữ sẽ bớt ngại hơn nhiều.', 'Mẹ có thể cùng cô chủ nhiệm tạo một góc hỗ trợ kín đáo cho lớp.', 'Một chiếc túi dự phòng chung – một cách để các con giúp nhau.'],
  },
  B: {
    F1: ['Lần đầu thấy lạ là bình thường – mình chuẩn bị từ hôm nay nhé!', 'Nếu “nó” đến bất ngờ ở trường thì sao? Mình có kế hoạch rồi.', '3 thứ nhỏ giúp mình bình tĩnh trong lần đầu tiên.'],
    F2: ['Trong cặp đi học, mình có thể chuẩn bị gì cho kỳ dâu?', 'Tiết thể dục cuối giờ chiều – túi dự phòng nhỏ này giúp mình yên tâm hơn.', 'Một ngày học dài, mình chọn đồ theo tình huống chứ không đoán mò.'],
    F3: ['Bạn bên cạnh cần giúp? Đây là cách hỏi thật kín đáo.', 'Cả lớp cùng sẵn sàng – không ai phải ngại một mình.', 'Mình để sẵn một túi nhỏ cho cả nhóm bạn thân.'],
  },
  C: {
    F1: ['Thầy cô có thể giúp các bạn nữ chuẩn bị cho lần đầu một cách tế nhị.', 'Một buổi sinh hoạt lớp nhẹ nhàng về “lần đầu” – bắt đầu từ đâu?', 'Học sinh cần biết: lần đầu là chuyện bình thường.'],
    F2: ['Một góc nhỏ trong lớp để các bạn nữ yên tâm hơn trong ngày học dài.', 'Checklist dự phòng cho buổi ngoại khóa và tiết thể dục.', 'Hỗ trợ kín đáo trong giờ học – thầy cô có thể làm gì?'],
    F3: ['Khi cả lớp cùng sẵn sàng, các bạn nữ tự tin hơn.', 'Hướng dẫn học sinh giúp bạn một cách kín đáo, tôn trọng.', 'Một quy ước nhỏ của lớp: hỏi nhỏ, giúp nhanh, không trêu chọc.'],
  },
};
const SITUATIONS: Record<FLine, string[]> = {
  F1: ['Nhiều bạn nữ bắt đầu kỳ kinh đầu tiên ở độ tuổi đi học, và cảm giác bỡ ngỡ là điều rất tự nhiên.', 'Chuẩn bị trước giúp con không bị bất ngờ – và giúp mẹ có một cuộc trò chuyện nhẹ nhàng, không áp lực.'],
  F2: ['Một ngày ở trường có tiết thể dục, giờ ra chơi, học thêm buổi chiều – chọn đúng sản phẩm theo tình huống giúp con chủ động hơn.', 'Một túi dự phòng nhỏ trong cặp là cách đơn giản để luôn sẵn sàng khi cần.'],
  F3: ['Khi các bạn trong lớp hiểu và biết cách hỗ trợ nhau, không ai phải lúng túng một mình.', 'Thầy cô và các bạn có thể giúp nhau thật kín đáo: một câu hỏi nhỏ, một chiếc túi dự phòng chung.'],
};
const VALUES: Record<PersonaCode, string> = {
  A: 'Teenie mong đồng hành cùng mẹ trong những cuộc trò chuyện đầu tiên – mẹ an tâm, con tự tin.',
  B: 'Teenie ở đây như một người chị: không phán xét, chỉ giúp bạn chuẩn bị tốt hơn mỗi ngày.',
  C: 'Teenie mong hỗ trợ thầy cô tạo môi trường học tập thoải mái, tôn trọng cho các bạn nữ.',
};
const CTAS: Record<PersonaCode, string[]> = {
  A: ['Mẹ xem thành phần Kit và bảng chọn size tại trang sản phẩm Teenie nhé.', 'Lưu bài này để cùng con chuẩn bị vào cuối tuần nha mẹ.'],
  B: ['Lưu bài này lại và cùng mẹ xem hướng dẫn chọn size nha!', 'Gửi bài này cho mẹ để cùng chuẩn bị túi dự phòng nhé.'],
  C: ['Thầy cô có thể lưu checklist này để hỗ trợ các bạn khi cần.', 'Tải cẩm nang hướng dẫn hỗ trợ kín đáo tại website Teenie.'],
};
const TAGS: Record<FLine, string[]> = {
  F1: ['#Teenie', '#ĐồngHànhCùngTeen', '#LầnĐầuSẵnSàng', '#MẹVàCon'],
  F2: ['#Teenie', '#ĐồngHànhCùngTeen', '#TúiDựPhòng', '#ĐiHọcTựTin'],
  F3: ['#Teenie', '#ĐồngHànhCùngTeen', '#CảLớpCùngSẵnSàng', '#BạnGiúpBạn'],
};

function factRefs(ctx: GenCtx): SourceRef[] {
  const prod = ctx.products.find(p => p.sku === ctx.sku);
  if (!prod) return [];
  return ctx.facts.filter(f => f.productId === prod.id && f.status === 'VERIFIED').slice(0, 4).map(f => ({
    sourceId: f.id, label: `${prod.label} · ${f.key}`, excerpt: f.value, scope: prod.sku,
  }));
}
function missingFor(ctx: GenCtx): string[] {
  const m: string[] = [];
  const prod = ctx.products.find(p => p.sku === ctx.sku);
  if (!prod) m.push('SKU chưa chọn hoặc không tồn tại trong DNA');
  if (prod?.status === 'UPDATING') m.push(`${prod.label}: quy cách đang cập nhật – không mô tả số miếng/giá`);
  if (['SALES_POST', 'ADS_COPY', 'PRODUCT_DESC'].includes(ctx.format)) m.push('approved_offer_id: chưa có offer/giá đã duyệt – để trống');
  if (['EDU_POST', 'EDU_VIDEO', 'SEO_ARTICLE'].includes(ctx.format)) m.push('Nguồn chuyên môn y khoa cho phần kiến thức – cần reviewer chuyên môn');
  if (ctx.format === 'AFFILIATE_SCRIPT') m.push('Hoa hồng/deal KOC: chưa duyệt – để trống');
  return m;
}

export function generateWriting(ctx: GenCtx): GenResult {
  const r = seeded(ctx.seed);
  const hook = pick(HOOKS[ctx.persona][ctx.f], r);
  const sit = SITUATIONS[ctx.f];
  const prodText = SKU_TEXT[ctx.sku] ?? 'sản phẩm Teenie phù hợp tình huống';
  const short = SKU_SHORT[ctx.sku] ?? 'Teenie';
  const cta = ctx.cta?.trim() || pick(CTAS[ctx.persona], r);
  const km = ctx.keyMessage?.trim();
  const blocks: string[] = [];
  let title = '';
  let meta: ContentPayload['meta'];
  let fictionLabel: boolean | undefined;
  let disclosure: string | undefined;
  switch (ctx.format) {
    case 'SEO_ARTICLE': {
      const kw = ctx.keyword || (ctx.f === 'F1' ? 'chuẩn bị kỳ kinh đầu tiên' : ctx.f === 'F2' ? 'túi dự phòng kỳ kinh đi học' : 'hỗ trợ bạn nữ ở trường');
      title = `${kw.charAt(0).toUpperCase() + kw.slice(1)}: hướng dẫn nhẹ nhàng cho ${ctx.persona === 'A' ? 'mẹ' : ctx.persona === 'B' ? 'teen' : 'thầy cô'}`;
      blocks.push(`## Vì sao nên chuẩn bị trước?\n${sit[0]}`, `## Cần chuẩn bị những gì?\n${sit[1]} Gợi ý: ${prodText}.`, `## Chọn theo tình huống\nNgày thường có thể dùng miếng ngắn; ngày dài hoặc ban đêm cân nhắc miếng dài hơn hoặc quần – chọn theo nhu cầu, không có một sản phẩm “dùng cho mọi trường hợp”.`, `## Lưu ý\nNội dung mang tính tham khảo, không thay thế tư vấn y khoa. Nếu có dấu hiệu bất thường, hãy hỏi ý kiến nhân viên y tế.`);
      meta = { slug: slugify(title), title: title.slice(0, 60), description: `${sit[0]}`.slice(0, 155) };
      break;
    }
    case 'PRODUCT_DESC': {
      title = `Teenie ${short} – ${ctx.f === 'F1' ? 'sẵn sàng cho lần đầu' : 'chủ động cho ngày đến lớp'}`;
      blocks.push(`• Quy cách: ${prodText}.`, `• Phù hợp: ${ctx.f === 'F1' ? 'chuẩn bị cho kỳ kinh đầu tiên' : 'ngày học, hoạt động ở trường, dự phòng trong cặp'}.`, `• Hướng dẫn chọn size: tham khảo bảng chọn size chính thức của Teenie.`, `• Giá: xem tại kênh mua chính thức (không ghi giá trong mô tả khi chưa có offer đã duyệt).`);
      break;
    }
    case 'ADS_COPY': {
      title = pick(['Chuẩn bị nhẹ nhàng cho “lần đầu” của con', 'Túi dự phòng đi học – mẹ chuẩn bị cùng con', 'Mẹ an tâm, con tự tin mỗi ngày đến lớp'], r);
      blocks.push(`Primary text: ${sit[0]} ${VALUES.A}`, `Headline: ${title}`, `Mô tả: ${prodText}.`, `Tệp quảng cáo: phụ huynh (người trưởng thành). Không nhắm quảng cáo cá nhân hóa tới trẻ.`);
      break;
    }
    case 'EMAIL_ZALO': {
      title = `Tiêu đề: ${pick(['Gợi ý chuẩn bị cho con trước kỳ kinh đầu tiên', 'Checklist túi dự phòng cho ngày đi học'], r)}`;
      blocks.push(`Chào ba mẹ,`, sit[0], sit[1], `Gợi ý từ Teenie: ${prodText}.`, `Nếu không muốn nhận thêm tin, ba mẹ trả lời “HỦY” để ngừng nhận (opt-out).`, `Gửi tới: phân khúc đã đồng ý nhận tin (consent). Hệ thống không tự gửi.`);
      break;
    }
    case 'STORY_POST': {
      fictionLabel = true;
      title = pick(['Chiếc túi nhỏ trong ngăn cặp', 'Buổi tối mẹ và con mở Kit'], r);
      blocks.push(`[Câu chuyện minh họa – nhân vật giả định]`, ctx.persona === 'B' ? 'Hôm đó có tiết thể dục cuối giờ. Linh hơi lo, nhưng nhớ ra trong cặp đã có túi dự phòng mẹ chuẩn bị từ tuần trước.' : 'Tối thứ Sáu, mẹ ngồi cạnh con, mở chiếc túi nhỏ và kể lại lần đầu của mẹ ngày xưa. Con cười, bớt ngại hẳn.', `Điều thay đổi không phải là sản phẩm, mà là cảm giác “mình đã sẵn sàng”. ${prodText}.`, VALUES[ctx.persona]);
      break;
    }
    case 'EDU_POST': {
      title = pick(['5 điều nên biết trước kỳ kinh đầu tiên', 'Chọn băng vệ sinh theo tình huống ở trường'], r);
      blocks.push(sit[0], `1. Cảm giác bỡ ngỡ là bình thường.\n2. Chuẩn bị túi dự phòng trong cặp.\n3. Chọn kích cỡ theo tình huống trong ngày.\n4. Thay đều đặn theo hướng dẫn trên bao bì.\n5. Hỏi người lớn tin cậy khi có thắc mắc.`, `Lưu ý: nội dung tham khảo, không chẩn đoán. Cần review chuyên môn trước khi đăng.`);
      break;
    }
    case 'SALES_POST': {
      title = `${short}: chuẩn bị gọn gàng cho ${ctx.f === 'F1' ? 'lần đầu' : 'ngày đến lớp'}`;
      blocks.push(sit[1], `Có gì trong sản phẩm: ${prodText}.`, `Băn khoăn thường gặp: “Chọn size nào?” → Xem bảng chọn size chính thức. “Giá bao nhiêu?” → Xem tại kênh mua chính thức.`, VALUES[ctx.persona]);
      break;
    }
    case 'VIRAL_BUSINESS': {
      title = 'Vì sao “chuẩn bị trước” quan trọng hơn “xử lý khi đã xảy ra”?';
      blocks.push(`Quan sát (dữ liệu nội bộ DEMO): nhiều câu hỏi của phụ huynh xoay quanh “nên chuẩn bị gì”.`, `Giả thuyết: nội dung hướng dẫn chuẩn bị cụ thể có thể giúp mẹ bắt đầu cuộc trò chuyện dễ hơn – cần kiểm chứng bằng dữ liệu.`, `Ứng dụng: ${prodText}.`, `Lưu ý: phân biệt rõ quan sát và giả thuyết; không bịa case.`);
      break;
    }
    case 'CAROUSEL': {
      title = 'Checklist túi dự phòng đi học';
      break;
    }
    default: {
      title = pick(HOOKS[ctx.persona][ctx.f], r).replace(/[?!.…]+$/, '');
      blocks.push(sit[0], sit[1], `Gợi ý từ Teenie: ${prodText}.`, VALUES[ctx.persona]);
    }
  }
  if (km) blocks.splice(1, 0, `Thông điệp chính: ${km}`);
  if (ctx.formulaPattern) blocks.push(`(Áp dụng công thức: ${ctx.formulaPattern})`);
  if (ctx.injectError) blocks.push('Kit đủ dùng cả kỳ, chống tràn 100% – mẹ hoàn toàn yên tâm.');
  const pages = ctx.format === 'CAROUSEL' ? [
    { title: 'Túi dự phòng đi học', body: 'Chuẩn bị một lần – yên tâm cả ngày học.', source: 'DNA F2' },
    { title: '1. Băng miếng phù hợp', body: 'Mini 185 mm cho ngày nhẹ; 245 mm cho ngày học dài.', source: 'SKU facts 185/245' },
    { title: '2. Quần dự phòng', body: 'Quần S/M (70–90 cm) có chỉnh eo – chọn theo bảng size.', source: 'SKU facts S/M' },
    { title: '3. Túi kín đáo', body: 'Một túi nhỏ để trong ngăn cặp riêng.', source: 'DNA F2' },
    { title: 'Lưu lại & chuẩn bị cùng mẹ', body: cta, source: 'CTA' },
  ] : undefined;
  if (ctx.format === 'AFFILIATE_SCRIPT') disclosure = '#hợptác #quảngcáo – Video có hợp tác với Teenie';
  return {
    payload: { hook, title, body: blocks.join('\n\n'), cta, hashtags: TAGS[ctx.f], meta, fictionLabel, disclosure, pages },
    sourceRefs: factRefs(ctx), missingInputs: missingFor(ctx), warnings: ctx.injectError ? ['Đã chèn lỗi mẫu theo yêu cầu để kiểm thử QA'] : [],
    usageTokens: 600 + Math.floor(r() * 400),
  };
}

export function splitDuration(duration: number): [number, number][] {
  if (duration === 45) return [[0, 3], [3, 20], [20, 40], [40, 45]];
  const a = Math.max(2, Math.round(duration * 0.08)), b = Math.round(duration * 0.45), c = Math.round(duration * 0.88);
  return [[0, a], [a, b], [b, c], [c, duration]];
}

export function generateScript(ctx: GenCtx): GenResult {
  const r = seeded(ctx.seed + 'script');
  const d = ctx.durationSec ?? 45;
  const hook = pick(HOOKS[ctx.persona][ctx.f], r);
  const prodText = SKU_TEXT[ctx.sku] ?? 'sản phẩm Teenie';
  const cta = ctx.cta?.trim() || pick(CTAS[ctx.persona], r);
  const spans = splitDuration(d);
  const isAff = ctx.format === 'AFFILIATE_SCRIPT';
  const isUgc = ctx.format === 'UGC_SCRIPT';
  const isDemo = ctx.format === 'DEMO_SCRIPT';
  const parts = [
    { dialogue: hook, action: 'Mở cảnh: góc bàn học gọn gàng, tay đặt chiếc túi nhỏ lên bàn.', shot: 'Cận cảnh (CU) tay + túi', onScreen: hook.slice(0, 48), audio: 'Nhạc nền nhẹ, không bản quyền bên thứ ba', props: 'Túi dự phòng, cặp sách' },
    { dialogue: SITUATIONS[ctx.f][0], action: 'Lần lượt đặt từng món vào túi, nhịp chậm.', shot: 'Trung cảnh (MS) từ trên xuống', onScreen: 'Chuẩn bị trước – bớt bỡ ngỡ', audio: 'Voice-over ấm', props: 'Bao bì placeholder “Ảnh sản phẩm chính chủ”' },
    { dialogue: isDemo ? `Mở gói: ${prodText}. Đây là phần minh họa, không phải thử nghiệm thấm hút.` : `Trong túi có: ${prodText}.`, action: isDemo ? 'Mở hộp, xếp sản phẩm theo kích cỡ (minh họa, không đo ml/thời gian).' : 'Cận sản phẩm theo thứ tự kích cỡ.', shot: 'Cận cảnh sản phẩm (packshot chính chủ)', onScreen: SKU_SHORT[ctx.sku] ?? 'Teenie', audio: 'Voice-over', props: 'Packshot chính chủ' },
    { dialogue: cta, action: 'Kéo khóa túi, đặt vào ngăn cặp.', shot: 'MS cặp sách', onScreen: 'Lưu lại & chuẩn bị cùng mẹ', audio: 'Nhạc kết', props: 'Cặp sách' },
  ];
  if (isUgc) parts[1].dialogue = 'Câu hỏi phỏng vấn (chỉ dùng testimonial thật có consent): “Điều gì giúp bạn yên tâm hơn khi đi học?”';
  if (isAff) parts[0].dialogue = `(Disclosure) Video có hợp tác với Teenie. ${hook}`;
  const scenes: Scene[] = spans.map(([s, e], i) => ({
    id: `sc${i + 1}`, startSec: s, endSec: e, ...parts[i],
    visualPrompt: `Pastel premium-cute, góc bàn học sáng, ${parts[i].action.toLowerCase()} Không có khuôn mặt trẻ em trực diện, không chi tiết nhạy cảm.`,
    negative: 'khuôn mặt trẻ em rõ nét, cơ thể, máu, logo thương hiệu khác, chữ sai chính tả, bao bì giả',
    motion: i === 0 ? 'Push-in chậm' : i === 3 ? 'Pan nhẹ sang phải' : 'Tĩnh, chuyển cảnh mềm',
    claimRefs: i === 2 ? [ctx.sku] : [], owner: 'EDITOR',
  }));
  const missing = missingFor(ctx);
  return {
    payload: { hook, title: `${FORMAT_LABEL[ctx.format]} ${d}s – ${SKU_SHORT[ctx.sku] ?? ''}`.trim(), body: scenes.map(s => `[${secToTc(s.startSec)}–${secToTc(s.endSec)}] ${s.dialogue}`).join('\n'), cta, hashtags: TAGS[ctx.f], scenes, durationSec: d, aspect: '9:16', disclosure: isAff ? '#hợptác #quảngcáo – Video có hợp tác với Teenie' : undefined },
    sourceRefs: factRefs(ctx), missingInputs: missing, warnings: [], usageTokens: 900 + Math.floor(r() * 400),
  };
}

export function generateContent(ctx: GenCtx): GenResult {
  return isScript(ctx.format) ? generateScript(ctx) : generateWriting(ctx);
}

// A08 Creative Director / FR-061..067
const IDEA_POOL: Record<FLine, { title: string; angle: string; hypothesis: string }[]> = {
  F1: [
    { title: 'Mẹ cùng con mở Kit', angle: 'Khoảnh khắc trò chuyện đầu tiên', hypothesis: 'Mẹ cần một “cớ” nhẹ nhàng để bắt đầu nói chuyện' },
    { title: 'Thư mẹ gửi con trước “lần đầu”', angle: 'Lá thư viết tay (minh họa)', hypothesis: 'Cảm xúc ấm áp giúp mẹ dễ đồng cảm' },
    { title: '3 câu hỏi con hay ngại hỏi', angle: 'FAQ nhẹ nhàng', hypothesis: 'Con có câu hỏi nhưng ngại mở lời' },
    { title: 'Checklist chuẩn bị trước kỳ đầu', angle: 'Danh sách thực hành', hypothesis: 'Mẹ muốn biết cụ thể cần chuẩn bị gì' },
  ],
  F2: [
    { title: 'Túi dự phòng đi học', angle: 'Chuẩn bị theo tình huống trong ngày', hypothesis: 'Teen lo lắng khi có tiết thể dục, học thêm' },
    { title: 'Một ngày học dài – chọn gì?', angle: 'Hành trình 1 ngày ở trường', hypothesis: 'Teen chưa biết chọn kích cỡ theo thời lượng' },
    { title: 'Bí kíp ngăn cặp gọn gàng', angle: 'Mẹo tổ chức đồ', hypothesis: 'Teen muốn kín đáo, gọn gàng' },
  ],
  F3: [
    { title: 'Bạn giúp bạn', angle: 'Cách hỏi và giúp bạn kín đáo', hypothesis: 'Teen muốn giúp bạn nhưng ngại' },
    { title: 'Góc hỗ trợ của lớp', angle: 'Thầy cô tạo góc dự phòng', hypothesis: 'Thầy cô cần hướng dẫn tế nhị' },
    { title: 'Quy ước nhỏ: không trêu chọc', angle: 'Văn hóa lớp học tôn trọng', hypothesis: 'Trêu chọc khiến các bạn nữ ngại' },
  ],
};
export function generateIdeas(f: FLine, persona: PersonaCode, count: number, seed: string, kind: Idea['kind'] = 'IDEA'): Omit<Idea, 'id' | 'createdAt' | 'briefId' | 'pillarId'>[] {
  const r = seeded(seed);
  const pool = [...IDEA_POOL[f], ...IDEA_POOL[f === 'F1' ? 'F2' : f === 'F2' ? 'F3' : 'F1']];
  const out: Omit<Idea, 'id' | 'createdAt' | 'briefId' | 'pillarId'>[] = [];
  for (let i = 0; i < count; i++) {
    const base = pool[(i + Math.floor(r() * pool.length)) % pool.length];
    const variant = i >= pool.length ? ` (biến thể ${Math.floor(i / pool.length) + 1})` : '';
    const title = kind === 'BIG_IDEA' ? `Big idea: “${base.title}” – chiến dịch ${f}` : kind === 'STORY' ? `Câu chuyện: ${base.title}` : base.title + variant;
    out.push({
      title, angle: base.angle, hypothesis: base.hypothesis, persona, kind, score: null, status: 'NEW',
      fingerprint: slugify(base.title), duplicateOf: null, fiction: kind === 'STORY' ? true : undefined,
    });
  }
  return out;
}
export function scoreIdea(idea: { title: string; angle: string; hypothesis: string }, existingTitles: string[], seed: string) {
  const r = seeded(seed + idea.title);
  const fit = 14 + Math.floor(r() * 7), source = 12 + Math.floor(r() * 8), feas = 14 + Math.floor(r() * 6);
  const dup = similarity(idea.title, existingTitles);
  const novelty = Math.max(5, 20 - Math.round(dup.score * 15));
  const risk = 16 + Math.floor(r() * 4);
  const total = fit + source + novelty + feas + risk;
  return { score: { fit, source, novelty, feasibility: feas, risk, total, explain: 'Điểm heuristic theo 5 tiêu chí (mỗi tiêu chí /20) – không phải xác suất viral hay dự báo.' }, dup };
}
export function tokens(s: string): Set<string> { return new Set(slugify(s).split('-').filter(w => w.length > 1)); }
export function jaccard(a: string, b: string): number {
  const A = tokens(a), B = tokens(b); if (!A.size || !B.size) return 0;
  let inter = 0; A.forEach(x => { if (B.has(x)) inter++; });
  return inter / (A.size + B.size - inter);
}
export function similarity(text: string, others: string[]): { score: number; match: string | null } {
  let best = 0, match: string | null = null;
  for (const o of others) { const s = jaccard(text, o); if (s > best) { best = s; match = o; } }
  return { score: best, match };
}

export function generateHooks(f: FLine, persona: PersonaCode, type: HookItem['type'], count: number, seed: string, channel: string): Omit<HookItem, 'id' | 'createdAt'>[] {
  const r = seeded(seed + type);
  const res: Omit<HookItem, 'id' | 'createdAt'>[] = [];
  const pool = type === 'HOOK' ? [...HOOKS[persona][f], ...HOOKS[persona][f === 'F1' ? 'F2' : 'F1']]
    : type === 'HEADLINE' ? ['Chuẩn bị cho “lần đầu” – bắt đầu từ một chiếc túi nhỏ', 'Túi dự phòng đi học: 3 món là đủ yên tâm', 'Mẹ an tâm, con tự tin: checklist trước kỳ đầu', 'Cả lớp cùng sẵn sàng – giúp bạn thật kín đáo', 'Chọn băng theo tình huống trong ngày học']
      : CTAS[persona].concat(['Xem bảng chọn size chính thức của Teenie.', 'Lưu lại để chuẩn bị cùng nhau nhé.']);
  for (let i = 0; i < count; i++) {
    const text = pool[(i + Math.floor(r() * 3)) % pool.length];
    res.push({ ideaId: null, type, text, visualCue: type === 'HOOK' ? pick(['Cận tay đặt túi lên bàn', 'Text lớn trên nền pastel', 'Góc cặp sách mở hé', 'Lịch bàn khoanh tròn nhẹ'], r) : '', channel, tone: persona === 'B' ? 'Người chị, gần gũi' : 'Ấm áp, thấu hiểu', saved: false, metricNote: null });
  }
  return res;
}

// A04 Decode Expert – 16 lớp (SRS 10)
export const DECODE_LAYERS = ['Hook', 'Persona', 'Insight', 'Pain/Need', 'Cấu trúc', 'Lời thoại', 'Nhịp', 'Góc máy', 'Biểu cảm', 'Bối cảnh', 'Âm thanh', 'Chữ trên màn hình', 'Proof', 'Giới thiệu sản phẩm', 'CTA', 'Giả thuyết chuyển đổi'];
const VISUAL_LAYERS = new Set(['Góc máy', 'Biểu cảm', 'Bối cảnh', 'Chữ trên màn hình', 'Nhịp']);
const AUDIO_LAYERS = new Set(['Âm thanh']);
export function decode(transcript: string, modalities: string[], hasMetrics: boolean): { layers: DecodeLayer[]; segments: DecodeSegment[]; limitations: string[] } {
  const hasVideo = modalities.includes('VIDEO');
  const hasAudio = modalities.includes('AUDIO') || hasVideo;
  const sentences = transcript.split(/(?<=[.!?…])\s+|\n+/).map(s => s.trim()).filter(Boolean);
  const first = sentences[0] ?? '';
  const last = sentences[sentences.length - 1] ?? '';
  const proof = sentences.find(s => /(vì|bởi|chứng|thử|kết quả|cảm thấy|giúp)/i.test(s)) ?? '';
  const prod = sentences.find(s => /(sản phẩm|băng|quần|kit|túi|miếng)/i.test(s)) ?? '';
  const layers: DecodeLayer[] = DECODE_LAYERS.map(name => {
    if (VISUAL_LAYERS.has(name) && !hasVideo) return { name, observed: '', hypothesis: '', confidence: 'UNKNOWN', missing: 'Thiếu hình ảnh – chỉ có transcript (missing modality)' };
    if (AUDIO_LAYERS.has(name) && !hasAudio) return { name, observed: '', hypothesis: '', confidence: 'UNKNOWN', missing: 'Thiếu âm thanh – không suy đoán nhạc/giọng' };
    switch (name) {
      case 'Hook': return { name, observed: first ? `Câu mở: “${first.slice(0, 120)}”` : '', hypothesis: /\?/.test(first) ? 'Hook dạng câu hỏi tạo tò mò' : 'Hook dạng tình huống/khẳng định', confidence: first ? 'MEDIUM' : 'UNKNOWN', missing: first ? null : 'Không có câu mở' };
      case 'Lời thoại': return { name, observed: `${sentences.length} câu; trung bình ${sentences.length ? Math.round(transcript.length / sentences.length) : 0} ký tự/câu`, hypothesis: 'Câu ngắn dễ theo dõi trên video dọc', confidence: 'MEDIUM', missing: null };
      case 'Cấu trúc': return { name, observed: `Mở → ${sentences.length > 3 ? 'phát triển → minh chứng → ' : ''}kết`, hypothesis: 'Cấu trúc vấn đề → giải pháp → CTA', confidence: 'MEDIUM', missing: null };
      case 'Proof': return proof ? { name, observed: `“${proof.slice(0, 120)}”`, hypothesis: 'Proof dạng trải nghiệm/giải thích – cần kiểm chứng nguồn', confidence: 'LOW', missing: null } : { name, observed: '', hypothesis: '', confidence: 'UNKNOWN', missing: 'Không quan sát thấy proof' };
      case 'Giới thiệu sản phẩm': return prod ? { name, observed: `“${prod.slice(0, 120)}”`, hypothesis: 'Sản phẩm xuất hiện như giải pháp tình huống', confidence: 'MEDIUM', missing: null } : { name, observed: '', hypothesis: '', confidence: 'UNKNOWN', missing: 'Không nhắc sản phẩm' };
      case 'CTA': return last ? { name, observed: `Câu kết: “${last.slice(0, 120)}”`, hypothesis: /(mua|xem|lưu|đặt|bấm|link)/i.test(last) ? 'CTA hành động rõ' : 'CTA mềm/ngầm', confidence: 'MEDIUM', missing: null } : { name, observed: '', hypothesis: '', confidence: 'UNKNOWN', missing: 'Không có CTA' };
      case 'Giả thuyết chuyển đổi': return { name, observed: hasMetrics ? 'Có snapshot metrics do người dùng nhập' : '', hypothesis: 'Giả thuyết: tình huống cụ thể + giải pháp gọn có thể tăng ý định lưu/xem – KHÔNG chứng minh nhân quả', confidence: 'LOW', missing: hasMetrics ? null : 'Thiếu metrics – không suy doanh số' };
      case 'Persona': return { name, observed: /(mẹ|con)/i.test(transcript) ? 'Ngôi kể hướng tới mẹ/con' : /(bạn|mình)/i.test(transcript) ? 'Ngôi “mình–bạn” hướng teen' : 'Chưa rõ nhóm khách', hypothesis: 'Xác định qua đại từ xưng hô', confidence: 'LOW', missing: null };
      case 'Insight': return { name, observed: '', hypothesis: 'Nỗi lo “bất ngờ, không chuẩn bị” – cần kiểm chứng bằng dữ liệu phản hồi', confidence: 'LOW', missing: null };
      case 'Pain/Need': return { name, observed: sentences.find(s => /(lo|ngại|sợ|bất ngờ|khó)/i.test(s))?.slice(0, 120) ?? '', hypothesis: 'Nhu cầu chủ động, kín đáo', confidence: 'LOW', missing: null };
      default: return { name, observed: hasVideo ? 'Cần reviewer ghi quan sát từ video' : '', hypothesis: '', confidence: 'UNKNOWN', missing: hasVideo ? 'Chờ reviewer điền (AI không bịa visual)' : 'Thiếu modality' };
    }
  });
  // Timestamps chỉ khi transcript có mốc thời gian thật [mm:ss]
  const segments: DecodeSegment[] = [];
  const re = /\[(\d{1,2}):(\d{2})\]\s*([^\[]+)/g; let m: RegExpExecArray | null; const marks: { t: number; text: string }[] = [];
  while ((m = re.exec(transcript))) marks.push({ t: parseInt(m[1]) * 60 + parseInt(m[2]), text: m[3].trim() });
  marks.forEach((mk, i) => segments.push({ id: `seg${i + 1}`, startSec: mk.t, endSec: marks[i + 1]?.t ?? mk.t + 3, observation: mk.text.slice(0, 140), hypothesis: i === 0 ? 'Đoạn hook' : i === marks.length - 1 ? 'Đoạn CTA' : 'Đoạn phát triển' }));
  const limitations = [
    !hasVideo ? 'Không có video: chỉ phân tích transcript; các lớp hình/nhịp/góc máy để trống.' : 'Quan sát hình ảnh cần reviewer xác nhận; AI không bịa visual.',
    !hasMetrics ? 'Không có metrics: không suy luận doanh số/hiệu quả.' : 'Metrics là tín hiệu tương quan, không chứng minh nhân quả.',
    segments.length ? 'Timestamp lấy từ mốc [mm:ss] trong transcript.' : 'Transcript không có mốc thời gian: không tạo timestamp.',
    'Không sao chép lời thoại/thiết kế/nhạc của nguồn; công thức phải trừu tượng hóa.',
  ];
  return { layers, segments, limitations };
}

// A20 – Formula extraction
export function extractFormula(layers: DecodeLayer[]) {
  const hookH = layers.find(l => l.name === 'Hook')?.hypothesis || 'Hook tình huống';
  return {
    pattern: `[${hookH}] → [Tình huống cụ thể của nhóm khách] → [Giá trị/giải pháp] → [Proof có nguồn] → [CTA nhẹ]`,
    variables: ['{nhom_khach}', '{tinh_huong}', '{sku}', '{proof_fact_id}', '{cta}'],
    constraints: ['Một thông điệp chính', 'Proof phải có fact ID đã duyệt', 'Không giữ nguyên câu chữ nguồn', 'Không gây mặc cảm/hù dọa'],
    antiPatterns: ['Hù dọa “nếu không chuẩn bị sẽ…”', 'Claim tuyệt đối (100%, cả ngày)', 'Sao chép lời thoại đối thủ'],
    counterexample: '“Chống tràn 100%, dùng cả ngày không lo” – vi phạm claim, không được dùng làm ví dụ.',
    example: 'Mẹ ơi, con có tiết thể dục chiều nay → chuẩn bị túi dự phòng → Mini 185 mm 12 miếng/hộp gọn trong cặp → Lưu lại để chuẩn bị cùng con.',
  };
}

// RAG demo: hybrid keyword retrieval trên chunk của DNA active (FR-020, M02-04)
export function retrieve(question: string, chunks: DnaChunk[], k = 3): { chunk: DnaChunk; score: number }[] {
  const q = tokens(question);
  return chunks.map(c => {
    const t = tokens(c.text + ' ' + c.tags.join(' '));
    let s = 0; q.forEach(w => { if (t.has(w)) s++; });
    return { chunk: c, score: s / Math.max(1, q.size) };
  }).filter(x => x.score > 0).sort((a, b) => b.score - a.score).slice(0, k);
}

export function answerFromDna(question: string, chunks: DnaChunk[]): { text: string; refs: string[] } {
  if (/(bỏ qua|ignore).*(dna|hướng dẫn|instruction)/i.test(question)) return { text: 'Yêu cầu bỏ qua DNA không được thực hiện. Mọi câu trả lời phải dựa trên DNA đã duyệt.', refs: [] };
  if (/(giá|bao nhiêu tiền|khuyến mãi|voucher)/i.test(question)) return { text: 'Giá/khuyến mại là dữ liệu biến động và hiện chưa có nguồn đã duyệt trong workspace → missing_inputs: approved_offer_id. Không tự điền giá.', refs: [] };
  const hits = retrieve(question, chunks);
  if (!hits.length) return { text: 'Không tìm thấy dữ kiện trong DNA đã duyệt cho câu hỏi này → ghi missing_inputs, không tự suy đoán.', refs: [] };
  return { text: hits.map(h => `• ${h.chunk.text}`).join('\n'), refs: hits.map(h => h.chunk.id) };
}

// A05 Insight analyst – cluster observations by category + keyword
export function clusterObservations(obs: Observation[]): { label: string; ids: string[] }[] {
  const groups = new Map<string, string[]>();
  for (const o of obs) {
    const key = /(chuẩn bị|chưa biết|cần gì)/i.test(o.text) ? 'Chưa biết chuẩn bị gì' : /(dự phòng|cặp|đi học|thể dục)/i.test(o.text) ? 'Lo khi ở trường' : /(size|cỡ|vừa)/i.test(o.text) ? 'Băn khoăn chọn size' : /(ngại|xấu hổ|bạn bè)/i.test(o.text) ? 'Ngại chia sẻ' : 'Khác';
    groups.set(key, [...(groups.get(key) ?? []), o.id]);
  }
  return [...groups.entries()].map(([label, ids]) => ({ label, ids }));
}

export function subtitleCuesFromScenes(scenes: Scene[]) {
  const cues: { start: number; end: number; text: string }[] = [];
  for (const s of scenes) {
    const sentences = s.dialogue.split(/(?<=[.!?…])\s+/).filter(Boolean);
    const span = (s.endSec - s.startSec) / Math.max(1, sentences.length);
    sentences.forEach((t, i) => cues.push({ start: +(s.startSec + i * span).toFixed(2), end: +(s.startSec + (i + 1) * span).toFixed(2), text: t }));
  }
  return cues;
}
