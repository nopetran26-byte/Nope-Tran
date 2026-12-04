import React, { useState, useRef, useEffect } from 'react';
import {
  ImagePlus,
  Link2,
  Palette,
  Send,
  Sparkles,
  SlidersHorizontal,
  Wand2,
  Loader2,
  X,
} from 'lucide-react';
import {
  AIChatMessage,
  AIImageAttachment,
  ElementAnimationType,
  GeminiModelId,
  Slide,
  SlideElement,
  SlideLayoutType,
  SlideTheme,
  SlideTransitionType,
} from '../types/presentation';
import { SLIDE_THEMES } from '../data/themes';
import {
  extractClipboardImageFiles,
  MAX_ATTACHED_IMAGES,
  processImageFile,
  processImageFiles,
} from '../utils/imageAttachment';
import { LAYOUT_OPTIONS } from '../utils/slideLayouts';
import {
  AIRetryStatus,
  getEffectiveGeminiApiKey,
  subscribeAIRetryStatus,
} from '../services/nopeAi';
import { ImageAttachmentBar } from './ImageAttachmentBar';
import { TempApiKeyBox } from './TempApiKeyBox';

interface RightPanelProps {
  activeSlide: Slide;
  selectedElement: SlideElement | null;
  theme: SlideTheme;
  onChangeTheme: (themeId: string) => void;
  onReflowLayout: (layout: SlideLayoutType) => void;
  onUpdateSlide: (patch: Partial<Slide>) => void;
  onUpdateElement: (id: string, patch: Partial<SlideElement>) => void;
  onCommitElementHistory: () => void;
  onTriggerPreviewAnim: () => void;
  onOpenAIGenerator: () => void;
  onOpenAddSlideAI: () => void;
  onTransformSlide: (action: string) => void;
  aiModel: GeminiModelId;
  onChangeAiModel: (model: GeminiModelId) => void;
  chatMessages: AIChatMessage[];
  onSendChatMessage: (text: string, images?: AIImageAttachment[]) => void;
  onUpdateImageWithAI?: (elementId: string) => void;
  aiBusy: boolean;
  onClose?: () => void;
}

const QUICK_AI_ACTIONS = [
  { id: 'animate', label: 'Thêm hiệu ứng động' },
  { id: 'animate-all', label: 'Hiệu ứng toàn bài' },
  { id: 'concise', label: 'Viết súc tích' },
  { id: 'expand', label: 'Mở rộng chi tiết' },
  { id: 'to-cards', label: 'Đổi sang 3 thẻ' },
  { id: 'to-comparison', label: 'Dạng so sánh' },
  { id: 'to-chart', label: 'Tạo biểu đồ' },
  { id: 'to-timeline', label: 'Dạng lộ trình' },
  { id: 'polish', label: 'Trau chuốt' },
];

const COPILOT_SUGGESTIONS = [
  'Đổi nền slide sang xanh đậm',
  'Làm chữ to hơn và căn giữa',
  'Thêm 1 thẻ KPI nổi bật',
  'Tạo hiệu ứng ảnh động cho slide này',
];

const COLOR_SWATCHES = [
  '#0F172A',
  '#18181B',
  '#475569',
  '#FFFFFF',
  '#FAF7F2',
  '#2563EB',
  '#0284C7',
  '#059669',
  '#B45309',
  '#38BDF8',
];

export const RightPanel: React.FC<RightPanelProps> = ({
  activeSlide,
  selectedElement,
  theme,
  onChangeTheme,
  onReflowLayout,
  onUpdateSlide,
  onUpdateElement,
  onCommitElementHistory,
  onTriggerPreviewAnim,
  onOpenAIGenerator,
  onOpenAddSlideAI,
  onTransformSlide,
  aiModel,
  onChangeAiModel,
  chatMessages,
  onSendChatMessage,
  onUpdateImageWithAI,
  aiBusy,
  onClose,
}) => {
  const [tab, setTab] = useState<'ai' | 'design'>('ai');
  const [input, setInput] = useState('');
  const [attachedImages, setAttachedImages] = useState<AIImageAttachment[]>([]);
  const [, setKeyVersion] = useState(0);
  const [retryStatus, setRetryStatus] = useState<AIRetryStatus | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const designImageInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return subscribeAIRetryStatus(setRetryStatus);
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [chatMessages, aiBusy]);

  const handleChatPaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pastedFiles = extractClipboardImageFiles(e);
    if (pastedFiles.length === 0) return;
    e.preventDefault();
    const added = await processImageFiles(pastedFiles, attachedImages.length);
    if (added.length > 0) {
      setAttachedImages((prev) => [...prev, ...added].slice(0, MAX_ATTACHED_IMAGES));
    }
  };

  const handleDesignImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedElement || selectedElement.type !== 'image') return;
    const processed = await processImageFile(file);
    if (processed) {
      onUpdateElement(selectedElement.id, { imageUrl: processed.dataUrl });
      onCommitElementHistory();
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if ((!input.trim() && attachedImages.length === 0) || aiBusy) return;
    onSendChatMessage(input.trim(), attachedImages);
    setInput('');
    setAttachedImages([]);
  };

  return (
    <>
      {/* Mobile Backdrop */}
      <div
        onClick={onClose}
        className="md:hidden fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-[1px]"
        aria-hidden="true"
      />

      {/* Bottom Sheet on mobile (<768px) / Right Sidebar on desktop (>=768px) */}
      <aside className="fixed inset-x-0 bottom-0 z-40 h-[78vh] rounded-t-2xl border-t border-slate-200 shadow-2xl bg-white flex flex-col md:static md:z-auto md:w-[340px] md:h-full md:rounded-none md:border-t-0 md:border-l md:shadow-none md:shrink-0">
        {/* Mobile Bottom Sheet Handle & Explicit Close Bar */}
        <div className="md:hidden pt-2 pb-1 px-4 flex items-center justify-between border-b border-slate-100 shrink-0">
          <div className="w-8" aria-hidden="true" />
          <div className="w-10 h-1 rounded-full bg-slate-300" aria-hidden="true" />
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100"
            aria-label="Đóng bảng công cụ NOPE AI"
          >
            <span>Đóng</span>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Segmented Tabs */}
        <div className="p-2.5 border-b border-slate-200 shrink-0">
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setTab('ai')}
              className={`inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                tab === 'ai'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-blue-700" />
              <span>NOPE AI</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('design')}
              className={`inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                tab === 'design'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Chủ đề & Thiết kế</span>
            </button>
          </div>
        </div>

        {tab === 'ai' ? (
          <div className="flex-1 flex flex-col min-h-0">
            {/* Top Actions: Generate Full Deck & Add Single Slide with AI */}
            <div className="p-3.5 border-b border-slate-100 space-y-2.5 shrink-0">
              <button
                type="button"
                onClick={onOpenAIGenerator}
                className="w-full py-2.5 px-3 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>Tạo trọn bộ slide bằng NOPE AI</span>
              </button>

              <button
                type="button"
                onClick={onOpenAddSlideAI}
                disabled={aiBusy}
                className="w-full py-2 px-3 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200/80 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>+ Thêm slide bằng AI</span>
              </button>

              <div>
                <div className="text-[11px] font-semibold text-slate-500 mb-2">
                  Tác vụ nhanh cho slide đang chọn
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_AI_ACTIONS.map((act) => (
                    <button
                      key={act.id}
                      type="button"
                      disabled={aiBusy}
                      onClick={() => onTransformSlide(act.id)}
                      className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors disabled:opacity-50 whitespace-nowrap"
                    >
                      {act.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Chat Messages */}
            <div ref={scrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-3">
              {chatMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[92%] rounded-xl px-3 py-2 text-xs leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-800'
                    }`}
                  >
                    {msg.images && msg.images.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mb-2">
                        {msg.images.map((img, idx) => (
                          <img
                            key={`${msg.id}_img_${idx}`}
                            src={img.dataUrl}
                            alt={img.name}
                            className="w-16 h-16 object-cover rounded-lg border border-white/20"
                          />
                        ))}
                      </div>
                    )}
                    <p className="whitespace-pre-wrap">{msg.text}</p>
                    {msg.appliedAction && (
                      <div className="mt-1.5 pt-1.5 border-t border-slate-200/70 text-[11px] font-medium text-blue-700">
                        {msg.appliedAction}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {aiBusy && (
                <div
                  className={`flex items-center gap-2 text-xs rounded-xl px-3 py-2.5 border transition-colors ${
                    retryStatus
                      ? 'text-amber-800 bg-amber-50 border-amber-200'
                      : 'text-slate-500 bg-slate-50 border-slate-200'
                  }`}
                >
                  <Loader2
                    className={`w-3.5 h-3.5 animate-spin shrink-0 ${
                      retryStatus ? 'text-amber-700' : 'text-blue-700'
                    }`}
                  />
                  <span>{retryStatus ? retryStatus.message : 'NOPE AI đang xử lý yêu cầu...'}</span>
                </div>
              )}
            </div>

            {/* Prompt Composer */}
            <form onSubmit={handleSubmit} className="p-3 border-t border-slate-200 bg-white space-y-2 shrink-0">
              {!getEffectiveGeminiApiKey() && (
                <TempApiKeyBox onSaved={() => setKeyVersion((v) => v + 1)} />
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-slate-500">Mô hình NopeAI</span>
                <div className="inline-flex p-0.5 bg-slate-100 rounded-md">
                  {(
                    [
                      { id: 'gemini-3-flash', label: 'NopeAI Flash' },
                      { id: 'gemini-3.1-pro-preview', label: 'NopeAI Pro' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onChangeAiModel(m.id)}
                      className={`px-2 py-0.5 text-[11px] font-semibold rounded transition-colors whitespace-nowrap ${
                        aiModel === m.id
                          ? 'bg-white text-blue-700 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-1">
                {COPILOT_SUGGESTIONS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    disabled={aiBusy}
                    onClick={() => onSendChatMessage(chip)}
                    className="text-[11px] text-slate-600 hover:text-blue-700 bg-slate-100 hover:bg-blue-50 px-2 py-0.5 rounded transition-colors disabled:opacity-40"
                  >
                    + {chip}
                  </button>
                ))}
              </div>
              <ImageAttachmentBar
                images={attachedImages}
                onChange={setAttachedImages}
                disabled={aiBusy}
                compact
                buttonLabel="Đính kèm ảnh"
              />

              <div className="relative">
                <textarea
                  rows={2}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onPaste={handleChatPaste}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSubmit(e);
                    }
                  }}
                  placeholder="Nhờ NOPE AI sửa slide, đổi nền hoặc dán ảnh (Ctrl+V) để chèn/thiết kế slide..."
                  className="w-full pr-10 pl-3 py-2 text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-blue-600 focus:bg-white resize-none"
                />
                <button
                  type="submit"
                  disabled={(!input.trim() && attachedImages.length === 0) || aiBusy}
                  aria-label="Gửi lệnh cho NOPE AI"
                  className="absolute right-2 bottom-2 p-1.5 rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-35 transition-colors"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-4 space-y-6">
            {/* 5 Curated Theme Picker */}
            <section>
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                  <Palette className="w-3.5 h-3.5 text-slate-500" />
                  <span>Chủ đề giao diện (5 bảng màu)</span>
                </div>
              </div>
              <div className="space-y-2">
                {SLIDE_THEMES.map((t) => {
                  const active = t.id === theme.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onChangeTheme(t.id)}
                      className={`w-full p-2.5 rounded-lg border text-left transition-all flex items-center justify-between gap-2.5 ${
                        active
                          ? 'border-blue-600 ring-2 ring-blue-600/15 bg-blue-50/40'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="flex items-center gap-1 shrink-0">
                          <span
                            className="w-4 h-4 rounded-sm border border-black/15"
                            style={{ backgroundColor: t.bg }}
                          />
                          <span
                            className="w-4 h-4 rounded-sm border border-black/10"
                            style={{ backgroundColor: t.textPrimary }}
                          />
                          <span
                            className="w-4 h-4 rounded-sm"
                            style={{ backgroundColor: t.accent }}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 truncate">{t.name}</div>
                          <div className="text-[11px] text-slate-500 truncate">{t.description}</div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            <div className="h-px bg-slate-100" />

            {/* Smart Layout Switcher */}
            <section>
              <div className="text-xs font-semibold text-slate-800 mb-2">
                Chuyển đổi bố cục slide
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {LAYOUT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onReflowLayout(opt.id)}
                    className={`px-2.5 py-2 rounded-lg border text-left text-xs font-medium transition-colors ${
                      activeSlide.layout === opt.id
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </section>

            <div className="h-px bg-slate-100" />

            {/* Slide Background Override */}
            <section>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-800">Màu nền slide</span>
                {activeSlide.backgroundColor && (
                  <button
                    type="button"
                    onClick={() => onUpdateSlide({ backgroundColor: undefined })}
                    className="text-[11px] text-blue-700 hover:underline"
                  >
                    Theo chủ đề
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {COLOR_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => onUpdateSlide({ backgroundColor: hex })}
                    className={`w-6 h-6 rounded-md border transition-transform hover:scale-105 ${
                      activeSlide.backgroundColor === hex
                        ? 'ring-2 ring-blue-600 ring-offset-1 border-slate-400'
                        : 'border-slate-200'
                    }`}
                    style={{ backgroundColor: hex }}
                    aria-label={`Chọn màu nền ${hex}`}
                  />
                ))}
              </div>
            </section>

            <div className="h-px bg-slate-100" />

            {/* Slide Transition Controls */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">Hiệu ứng chuyển slide</span>
                <button
                  type="button"
                  onClick={onTriggerPreviewAnim}
                  className="text-[11px] font-medium text-blue-700 hover:underline"
                >
                  Chạy thử
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: 'none', label: 'Không' },
                  { id: 'fade', label: 'Mờ dần (Fade)' },
                  { id: 'slide', label: 'Trượt ngang' },
                  { id: 'zoom', label: 'Phóng to' },
                ].map((tr) => (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => onUpdateSlide({ transition: tr.id as SlideTransitionType })}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md border text-left transition-colors ${
                      (activeSlide.transition || 'fade') === tr.id
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {tr.label}
                  </button>
                ))}
              </div>
            </section>

            {/* Selected Element Inspector */}
            {selectedElement && (
              <>
                <div className="h-px bg-slate-100" />
                <section className="space-y-3">
                  <div className="text-xs font-semibold text-slate-800">
                    Thuộc tính phần tử đang chọn
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    {[
                      { key: 'x', label: 'X' },
                      { key: 'y', label: 'Y' },
                      { key: 'w', label: 'Rộng' },
                      { key: 'h', label: 'Cao' },
                    ].map((dim) => (
                      <div key={dim.key}>
                        <label className="block text-[10px] font-medium text-slate-500 mb-1">
                          {dim.label}
                        </label>
                        <input
                          type="number"
                          value={Math.round(selectedElement[dim.key as 'x' | 'y' | 'w' | 'h'])}
                          onChange={(e) => {
                            onUpdateElement(selectedElement.id, {
                              [dim.key]: Number(e.target.value) || 0,
                            });
                          }}
                          onBlur={onCommitElementHistory}
                          className="w-full px-2 py-1 text-xs font-mono tabular-nums border border-slate-200 rounded-md outline-none focus:border-blue-600"
                        />
                      </div>
                    ))}
                  </div>

                  {/* Element Animation Controls */}
                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2">
                      <label className="block text-[10px] font-medium text-slate-500 mb-1">
                        Hiệu ứng phần tử
                      </label>
                      <select
                        value={selectedElement.animation || 'none'}
                        onChange={(e) => {
                          onUpdateElement(selectedElement.id, {
                            animation: e.target.value as ElementAnimationType,
                          });
                          onCommitElementHistory();
                          onTriggerPreviewAnim();
                        }}
                        className="w-full px-2 py-1 text-xs border border-slate-200 rounded-md bg-white outline-none focus:border-blue-600"
                      >
                        <option value="none">Không hiệu ứng</option>
                        <option value="fade-in">Hiện dần (Fade)</option>
                        <option value="slide-up">Trượt lên (Slide Up)</option>
                        <option value="slide-left">Trượt vào (Slide Left)</option>
                        <option value="zoom-in">Phóng to (Zoom In)</option>
                        <option value="float">Lơ lửng liên tục (Động)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-medium text-slate-500 mb-1">
                        Độ trễ (s)
                      </label>
                      <input
                        type="number"
                        step={0.1}
                        min={0}
                        max={3}
                        value={selectedElement.animationDelay ?? 0}
                        onChange={(e) =>
                          onUpdateElement(selectedElement.id, {
                            animationDelay: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        onBlur={onCommitElementHistory}
                        className="w-full px-2 py-1 text-xs font-mono tabular-nums border border-slate-200 rounded-md outline-none focus:border-blue-600"
                      />
                    </div>
                  </div>

                  {selectedElement.type === 'chart' && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-medium text-slate-600">Kiểu biểu đồ</div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {[
                          { id: 'bar', label: 'Biểu đồ cột' },
                          { id: 'line', label: 'Biểu đồ đường' },
                        ].map((ct) => (
                          <button
                            key={ct.id}
                            type="button"
                            onClick={() => {
                              onUpdateElement(selectedElement.id, {
                                chartType: ct.id as 'bar' | 'line',
                              });
                              onCommitElementHistory();
                            }}
                            className={`px-2.5 py-1.5 text-xs font-medium rounded-md border ${
                              (selectedElement.chartType || 'bar') === ct.id
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {ct.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {selectedElement.type === 'image' && (
                    <div className="space-y-2.5">
                      <input
                        ref={designImageInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleDesignImageUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => designImageInputRef.current?.click()}
                        className="w-full py-1.5 px-2.5 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                      >
                        <ImagePlus className="w-3.5 h-3.5" />
                        <span>Chọn ảnh từ thiết bị</span>
                      </button>

                      <div>
                        <label className="flex items-center gap-1 text-[11px] font-medium text-slate-600 mb-1">
                          <Link2 className="w-3 h-3" />
                          <span>Đường dẫn / URL ảnh</span>
                        </label>
                        <input
                          type="text"
                          value={
                            selectedElement.imageUrl?.startsWith('data:')
                              ? ''
                              : selectedElement.imageUrl || ''
                          }
                          onChange={(e) =>
                            onUpdateElement(selectedElement.id, { imageUrl: e.target.value })
                          }
                          onBlur={onCommitElementHistory}
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md outline-none focus:border-blue-600"
                          placeholder={
                            selectedElement.imageUrl?.startsWith('data:')
                              ? 'Đang dùng ảnh tải lên (nhập URL mới để thay)'
                              : 'https://...'
                          }
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Chú thích / mô tả ảnh
                        </label>
                        <input
                          type="text"
                          value={selectedElement.content || ''}
                          onChange={(e) =>
                            onUpdateElement(selectedElement.id, { content: e.target.value })
                          }
                          onBlur={onCommitElementHistory}
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md outline-none focus:border-blue-600"
                          placeholder="Mô tả nội dung ảnh..."
                        />
                      </div>

                      {onUpdateImageWithAI && (
                        <button
                          type="button"
                          disabled={aiBusy}
                          onClick={() => onUpdateImageWithAI(selectedElement.id)}
                          className="w-full py-1.5 px-2.5 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200/80 rounded-md transition-colors disabled:opacity-50"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>
                            {aiBusy
                              ? 'NOPE AI đang phân tích ảnh...'
                              : 'NOPE AI viết chú thích & nội dung'}
                          </span>
                        </button>
                      )}
                    </div>
                  )}

                  {selectedElement.type !== 'image' && selectedElement.type !== 'shape' && (
                    <div>
                      <div className="text-[11px] font-medium text-slate-600 mb-1.5">Màu chữ</div>
                      <div className="flex flex-wrap gap-1.5">
                        {COLOR_SWATCHES.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => {
                              onUpdateElement(selectedElement.id, { color: hex });
                              onCommitElementHistory();
                            }}
                            className={`w-5 h-5 rounded-md border ${
                              selectedElement.color === hex
                                ? 'ring-2 ring-blue-600 ring-offset-1 border-slate-400'
                                : 'border-slate-200'
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {(selectedElement.type === 'card' ||
                    selectedElement.type === 'metric' ||
                    selectedElement.type === 'shape') && (
                    <div>
                      <div className="text-[11px] font-medium text-slate-600 mb-1.5">
                        Màu nền khối
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {COLOR_SWATCHES.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => {
                              onUpdateElement(selectedElement.id, { bgColor: hex });
                              onCommitElementHistory();
                            }}
                            className={`w-5 h-5 rounded-md border ${
                              selectedElement.bgColor === hex
                                ? 'ring-2 ring-blue-600 ring-offset-1 border-slate-400'
                                : 'border-slate-200'
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        )}
      </aside>
    </>
  );
};
