import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ListOrdered,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { SLIDE_THEMES } from '../data/themes';
import {
  AIImageAttachment,
  AIOutlineItem,
  GeminiModelId,
  SlideLayoutType,
} from '../types/presentation';
import {
  extractClipboardImageFiles,
  MAX_ATTACHED_IMAGES,
  processImageFiles,
} from '../utils/imageAttachment';
import { createId, LAYOUT_OPTIONS } from '../utils/slideLayouts';
import {
  AIRetryStatus,
  DEFAULT_GEMINI_MODEL,
  generateOutlineWithAI,
  getEffectiveGeminiApiKey,
  isApiKeyErrorMessage,
  subscribeAIRetryStatus,
} from '../services/nopeAi';
import { ImageAttachmentBar } from './ImageAttachmentBar';
import { TempApiKeyBox } from './TempApiKeyBox';

export interface StreamGenerateRequest {
  prompt: string;
  slideCount: number;
  tone: string;
  audience: string;
  motionStyle: 'dynamic' | 'subtle' | 'static';
  themeId: string;
  model: GeminiModelId;
  outline?: AIOutlineItem[];
  suggestedTitle?: string;
  images?: AIImageAttachment[];
}

interface AIGeneratorModalProps {
  open: boolean;
  currentThemeId: string;
  defaultModel?: GeminiModelId;
  onClose: () => void;
  onStartStreamGenerate: (req: StreamGenerateRequest) => void;
}

const EXAMPLE_PROMPTS = [
  'Thuyết trình về biến đổi khí hậu và hành động của học sinh trong trường học',
  'Phân tích tác phẩm Văn học hoặc một cột mốc lịch sử quan trọng theo góc nhìn mới',
  'Pitch Deck gọi vốn vòng Seed cho nền tảng logistics xanh tại Việt Nam',
];

const AUDIENCE_PRESETS = [
  'Học sinh Tiểu học / THCS',
  'Học sinh THPT',
  'Sinh viên Đại học & Giảng viên',
  'Hội đồng chấm đề tài nghiên cứu',
  'Ban lãnh đạo & Đối tác',
  'Khách hàng & Cộng đồng',
];

export const AIGeneratorModal: React.FC<AIGeneratorModalProps> = ({
  open,
  currentThemeId,
  defaultModel = DEFAULT_GEMINI_MODEL,
  onClose,
  onStartStreamGenerate,
}) => {
  const [step, setStep] = useState<'prompt' | 'outline'>('prompt');
  const [prompt, setPrompt] = useState('');
  const [slideCountPreset, setSlideCountPreset] = useState<'4' | '6' | '8' | '10' | 'custom'>('6');
  const [customSlideCount, setCustomSlideCount] = useState<number>(12);
  const [tone, setTone] = useState('Chuyên nghiệp & Thuyết phục');
  const [audience, setAudience] = useState('Ban lãnh đạo & Đối tác');
  const [motionStyle, setMotionStyle] = useState<'dynamic' | 'subtle' | 'static'>('dynamic');
  const [model, setModel] = useState<GeminiModelId>(defaultModel);
  const [themeId, setThemeId] = useState(currentThemeId);
  const [deckTitle, setDeckTitle] = useState('');
  const [outline, setOutline] = useState<AIOutlineItem[]>([]);
  const [attachedImages, setAttachedImages] = useState<AIImageAttachment[]>([]);
  const [loadingOutline, setLoadingOutline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryStatus, setRetryStatus] = useState<AIRetryStatus | null>(null);
  const [, setKeyVersion] = useState(0);

  useEffect(() => {
    return subscribeAIRetryStatus(setRetryStatus);
  }, []);

  if (!open) return null;

  const hasPromptOrImage = Boolean(prompt.trim() || attachedImages.length > 0);

  const handlePromptPaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pastedFiles = extractClipboardImageFiles(e);
    if (pastedFiles.length === 0) return;
    e.preventDefault();
    const added = await processImageFiles(pastedFiles, attachedImages.length);
    if (added.length > 0) {
      setAttachedImages((prev) => [...prev, ...added].slice(0, MAX_ATTACHED_IMAGES));
    }
  };

  const effectiveSlideCount =
    slideCountPreset === 'custom'
      ? Math.max(1, Math.min(30, Math.round(Number(customSlideCount) || 1)))
      : Number(slideCountPreset);

  const handleFetchOutline = async () => {
    if (!hasPromptOrImage || loadingOutline) return;
    setLoadingOutline(true);
    setError(null);
    try {
      const data = await generateOutlineWithAI({
        prompt: prompt.trim(),
        slideCount: effectiveSlideCount,
        tone,
        audience,
        model,
        images: attachedImages,
      });
      if (!data.outline?.length) {
        throw new Error('NOPE AI chưa thể lập dàn ý lúc này.');
      }
      setDeckTitle(data.deckTitle || prompt.trim().slice(0, 50) || 'Bài thuyết trình từ hình ảnh');
      setOutline(data.outline);
      setStep('outline');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi khi lập dàn ý.');
    } finally {
      setLoadingOutline(false);
    }
  };

  const handleDirectStream = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasPromptOrImage || loadingOutline) return;
    onStartStreamGenerate({
      prompt: prompt.trim(),
      slideCount: effectiveSlideCount,
      tone,
      audience,
      motionStyle,
      themeId,
      model,
      images: attachedImages,
    });
    setAttachedImages([]);
    setStep('prompt');
    onClose();
  };

  const handleGenerateFromOutline = () => {
    if (outline.length === 0) return;
    onStartStreamGenerate({
      prompt: prompt.trim(),
      slideCount: outline.length,
      tone,
      audience,
      motionStyle,
      themeId,
      model,
      outline,
      suggestedTitle: deckTitle,
      images: attachedImages,
    });
    setAttachedImages([]);
    setStep('prompt');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-blue-700" />
            <h2
              className="text-base font-bold text-slate-900"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {step === 'prompt'
                ? 'Tạo bài thuyết trình với NOPE AI'
                : 'Xem & tinh chỉnh dàn ý trước khi tạo'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loadingOutline}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {step === 'prompt' ? (
          <form onSubmit={handleDirectStream} className="p-6 space-y-5 overflow-y-auto">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Chủ đề, ý tưởng hoặc ghi chú của bạn
              </label>
              <textarea
                rows={4}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onPaste={handlePromptPaste}
                placeholder="Ví dụ: Thiết kế bài thuyết trình gọi vốn cho nền tảng nông nghiệp thông minh... Hoặc dán ảnh tài liệu / ảnh sản phẩm (Ctrl+V) để NOPE AI chuyển thành slide!"
                className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-blue-600 focus:bg-white resize-none"
              />
              <div className="mt-2.5">
                <ImageAttachmentBar
                  images={attachedImages}
                  onChange={setAttachedImages}
                  disabled={loadingOutline}
                />
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {EXAMPLE_PROMPTS.map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => setPrompt(ex)}
                    className="text-[11px] text-slate-600 hover:text-blue-700 bg-slate-100 hover:bg-blue-50 px-2.5 py-1 rounded-md transition-colors text-left"
                  >
                    {ex}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Số lượng slide
                </label>
                <select
                  value={slideCountPreset}
                  onChange={(e) =>
                    setSlideCountPreset(e.target.value as '4' | '6' | '8' | '10' | 'custom')
                  }
                  className="w-full px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg outline-none focus:border-blue-600"
                >
                  <option value="4">4 slide (Ngắn gọn)</option>
                  <option value="6">6 slide (Tiêu chuẩn)</option>
                  <option value="8">8 slide (Chi tiết)</option>
                  <option value="10">10 slide (Chuyên sâu)</option>
                  <option value="custom">Tùy chọn (Nhập số lượng...)</option>
                </select>
                {slideCountPreset === 'custom' && (
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={customSlideCount}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '') {
                          setCustomSlideCount(1);
                          return;
                        }
                        const num = Math.max(1, Math.min(30, Number(val) || 1));
                        setCustomSlideCount(num);
                      }}
                      className="w-24 px-2.5 py-1.5 text-xs font-semibold tabular-nums text-slate-900 bg-slate-50 border border-blue-300 rounded-lg outline-none focus:border-blue-600 focus:bg-white"
                      aria-label="Nhập số lượng slide tùy chọn từ 1 đến 30"
                    />
                    <span className="text-[11px] text-slate-500 whitespace-nowrap">
                      slide (1–30)
                    </span>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Văn phong
                </label>
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg outline-none focus:border-blue-600"
                >
                  <option>Chuyên nghiệp & Thuyết phục</option>
                  <option>Sáng tạo & Truyền cảm hứng</option>
                  <option>Súc tích cho Nhà đầu tư</option>
                  <option>Học thuật & Phân tích</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Đối tượng nghe
                </label>
                <input
                  type="text"
                  list="nope-audience-presets"
                  value={audience}
                  onChange={(e) => setAudience(e.target.value)}
                  placeholder="Chọn hoặc nhập đối tượng..."
                  className="w-full px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg outline-none focus:border-blue-600"
                />
                <datalist id="nope-audience-presets">
                  {AUDIENCE_PRESETS.map((preset) => (
                    <option key={preset} value={preset} />
                  ))}
                </datalist>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {['Học sinh THCS', 'Học sinh THPT', 'Sinh viên Đại học'].map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setAudience(tag)}
                      className={`text-[10px] px-1.5 py-0.5 rounded transition-colors ${
                        audience === tag
                          ? 'bg-blue-700 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Mô hình NopeAI
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      {
                        id: 'gemini-3-flash',
                        label: 'NopeAI Flash',
                        desc: 'Mặc định · Tốc độ cao',
                      },
                      {
                        id: 'gemini-3.1-pro-preview',
                        label: 'NopeAI Pro',
                        desc: 'Phân tích chuyên sâu',
                      },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setModel(opt.id)}
                      className={`px-3 py-2 rounded-lg border text-left transition-all ${
                        model === opt.id
                          ? 'border-blue-600 ring-2 ring-blue-600/15 bg-blue-50/40'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="text-xs font-semibold text-slate-900 truncate">{opt.label}</div>
                      <div className="text-[11px] text-slate-500 truncate">{opt.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Hiệu ứng chuyển động slide
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      {
                        id: 'dynamic',
                        label: 'Sinh động',
                        desc: 'Ảnh nổi & thẻ mượt',
                      },
                      {
                        id: 'subtle',
                        label: 'Tinh tế',
                        desc: 'Hiện dần chuyên nghiệp',
                      },
                      {
                        id: 'static',
                        label: 'Tối giản',
                        desc: 'Tĩnh hoàn toàn',
                      },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setMotionStyle(opt.id)}
                      className={`px-2.5 py-2 rounded-lg border text-left transition-all ${
                        motionStyle === opt.id
                          ? 'border-blue-600 ring-2 ring-blue-600/15 bg-blue-50/40'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="text-xs font-semibold text-slate-900 truncate">{opt.label}</div>
                      <div className="text-[11px] text-slate-500 truncate">{opt.desc}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                Chọn chủ đề màu sắc
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {SLIDE_THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setThemeId(t.id)}
                    className={`px-3 py-2 rounded-lg border text-left flex items-center gap-2 transition-all ${
                      themeId === t.id
                        ? 'border-blue-600 ring-2 ring-blue-600/15 bg-blue-50/40'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-sm border border-black/10 shrink-0"
                      style={{ backgroundColor: t.bg }}
                    />
                    <span
                      className="w-2.5 h-4 rounded-sm shrink-0"
                      style={{ backgroundColor: t.accent }}
                    />
                    <span className="text-xs font-medium text-slate-800 truncate">{t.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {loadingOutline && retryStatus && (
              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-700 shrink-0" />
                <span>{retryStatus.message}</span>
              </div>
            )}

            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {error}
              </div>
            )}

            {(!getEffectiveGeminiApiKey() || isApiKeyErrorMessage(error)) && (
              <TempApiKeyBox
                onSaved={() => {
                  setError(null);
                  setKeyVersion((v) => v + 1);
                }}
              />
            )}

            <div className="flex items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={handleFetchOutline}
                disabled={!hasPromptOrImage || loadingOutline}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors disabled:opacity-50"
              >
                {loadingOutline ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Đang lập dàn ý...</span>
                  </>
                ) : (
                  <>
                    <ListOrdered className="w-3.5 h-3.5" />
                    <span>Xem & sửa dàn ý trước</span>
                  </>
                )}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={loadingOutline}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={!hasPromptOrImage || loadingOutline}
                  className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Tạo slide trực tiếp</span>
                </button>
              </div>
            </div>
          </form>
        ) : (
          <div className="p-6 space-y-4 overflow-y-auto flex-1">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Tên bài thuyết trình
              </label>
              <input
                type="text"
                value={deckTitle}
                onChange={(e) => setDeckTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:border-blue-600 focus:bg-white"
              />
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 tabular-nums">
                  Cấu trúc {outline.length} slide
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setOutline((prev) => [
                      ...prev,
                      {
                        id: createId('out'),
                        title: 'Slide bổ sung mới',
                        layout: 'cards',
                        summary: 'Trình bày 3 điểm nhấn quan trọng tiếp theo.',
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Thêm thẻ</span>
                </button>
              </div>

              {outline.map((item, idx) => (
                <div
                  key={item.id}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-semibold text-slate-400 tabular-nums w-5">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <input
                      type="text"
                      value={item.title}
                      onChange={(e) =>
                        setOutline((prev) =>
                          prev.map((o) => (o.id === item.id ? { ...o, title: e.target.value } : o))
                        )
                      }
                      className="flex-1 text-xs font-semibold text-slate-900 bg-white border border-slate-200 rounded-md px-2.5 py-1.5 outline-none focus:border-blue-600"
                    />
                    <select
                      value={item.layout}
                      onChange={(e) =>
                        setOutline((prev) =>
                          prev.map((o) =>
                            o.id === item.id
                              ? { ...o, layout: e.target.value as SlideLayoutType }
                              : o
                          )
                        )
                      }
                      className="text-xs text-slate-700 bg-white border border-slate-200 rounded-md px-2 py-1.5 outline-none"
                    >
                      {LAYOUT_OPTIONS.filter((l) => l.id !== 'blank').map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    {outline.length > 2 && (
                      <button
                        type="button"
                        onClick={() =>
                          setOutline((prev) => prev.filter((o) => o.id !== item.id))
                        }
                        className="p-1.5 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={item.summary}
                    onChange={(e) =>
                      setOutline((prev) =>
                        prev.map((o) => (o.id === item.id ? { ...o, summary: e.target.value } : o))
                      )
                    }
                    className="w-full text-xs text-slate-600 bg-white border border-slate-200/80 rounded-md px-2.5 py-1 outline-none focus:border-blue-600"
                  />
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setStep('prompt')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Quay lại</span>
              </button>

              <button
                type="button"
                onClick={handleGenerateFromOutline}
                className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Tạo {outline.length} slide ngay</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
