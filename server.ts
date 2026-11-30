import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const MODEL_NAME = 'gemini-4-hydrogen';
const FALLBACK_MODEL_NAME = 'gemini-3.1-flash-lite';

function getAI() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY chưa được cấu hình trong hệ thống.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isTransientError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return (
    raw.includes('503') ||
    raw.includes('UNAVAILABLE') ||
    raw.includes('429') ||
    raw.includes('high demand') ||
    raw.includes('ECONNRESET') ||
    raw.includes('ETIMEDOUT')
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateWithRetry(
  ai: GoogleGenAI,
  params: {
    contents: string;
    config?: Record<string, unknown>;
  }
) {
  const modelsToTry = [MODEL_NAME, FALLBACK_MODEL_NAME];
  let lastError: unknown;

  for (const model of modelsToTry) {
    const maxAttempts = model === MODEL_NAME ? 2 : 2;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await ai.models.generateContent({
          model,
          contents: params.contents,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            ...params.config,
          },
        });
      } catch (err) {
        lastError = err;
        if (!isTransientError(err)) {
          throw err;
        }
        const delayMs = 500 * Math.pow(2, attempt - 1);
        console.warn(
          `[NOPE AI] Transient error on ${model} (attempt ${attempt}/${maxAttempts}), retrying in ${delayMs}ms...`
        );
        await sleep(delayMs);
      }
    }
  }

  throw lastError;
}

async function generateStreamWithFallback(
  ai: GoogleGenAI,
  params: {
    contents: string;
    config?: Record<string, unknown>;
  }
) {
  const modelsToTry = [MODEL_NAME, FALLBACK_MODEL_NAME];
  let lastError: unknown;

  for (const model of modelsToTry) {
    try {
      return await ai.models.generateContentStream({
        model,
        contents: params.contents,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          ...params.config,
        },
      });
    } catch (err) {
      lastError = err;
      if (!isTransientError(err)) throw err;
      await sleep(500);
    }
  }
  throw lastError;
}

function formatAIError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('503') || raw.includes('UNAVAILABLE') || raw.includes('high demand')) {
    return {
      status: 503,
      message:
        'Máy chủ NOPE AI hiện đang quá tải tạm thời (503). Bạn vui lòng đợi vài giây rồi thử lại nhé.',
    };
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message:
        'Lượt gọi NOPE AI tạm thời đạt giới hạn (429). Vui lòng chờ một lát rồi thử lại.',
    };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message:
        'Khóa API chưa hợp lệ hoặc chưa được cấp quyền. Vui lòng kiểm tra lại GEMINI_API_KEY trong phần Settings > Secrets.',
    };
  }
  return {
    status: 500,
    message: raw || 'Đã xảy ra lỗi khi kết nối tới NOPE AI.',
  };
}

function buildAudienceGuidance(audience: string): string {
  const lower = audience.toLowerCase();
  if (
    lower.includes('tiểu học') ||
    lower.includes('cấp 1') ||
    lower.includes('thcs') ||
    lower.includes('cấp 2')
  ) {
    return `ĐỐI TƯỢNG HỌC ĐƯỜNG (${audience}):
- Sử dụng ngôn ngữ trong sáng, gần gũi, khơi gợi sự tò mò và hứng thú khám phá của học sinh.
- Lồng ghép ví dụ thực tế quen thuộc ở trường học hoặc đời sống hằng ngày, câu hỏi tương tác nhanh ("Bạn có biết?", "Điều gì xảy ra nếu...").
- TUYỆT ĐỐI tránh thuật ngữ kinh doanh/doanh nghiệp khô khan (như ROI, KPI, doanh thu) trừ khi đề bài bắt buộc; thay vào đó hãy dùng dữ kiện thú vị, bước thực hành, hoặc so sánh trực quan dễ nhớ.`;
  }
  if (lower.includes('thpt') || lower.includes('cấp 3') || lower.includes('học sinh')) {
    return `ĐỐI TƯỢNG HỌC SINH PHỔ THÔNG (${audience}):
- Văn phong trẻ trung, mạch lạc, logic rõ ràng; kết hợp kiến thức nền tảng chính xác với liên hệ thực tiễn sinh động.
- Nêu bật nguyên nhân – hệ quả, góc nhìn phản biện vừa tầm và các gợi ý hành động hoặc dự án học tập thiết thực.`;
  }
  if (
    lower.includes('sinh viên') ||
    lower.includes('đại học') ||
    lower.includes('giảng viên') ||
    lower.includes('hội đồng') ||
    lower.includes('nghiên cứu')
  ) {
    return `ĐỐI TƯỢNG HỌC THUẬT / ĐẠI HỌC (${audience}):
- Triển khai theo tư duy học thuật chặt chẽ: Đặt vấn đề / Khoảng trống nghiên cứu -> Cơ sở lý thuyết & Phương pháp -> Phân tích chuyên sâu / Dữ liệu minh họa -> Thảo luận & Kết luận.
- Sử dụng thuật ngữ chuyên ngành chuẩn xác, dẫn chứng logic, tránh nói chung chung sáo rỗng.`;
  }
  return `ĐỐI TƯỢNG NGHE (${audience}):
- Điều chỉnh từ vựng, độ sâu phân tích, ví dụ minh họa và thông điệp hành động sao cho thuyết phục nhất với đúng nhóm người nghe này.`;
}

const CREATIVE_COVER_RULE = `QUY TẮC TIÊU ĐỀ & TRANG BÌA (BẮT BUỘC):
- TUYỆT ĐỐI KHÔNG sao chép hay lặp lại nguyên văn câu yêu cầu/câu lệnh của người dùng làm "deckTitle" hay "title" của Slide 1 ("cover").
- Hãy đóng vai biên tập viên sáng tạo: chuyển hóa ý muốn của người dùng thành một tên chủ đề MỚI MẺ, CUỐN HÚT, giàu sức gợi hoặc chuẩn học thuật (khoảng 5–11 từ).
- Ví dụ: Nếu người dùng gõ "tạo slide về biến đổi khí hậu cho học sinh", KHÔNG đặt tiêu đề là "Tạo slide về biến đổi khí hậu", mà hãy sáng tạo thành "Khi Trái Đất Lên Tiếng: Hành Trình Giải Cứu Khí Hậu" kèm phụ đề truyền cảm hứng.
- Kicker trên trang bìa cũng phải tự nhiên theo ngữ cảnh (ví dụ: "CHUYÊN ĐỀ SINH HỌC", "DỰ ÁN HỌC TẬP", "BÁO CÁO NGHIÊN CỨU", v.v.).`;

interface ThemeSpec {
  id: string;
  bg: string;
  surface: string;
  textPrimary: string;
  textSecondary: string;
  accent: string;
  border: string;
}

interface AISlideSpec {
  title: string;
  kicker?: string;
  layout:
    | 'cover'
    | 'split'
    | 'cards'
    | 'metrics'
    | 'chart'
    | 'timeline'
    | 'comparison'
    | 'bullets'
    | 'quote';
  subtitle?: string;
  bullets?: string[];
  cards?: Array<{ badge?: string; title: string; body: string }>;
  metrics?: Array<{ label: string; value: string; description: string }>;
  chartTitle?: string;
  chartType?: 'bar' | 'line';
  chartUnit?: string;
  chartData?: Array<{ label: string; value: number }>;
  timelineSteps?: Array<{ phase: string; title: string; detail: string }>;
  comparisonLeft?: { label: string; title: string; points: string[] };
  comparisonRight?: { label: string; title: string; points: string[] };
  quoteText?: string;
  quoteAuthor?: string;
  imageChoice?: 'architecture' | 'hardware' | 'workspace';
  transition?: 'none' | 'fade' | 'slide' | 'zoom';
  animated?: boolean;
  elementAnimation?: 'none' | 'fade-in' | 'slide-up' | 'slide-left' | 'zoom-in' | 'float';
  speakerNotes: string;
}

type ElementAnimType = 'none' | 'fade-in' | 'slide-up' | 'slide-left' | 'zoom-in' | 'float';
type SlideTransType = 'none' | 'fade' | 'slide' | 'zoom';

interface AnimationPreset {
  slideTransition?: SlideTransType;
  textAnimation?: ElementAnimType;
  visualAnimation?: ElementAnimType;
}

function applyAnimationPresetToSlide(
  slide: {
    id?: string;
    title: string;
    layout: string;
    speakerNotes?: string;
    transition?: SlideTransType;
    elements: Array<Record<string, unknown>>;
    [key: string]: unknown;
  },
  preset: AnimationPreset
) {
  const slideTransition: SlideTransType = preset.slideTransition || 'slide';
  const textAnim: ElementAnimType = preset.textAnimation || 'slide-up';
  const visualAnim: ElementAnimType = preset.visualAnimation || 'float';

  const elements = (slide.elements || []).map((el, idx) => {
    const elType = String(el.type || 'text');
    const isVisual =
      elType === 'image' ||
      elType === 'card' ||
      elType === 'metric' ||
      elType === 'chart';
    const isLine = elType === 'shape';

    const chosenAnim: ElementAnimType = isLine
      ? 'fade-in'
      : isVisual
      ? visualAnim
      : textAnim;

    return {
      ...el,
      animation: chosenAnim,
      animationDelay: Number((idx * 0.1).toFixed(2)),
    };
  });

  return {
    ...slide,
    transition: slideTransition,
    elements,
  };
}

const IMAGE_MAP: Record<string, string> = {
  architecture: '/src/assets/images/slide_modern_architecture_1796041559826.jpg',
  hardware: '/src/assets/images/slide_product_hardware_1796041559865.jpg',
  workspace: '/src/assets/images/slide_team_workspace_1796041560318.jpg',
};

function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

function compileAISlideToCanvas(spec: AISlideSpec, theme: ThemeSpec) {
  const slideId = makeId('slide');
  const elements: Array<Record<string, unknown>> = [];
  const layout = spec.layout || 'bullets';

  if (layout === 'cover') {
    const imgUrl = spec.imageChoice ? IMAGE_MAP[spec.imageChoice] : IMAGE_MAP.architecture;
    elements.push(
      {
        id: makeId('el'),
        type: 'shape',
        x: 64,
        y: 112,
        w: 56,
        h: 4,
        zIndex: 1,
        content: '',
        bgColor: theme.accent,
        borderRadius: 2,
      },
      {
        id: makeId('el'),
        type: 'text',
        x: 64,
        y: 130,
        w: 440,
        h: 28,
        zIndex: 2,
        content: (spec.kicker || 'BÁO CÁO TRÌNH BÀY').toUpperCase(),
        fontSize: 13,
        fontWeight: 'semibold',
        textAlign: 'left',
        color: theme.accent,
      },
      {
        id: makeId('el'),
        type: 'heading',
        x: 64,
        y: 172,
        w: 460,
        h: 168,
        zIndex: 3,
        content: spec.title,
        fontSize: 38,
        fontWeight: 'bold',
        textAlign: 'left',
        color: theme.textPrimary,
      },
      {
        id: makeId('el'),
        type: 'text',
        x: 64,
        y: 356,
        w: 450,
        h: 96,
        zIndex: 4,
        content: spec.subtitle || 'Tổng hợp thông điệp cốt lõi và định hướng triển khai.',
        fontSize: 17,
        fontWeight: 'normal',
        textAlign: 'left',
        color: theme.textSecondary,
      },
      {
        id: makeId('el'),
        type: 'image',
        x: 544,
        y: 64,
        w: 356,
        h: 412,
        zIndex: 5,
        content: spec.title,
        imageUrl: imgUrl,
        borderRadius: 14,
      }
    );
  } else if (layout === 'cards') {
    const cards = (spec.cards && spec.cards.length > 0
      ? spec.cards
      : (spec.bullets || []).slice(0, 3).map((b, i) => ({
          badge: `0${i + 1}`,
          title: b.split(':')[0] || `Điểm nhấn ${i + 1}`,
          body: b.includes(':') ? b.split(':').slice(1).join(':').trim() : b,
        }))
    ).slice(0, 3);

    elements.push(
      {
        id: makeId('el'),
        type: 'text',
        x: 56,
        y: 44,
        w: 420,
        h: 26,
        zIndex: 1,
        content: (spec.kicker || 'CẤU TRÚC NỘI DUNG').toUpperCase(),
        fontSize: 12,
        fontWeight: 'semibold',
        textAlign: 'left',
        color: theme.accent,
      },
      {
        id: makeId('el'),
        type: 'heading',
        x: 56,
        y: 74,
        w: 848,
        h: 64,
        zIndex: 2,
        content: spec.title,
        fontSize: 30,
        fontWeight: 'bold',
        textAlign: 'left',
        color: theme.textPrimary,
      }
    );

    const cardWidth = cards.length === 2 ? 410 : 266;
    const gap = 25;
    cards.forEach((c, idx) => {
      elements.push({
        id: makeId('el'),
        type: 'card',
        x: 56 + idx * (cardWidth + gap),
        y: 168,
        w: cardWidth,
        h: 306,
        zIndex: 3 + idx,
        badge: c.badge || `0${idx + 1}`,
        content: c.title,
        subcontent: c.body,
        fontSize: 18,
        color: theme.textPrimary,
        bgColor: theme.surface,
        borderColor: theme.border,
        borderRadius: 12,
      });
    });
  } else if (layout === 'metrics') {
    const metrics = (spec.metrics && spec.metrics.length > 0
      ? spec.metrics
      : [
          { label: 'MỤC TIÊU CHÍNH', value: '3.2x', description: 'Tốc độ tăng trưởng kỳ vọng' },
          { label: 'HIỆU QUẢ VẬN HÀNH', value: '65%', description: 'Tối ưu nguồn lực triển khai' },
          { label: 'ĐỘ HÀI LÒNG', value: '95%', description: 'Chỉ số phản hồi từ người dùng' },
        ]
    ).slice(0, 3);

    elements.push(
      {
        id: makeId('el'),
        type: 'text',
        x: 56,
        y: 44,
        w: 420,
        h: 26,
        zIndex: 1,
        content: (spec.kicker || 'CHỈ SỐ ĐO LƯỜNG').toUpperCase(),
        fontSize: 12,
        fontWeight: 'semibold',
        textAlign: 'left',
        color: theme.accent,
      },
      {
        id: makeId('el'),
        type: 'heading',
        x: 56,
        y: 74,
        w: 848,
        h: 64,
        zIndex: 2,
        content: spec.title,
        fontSize: 30,
        fontWeight: 'bold',
        textAlign: 'left',
        color: theme.textPrimary,
      }
    );

    const colWidth = metrics.length === 2 ? 410 : 266;
    const gap = 25;
    metrics.forEach((m, idx) => {
      elements.push({
        id: makeId('el'),
        type: 'metric',
        x: 56 + idx * (colWidth + gap),
        y: 180,
        w: colWidth,
        h: 240,
        zIndex: 3 + idx,
        badge: m.label.toUpperCase(),
        content: m.value,
        subcontent: m.description,
        fontSize: 44,
        color: theme.accent,
        bgColor: theme.surface,
        borderColor: theme.border,
        borderRadius: 12,
      });
    });
  } else if (layout === 'chart') {
    const chartData =
      spec.chartData && spec.chartData.length >= 2
        ? spec.chartData.slice(0, 6)
        : [
            { label: 'Q1', value: 22 },
            { label: 'Q2', value: 38 },
            { label: 'Q3', value: 59 },
            { label: 'Q4', value: 84 },
          ];
    elements.push(
      {
        id: makeId('el'),
        type: 'text',
        x: 56,
        y: 44,
        w: 420,
        h: 26,
        zIndex: 1,
        content: (spec.kicker || 'PHÂN TÍCH DỮ LIỆU').toUpperCase(),
        fontSize: 12,
        fontWeight: 'semibold',
        textAlign: 'left',
        color: theme.accent,
      },
      {
        id: makeId('el'),
        type: 'heading',
        x: 56,
        y: 74,
        w: 848,
        h: 58,
        zIndex: 2,
        content: spec.title,
        fontSize: 30,
        fontWeight: 'bold',
        textAlign: 'left',
        color: theme.textPrimary,
      },
      {
        id: makeId('el'),
        type: 'chart',
        x: 56,
        y: 152,
        w: 540,
        h: 324,
        zIndex: 3,
        content: spec.chartTitle || spec.title,
        chartType: spec.chartType === 'line' ? 'line' : 'bar',
        chartUnit: spec.chartUnit || '%',
        chartData,
        color: theme.accent,
        bgColor: theme.surface,
        borderColor: theme.border,
        borderRadius: 12,
      },
      {
        id: makeId('el'),
        type: 'card',
        x: 620,
        y: 152,
        w: 284,
        h: 324,
        zIndex: 4,
        badge: 'NHẬN ĐỊNH CHÍNH',
        content: spec.subtitle || 'Xu hướng tăng trưởng ổn định',
        subcontent: (spec.bullets || []).slice(0, 3).map((b) => `• ${b}`).join('\n') || 'Dữ liệu cho thấy sự cải thiện rõ rệt qua từng giai đoạn.',
        fontSize: 18,
        color: theme.textPrimary,
        bgColor: theme.surface,
        borderColor: theme.border,
        borderRadius: 12,
      }
    );
  } else if (layout === 'timeline') {
    const steps = (
      spec.timelineSteps && spec.timelineSteps.length >= 2
        ? spec.timelineSteps
        : [
            { phase: 'GIAI ĐOẠN 01', title: 'Khởi động', detail: 'Chuẩn bị nền tảng và mục tiêu.' },
            { phase: 'GIAI ĐOẠN 02', title: 'Thử nghiệm', detail: 'Kiểm chứng với nhóm đầu tiên.' },
            { phase: 'GIAI ĐOẠN 03', title: 'Mở rộng', detail: 'Triển khai quy mô toàn diện.' },
            { phase: 'GIAI ĐOẠN 04', title: 'Tối ưu', detail: 'Đo lường và nâng cao hiệu suất.' },
          ]
    ).slice(0, 4);

    elements.push(
      {
        id: makeId('el'),
        type: 'text',
        x: 56,
        y: 44,
        w: 420,
        h: 26,
        zIndex: 1,
        content: (spec.kicker || 'LỘ TRÌNH TRIỂN KHAI').toUpperCase(),
        fontSize: 12,
        fontWeight: 'semibold',
        textAlign: 'left',
        color: theme.accent,
      },
      {
        id: makeId('el'),
        type: 'heading',
        x: 56,
        y: 74,
        w: 848,
        h: 60,
        zIndex: 2,
        content: spec.title,
        fontSize: 30,
        fontWeight: 'bold',
        textAlign: 'left',
        color: theme.textPrimary,
      },
      {
        id: makeId('el'),
        type: 'shape',
        x: 80,
        y: 176,
        w: 800,
        h: 3,
        zIndex: 2,
        content: '',
        bgColor: theme.border,
        borderRadius: 2,
      }
    );

    const w = Math.floor((848 - (steps.length - 1) * 18) / steps.length);
    steps.forEach((st, idx) => {
      elements.push({
        id: makeId('el'),
        type: 'card',
        x: 56 + idx * (w + 18),
        y: 196,
        w,
        h: 268,
        zIndex: 3 + idx,
        badge: (st.phase || `BƯỚC 0${idx + 1}`).toUpperCase(),
        content: st.title,
        subcontent: st.detail,
        fontSize: 16,
        color: theme.textPrimary,
        bgColor: theme.surface,
        borderColor: theme.border,
        borderRadius: 12,
      });
    });
  } else if (layout === 'comparison') {
    const left = spec.comparisonLeft || {
      label: 'PHƯƠNG ÁN A',
      title: 'Cách tiếp cận truyền thống',
      points: (spec.bullets || []).slice(0, 2),
    };
    const right = spec.comparisonRight || {
      label: 'PHƯƠNG ÁN B',
      title: 'Giải pháp đề xuất mới',
      points: (spec.bullets || []).slice(2, 4),
    };

    elements.push(
      {
        id: makeId('el'),
        type: 'text',
        x: 56,
        y: 44,
        w: 420,
        h: 26,
        zIndex: 1,
        content: (spec.kicker || 'SO SÁNH CHI TIẾT').toUpperCase(),
        fontSize: 12,
        fontWeight: 'semibold',
        textAlign: 'left',
        color: theme.accent,
      },
      {
        id: makeId('el'),
        type: 'heading',
        x: 56,
        y: 74,
        w: 848,
        h: 60,
        zIndex: 2,
        content: spec.title,
        fontSize: 30,
        fontWeight: 'bold',
        textAlign: 'left',
        color: theme.textPrimary,
      },
      {
        id: makeId('el'),
        type: 'card',
        x: 56,
        y: 164,
        w: 410,
        h: 312,
        zIndex: 3,
        badge: (left.label || 'HIỆN TẠI').toUpperCase(),
        content: left.title,
        subcontent: (left.points || []).map((p) => `• ${p}`).join('\n'),
        fontSize: 19,
        color: theme.textPrimary,
        bgColor: theme.surface,
        borderColor: theme.border,
        borderRadius: 12,
      },
      {
        id: makeId('el'),
        type: 'card',
        x: 494,
        y: 164,
        w: 410,
        h: 312,
        zIndex: 4,
        badge: (right.label || 'ĐỀ XUẤT').toUpperCase(),
        content: right.title,
        subcontent: (right.points || []).map((p) => `• ${p}`).join('\n'),
        fontSize: 19,
        color: theme.accent,
        bgColor: theme.surface,
        borderColor: theme.accent,
        borderRadius: 12,
      }
    );
  } else if (layout === 'split') {
    const imgUrl = spec.imageChoice ? IMAGE_MAP[spec.imageChoice] : IMAGE_MAP.workspace;
    elements.push(
      {
        id: makeId('el'),
        type: 'text',
        x: 56,
        y: 48,
        w: 400,
        h: 26,
        zIndex: 1,
        content: (spec.kicker || 'PHÂN TÍCH CHI TIẾT').toUpperCase(),
        fontSize: 12,
        fontWeight: 'semibold',
        textAlign: 'left',
        color: theme.accent,
      },
      {
        id: makeId('el'),
        type: 'heading',
        x: 56,
        y: 80,
        w: 420,
        h: 96,
        zIndex: 2,
        content: spec.title,
        fontSize: 30,
        fontWeight: 'bold',
        textAlign: 'left',
        color: theme.textPrimary,
      },
      {
        id: makeId('el'),
        type: 'bullets',
        x: 56,
        y: 196,
        w: 420,
        h: 280,
        zIndex: 3,
        content: spec.subtitle || 'Ý chính',
        items:
          spec.bullets && spec.bullets.length > 0
            ? spec.bullets.slice(0, 4)
            : [spec.subtitle || 'Điểm nhấn quan trọng cần truyền đạt rõ ràng.'],
        fontSize: 16,
        fontWeight: 'normal',
        textAlign: 'left',
        color: theme.textSecondary,
      },
      {
        id: makeId('el'),
        type: 'image',
        x: 512,
        y: 56,
        w: 392,
        h: 428,
        zIndex: 4,
        content: spec.title,
        imageUrl: imgUrl,
        borderRadius: 12,
      }
    );
  } else if (layout === 'quote') {
    elements.push(
      {
        id: makeId('el'),
        type: 'shape',
        x: 448,
        y: 112,
        w: 64,
        h: 4,
        zIndex: 1,
        content: '',
        bgColor: theme.accent,
        borderRadius: 2,
      },
      {
        id: makeId('el'),
        type: 'heading',
        x: 110,
        y: 150,
        w: 740,
        h: 200,
        zIndex: 2,
        content: `“${spec.quoteText || spec.title}”`,
        fontSize: 32,
        fontWeight: 'semibold',
        textAlign: 'center',
        color: theme.textPrimary,
      },
      {
        id: makeId('el'),
        type: 'text',
        x: 240,
        y: 380,
        w: 480,
        h: 40,
        zIndex: 3,
        content: (spec.quoteAuthor || spec.kicker || spec.title).toUpperCase(),
        fontSize: 13,
        fontWeight: 'semibold',
        textAlign: 'center',
        color: theme.accent,
      }
    );
  } else {
    elements.push(
      {
        id: makeId('el'),
        type: 'text',
        x: 64,
        y: 52,
        w: 420,
        h: 26,
        zIndex: 1,
        content: (spec.kicker || 'NỘI DUNG TRỌNG TÂM').toUpperCase(),
        fontSize: 12,
        fontWeight: 'semibold',
        textAlign: 'left',
        color: theme.accent,
      },
      {
        id: makeId('el'),
        type: 'heading',
        x: 64,
        y: 86,
        w: 832,
        h: 64,
        zIndex: 2,
        content: spec.title,
        fontSize: 30,
        fontWeight: 'bold',
        textAlign: 'left',
        color: theme.textPrimary,
      },
      {
        id: makeId('el'),
        type: 'bullets',
        x: 64,
        y: 178,
        w: 832,
        h: 292,
        zIndex: 3,
        content: spec.subtitle || 'Luận điểm chính',
        items:
          spec.bullets && spec.bullets.length > 0
            ? spec.bullets.slice(0, 5)
            : ['Thông điệp cốt lõi ngắn gọn, trực diện và dễ theo dõi.'],
        fontSize: 18,
        fontWeight: 'normal',
        textAlign: 'left',
        color: theme.textPrimary,
      }
    );
  }

  const shouldAnimate =
    Boolean(spec.animated) ||
    (spec.elementAnimation !== undefined && spec.elementAnimation !== 'none');

  const compiledElements = shouldAnimate
    ? elements.map((el, idx) => {
        const elType = String(el.type || 'text');
        const isVisual = elType === 'image' || elType === 'shape';
        const isDataCard = elType === 'card' || elType === 'metric' || elType === 'chart';
        const anim = isVisual
          ? spec.elementAnimation === 'zoom-in' || spec.elementAnimation === 'slide-left'
            ? spec.elementAnimation
            : 'float'
          : isDataCard
          ? 'zoom-in'
          : spec.elementAnimation && spec.elementAnimation !== 'float'
          ? spec.elementAnimation
          : 'slide-up';

        return {
          ...el,
          animation: anim,
          animationDelay: Number((idx * 0.1).toFixed(2)),
        };
      })
    : elements;

  return {
    id: slideId,
    title: spec.title,
    layout,
    transition: spec.transition || (shouldAnimate ? 'slide' : 'fade'),
    speakerNotes: spec.speakerNotes || '',
    elements: compiledElements,
  };
}

/**
 * Extracts completed slide JSON objects incrementally from a streamed JSON response
 * shaped like {"deckTitle": "...", "slides": [ {...}, {...} ]}
 */
function createIncrementalSlideExtractor() {
  let buffer = '';
  let emittedTitle = false;
  let inSlidesArray = false;
  let scanIndex = 0;
  let braceDepth = 0;
  let currentObjStart = -1;
  let inString = false;
  let escaped = false;

  return {
    push(chunkText: string): {
      deckTitle?: string;
      newSlides: AISlideSpec[];
    } {
      buffer += chunkText;
      let deckTitle: string | undefined;
      const newSlides: AISlideSpec[] = [];

      if (!emittedTitle) {
        const titleMatch = buffer.match(/"deckTitle"\s*:\s*"((?:[^"\\]|\\.)*)"/);
        if (titleMatch) {
          try {
            deckTitle = JSON.parse(`"${titleMatch[1]}"`) as string;
            emittedTitle = true;
          } catch {
            // wait for more
          }
        }
      }

      if (!inSlidesArray) {
        const slidesKeyMatch = /"slides"\s*:\s*\[/.exec(buffer);
        if (!slidesKeyMatch) {
          return { deckTitle, newSlides };
        }
        inSlidesArray = true;
        scanIndex = slidesKeyMatch.index + slidesKeyMatch[0].length;
      }

      while (scanIndex < buffer.length) {
        const ch = buffer[scanIndex];
        if (inString) {
          if (escaped) {
            escaped = false;
          } else if (ch === '\\') {
            escaped = true;
          } else if (ch === '"') {
            inString = false;
          }
        } else {
          if (ch === '"') {
            inString = true;
          } else if (ch === '{') {
            if (braceDepth === 0) {
              currentObjStart = scanIndex;
            }
            braceDepth++;
          } else if (ch === '}') {
            if (braceDepth > 0) {
              braceDepth--;
              if (braceDepth === 0 && currentObjStart !== -1) {
                const jsonSlice = buffer.slice(currentObjStart, scanIndex + 1);
                currentObjStart = -1;
                try {
                  const spec = JSON.parse(jsonSlice) as AISlideSpec;
                  if (spec && spec.title) {
                    newSlides.push(spec);
                  }
                } catch {
                  // ignore malformed slice
                }
              }
            }
          } else if (ch === ']' && braceDepth === 0) {
            // Reached end of slides array
            scanIndex++;
            break;
          }
        }
        scanIndex++;
      }

      return { deckTitle, newSlides };
    },
    getFullText() {
      return buffer;
    },
  };
}

const SLIDE_SPEC_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING, description: 'Tiêu đề ngắn gọn (tối đa 12 từ) của slide.' },
    kicker: { type: Type.STRING, description: 'Nhãn dẫn ngắn phía trên tiêu đề (2-4 từ).' },
    layout: {
      type: Type.STRING,
      description:
        'Chọn một trong các giá trị: cover, split, cards, metrics, chart, timeline, comparison, bullets, quote',
    },
    subtitle: { type: Type.STRING, description: 'Mô tả ngắn cho slide bìa hoặc phụ đề.' },
    bullets: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '3-4 gạch đầu dòng súc tích cho layout split, bullets hoặc chart.',
    },
    cards: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          badge: { type: Type.STRING },
          title: { type: Type.STRING },
          body: { type: Type.STRING },
        },
        required: ['title', 'body'],
      },
      description: 'Đúng 3 thẻ nội dung cho layout cards.',
    },
    metrics: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          label: { type: Type.STRING },
          value: { type: Type.STRING },
          description: { type: Type.STRING },
        },
        required: ['label', 'value', 'description'],
      },
      description: 'Đúng 3 chỉ số nổi bật cho layout metrics (ví dụ: 45s, 72%, 3.5x).',
    },
    chartTitle: { type: Type.STRING, description: 'Tên biểu đồ cho layout chart.' },
    chartType: { type: Type.STRING, description: 'bar hoặc line (cho layout chart).' },
    chartUnit: { type: Type.STRING, description: 'Đơn vị số liệu (vd: %, Tỷ, Triệu).' },
    chartData: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          label: { type: Type.STRING },
          value: { type: Type.NUMBER },
        },
        required: ['label', 'value'],
      },
      description: '4-5 điểm dữ liệu cho layout chart.',
    },
    timelineSteps: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          phase: { type: Type.STRING },
          title: { type: Type.STRING },
          detail: { type: Type.STRING },
        },
        required: ['phase', 'title', 'detail'],
      },
      description: 'Đúng 4 bước cho layout timeline.',
    },
    comparisonLeft: {
      type: Type.OBJECT,
      properties: {
        label: { type: Type.STRING },
        title: { type: Type.STRING },
        points: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ['label', 'title', 'points'],
    },
    comparisonRight: {
      type: Type.OBJECT,
      properties: {
        label: { type: Type.STRING },
        title: { type: Type.STRING },
        points: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ['label', 'title', 'points'],
    },
    quoteText: { type: Type.STRING, description: 'Câu trích dẫn cho layout quote.' },
    quoteAuthor: { type: Type.STRING, description: 'Nguồn hoặc tác giả trích dẫn.' },
    imageChoice: {
      type: Type.STRING,
      description: 'Chọn một trong: architecture, hardware, workspace (dùng cho cover hoặc split).',
    },
    transition: {
      type: Type.STRING,
      description: 'Hiệu ứng chuyển slide: none, fade, slide, zoom.',
    },
    animated: {
      type: Type.BOOLEAN,
      description: 'Bật true nếu người dùng yêu cầu slide có ảnh động hoặc hiệu ứng chuyển động sinh động.',
    },
    elementAnimation: {
      type: Type.STRING,
      description: 'Hiệu ứng cho phần tử: none, fade-in, slide-up, slide-left, zoom-in, float.',
    },
    speakerNotes: {
      type: Type.STRING,
      description: 'Lời thoại gợi ý cho người thuyết trình (2 câu tự nhiên).',
    },
  },
  required: ['title', 'layout', 'speakerNotes'],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, assistant: 'NOPE AI' });
  });

  // 0. Fast Outline Preview (Gamma-style step 1)
  app.post('/api/ai/generate-outline', async (req: Request, res: Response) => {
    try {
      const { prompt, slideCount = 6, tone = 'Chuyên nghiệp', audience = 'Đội ngũ và đối tác' } =
        req.body as {
          prompt?: string;
          slideCount?: number;
          tone?: string;
          audience?: string;
        };

      if (!prompt || !prompt.trim()) {
        res.status(400).json({ error: 'Vui lòng nhập chủ đề để NOPE AI lập dàn ý.' });
        return;
      }

      const ai = getAI();
      const targetCount = Math.max(3, Math.min(12, Number(slideCount) || 6));

      const guidance = buildAudienceGuidance(audience);

      const response = await generateWithRetry(ai, {
        contents: `Yêu cầu từ người dùng: "${prompt.trim()}"
Số lượng slide: đúng ${targetCount} slide.
Văn phong: ${tone}.

${guidance}

${CREATIVE_COVER_RULE}

Hãy lập dàn ý logic, mới mẻ:
- Slide 1 (layout "cover"): Tên chủ đề sáng tạo hoàn toàn mới (không chép lại câu lệnh người dùng), kèm subtitle hấp dẫn.
- Các slide sau đa dạng hóa giữa: split, cards, metrics, chart, timeline, comparison, bullets, quote để phù hợp nhất với nội dung và đối tượng nghe.`,
        config: {
          systemInstruction:
            'Bạn là NOPE AI với trí tuệ sư phạm và biên tập sâu sắc như Gemini. Bạn luôn thấu hiểu đúng đối tượng nghe (đặc biệt trong môi trường học đường) và đặt tiêu đề sáng tạo, không bao giờ lặp lại thô câu lệnh của người dùng.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              deckTitle: { type: Type.STRING, description: 'Tên chủ đề mới mẻ, sáng tạo (không chép lại câu lệnh người dùng).' },
              outline: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    layout: { type: Type.STRING },
                    summary: { type: Type.STRING },
                  },
                  required: ['title', 'layout', 'summary'],
                },
              },
            },
            required: ['deckTitle', 'outline'],
          },
        },
      });

      const parsed = JSON.parse(response.text || '{}') as {
        deckTitle?: string;
        outline?: Array<{ title: string; layout: string; summary: string }>;
      };

      res.json({
        deckTitle: parsed.deckTitle || prompt.trim().slice(0, 60),
        outline: (parsed.outline || []).map((item, i) => ({
          id: makeId(`out_${i}`),
          title: item.title,
          layout: item.layout || 'bullets',
          summary: item.summary,
        })),
      });
    } catch (err) {
      console.error('NOPE AI generate-outline error:', err);
      const formatted = formatAIError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 1A. Real-time SSE Streaming Deck Generation (fast progressive rendering!)
  app.post('/api/ai/generate-deck-stream', async (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');

    const sendEvent = (payload: Record<string, unknown>) => {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      const {
        prompt,
        slideCount = 6,
        tone = 'Chuyên nghiệp',
        audience = 'Đội ngũ và đối tác',
        outline,
        theme,
      } = req.body as {
        prompt?: string;
        slideCount?: number;
        tone?: string;
        audience?: string;
        outline?: Array<{ title: string; layout: string; summary: string }>;
        theme?: ThemeSpec;
      };

      if ((!prompt || !prompt.trim()) && (!outline || outline.length === 0)) {
        sendEvent({ type: 'error', error: 'Vui lòng nhập chủ đề hoặc dàn ý cho NOPE AI.' });
        res.end();
        return;
      }
      if (!theme) {
        sendEvent({ type: 'error', error: 'Thiếu thông tin giao diện màu sắc.' });
        res.end();
        return;
      }

      const ai = getAI();
      const targetCount = outline?.length || Math.max(3, Math.min(12, Number(slideCount) || 6));

      const outlineInstruction =
        outline && outline.length > 0
          ? `Hãy triển khai chi tiết đúng theo dàn ý ${outline.length} slide sau:\n${outline
              .map(
                (item, idx) =>
                  `Slide ${idx + 1} (layout: ${item.layout}): "${item.title}" — ${item.summary}`
              )
              .join('\n')}`
          : `Hãy tạo bộ slide gồm đúng ${targetCount} slide về chủ đề:\n"${(prompt || '').trim()}"`;

      const guidance = buildAudienceGuidance(audience);

      const stream = await generateStreamWithFallback(ai, {
        contents: `${outlineInstruction}

Văn phong: ${tone}

${guidance}

${CREATIVE_COVER_RULE}

Quy tắc bố cục & nội dung của NOPE AI:
- Slide đầu tiên dùng layout "cover" với tiêu đề sáng tạo mới mẻ (tuyệt đối không copy nguyên câu lệnh người dùng), kicker tự nhiên đúng bối cảnh, và subtitle khơi gợi hứng thú.
- Đa dạng hóa bố cục thông minh: kết hợp "cards", "metrics" (chỉ dùng cho số liệu thực chất phù hợp bối cảnh, vd trong học đường có thể là năm lịch sử, thống kê khoa học, tỷ lệ thực tế), "chart", "timeline", "comparison", "split", "bullets", và "quote".
- Nếu người dùng có yêu cầu về ảnh động, chuyển động, hoạt ảnh hoặc hiệu ứng sinh động: hãy đặt animated = true, transition = "slide" hoặc "zoom", và elementAnimation = "float" hoặc "zoom-in".
- Nội dung mỗi thẻ/ý phải súc tích, giàu giá trị thực tế cho đúng đối tượng nghe (mỗi thẻ ~18 từ, mỗi bullet ~15 từ).
- Sử dụng đúng ngôn ngữ của yêu cầu (tiếng Việt nếu đầu vào tiếng Việt).`,
        config: {
          systemInstruction:
            'Bạn là NOPE AI với trí tuệ phân tích, sư phạm và sáng tạo nội dung đỉnh cao. Luôn viết nội dung chuẩn xác cho từng đối tượng nghe (từ học sinh, sinh viên đến doanh nghiệp) và đặt tiêu đề trang bìa thật hay, mới mẻ, không bao giờ sao chép nguyên văn câu lệnh của người dùng.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              deckTitle: { type: Type.STRING, description: 'Tên chủ đề sáng tạo mới mẻ, ngắn gọn.' },
              slides: {
                type: Type.ARRAY,
                items: SLIDE_SPEC_SCHEMA,
              },
            },
            required: ['deckTitle', 'slides'],
          },
        },
      });

      const extractor = createIncrementalSlideExtractor();
      let sentTitle = false;
      let emittedCount = 0;

      for await (const chunk of stream) {
        const text = chunk.text || '';
        if (!text) continue;
        const { deckTitle, newSlides } = extractor.push(text);
        if (deckTitle && !sentTitle) {
          sendEvent({ type: 'title', deckTitle });
          sentTitle = true;
        }
        for (const spec of newSlides) {
          const compiled = compileAISlideToCanvas(spec, theme);
          sendEvent({ type: 'slide', index: emittedCount, slide: compiled });
          emittedCount++;
        }
      }

      // Safety check: if anything remained un-emitted at the end
      if (emittedCount === 0) {
        const parsed = JSON.parse(extractor.getFullText() || '{}') as {
          deckTitle?: string;
          slides?: AISlideSpec[];
        };
        if (parsed.deckTitle && !sentTitle) {
          sendEvent({ type: 'title', deckTitle: parsed.deckTitle });
        }
        for (const spec of parsed.slides || []) {
          const compiled = compileAISlideToCanvas(spec, theme);
          sendEvent({ type: 'slide', index: emittedCount, slide: compiled });
          emittedCount++;
        }
      }

      sendEvent({ type: 'done', totalSlides: emittedCount });
      res.end();
    } catch (err) {
      console.error('NOPE AI stream error:', err);
      const formatted = formatAIError(err);
      sendEvent({ type: 'error', error: formatted.message });
      res.end();
    }
  });

  // 1B. Non-streaming fallback generate-deck
  app.post('/api/ai/generate-deck', async (req: Request, res: Response) => {
    try {
      const { prompt, slideCount = 6, tone = 'Chuyên nghiệp', audience = 'Đội ngũ và đối tác', theme } =
        req.body as {
          prompt?: string;
          slideCount?: number;
          tone?: string;
          audience?: string;
          theme?: ThemeSpec;
        };

      if (!prompt || !prompt.trim()) {
        res.status(400).json({ error: 'Vui lòng nhập chủ đề hoặc nội dung để NOPE AI tạo slide.' });
        return;
      }
      if (!theme) {
        res.status(400).json({ error: 'Thiếu thông tin giao diện màu sắc (theme).' });
        return;
      }

      const ai = getAI();
      const targetCount = Math.max(3, Math.min(12, Number(slideCount) || 6));

      const guidance = buildAudienceGuidance(audience);

      const response = await generateWithRetry(ai, {
        contents: `Hãy tạo một bộ slide thuyết trình gồm đúng ${targetCount} slide từ yêu cầu sau:
"${prompt.trim()}"
Văn phong: ${tone}

${guidance}

${CREATIVE_COVER_RULE}

Nếu người dùng yêu cầu slide có ảnh động hoặc hiệu ứng chuyển động, hãy bật animated = true, chọn transition ("slide" hoặc "zoom") và elementAnimation ("float" hoặc "zoom-in").`,
        config: {
          systemInstruction:
            'Bạn là NOPE AI với trí tuệ phân tích, sư phạm và sáng tạo nội dung đỉnh cao. Luôn viết nội dung phù hợp đúng đối tượng nghe và sáng tạo tiêu đề mới mẻ cho slide đầu tiên.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              deckTitle: { type: Type.STRING },
              slides: {
                type: Type.ARRAY,
                items: SLIDE_SPEC_SCHEMA,
              },
            },
            required: ['deckTitle', 'slides'],
          },
        },
      });

      const parsed = JSON.parse(response.text || '{}') as {
        deckTitle?: string;
        slides?: AISlideSpec[];
      };

      const compiledSlides = (parsed.slides || []).map((spec) =>
        compileAISlideToCanvas(spec, theme)
      );

      res.json({
        deckTitle: parsed.deckTitle || prompt.trim().slice(0, 60),
        slides: compiledSlides,
      });
    } catch (err) {
      console.error('NOPE AI generate-deck error:', err);
      const formatted = formatAIError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 2. Transform / edit the current slide with a quick action or custom instruction
  app.post('/api/ai/transform-slide', async (req: Request, res: Response) => {
    try {
      const { slide, action, customPrompt, deckTitle, theme } = req.body as {
        slide?: { title: string; layout: string; speakerNotes: string; elements: Array<Record<string, unknown>> };
        action?: string;
        customPrompt?: string;
        deckTitle?: string;
        theme?: ThemeSpec;
      };

      if (!slide || !theme) {
        res.status(400).json({ error: 'Thiếu dữ liệu slide hiện tại.' });
        return;
      }

      const ai = getAI();

      const actionInstructions: Record<string, string> = {
        animate: 'Thêm hiệu ứng ảnh động, chuyển động mượt mà cho hình ảnh, thẻ và chữ trên slide hiện tại.',
        concise: 'Rút gọn toàn bộ nội dung trên slide này cho thật súc tích, sắc bén, giữ nguyên ý cốt lõi.',
        expand: 'Mở rộng và làm sâu sắc thêm nội dung trên slide với các chi tiết cụ thể và ví dụ thuyết phục hơn.',
        'to-cards': 'Chuyển đổi nội dung slide hiện tại sang bố cục 3 thẻ nội dung ("cards") cân đối và rõ ràng.',
        'to-metrics': 'Chuyển đổi hoặc trích xuất thông tin slide hiện tại sang bố cục 3 chỉ số định lượng ("metrics") ấn tượng.',
        'to-chart': 'Biến đổi nội dung slide thành bố cục biểu đồ ("chart") có số liệu minh họa trực quan và nhận định bên cạnh.',
        'to-timeline': 'Chuyển đổi nội dung slide thành lộ trình 4 giai đoạn ("timeline") rõ ràng.',
        'speaker-notes': 'Giữ nguyên nội dung slide, tập trung viết lại phần speakerNotes thành lời thuyết trình tự nhiên, cuốn hút trong 3 câu.',
        polish: 'Trau chuốt lại câu từ cho chuyên nghiệp, trang trọng và mang tính thuyết phục cao hơn.',
        custom: customPrompt || 'Cải thiện bố cục và nội dung slide cho rõ ràng hơn.',
      };

      const instruction = actionInstructions[action || 'custom'] || actionInstructions.custom;

      const summaryText = slide.elements
        .map((el) => {
          const items = Array.isArray(el.items) ? ` [${(el.items as string[]).join(' | ')}]` : '';
          const sub = el.subcontent ? ` - ${String(el.subcontent)}` : '';
          return `${String(el.type)}: ${String(el.content || '')}${sub}${items}`;
        })
        .join('\n');

      if (action === 'speaker-notes') {
        const notesResp = await generateWithRetry(ai, {
          contents: `Bài thuyết trình: "${deckTitle || ''}"
Tiêu đề slide: "${slide.title}"
Nội dung slide:
${summaryText}

Hãy viết lời thoại thuyết trình (Speaker Notes) tự nhiên, súc tích khoảng 3 câu bằng ngôn ngữ của slide.`,
          config: {
            systemInstruction: 'Bạn là NOPE AI, trợ lý thuyết trình chuyên nghiệp. Chỉ trả về đoạn ghi chú lời thoại.',
          },
        });
        res.json({
          speakerNotesOnly: (notesResp.text || '').trim(),
          reply: 'NOPE AI đã cập nhật ghi chú thuyết trình cho slide này.',
        });
        return;
      }

      if (action === 'animate') {
        const animResp = await generateWithRetry(ai, {
          contents: `Slide hiện tại (layout: ${slide.layout}, title: "${slide.title}"):
${summaryText}

Hãy chọn bộ hiệu ứng chuyển động hài hòa và chuyên nghiệp nhất cho slide này mà vẫn giữ nguyên nội dung hiện có.`,
          config: {
            systemInstruction:
              'Bạn là NOPE AI, chuyên gia motion design cho bài thuyết trình. Trả về cấu hình hiệu ứng JSON.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                slideTransition: {
                  type: Type.STRING,
                  description: 'Chọn một trong: fade, slide, zoom',
                },
                textAnimation: {
                  type: Type.STRING,
                  description: 'Chọn một trong: fade-in, slide-up, slide-left',
                },
                visualAnimation: {
                  type: Type.STRING,
                  description: 'Chọn một trong: float, zoom-in, slide-left',
                },
                summary: {
                  type: Type.STRING,
                  description: 'Mô tả ngắn bằng tiếng Việt về hiệu ứng đã áp dụng.',
                },
              },
              required: ['slideTransition', 'textAnimation', 'visualAnimation', 'summary'],
            },
          },
        });

        const preset = JSON.parse(animResp.text || '{}') as AnimationPreset & { summary?: string };
        const updatedSlide = applyAnimationPresetToSlide(slide, {
          slideTransition: preset.slideTransition || 'slide',
          textAnimation: preset.textAnimation || 'slide-up',
          visualAnimation: preset.visualAnimation || 'float',
        });

        res.json({
          slide: updatedSlide,
          triggerPreview: true,
          reply:
            preset.summary ||
            `NOPE AI đã áp dụng hiệu ứng chuyển động cho slide "${slide.title}".`,
        });
        return;
      }

      const response = await generateWithRetry(ai, {
        contents: `Bộ slide: "${deckTitle || ''}"
Slide hiện tại (layout: ${slide.layout}, title: "${slide.title}"):
${summaryText}

Yêu cầu chỉnh sửa: ${instruction}`,
        config: {
          systemInstruction:
            'Bạn là NOPE AI. Hãy biến đổi slide theo yêu cầu và trả về đúng cấu trúc JSON của 1 slide hoàn chỉnh.',
          responseMimeType: 'application/json',
          responseSchema: SLIDE_SPEC_SCHEMA,
        },
      });

      const spec = JSON.parse(response.text || '{}') as AISlideSpec;
      const compiled = compileAISlideToCanvas(spec, theme);

      res.json({
        slide: compiled,
        triggerPreview: Boolean(spec.animated),
        reply: `NOPE AI đã cập nhật slide "${compiled.title}".`,
      });
    } catch (err) {
      console.error('NOPE AI transform-slide error:', err);
      const formatted = formatAIError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 3. NOPE AI Co-pilot chat that can answer OR modify/add/animate slides directly
  app.post('/api/ai/copilot', async (req: Request, res: Response) => {
    try {
      const { message, deckTitle, currentSlide, allSlideTitles, theme } = req.body as {
        message?: string;
        deckTitle?: string;
        currentSlide?: { title: string; layout: string; elements: Array<Record<string, unknown>> };
        allSlideTitles?: string[];
        theme?: ThemeSpec;
      };

      if (!message || !message.trim() || !theme) {
        res.status(400).json({ error: 'Vui lòng nhập yêu cầu cho NOPE AI.' });
        return;
      }

      const ai = getAI();
      const currentSummary = currentSlide
        ? currentSlide.elements
            .map((el) => `${String(el.type)}: ${String(el.content || '')} ${el.subcontent ? String(el.subcontent) : ''}`)
            .join('\n')
        : 'Không có slide đang chọn';

      const response = await generateWithRetry(ai, {
        contents: `Ngữ cảnh bài thuyết trình "${deckTitle || ''}":
Danh sách slide hiện có: ${(allSlideTitles || []).join(' -> ')}
Slide đang chọn (${currentSlide?.layout || ''}): "${currentSlide?.title || ''}"
Nội dung slide đang chọn:
${currentSummary}

Tin nhắn từ người dùng: "${message.trim()}"

Hướng dẫn xử lý (CHỌN CHÍNH XÁC 1 OPERATION):
- Nếu người dùng muốn thêm hiệu ứng động / ảnh động / chuyển động trực tiếp lên slide hiện tại (ví dụ: "tạo slide ảnh động", "thêm hiệu ứng chuyển động", "làm ảnh động cho slide này") mà không yêu cầu đổi nội dung: đặt operation = "animate_current_slide" và điền "animationPreset" (slideTransition: "slide" | "zoom" | "fade", textAnimation: "slide-up" | "fade-in" | "slide-left", visualAnimation: "float" | "zoom-in").
- Nếu người dùng muốn tạo/viết lại hoàn toàn nội dung slide hiện tại (hoặc tạo slide ảnh động mới thay thế slide hiện tại với hình ảnh/bố cục mới): đặt operation = "update_current_slide", trả về "slides" gồm đúng 1 slide (nhớ bật animated = true, transition = "slide"/"zoom", elementAnimation = "float"/"zoom-in" nếu có yếu tố động).
- Nếu người dùng muốn thêm slide mới (slide ảnh động mới, biểu đồ chart, lộ trình timeline, so sánh comparison, thẻ cards...): đặt operation = "add_slides" và trả về "slides" gồm 1-3 slide mới cần chèn ngay sau slide hiện tại (bật animated = true nếu người dùng muốn slide động).
- Nếu người dùng chỉ hỏi tư vấn / nhận xét / gợi ý: đặt operation = "none" và trả lời hữu ích trong "reply".`,
        config: {
          systemInstruction:
            'Bạn là NOPE AI, trợ lý thiết kế slide thông minh có khả năng can thiệp trực tiếp vào canvas (sửa nội dung, thêm slide, và gắn hiệu ứng chuyển động/ảnh động). Luôn hành động trực tiếp khi người dùng yêu cầu chỉnh sửa hoặc tạo hiệu ứng, trả lời thân thiện bằng tiếng Việt.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: {
                type: Type.STRING,
                description: 'Câu trả lời ngắn gọn của NOPE AI dành cho người dùng.',
              },
              operation: {
                type: Type.STRING,
                description:
                  'Một trong các giá trị: none, animate_current_slide, update_current_slide, add_slides',
              },
              animationPreset: {
                type: Type.OBJECT,
                properties: {
                  slideTransition: { type: Type.STRING },
                  textAnimation: { type: Type.STRING },
                  visualAnimation: { type: Type.STRING },
                },
                description: 'Cấu hình hiệu ứng động khi operation = animate_current_slide.',
              },
              slides: {
                type: Type.ARRAY,
                items: SLIDE_SPEC_SCHEMA,
                description: 'Danh sách slide được tạo mới hoặc cập nhật (khi operation là update_current_slide hoặc add_slides).',
              },
            },
            required: ['reply', 'operation'],
          },
        },
      });

      const parsed = JSON.parse(response.text || '{}') as {
        reply?: string;
        operation?: 'none' | 'animate_current_slide' | 'update_current_slide' | 'add_slides';
        animationPreset?: AnimationPreset;
        slides?: AISlideSpec[];
      };

      const compiledSlides = (parsed.slides || []).map((s) => compileAISlideToCanvas(s, theme));

      res.json({
        reply: parsed.reply || 'Đã hoàn thành yêu cầu của bạn.',
        operation: parsed.operation || 'none',
        animationPreset: parsed.animationPreset,
        slides: compiledSlides,
      });
    } catch (err) {
      console.error('NOPE AI copilot error:', err);
      const formatted = formatAIError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NOPE Slides server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
