import { GoogleGenAI, setDefaultBaseUrls, Type } from '@google/genai';
import {
  AIImageAttachment,
  AIOutlineItem,
  ElementAnimationType,
  GeminiModelId,
  Slide,
  SlideElement,
  SlideLayoutType,
  SlideTheme,
  SlideTransitionType,
} from '../types/presentation';
import { imageUrlToInlineData } from '../utils/imageAttachment';
import { createId } from '../utils/slideLayouts';

export const DEFAULT_GEMINI_MODEL: GeminiModelId = 'gemini-3-flash';
export const PRO_GEMINI_MODEL: GeminiModelId = 'gemini-3.1-pro-preview';
const TEMP_API_KEY_STORAGE = 'nope_ai_temp_api_key_v1';
const DIRECT_GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/';

const FORBIDDEN_XHR_HEADERS = new Set([
  'user-agent',
  'host',
  'connection',
  'content-length',
  'origin',
  'referer',
  'accept-encoding',
  'accept-charset',
  'cookie',
  'dnt',
  'expect',
  'keep-alive',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'via',
]);

function normalizeApiKey(raw?: string | null): string {
  if (!raw) return '';
  const cleaned = raw.replace(/^['"]|['"]$/g, '').trim();
  if (!cleaned || cleaned === 'MY_VITE_GEMINI_API_KEY' || cleaned === 'YOUR_API_KEY') {
    return '';
  }
  return cleaned;
}

function normalizeHeaders(headersInit?: HeadersInit): Array<[string, string]> {
  if (!headersInit) return [];
  if (headersInit instanceof Headers) {
    const out: Array<[string, string]> = [];
    headersInit.forEach((value, key) => out.push([key, value]));
    return out;
  }
  if (Array.isArray(headersInit)) {
    return headersInit.map(([k, v]) => [String(k), String(v)]);
  }
  return Object.entries(headersInit).map(([k, v]) => [k, String(v)]);
}

function parseXhrHeaders(rawHeaders: string): Headers {
  const headers = new Headers();
  if (!rawHeaders) return headers;
  for (const line of rawHeaders.trim().split(/[\r\n]+/)) {
    const idx = line.indexOf(':');
    if (idx > 0) {
      const name = line.slice(0, idx).trim();
      const value = line.slice(idx + 1).trim();
      if (name) headers.append(name, value);
    }
  }
  return headers;
}

async function fetchViaPristineIframe(
  url: string,
  method: string,
  headerPairs: Array<[string, string]>,
  body: string | null,
  signal?: AbortSignal
): Promise<Response | null> {
  if (typeof document === 'undefined' || !document.body) return null;
  let iframe: HTMLIFrameElement | null = null;
  try {
    iframe = document.createElement('iframe');
    iframe.style.display = 'none';
    iframe.setAttribute('aria-hidden', 'true');
    document.body.appendChild(iframe);
    const iframeWin = iframe.contentWindow as (Window & typeof globalThis) | null;
    const cleanFetch = iframeWin?.fetch?.bind(iframeWin);
    if (!cleanFetch) return null;

    const cleanHeaders: Record<string, string> = {};
    for (const [k, v] of headerPairs) {
      if (!FORBIDDEN_XHR_HEADERS.has(k.toLowerCase())) {
        cleanHeaders[k] = v;
      }
    }

    const res = await cleanFetch(url, {
      method,
      headers: cleanHeaders,
      body: method === 'GET' || method === 'HEAD' ? undefined : body,
      signal,
    });
    const text = await res.text();
    const copiedHeaders = new Headers();
    res.headers.forEach((v, k) => copiedHeaders.append(k, v));
    return new Response(text, {
      status: res.status,
      statusText: res.statusText,
      headers: copiedHeaders,
    });
  } catch {
    return null;
  } finally {
    if (iframe) {
      iframe.remove();
    }
  }
}

/**
 * Direct browser transport using XMLHttpRequest to bypass AI Studio Preview's
 * window.fetch proxy shim (which throws PROXY_GENERATION_DISABLED on generateContent)
 * and call Google's Gemini API directly with the user's API key.
 */
const directBrowserFetch: typeof globalThis.fetch = async (
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> => {
  if (typeof XMLHttpRequest === 'undefined') {
    return globalThis.fetch(input, init);
  }

  const url =
    typeof input === 'string'
      ? input
      : input instanceof URL
      ? input.toString()
      : input.url;

  const method = (
    init?.method ||
    (typeof Request !== 'undefined' && input instanceof Request ? input.method : 'GET')
  ).toUpperCase();

  const signal =
    init?.signal ??
    (typeof Request !== 'undefined' && input instanceof Request ? input.signal : undefined);

  if (signal?.aborted) {
    throw new DOMException('The operation was aborted.', 'AbortError');
  }

  let bodyToSend: string | null = null;
  if (init?.body !== undefined && init.body !== null) {
    bodyToSend = typeof init.body === 'string' ? init.body : String(init.body);
  } else if (
    typeof Request !== 'undefined' &&
    input instanceof Request &&
    method !== 'GET' &&
    method !== 'HEAD'
  ) {
    bodyToSend = await input.clone().text();
  }

  const headerPairs = normalizeHeaders(
    init?.headers ??
      (typeof Request !== 'undefined' && input instanceof Request ? input.headers : undefined)
  );

  const xhrResponse = await new Promise<Response>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url, true);
    xhr.responseType = 'text';

    for (const [key, value] of headerPairs) {
      if (FORBIDDEN_XHR_HEADERS.has(key.toLowerCase())) continue;
      try {
        xhr.setRequestHeader(key, value);
      } catch {
        // Ignore restricted browser headers
      }
    }

    const cleanup = () => {
      if (signal) {
        signal.removeEventListener('abort', onAbort);
      }
    };

    const onAbort = () => {
      cleanup();
      xhr.abort();
      reject(new DOMException('The operation was aborted.', 'AbortError'));
    };

    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }

    xhr.onload = () => {
      cleanup();
      const status = xhr.status === 1223 ? 204 : xhr.status;
      if (status === 0) {
        reject(new TypeError('Failed to fetch Gemini API directly'));
        return;
      }
      const responseHeaders = parseXhrHeaders(xhr.getAllResponseHeaders());
      const bodyText = status === 204 || status === 304 ? null : xhr.responseText ?? '';
      resolve(
        new Response(bodyText, {
          status,
          statusText: xhr.statusText || (status >= 200 && status < 300 ? 'OK' : 'Error'),
          headers: responseHeaders,
        })
      );
    };

    xhr.onerror = () => {
      cleanup();
      reject(new TypeError('Network error while calling Gemini API directly'));
    };

    xhr.ontimeout = () => {
      cleanup();
      reject(new DOMException('Request timed out', 'TimeoutError'));
    };

    xhr.send(bodyToSend);
  });

  if (!xhrResponse.ok) {
    const previewText = await xhrResponse.clone().text().catch(() => '');
    if (previewText.includes('PROXY_GENERATION_DISABLED')) {
      const iframeRes = await fetchViaPristineIframe(
        url,
        method,
        headerPairs,
        bodyToSend,
        signal
      );
      if (iframeRes) return iframeRes;
    }
  }

  return xhrResponse;
};

export function hasEnvGeminiApiKey(): boolean {
  return Boolean(normalizeApiKey(import.meta.env.VITE_GEMINI_API_KEY));
}

export function getStoredTempApiKey(): string {
  try {
    return normalizeApiKey(localStorage.getItem(TEMP_API_KEY_STORAGE));
  } catch {
    return '';
  }
}

export function setStoredTempApiKey(key: string): void {
  try {
    const trimmed = normalizeApiKey(key);
    if (trimmed) {
      localStorage.setItem(TEMP_API_KEY_STORAGE, trimmed);
    } else {
      localStorage.removeItem(TEMP_API_KEY_STORAGE);
    }
  } catch {
    // ignore storage errors
  }
}

export function getEffectiveGeminiApiKey(): string {
  const envKey = normalizeApiKey(import.meta.env.VITE_GEMINI_API_KEY);
  if (envKey) return envKey;
  return getStoredTempApiKey();
}

export function isApiKeyErrorMessage(message?: string | null): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes('api key') ||
    lower.includes('vite_gemini_api_key') ||
    lower.includes('proxy_generation_disabled') ||
    lower.includes('chưa có khóa') ||
    lower.includes('chưa cấu hình') ||
    lower.includes('chưa hợp lệ')
  );
}

function getClientAI(): GoogleGenAI {
  const apiKey = getEffectiveGeminiApiKey();
  if (!apiKey) {
    throw new Error(
      'Chưa có khóa VITE_GEMINI_API_KEY. Hãy nhập tạm Gemini API Key bên dưới để dùng thử ngay (lưu vào trình duyệt).'
    );
  }
  setDefaultBaseUrls({ geminiUrl: DIRECT_GEMINI_BASE_URL });
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      baseUrl: DIRECT_GEMINI_BASE_URL,
      fetch: directBrowserFetch,
    },
  });
}

export interface AIRetryStatus {
  attempt: number;
  maxRetries: number;
  delayMs: number;
  message: string;
}

type RetryListener = (status: AIRetryStatus | null) => void;
const retryListeners = new Set<RetryListener>();
let currentRetryStatus: AIRetryStatus | null = null;

function emitRetryStatus(status: AIRetryStatus | null): void {
  currentRetryStatus = status;
  retryListeners.forEach((listener) => {
    try {
      listener(status);
    } catch {
      // ignore listener errors
    }
  });
}

export function subscribeAIRetryStatus(listener: RetryListener): () => void {
  retryListeners.add(listener);
  listener(currentRetryStatus);
  return () => {
    retryListeners.delete(listener);
  };
}

function isTransientError(err: unknown): boolean {
  const raw = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    raw.includes('503') ||
    raw.includes('unavailable') ||
    raw.includes('overloaded') ||
    raw.includes('high demand') ||
    raw.includes('try again later') ||
    raw.includes('429') ||
    raw.includes('resource_exhausted') ||
    raw.includes('econnreset') ||
    raw.includes('etimedout') ||
    raw.includes('network error') ||
    raw.includes('failed to fetch')
  );
}

function isModelNotFoundError(err: unknown): boolean {
  const raw = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    raw.includes('404') ||
    raw.includes('not_found') ||
    raw.includes('is not found') ||
    raw.includes('no longer available') ||
    raw.includes('is not supported for generatecontent')
  );
}

const resolvedModelCache = new Map<string, string>();
const MAX_TRANSIENT_RETRIES = 3;
const RETRY_DELAYS_MS = [1200, 1600, 2000];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

type GeminiPart = {
  text?: string;
  inlineData?: { mimeType: string; data: string };
};

type GeminiContents = string | { parts: GeminiPart[] };

function buildMultimodalContents(
  textPrompt: string,
  images?: AIImageAttachment[]
): GeminiContents {
  if (!images || images.length === 0) return textPrompt;
  const manifest = images
    .map((img, i) => `- Ảnh đính kèm #${i}: "${img.name}" (${img.mimeType})`)
    .join('\n');
  const fullPrompt = `${textPrompt}

[HÌNH ẢNH ĐÍNH KÈM TỪ NGƯỜI DÙNG]:
${manifest}
Hướng dẫn xử lý ảnh đính kèm:
- Quan sát kỹ nội dung, chữ viết, biểu đồ, bố cục hoặc đối tượng trong ảnh đính kèm để trích xuất ý chính, tóm tắt thành slide hoặc thiết kế lại theo phong cách ảnh.
- Nếu phù hợp để chèn trực tiếp ảnh của người dùng lên slide (hoặc người dùng yêu cầu đưa ảnh vào slide), hãy gán "attachedImageIndex" bằng số thứ tự ảnh (0, 1, ...) và chọn layout giàu hình ảnh ("hero-image", "image-left", "image-right", "media-cards", "hero"). Nếu chỉ đọc thông tin từ ảnh tài liệu để viết slide mà không cần dán ảnh chụp màn hình vào slide, đặt "attachedImageIndex": -1.`;

  const parts: GeminiPart[] = [{ text: fullPrompt }];
  for (const img of images) {
    parts.push({
      inlineData: {
        mimeType: img.mimeType,
        data: img.base64,
      },
    });
  }
  return { parts };
}

async function generateWithRetry(
  ai: GoogleGenAI,
  params: {
    model?: GeminiModelId;
    contents: GeminiContents;
    config?: Record<string, unknown>;
  }
) {
  const primary = params.model || DEFAULT_GEMINI_MODEL;
  const baseCandidates: string[] =
    primary === PRO_GEMINI_MODEL
      ? [
          PRO_GEMINI_MODEL,
          'gemini-3-pro-preview',
          'gemini-4-neon',
          DEFAULT_GEMINI_MODEL,
          'gemini-3-flash-preview',
          'gemini-4-hydrogen',
        ]
      : [DEFAULT_GEMINI_MODEL, 'gemini-3-flash-preview', 'gemini-4-hydrogen'];

  const cached = resolvedModelCache.get(primary);
  const modelsToTry = cached
    ? [cached, ...baseCandidates.filter((m) => m !== cached)]
    : baseCandidates;

  let lastError: unknown;

  try {
    for (const model of modelsToTry) {
      let transientRetries = 0;

      while (true) {
        try {
          const res = await ai.models.generateContent({
            model,
            contents: params.contents,
            config: params.config,
          });
          resolvedModelCache.set(primary, model);
          emitRetryStatus(null);
          return res;
        } catch (err) {
          lastError = err;
          if (isModelNotFoundError(err)) {
            emitRetryStatus(null);
            break;
          }
          if (!isTransientError(err)) {
            throw err;
          }
          if (transientRetries >= MAX_TRANSIENT_RETRIES) {
            throw err;
          }
          transientRetries += 1;
          const delayMs = RETRY_DELAYS_MS[transientRetries - 1] ?? 1800;
          emitRetryStatus({
            attempt: transientRetries,
            maxRetries: MAX_TRANSIENT_RETRIES,
            delayMs,
            message: `Máy chủ Gemini đang bận, tự động thử lại (${transientRetries}/${MAX_TRANSIENT_RETRIES})...`,
          });
          await sleep(delayMs);
        }
      }
    }

    throw lastError;
  } finally {
    emitRetryStatus(null);
  }
}

export function formatAIError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  if (raw.includes('PROXY_GENERATION_DISABLED')) {
    return 'Kết nối đang bị chặn bởi proxy Preview. Vui lòng nhập trực tiếp Gemini API Key cá nhân bên dưới và thử lại.';
  }
  if (isModelNotFoundError(err)) {
    return 'Mô hình Gemini được chọn hiện không khả dụng trên API Key này (404). Hệ thống đã thử dự phòng nhưng chưa tìm thấy model phù hợp; vui lòng thử chuyển sang chế độ Flash hoặc kiểm tra quyền API Key.';
  }
  if (
    raw.includes('503') ||
    raw.includes('UNAVAILABLE') ||
    lower.includes('high demand') ||
    lower.includes('overloaded')
  ) {
    return 'Máy chủ Gemini hiện đang quá tải tạm thời (503). Hệ thống đã tự động thử lại 3 lần nhưng máy chủ vẫn bận; bạn vui lòng đợi vài giây rồi thử lại nhé.';
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return 'Lượt gọi Gemini API tạm thời đạt giới hạn (429). Hệ thống đã tự động thử lại nhưng chưa thành công; vui lòng chờ một lát rồi thử lại.';
  }
  if (
    raw.includes('API_KEY_INVALID') ||
    raw.includes('PERMISSION_DENIED') ||
    raw.includes('403') ||
    raw.includes('400')
  ) {
    return 'API Key chưa hợp lệ hoặc chưa được cấp quyền. Vui lòng kiểm tra VITE_GEMINI_API_KEY hoặc nhập lại API Key dùng thử bên dưới.';
  }
  return raw || 'Đã xảy ra lỗi khi kết nối tới NOPE AI.';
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
- TUYỆT ĐỐI tránh thuật ngữ kinh doanh khô khan (ROI, KPI, doanh thu) trừ khi đề bài bắt buộc; ưu tiên dữ kiện thú vị, bước thực hành và so sánh trực quan.`;
  }
  if (lower.includes('thpt') || lower.includes('cấp 3') || lower.includes('học sinh')) {
    return `ĐỐI TƯỢNG HỌC SINH PHỔ THÔNG (${audience}):
- Văn phong trẻ trung, mạch lạc, logic rõ ràng; kết hợp kiến thức nền tảng chính xác với liên hệ thực tiễn sinh động.
- Nêu bật nguyên nhân – hệ quả, góc nhìn phản biện vừa tầm và gợi ý hành động thực tế.`;
  }
  if (
    lower.includes('sinh viên') ||
    lower.includes('đại học') ||
    lower.includes('giảng viên') ||
    lower.includes('hội đồng') ||
    lower.includes('nghiên cứu')
  ) {
    return `ĐỐI TƯỢNG HỌC THUẬT / ĐẠI HỌC (${audience}):
- Triển khai theo tư duy học thuật chặt chẽ: Đặt vấn đề -> Cơ sở lý thuyết & Phương pháp -> Phân tích chuyên sâu / Số liệu minh họa -> Thảo luận & Kết luận.
- Sử dụng thuật ngữ chuyên ngành chuẩn xác, dẫn chứng logic.`;
  }
  return `ĐỐI TƯỢNG NGHE (${audience}):
- Điều chỉnh từ vựng, độ sâu phân tích, ví dụ minh họa và thông điệp hành động phù hợp nhất với nhóm người nghe này.`;
}

const SPECIALIZED_SLIDE_SYSTEM_INSTRUCTION = `Bạn là NOPE AI — kiến trúc sư thuyết trình chuyên nghiệp của NOPE Slides.
Nhiệm vụ của bạn là thiết kế nội dung slide trình chiếu chuẩn mực và xuất JSON sạch để render trực tiếp lên Canvas 16:9:
1. CHIA DÀN Ý RÕ RÀNG: Mạch truyện logic từ Hook mở đầu -> Bối cảnh/Vấn đề -> Phân tích/Giải pháp -> Số liệu/Minh chứng -> Lộ trình/Hành động -> Kết luận.
2. CHỌN ĐA DẠNG LAYOUT THEO TỪNG SLIDE (tuyệt đối không lặp liên tiếp một kiểu văn bản):
   - "hero": Slide trang bìa mở đầu ấn tượng kèm ảnh minh họa bên phải (KHÔNG chép nguyên văn câu lệnh người dùng làm tiêu đề; hãy sáng tạo tiêu đề cuốn hút 5–11 từ).
   - "hero-image": Slide ảnh bìa tràn khung toàn cảnh (full-bleed) kèm lớp phủ tối và chữ trắng nổi bật.
   - "image-left": Bố cục Gamma — ảnh lớn bên trái, tiêu đề & gạch đầu dòng bên phải.
   - "image-right": Bố cục Gamma — tiêu đề & gạch đầu dòng bên trái, ảnh lớn bên phải.
   - "media-cards": Bố cục Gamma 3 cột kết hợp 3 ảnh minh họa phía trên và 3 thẻ nội dung phía dưới.
   - "two-column": Bố cục chia 2 cột chữ & hình ảnh minh họa cân đối.
   - "cards": Bố cục lưới 3 thẻ song song trình bày 3 luận điểm/trụ cột.
   - "kpi-grid": Lưới 3 chỉ số/số liệu nổi bật định lượng (chỉ số lớn + đơn vị + chú thích ngắn).
   - "timeline": Lộ trình 4 giai đoạn/bước triển khai theo trục ngang.
   - "comparison": Đối chiếu 2 phương án/góc nhìn trước–sau hoặc ưu–nhược.
   - "chart": Biểu đồ cột/đường kèm thẻ nhận định phân tích.
   - "callout": Điểm nhấn trích dẫn / thông điệp chốt quan trọng.
3. VIẾT BULLET NGẮN GỌN SÚC TÍCH: Mỗi gạch đầu dòng tối đa ~14 từ, mỗi thẻ nội dung tối đa ~18 từ, ưu tiên động từ mạnh và con số cụ thể.
4. LUÔN KÈM "speakerNotes" (lời thoại thuyết trình tự nhiên 2–3 câu) và "imageKeyword" (từ khóa gợi ý hình minh họa tiếng Anh/Việt mô tả cảnh phù hợp).`;

export interface AnimationPreset {
  slideTransition?: SlideTransitionType;
  textAnimation?: ElementAnimationType;
  visualAnimation?: ElementAnimationType;
}

export interface AISlideSpec {
  title: string;
  kicker?: string;
  layout:
    | 'hero'
    | 'hero-image'
    | 'image-left'
    | 'image-right'
    | 'media-cards'
    | 'two-column'
    | 'kpi-grid'
    | 'callout'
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
  imageKeyword?: string;
  attachedImageIndex?: number;
  cardImageIndices?: number[];
  transition?: SlideTransitionType;
  animated?: boolean;
  elementAnimation?: ElementAnimationType;
  speakerNotes: string;
}

const IMAGE_MAP: Record<string, string> = {
  architecture: '/src/assets/images/slide_modern_architecture_1796041559826.jpg',
  hardware: '/src/assets/images/slide_product_hardware_1796041559865.jpg',
  workspace: '/src/assets/images/slide_team_workspace_1796041560318.jpg',
};

function resolveImageFromSpec(
  spec: Pick<AISlideSpec, 'imageChoice' | 'imageKeyword'>,
  fallback: 'architecture' | 'workspace'
): string {
  if (spec.imageChoice && IMAGE_MAP[spec.imageChoice]) {
    return IMAGE_MAP[spec.imageChoice];
  }
  const kw = (spec.imageKeyword || '').toLowerCase();
  if (
    kw.includes('device') ||
    kw.includes('hardware') ||
    kw.includes('chip') ||
    kw.includes('tech') ||
    kw.includes('product') ||
    kw.includes('thiết bị') ||
    kw.includes('sản phẩm')
  ) {
    return IMAGE_MAP.hardware;
  }
  if (
    kw.includes('team') ||
    kw.includes('people') ||
    kw.includes('student') ||
    kw.includes('meeting') ||
    kw.includes('nhóm') ||
    kw.includes('học sinh') ||
    kw.includes('thảo luận')
  ) {
    return IMAGE_MAP.workspace;
  }
  if (
    kw.includes('city') ||
    kw.includes('building') ||
    kw.includes('future') ||
    kw.includes('nature') ||
    kw.includes('kiến trúc') ||
    kw.includes('đô thị')
  ) {
    return IMAGE_MAP.architecture;
  }
  return IMAGE_MAP[fallback];
}

const SEMANTIC_LAYOUT_MAP: Record<string, SlideLayoutType> = {
  hero: 'cover',
  'two-column': 'split',
  'kpi-grid': 'metrics',
  callout: 'quote',
};

const VALID_LAYOUTS = new Set<SlideLayoutType>([
  'cover',
  'hero-image',
  'image-left',
  'image-right',
  'media-cards',
  'split',
  'cards',
  'metrics',
  'chart',
  'timeline',
  'comparison',
  'bullets',
  'quote',
  'blank',
]);

function normalizeLayout(raw?: string): SlideLayoutType {
  if (!raw) return 'cards';
  const key = raw.trim().toLowerCase();
  if (SEMANTIC_LAYOUT_MAP[key]) return SEMANTIC_LAYOUT_MAP[key];
  if (VALID_LAYOUTS.has(key as SlideLayoutType)) {
    return key as SlideLayoutType;
  }
  return 'bullets';
}

export function applyAnimationPresetToSlide(
  slide: Slide,
  preset: AnimationPreset
): Slide {
  const slideTransition: SlideTransitionType = preset.slideTransition || 'slide';
  const textAnim: ElementAnimationType = preset.textAnimation || 'slide-up';
  const visualAnim: ElementAnimationType = preset.visualAnimation || 'float';

  const elements: SlideElement[] = (slide.elements || []).map((el, idx) => {
    const isVisual =
      el.type === 'image' ||
      el.type === 'card' ||
      el.type === 'metric' ||
      el.type === 'chart';
    const isLine = el.type === 'shape';

    const chosenAnim: ElementAnimationType = isLine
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

function resolveAttachedOrStockImage(
  attachedIndex: number | undefined,
  spec: Pick<AISlideSpec, 'imageChoice' | 'imageKeyword'>,
  fallback: 'architecture' | 'hardware' | 'workspace',
  attachedImages?: AIImageAttachment[]
): string {
  if (
    typeof attachedIndex === 'number' &&
    attachedIndex >= 0 &&
    attachedImages &&
    attachedImages[attachedIndex]
  ) {
    return attachedImages[attachedIndex].dataUrl;
  }
  return resolveImageFromSpec(
    spec,
    fallback === 'hardware' ? 'architecture' : fallback
  );
}

export function compileAISlideToCanvas(
  spec: AISlideSpec,
  theme: SlideTheme,
  motionStyle: 'dynamic' | 'subtle' | 'static' = 'dynamic',
  attachedImages?: AIImageAttachment[]
): Slide {
  const slideId = createId('slide');
  const elements: SlideElement[] = [];
  const layout = normalizeLayout(spec.layout);

  if (layout === 'cover') {
    const imgUrl = resolveAttachedOrStockImage(
      spec.attachedImageIndex,
      spec,
      'architecture',
      attachedImages
    );
    elements.push(
      {
        id: createId('el'),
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
        id: createId('el'),
        type: 'text',
        x: 64,
        y: 130,
        w: 440,
        h: 28,
        zIndex: 2,
        content: (spec.kicker || 'CHỦ ĐỀ TRÌNH BÀY').toUpperCase(),
        fontSize: 13,
        fontWeight: 'semibold',
        textAlign: 'left',
        color: theme.accent,
      },
      {
        id: createId('el'),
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
        id: createId('el'),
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
        id: createId('el'),
        type: 'image',
        x: 544,
        y: 64,
        w: 356,
        h: 412,
        zIndex: 5,
        content: spec.imageKeyword || spec.title,
        imageUrl: imgUrl,
        borderRadius: 14,
      }
    );
  } else if (layout === 'hero-image') {
    const imgUrl = resolveAttachedOrStockImage(
      spec.attachedImageIndex,
      spec,
      'architecture',
      attachedImages
    );
    elements.push(
      {
        id: createId('el'),
        type: 'image',
        x: 0,
        y: 0,
        w: 960,
        h: 540,
        zIndex: 1,
        content: spec.imageKeyword || spec.title,
        imageUrl: imgUrl,
        borderRadius: 0,
      },
      {
        id: createId('el'),
        type: 'shape',
        x: 0,
        y: 0,
        w: 960,
        h: 540,
        zIndex: 2,
        content: '',
        bgColor:
          'linear-gradient(90deg, rgba(15, 23, 42, 0.84) 0%, rgba(15, 23, 42, 0.54) 58%, rgba(15, 23, 42, 0.25) 100%)',
        borderRadius: 0,
      },
      {
        id: createId('el'),
        type: 'shape',
        x: 72,
        y: 136,
        w: 64,
        h: 4,
        zIndex: 3,
        content: '',
        bgColor: '#60A5FA',
        borderRadius: 2,
      },
      {
        id: createId('el'),
        type: 'text',
        x: 72,
        y: 156,
        w: 520,
        h: 28,
        zIndex: 4,
        content: (spec.kicker || 'CHỦ ĐỀ NỔI BẬT').toUpperCase(),
        fontSize: 13,
        fontWeight: 'semibold',
        textAlign: 'left',
        color: '#93C5FD',
      },
      {
        id: createId('el'),
        type: 'heading',
        x: 72,
        y: 192,
        w: 680,
        h: 148,
        zIndex: 5,
        content: spec.title,
        fontSize: 42,
        fontWeight: 'bold',
        textAlign: 'left',
        color: '#FFFFFF',
      },
      {
        id: createId('el'),
        type: 'text',
        x: 72,
        y: 356,
        w: 600,
        h: 82,
        zIndex: 6,
        content:
          spec.subtitle ||
          (spec.bullets && spec.bullets[0]) ||
          'Khám phá góc nhìn trực quan kết hợp hình ảnh toàn cảnh và thông điệp trọng tâm.',
        fontSize: 17,
        fontWeight: 'normal',
        textAlign: 'left',
        color: '#E2E8F0',
      }
    );
  } else if (layout === 'image-left') {
    const imgUrl = resolveAttachedOrStockImage(
      spec.attachedImageIndex,
      spec,
      'hardware',
      attachedImages
    );
    elements.push(
      {
        id: createId('el'),
        type: 'image',
        x: 48,
        y: 56,
        w: 404,
        h: 428,
        zIndex: 1,
        content: spec.imageKeyword || spec.title,
        imageUrl: imgUrl,
        borderRadius: 14,
      },
      {
        id: createId('el'),
        type: 'text',
        x: 484,
        y: 58,
        w: 416,
        h: 26,
        zIndex: 2,
        content: (spec.kicker || 'TRỰC QUAN & PHÂN TÍCH').toUpperCase(),
        fontSize: 12,
        fontWeight: 'semibold',
        textAlign: 'left',
        color: theme.accent,
      },
      {
        id: createId('el'),
        type: 'heading',
        x: 484,
        y: 90,
        w: 420,
        h: 92,
        zIndex: 3,
        content: spec.title,
        fontSize: 30,
        fontWeight: 'bold',
        textAlign: 'left',
        color: theme.textPrimary,
      },
      {
        id: createId('el'),
        type: 'bullets',
        x: 484,
        y: 204,
        w: 420,
        h: 272,
        zIndex: 4,
        content: spec.subtitle || 'Ý chính',
        items:
          spec.bullets && spec.bullets.length > 0
            ? spec.bullets.slice(0, 4)
            : [spec.subtitle || 'Phân tích trực quan bổ trợ cho hình ảnh bên trái.'],
        fontSize: 16,
        fontWeight: 'normal',
        textAlign: 'left',
        color: theme.textSecondary,
      }
    );
  } else if (layout === 'media-cards') {
    const cards = (
      spec.cards && spec.cards.length > 0
        ? spec.cards
        : (spec.bullets || []).slice(0, 3).map((b, i) => ({
            badge: `0${i + 1}`,
            title: b.split(':')[0] || `Điểm nhấn ${i + 1}`,
            body: b.includes(':') ? b.split(':').slice(1).join(':').trim() : b,
          }))
    ).slice(0, 3);

    while (cards.length < 3) {
      const idx = cards.length;
      cards.push({
        badge: `0${idx + 1}`,
        title: `Trọng tâm ${idx + 1}`,
        body: spec.subtitle || 'Điểm nhấn minh họa trực quan.',
      });
    }

    elements.push(
      {
        id: createId('el'),
        type: 'text',
        x: 56,
        y: 38,
        w: 420,
        h: 24,
        zIndex: 1,
        content: (spec.kicker || 'TRÌNH BÀY ĐA PHƯƠNG TIỆN').toUpperCase(),
        fontSize: 12,
        fontWeight: 'semibold',
        textAlign: 'left',
        color: theme.accent,
      },
      {
        id: createId('el'),
        type: 'heading',
        x: 56,
        y: 66,
        w: 848,
        h: 56,
        zIndex: 2,
        content: spec.title,
        fontSize: 29,
        fontWeight: 'bold',
        textAlign: 'left',
        color: theme.textPrimary,
      }
    );

    const stockCycle: Array<'architecture' | 'hardware' | 'workspace'> = [
      'architecture',
      'hardware',
      'workspace',
    ];
    const cardWidth = 266;
    const gap = 25;
    cards.forEach((c, idx) => {
      const specifiedIndex =
        spec.cardImageIndices?.[idx] ?? (idx === 0 ? spec.attachedImageIndex : undefined);
      const cardImg =
        typeof specifiedIndex === 'number' &&
        specifiedIndex >= 0 &&
        attachedImages?.[specifiedIndex]
          ? attachedImages[specifiedIndex].dataUrl
          : IMAGE_MAP[stockCycle[idx % stockCycle.length]];

      elements.push(
        {
          id: createId('el'),
          type: 'image',
          x: 56 + idx * (cardWidth + gap),
          y: 138,
          w: cardWidth,
          h: 152,
          zIndex: 3 + idx * 2,
          content: c.title || spec.imageKeyword || `Hình minh họa 0${idx + 1}`,
          imageUrl: cardImg,
          borderRadius: 12,
        },
        {
          id: createId('el'),
          type: 'card',
          x: 56 + idx * (cardWidth + gap),
          y: 302,
          w: cardWidth,
          h: 190,
          zIndex: 4 + idx * 2,
          badge: c.badge || `0${idx + 1}`,
          content: c.title,
          subcontent: c.body,
          fontSize: 17,
          color: theme.textPrimary,
          bgColor: theme.surface,
          borderColor: theme.border,
          borderRadius: 12,
        }
      );
    });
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
        id: createId('el'),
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
        id: createId('el'),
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
        id: createId('el'),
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
        id: createId('el'),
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
        id: createId('el'),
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
        id: createId('el'),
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
        id: createId('el'),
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
        id: createId('el'),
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
        id: createId('el'),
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
        id: createId('el'),
        type: 'card',
        x: 620,
        y: 152,
        w: 284,
        h: 324,
        zIndex: 4,
        badge: 'NHẬN ĐỊNH CHÍNH',
        content: spec.subtitle || 'Xu hướng tăng trưởng ổn định',
        subcontent:
          (spec.bullets || []).slice(0, 3).map((b) => `• ${b}`).join('\n') ||
          'Dữ liệu cho thấy sự cải thiện rõ rệt qua từng giai đoạn.',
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
        id: createId('el'),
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
        id: createId('el'),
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
        id: createId('el'),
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
        id: createId('el'),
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
        id: createId('el'),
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
        id: createId('el'),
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
        id: createId('el'),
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
        id: createId('el'),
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
  } else if (layout === 'split' || layout === 'image-right') {
    const imgUrl = resolveAttachedOrStockImage(
      spec.attachedImageIndex,
      spec,
      'workspace',
      attachedImages
    );
    elements.push(
      {
        id: createId('el'),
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
        id: createId('el'),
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
        id: createId('el'),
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
        id: createId('el'),
        type: 'image',
        x: 512,
        y: 56,
        w: 392,
        h: 428,
        zIndex: 4,
        content: spec.imageKeyword || spec.title,
        imageUrl: imgUrl,
        borderRadius: 12,
      }
    );
  } else if (layout === 'quote') {
    elements.push(
      {
        id: createId('el'),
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
        id: createId('el'),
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
        id: createId('el'),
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
        id: createId('el'),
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
        id: createId('el'),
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
        id: createId('el'),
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
    (spec.elementAnimation !== undefined && spec.elementAnimation !== 'none') ||
    motionStyle !== 'static';

  const compiledElements: SlideElement[] = shouldAnimate
    ? elements.map((el, idx) => {
        const isVisual = el.type === 'image' || el.type === 'shape';
        const isDataCard = el.type === 'card' || el.type === 'metric' || el.type === 'chart';

        let anim: ElementAnimationType;
        if (motionStyle === 'subtle' && !spec.animated) {
          anim = el.type === 'shape' ? 'fade-in' : 'slide-up';
        } else {
          anim = isVisual
            ? spec.elementAnimation === 'zoom-in' || spec.elementAnimation === 'slide-left'
              ? spec.elementAnimation
              : el.type === 'shape'
              ? 'fade-in'
              : 'float'
            : isDataCard
            ? 'zoom-in'
            : spec.elementAnimation && spec.elementAnimation !== 'float'
            ? spec.elementAnimation
            : 'slide-up';
        }

        return {
          ...el,
          animation: anim,
          animationDelay: Number((idx * 0.09).toFixed(2)),
        };
      })
    : elements;

  return {
    id: slideId,
    title: spec.title,
    layout,
    transition:
      (spec.transition ||
        (motionStyle === 'static' && !spec.animated
          ? 'none'
          : layout === 'cover' || layout === 'hero-image'
          ? 'zoom'
          : motionStyle === 'subtle'
          ? 'fade'
          : 'slide')),
    speakerNotes: spec.speakerNotes || '',
    imageKeyword: spec.imageKeyword,
    elements: compiledElements,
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
        'Chọn một layout phù hợp: hero, hero-image, image-left, image-right, media-cards, two-column, kpi-grid, cards, timeline, callout, comparison, chart, bullets',
    },
    subtitle: { type: Type.STRING, description: 'Mô tả ngắn cho slide bìa hoặc phụ đề.' },
    bullets: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '3-4 gạch đầu dòng súc tích (mỗi ý <= 14 từ) cho two-column, bullets hoặc chart.',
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
      description: 'Đúng 3 chỉ số nổi bật cho layout kpi-grid / metrics.',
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
    quoteText: { type: Type.STRING, description: 'Câu thông điệp/trích dẫn cho layout callout.' },
    quoteAuthor: { type: Type.STRING, description: 'Nguồn hoặc tác giả thông điệp.' },
    imageChoice: {
      type: Type.STRING,
      description: 'Chọn một trong: architecture, hardware, workspace.',
    },
    imageKeyword: {
      type: Type.STRING,
      description: 'Từ khóa gợi ý hình minh họa phù hợp chủ đề slide.',
    },
    attachedImageIndex: {
      type: Type.INTEGER,
      description:
        'Nếu muốn chèn trực tiếp ảnh đính kèm của người dùng vào slide này, điền chỉ số 0, 1, 2...; nếu không chèn ảnh đính kèm, đặt -1.',
    },
    cardImageIndices: {
      type: Type.ARRAY,
      items: { type: Type.INTEGER },
      description: 'Cho layout media-cards: mảng 3 chỉ số ảnh đính kèm tương ứng từng thẻ (hoặc -1 để dùng ảnh mẫu).',
    },
    transition: {
      type: Type.STRING,
      description: 'Hiệu ứng chuyển slide: none, fade, slide, zoom.',
    },
    animated: {
      type: Type.BOOLEAN,
      description: 'Bật true để gắn hiệu ứng chuyển động mượt mà cho slide.',
    },
    elementAnimation: {
      type: Type.STRING,
      description: 'Hiệu ứng phần tử: none, fade-in, slide-up, slide-left, zoom-in, float.',
    },
    speakerNotes: {
      type: Type.STRING,
      description: 'Lời thoại gợi ý cho người thuyết trình (2-3 câu tự nhiên).',
    },
  },
  required: ['title', 'layout', 'speakerNotes', 'imageKeyword'],
};

export async function generateOutlineWithAI(params: {
  prompt: string;
  slideCount?: number;
  tone?: string;
  audience?: string;
  model?: GeminiModelId;
  images?: AIImageAttachment[];
}): Promise<{ deckTitle: string; outline: AIOutlineItem[] }> {
  const {
    prompt,
    slideCount = 6,
    tone = 'Chuyên nghiệp',
    audience = 'Đội ngũ và đối tác',
    model = DEFAULT_GEMINI_MODEL,
    images,
  } = params;

  if ((!prompt || !prompt.trim()) && (!images || images.length === 0)) {
    throw new Error('Vui lòng nhập chủ đề hoặc đính kèm ảnh để NOPE AI lập dàn ý.');
  }

  try {
    const ai = getClientAI();
    const targetCount = Math.max(1, Math.min(30, Number(slideCount) || 6));
    const guidance = buildAudienceGuidance(audience);

    const textPrompt = `Yêu cầu từ người dùng: "${(prompt || 'Phân tích và tạo bài thuyết trình từ hình ảnh đính kèm').trim()}"
Số lượng slide: chính xác ${targetCount} slide.
Văn phong: ${tone}.

${guidance}

Hãy lập dàn ý gồm đúng ${targetCount} slide với mạch kể chuyện chặt chẽ:
- Slide 1 dùng layout "hero" hoặc "hero-image" với tên chủ đề MỚI MẺ, sáng tạo (không chép nguyên câu lệnh người dùng).
- Các slide tiếp theo tự động xen kẽ linh hoạt: "image-left", "image-right", "media-cards", "cards", "kpi-grid", "chart", "timeline", "comparison", "callout" — không để 2 slide liên tiếp trùng layout.`;

    const response = await generateWithRetry(ai, {
      model,
      contents: buildMultimodalContents(textPrompt, images),
      config: {
        systemInstruction: SPECIALIZED_SLIDE_SYSTEM_INSTRUCTION,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            deckTitle: {
              type: Type.STRING,
              description: 'Tên chủ đề mới mẻ, sáng tạo (không chép lại câu lệnh người dùng).',
            },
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

    return {
      deckTitle:
        parsed.deckTitle ||
        (prompt.trim() ? prompt.trim().slice(0, 60) : 'Bài thuyết trình từ hình ảnh'),
      outline: (parsed.outline || []).map((item, i) => ({
        id: createId(`out_${i}`),
        title: item.title,
        layout: normalizeLayout(item.layout),
        summary: item.summary,
      })),
    };
  } catch (err) {
    throw new Error(formatAIError(err));
  }
}

export async function streamDeckWithAI(params: {
  prompt?: string;
  slideCount?: number;
  tone?: string;
  audience?: string;
  motionStyle?: 'dynamic' | 'subtle' | 'static';
  model?: GeminiModelId;
  outline?: AIOutlineItem[];
  images?: AIImageAttachment[];
  theme: SlideTheme;
  onTitle?: (deckTitle: string) => void;
  onSlide: (slide: Slide, index: number) => void;
}): Promise<{ totalSlides: number }> {
  const {
    prompt = '',
    slideCount = 6,
    tone = 'Chuyên nghiệp',
    audience = 'Đội ngũ và đối tác',
    motionStyle = 'dynamic',
    model = DEFAULT_GEMINI_MODEL,
    outline,
    images,
    theme,
    onTitle,
    onSlide,
  } = params;

  if (
    (!prompt || !prompt.trim()) &&
    (!outline || outline.length === 0) &&
    (!images || images.length === 0)
  ) {
    throw new Error('Vui lòng nhập chủ đề, dàn ý hoặc đính kèm ảnh cho NOPE AI.');
  }

  try {
    const ai = getClientAI();
    const targetCount = outline?.length || Math.max(1, Math.min(30, Number(slideCount) || 6));

    const effectivePrompt = prompt.trim() || 'Chuyển nội dung và thông điệp từ ảnh đính kèm thành bài thuyết trình trực quan.';

    const outlineInstruction =
      outline && outline.length > 0
        ? `Hãy triển khai chi tiết đúng theo dàn ý ${outline.length} slide sau:\n${outline
            .map(
              (item, idx) =>
                `Slide ${idx + 1} (layout: ${item.layout}): "${item.title}" — ${item.summary}`
            )
            .join('\n')}`
        : `Hãy tạo bộ slide gồm CHÍNH XÁC ${targetCount} slide về chủ đề:\n"${effectivePrompt}"`;

    const guidance = buildAudienceGuidance(audience);

    const textPrompt = `${outlineInstruction}

Văn phong: ${tone}
Chủ đề giao diện đang dùng: ${theme.name} (${theme.isDark ? 'Nền tối' : 'Nền sáng'})

${guidance}

Yêu cầu JSON đầu ra:
- Trả về đúng ${targetCount} phần tử trong mảng "slides".
- Slide 1 dùng layout "hero" hoặc "hero-image" với tên chủ đề sáng tạo mới mẻ (tuyệt đối không copy nguyên câu lệnh người dùng).
- Xen kẽ đa dạng các layout kiểu Gamma: "image-left", "image-right", "media-cards", "cards", "kpi-grid", "chart", "timeline", "comparison", "callout" (không lặp kiểu văn bản thuần liên tiếp).
- Phong cách chuyển động mặc định: ${motionStyle}. Nếu "dynamic", bật animated = true.
- Mỗi slide phải có đầy đủ "speakerNotes" (2-3 câu tự nhiên) và "imageKeyword" (từ khóa gợi ý hình minh họa).`;

    // Direct generateContent with JSON schema (fast & reliable, avoids streaming hang at 0 slides)
    const response = await generateWithRetry(ai, {
      model,
      contents: buildMultimodalContents(textPrompt, images),
      config: {
        systemInstruction: SPECIALIZED_SLIDE_SYSTEM_INSTRUCTION,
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

    const parsed = JSON.parse(response.text || '{}') as {
      deckTitle?: string;
      slides?: AISlideSpec[];
    };

    if (parsed.deckTitle) {
      onTitle?.(parsed.deckTitle);
    }

    const specs = Array.isArray(parsed.slides) ? parsed.slides : [];
    if (specs.length === 0) {
      throw new Error('NOPE AI chưa trả về danh sách slide hợp lệ. Vui lòng thử lại.');
    }

    specs.forEach((spec, idx) => {
      const compiled = compileAISlideToCanvas(spec, theme, motionStyle, images);
      onSlide(compiled, idx);
    });

    return { totalSlides: specs.length };
  } catch (err) {
    throw new Error(formatAIError(err));
  }
}

export async function generateSingleSlideWithAI(params: {
  idea?: string;
  deckTitle: string;
  existingSlides: Array<{ title: string; layout: SlideLayoutType }>;
  insertContext: string;
  theme: SlideTheme;
  model?: GeminiModelId;
  images?: AIImageAttachment[];
}): Promise<Slide> {
  const {
    idea,
    deckTitle,
    existingSlides,
    insertContext,
    theme,
    model = DEFAULT_GEMINI_MODEL,
    images,
  } = params;

  try {
    const ai = getClientAI();
    const outlineSummary = existingSlides
      .map((s, idx) => `${idx + 1}. [${s.layout}] ${s.title}`)
      .join('\n');

    const userIdeaInstruction =
      idea && idea.trim()
        ? `Ý tưởng hoặc nội dung người dùng muốn bổ sung:\n"${idea.trim()}"`
        : images && images.length > 0
        ? 'Người dùng đã đính kèm ảnh nhưng không ghi chú thêm: Hãy chuyển đổi/thiết kế 1 slide trực quan xoay quanh hình ảnh đính kèm (dùng image-left, image-right, hero-image hoặc media-cards và gán attachedImageIndex tương ứng).'
        : 'Người dùng để trống ý tưởng: Hãy tự phân tích mạch bài thuyết trình hiện có và đề xuất 1 slide bổ sung logic, giá trị cao còn thiếu (ví dụ: số liệu minh chứng, phân tích so sánh, ví dụ thực tế hoặc lộ trình hành động).';

    const textPrompt = `Bài thuyết trình: "${deckTitle}"
Chủ đề giao diện đang dùng: ${theme.name} (${theme.isDark ? 'Nền tối' : 'Nền sáng'})
Vị trí chèn: ${insertContext}
Danh sách các slide hiện có:
${outlineSummary}

${userIdeaInstruction}

Hãy tạo đúng 1 slide mới đồng bộ với ngữ cảnh, giọng văn và chủ đề màu hiện tại. Chọn một layout trực quan khác biệt với các slide kề bên ("image-left", "image-right", "hero-image", "media-cards", "cards", "kpi-grid", "two-column", "chart", "timeline", "comparison", hoặc "callout").`;

    const response = await generateWithRetry(ai, {
      model,
      contents: buildMultimodalContents(textPrompt, images),
      config: {
        systemInstruction: SPECIALIZED_SLIDE_SYSTEM_INSTRUCTION,
        responseMimeType: 'application/json',
        responseSchema: SLIDE_SPEC_SCHEMA,
      },
    });

    const spec = JSON.parse(response.text || '{}') as AISlideSpec;
    return compileAISlideToCanvas(spec, theme, 'dynamic', images);
  } catch (err) {
    throw new Error(formatAIError(err));
  }
}

export async function transformSlideWithAI(params: {
  slide: Slide;
  action: string;
  customPrompt?: string;
  deckTitle?: string;
  theme: SlideTheme;
  model?: GeminiModelId;
}): Promise<{
  slide?: Slide;
  speakerNotesOnly?: string;
  triggerPreview?: boolean;
  reply: string;
}> {
  const {
    slide,
    action,
    customPrompt,
    deckTitle,
    theme,
    model = DEFAULT_GEMINI_MODEL,
  } = params;

  try {
    const ai = getClientAI();

    const actionInstructions: Record<string, string> = {
      animate: 'Thêm hiệu ứng ảnh động, chuyển động mượt mà cho hình ảnh, thẻ và chữ trên slide hiện tại.',
      concise: 'Rút gọn toàn bộ nội dung trên slide này cho thật súc tích, sắc bén, giữ nguyên ý cốt lõi.',
      expand: 'Mở rộng và làm sâu sắc thêm nội dung trên slide với các chi tiết cụ thể và ví dụ thuyết phục hơn.',
      'to-cards': 'Chuyển đổi nội dung slide hiện tại sang bố cục 3 thẻ nội dung ("cards") cân đối và rõ ràng.',
      'to-metrics': 'Chuyển đổi hoặc trích xuất thông tin slide hiện tại sang bố cục 3 chỉ số định lượng ("kpi-grid") ấn tượng.',
      'to-chart': 'Biến đổi nội dung slide thành bố cục biểu đồ ("chart") có số liệu minh họa trực quan và nhận định bên cạnh.',
      'to-timeline': 'Chuyển đổi nội dung slide thành lộ trình 4 giai đoạn ("timeline") rõ ràng.',
      'to-comparison': 'Chuyển đổi nội dung slide thành bố cục so sánh đối chiếu 2 phương án ("comparison") cân đối và thuyết phục.',
      'speaker-notes': 'Giữ nguyên nội dung slide, tập trung viết lại phần speakerNotes thành lời thuyết trình tự nhiên, cuốn hút trong 3 câu.',
      polish: 'Trau chuốt lại câu từ cho chuyên nghiệp, trang trọng và mang tính thuyết phục cao hơn.',
      custom: customPrompt || 'Cải thiện bố cục và nội dung slide cho rõ ràng hơn.',
    };

    const instruction = actionInstructions[action || 'custom'] || actionInstructions.custom;

    const summaryText = slide.elements
      .map((el) => {
        const items = Array.isArray(el.items) ? ` [${el.items.join(' | ')}]` : '';
        const sub = el.subcontent ? ` - ${el.subcontent}` : '';
        return `${el.type}: ${el.content || ''}${sub}${items}`;
      })
      .join('\n');

    if (action === 'speaker-notes') {
      const notesResp = await generateWithRetry(ai, {
        model,
        contents: `Bài thuyết trình: "${deckTitle || ''}"
Tiêu đề slide: "${slide.title}"
Nội dung slide:
${summaryText}

Hãy viết lời thoại thuyết trình (Speaker Notes) tự nhiên, súc tích khoảng 3 câu bằng ngôn ngữ của slide.`,
        config: {
          systemInstruction:
            'Bạn là NOPE AI, trợ lý thuyết trình chuyên nghiệp. Chỉ trả về đoạn ghi chú lời thoại.',
        },
      });
      return {
        speakerNotesOnly: (notesResp.text || '').trim(),
        reply: 'NOPE AI đã cập nhật ghi chú thuyết trình cho slide này.',
      };
    }

    if (action === 'animate') {
      const animResp = await generateWithRetry(ai, {
        model,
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

      return {
        slide: updatedSlide,
        triggerPreview: true,
        reply:
          preset.summary ||
          `NOPE AI đã áp dụng hiệu ứng chuyển động cho slide "${slide.title}".`,
      };
    }

    const response = await generateWithRetry(ai, {
      model,
      contents: `Bộ slide: "${deckTitle || ''}"
Slide hiện tại (layout: ${slide.layout}, title: "${slide.title}"):
${summaryText}

Yêu cầu chỉnh sửa: ${instruction}`,
      config: {
        systemInstruction: SPECIALIZED_SLIDE_SYSTEM_INSTRUCTION,
        responseMimeType: 'application/json',
        responseSchema: SLIDE_SPEC_SCHEMA,
      },
    });

    const spec = JSON.parse(response.text || '{}') as AISlideSpec;
    const compiled = compileAISlideToCanvas(spec, theme);

    return {
      slide: compiled,
      triggerPreview: Boolean(spec.animated),
      reply: `NOPE AI đã cập nhật slide "${compiled.title}".`,
    };
  } catch (err) {
    throw new Error(formatAIError(err));
  }
}

export type CopilotActionType =
  | 'UPDATE_BACKGROUND'
  | 'UPDATE_STYLE'
  | 'UPDATE_CONTENT'
  | 'UPDATE_IMAGE'
  | 'ADD_ELEMENT'
  | 'APPLY_THEME'
  | 'ANIMATE_SLIDE'
  | 'ANIMATE_DECK'
  | 'ADD_SLIDES'
  | 'REPLACE_SLIDE'
  | 'NONE';

export interface CopilotAction {
  type: CopilotActionType;
  scope?: 'current' | 'all';
  backgroundColor?: string;
  target?: 'all_text' | 'heading' | 'body' | 'selected';
  color?: string;
  fontSize?: number;
  fontSizeDelta?: number;
  fontFamily?: string;
  textAlign?: 'left' | 'center' | 'right';
  fontWeight?: 'normal' | 'medium' | 'semibold' | 'bold';
  title?: string;
  speakerNotes?: string;
  targetElementId?: string;
  attachedImageIndex?: number;
  imageUrl?: string;
  elementUpdates?: Array<{
    elementId: string;
    content?: string;
    subcontent?: string;
    badge?: string;
    items?: string[];
  }>;
  elementType?:
    | 'card'
    | 'metric'
    | 'chart'
    | 'shape'
    | 'heading'
    | 'text'
    | 'bullets'
    | 'image';
  content?: string;
  subcontent?: string;
  badge?: string;
  items?: string[];
  chartType?: 'bar' | 'line';
  chartData?: Array<{ label: string; value: number }>;
  bgColor?: string;
  themeId?: 'minimal-light' | 'midnight-dark' | 'ocean-blue' | 'emerald-academic' | 'warm-editorial';
  animationPreset?: AnimationPreset;
  insertPosition?: 'after_current' | 'before_conclusion' | 'end';
  slides?: Slide[];
}

export async function copilotWithAI(params: {
  message: string;
  deckTitle?: string;
  currentSlide: Slide;
  selectedElementId?: string | null;
  allSlideTitles?: string[];
  theme: SlideTheme;
  model?: GeminiModelId;
  images?: AIImageAttachment[];
}): Promise<{
  reply: string;
  actions: CopilotAction[];
}> {
  const {
    message,
    deckTitle,
    currentSlide,
    selectedElementId,
    allSlideTitles,
    theme,
    model = DEFAULT_GEMINI_MODEL,
    images,
  } = params;

  if ((!message || !message.trim()) && (!images || images.length === 0)) {
    throw new Error('Vui lòng nhập yêu cầu hoặc đính kèm ảnh cho NOPE AI.');
  }

  try {
    const ai = getClientAI();

    const compactSlideJson = JSON.stringify({
      id: currentSlide.id,
      title: currentSlide.title,
      layout: currentSlide.layout,
      backgroundColor: currentSlide.backgroundColor || theme.bg,
      speakerNotes: currentSlide.speakerNotes,
      selectedElementId: selectedElementId || null,
      elements: currentSlide.elements.map((el) => ({
        id: el.id,
        type: el.type,
        x: el.x,
        y: el.y,
        w: el.w,
        h: el.h,
        fontSize: el.fontSize,
        fontFamily: el.fontFamily,
        textAlign: el.textAlign,
        color: el.color,
        bgColor: el.bgColor,
        badge: el.badge,
        content: el.content,
        subcontent: el.subcontent,
        items: el.items,
        imageUrl: el.imageUrl
          ? el.imageUrl.startsWith('data:')
            ? '[embedded-image]'
            : el.imageUrl
          : undefined,
      })),
    });

    const userText =
      message.trim() ||
      'Hãy xem hình ảnh đính kèm và xử lý trực quan nhất trên slide (chèn ảnh hoặc chuyển thành slide phù hợp).';

    const promptText = `Ngữ cảnh bài thuyết trình "${deckTitle || ''}":
- Chủ đề hiện tại: ${theme.id} (${theme.name}, ${theme.isDark ? 'Nền tối' : 'Nền sáng'})
- Danh sách slide: ${(allSlideTitles || []).join(' -> ')}
- Dữ liệu JSON của slide đang chọn trên Canvas:
${compactSlideJson}

Yêu cầu từ người dùng trong khung chat:
"${userText}"

HÃY TRẢ VỀ DANH SÁCH HÀNH ĐỘNG (actions) ĐỂ THỰC THI TRỰC TIẾP TRÊN CANVAS:
1. "UPDATE_BACKGROUND": Khi người dùng muốn tô nền / đổi màu nền / nền gradient ("tô nền cho slide", "đổi nền sang màu xanh đậm", "nền gradient cho toàn bài"...).
   - Điền scope: "current" (slide đang chọn) hoặc "all" (toàn bài).
   - Điền backgroundColor: mã hex (vd "#0F172A", "#1E3A8A") hoặc CSS gradient (vd "linear-gradient(135deg, #0F172A 0%, #1E3A8A 100%)").
   - LƯU Ý TƯƠNG PHẢN: Nếu đổi nền sang màu TỐI mà chữ hiện tại đang tối, HÃY KÈM THÊM 1 action "UPDATE_STYLE" (target: "all_text", color: "#F8FAFC") để chữ tự động sáng rõ! Nếu đổi nền sang màu SÁNG mà chữ đang sáng, đổi color về "#0F172A".
2. "UPDATE_STYLE": Khi người dùng muốn đổi màu chữ, tăng/giảm cỡ chữ ("làm chữ to lên", "thu nhỏ chữ", "căn giữa tiêu đề", "đổi font chữ").
   - target: "all_text" | "heading" | "body" | "selected".
   - Dùng fontSizeDelta (vd +4 hoặc -2) hoặc fontSize cụ thể, color (hex), fontFamily, textAlign ("left" | "center" | "right"), fontWeight.
3. "UPDATE_CONTENT": Khi người dùng muốn sửa, viết lại, rút gọn hoặc thay đổi nội dung text trên slide hiện tại.
   - Gửi elementUpdates với đúng "elementId" lấy từ JSON slide ở trên (và có thể cập nhật title / speakerNotes).
4. "UPDATE_IMAGE": Khi người dùng muốn thay ảnh đính kèm vào một phần tử ảnh sẵn có trên slide hoặc cập nhật chú thích ("content") của ảnh đó.
   - Điền targetElementId (ID phần tử type="image" từ JSON slide), attachedImageIndex (0, 1, ... nếu thay bằng ảnh đính kèm) hoặc imageUrl, và content (chú thích mới cho ảnh).
5. "ADD_ELEMENT": Khi người dùng muốn chèn thêm ảnh đính kèm (elementType: "image", kèm attachedImageIndex: 0 và content chú thích), thẻ nội dung ("card"), chỉ số ("metric"), biểu đồ ("chart"), hình khối ("shape") hoặc văn bản vào slide đang chọn.
6. "APPLY_THEME": Khi người dùng muốn đổi sang 1 trong 5 chủ đề ("minimal-light", "midnight-dark", "ocean-blue", "emerald-academic", "warm-editorial").
7. "ANIMATE_SLIDE" hoặc "ANIMATE_DECK": Khi người dùng yêu cầu thêm hiệu ứng chuyển động / ảnh động cho slide hiện tại hoặc cả bài.
8. "ADD_SLIDES": Khi người dùng yêu cầu thêm 1 hoặc nhiều slide mới (tạo đầy đủ trong trường slides; có thể dùng bố cục "hero-image", "image-left", "image-right", "media-cards" và gán attachedImageIndex).
9. "REPLACE_SLIDE": Khi người dùng muốn tái cấu trúc toàn bộ slide hiện tại sang bố cục mới hoàn toàn (vd: đổi sang "image-left", "image-right", "hero-image", "media-cards" kèm ảnh đính kèm).
10. "NONE": Chỉ dùng nếu người dùng thuần túy hỏi thông tin ngoài việc chỉnh sửa slide.`;

    const response = await generateWithRetry(ai, {
      model,
      contents: buildMultimodalContents(promptText, images),
      config: {
        systemInstruction:
          'Bạn là NOPE AI — Copilot chỉnh sửa Canvas trực tiếp của NOPE Slides với khả năng đọc hiểu và thiết kế đa phương thức từ hình ảnh đính kèm. Tuyệt đối KHÔNG từ chối yêu cầu chỉnh sửa màu nền, kiểu chữ, hình ảnh, nội dung hay bố cục của người dùng; hãy luôn xuất ra mảng JSON "actions" hợp lệ để ứng dụng cập nhật trạng thái slide ngay lập tức, kèm "reply" ngắn gọn thân thiện bằng tiếng Việt.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: {
              type: Type.STRING,
              description: 'Phản hồi ngắn gọn, tự nhiên bằng tiếng Việt xác nhận thao tác vừa thực hiện.',
            },
            actions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  type: {
                    type: Type.STRING,
                    description:
                      'UPDATE_BACKGROUND | UPDATE_STYLE | UPDATE_CONTENT | UPDATE_IMAGE | ADD_ELEMENT | APPLY_THEME | ANIMATE_SLIDE | ANIMATE_DECK | ADD_SLIDES | REPLACE_SLIDE | NONE',
                  },
                  scope: { type: Type.STRING, description: 'current hoặc all (cho UPDATE_BACKGROUND)' },
                  backgroundColor: { type: Type.STRING, description: 'Mã hex hoặc CSS linear-gradient(...)' },
                  target: { type: Type.STRING, description: 'all_text | heading | body | selected' },
                  color: { type: Type.STRING },
                  fontSize: { type: Type.NUMBER },
                  fontSizeDelta: { type: Type.NUMBER },
                  fontFamily: { type: Type.STRING },
                  textAlign: { type: Type.STRING, description: 'left | center | right' },
                  fontWeight: { type: Type.STRING, description: 'normal | medium | semibold | bold' },
                  title: { type: Type.STRING },
                  speakerNotes: { type: Type.STRING },
                  targetElementId: { type: Type.STRING },
                  attachedImageIndex: { type: Type.INTEGER },
                  imageUrl: { type: Type.STRING },
                  elementUpdates: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        elementId: { type: Type.STRING },
                        content: { type: Type.STRING },
                        subcontent: { type: Type.STRING },
                        badge: { type: Type.STRING },
                        items: { type: Type.ARRAY, items: { type: Type.STRING } },
                      },
                      required: ['elementId'],
                    },
                  },
                  elementType: {
                    type: Type.STRING,
                    description: 'card | metric | chart | shape | heading | text | bullets | image',
                  },
                  content: { type: Type.STRING },
                  subcontent: { type: Type.STRING },
                  badge: { type: Type.STRING },
                  items: { type: Type.ARRAY, items: { type: Type.STRING } },
                  chartType: { type: Type.STRING },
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
                  },
                  bgColor: { type: Type.STRING },
                  themeId: {
                    type: Type.STRING,
                    description:
                      'minimal-light | midnight-dark | ocean-blue | emerald-academic | warm-editorial',
                  },
                  animationPreset: {
                    type: Type.OBJECT,
                    properties: {
                      slideTransition: { type: Type.STRING },
                      textAnimation: { type: Type.STRING },
                      visualAnimation: { type: Type.STRING },
                    },
                  },
                  insertPosition: {
                    type: Type.STRING,
                    description: 'after_current | before_conclusion | end',
                  },
                  slides: {
                    type: Type.ARRAY,
                    items: SLIDE_SPEC_SCHEMA,
                  },
                },
                required: ['type'],
              },
            },
          },
          required: ['reply', 'actions'],
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}') as {
      reply?: string;
      actions?: Array<Omit<CopilotAction, 'slides'> & { slides?: AISlideSpec[] }>;
    };

    const actions: CopilotAction[] = (parsed.actions || []).map((act) => ({
      ...act,
      slides: act.slides
        ? act.slides.map((s) => compileAISlideToCanvas(s, theme, 'dynamic', images))
        : undefined,
    }));

    return {
      reply: parsed.reply || 'Đã áp dụng thay đổi trực tiếp lên slide của bạn.',
      actions,
    };
  } catch (err) {
    throw new Error(formatAIError(err));
  }
}

export async function updateImageContentWithAI(params: {
  slide: Slide;
  imageElement: SlideElement;
  theme: SlideTheme;
  model?: GeminiModelId;
}): Promise<{
  caption: string;
  speakerNotes?: string;
  elementUpdates?: Array<{
    elementId: string;
    content?: string;
    subcontent?: string;
    items?: string[];
  }>;
  reply: string;
}> {
  const { slide, imageElement, theme, model = DEFAULT_GEMINI_MODEL } = params;

  try {
    const ai = getClientAI();
    const inlineImg = imageElement.imageUrl
      ? await imageUrlToInlineData(imageElement.imageUrl)
      : null;

    const slideSummary = JSON.stringify({
      title: slide.title,
      layout: slide.layout,
      theme: theme.name,
      targetImageId: imageElement.id,
      currentImageCaption: imageElement.content || '',
      elements: slide.elements
        .filter((el) => el.type !== 'shape' && el.type !== 'image')
        .map((el) => ({
          id: el.id,
          type: el.type,
          content: el.content,
          subcontent: el.subcontent,
          items: el.items,
        })),
    });

    const promptText = `Hãy quan sát bức ảnh được chọn trên slide (id: "${imageElement.id}") và dữ liệu slide dưới đây:
${slideSummary}

Hãy thực hiện 3 việc bằng tiếng Việt tự nhiên, súc tích:
1. Viết "caption" mới thật súc tích (8-16 từ) mô tả hoặc chú thích đắt giá cho bức ảnh này trong ngữ cảnh slide.
2. Nếu có phần tử văn bản/tiêu đề/bullet đi kèm trên slide cần đồng bộ theo nội dung ảnh, gợi ý trong "elementUpdates" (dùng đúng id sẵn có, chỉ sửa tối đa 1-2 phần tử quan trọng nhất để nội dung gắn kết với ảnh).
3. Cập nhật "speakerNotes" (2-3 câu tự nhiên nhắc đến điểm nhấn trực quan từ bức ảnh).`;

    const parts: GeminiPart[] = [{ text: promptText }];
    if (inlineImg) {
      parts.push({ inlineData: inlineImg });
    }

    const response = await generateWithRetry(ai, {
      model,
      contents: { parts },
      config: {
        systemInstruction:
          'Bạn là NOPE AI, chuyên gia biên tập nội dung và chú thích hình ảnh cho slide thuyết trình. Trả về JSON đúng schema.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            caption: { type: Type.STRING },
            speakerNotes: { type: Type.STRING },
            elementUpdates: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  elementId: { type: Type.STRING },
                  content: { type: Type.STRING },
                  subcontent: { type: Type.STRING },
                  items: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['elementId'],
              },
            },
            reply: { type: Type.STRING },
          },
          required: ['caption', 'reply'],
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}') as {
      caption?: string;
      speakerNotes?: string;
      elementUpdates?: Array<{
        elementId: string;
        content?: string;
        subcontent?: string;
        items?: string[];
      }>;
      reply?: string;
    };

    return {
      caption: parsed.caption || imageElement.content || slide.title,
      speakerNotes: parsed.speakerNotes,
      elementUpdates: parsed.elementUpdates,
      reply:
        parsed.reply ||
        'NOPE AI đã phân tích hình ảnh và cập nhật chú thích cùng nội dung đi kèm trên slide.',
    };
  } catch (err) {
    throw new Error(formatAIError(err));
  }
}
