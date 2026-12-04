import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownToLine,
  ArrowUpToLine,
  Bold,
  ChevronDown,
  ChevronUp,
  Copy,
  ImagePlus,
  Link2,
  Minus,
  Play,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Slide, SlideElement, SlideTheme } from '../types/presentation';
import { processImageFile } from '../utils/imageAttachment';
import { CANVAS_WIDTH } from '../utils/slideLayouts';
import { SlideRenderer } from './SlideRenderer';

interface CanvasStageProps {
  slide: Slide;
  theme: SlideTheme;
  previewAnimKey: number;
  onTriggerPreviewAnim: () => void;
  selectedElementId: string | null;
  editingElementId: string | null;
  onSelectElement: (id: string | null) => void;
  onStartEditElement: (id: string) => void;
  onStopEditElement: () => void;
  onUpdateElement: (id: string, patch: Partial<SlideElement>) => void;
  onCommitElementHistory: () => void;
  onDeleteElement: (id: string) => void;
  onDuplicateElement: (id: string) => void;
  onUpdateSlide: (patch: Partial<Slide>) => void;
  onGenerateSpeakerNotes: () => void;
  onUpdateImageWithAI?: (elementId: string) => void;
  aiBusy: boolean;
}

export const CanvasStage: React.FC<CanvasStageProps> = ({
  slide,
  theme,
  previewAnimKey,
  onTriggerPreviewAnim,
  selectedElementId,
  editingElementId,
  onSelectElement,
  onStartEditElement,
  onStopEditElement,
  onUpdateElement,
  onCommitElementHistory,
  onDeleteElement,
  onDuplicateElement,
  onUpdateSlide,
  onGenerateSpeakerNotes,
  onUpdateImageWithAI,
  aiBusy,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fitScale, setFitScale] = useState(0.8);
  const [zoomMode, setZoomMode] = useState<'fit' | 0.65 | 0.85 | 1>('fit');
  const [urlEditorOpen, setUrlEditorOpen] = useState(false);
  const [urlDraft, setUrlDraft] = useState('');
  const [notesOpen, setNotesOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );

  useEffect(() => {
    const updateScale = () => {
      if (!containerRef.current) return;
      const { clientWidth, clientHeight } = containerRef.current;
      const padX = clientWidth < 640 ? 20 : 72;
      const padY = clientWidth < 640 ? 20 : 64;
      const availW = Math.max(240, clientWidth - padX);
      const availH = Math.max(160, clientHeight - padY);
      const scaleW = availW / CANVAS_WIDTH;
      const scaleH = availH / 540;
      const next = Math.max(0.24, Math.min(1.05, Math.min(scaleW, scaleH)));
      setFitScale(Number(next.toFixed(3)));
    };

    updateScale();
    const ro = new ResizeObserver(updateScale);
    if (containerRef.current) ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, [notesOpen]);

  const activeScale = zoomMode === 'fit' ? fitScale : zoomMode;
  const selectedEl = slide.elements.find((e) => e.id === selectedElementId) || null;

  useEffect(() => {
    setUrlEditorOpen(false);
    if (selectedEl?.type === 'image') {
      const curUrl = selectedEl.imageUrl || '';
      setUrlDraft(curUrl.startsWith('data:') ? '' : curUrl);
    } else {
      setUrlDraft('');
    }
  }, [selectedEl?.id, selectedEl?.type, selectedEl?.imageUrl]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedEl) return;
    const processed = await processImageFile(file);
    if (processed) {
      onUpdateElement(selectedEl.id, { imageUrl: processed.dataUrl });
      onCommitElementHistory();
    }
  };

  const handleApplyImageUrl = () => {
    if (!selectedEl || !urlDraft.trim()) return;
    onUpdateElement(selectedEl.id, { imageUrl: urlDraft.trim() });
    onCommitElementHistory();
    setUrlEditorOpen(false);
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full">
      {/* Contextual PowerPoint Formatting Ribbon */}
      <div className="h-11 shrink-0 bg-white border-b border-slate-200 px-4 flex items-center justify-between gap-4 overflow-x-auto">
        {selectedEl ? (
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-medium text-slate-500 pr-2 border-r border-slate-200 whitespace-nowrap">
              {selectedEl.type === 'heading'
                ? 'Tiêu đề'
                : selectedEl.type === 'text'
                ? 'Văn bản'
                : selectedEl.type === 'bullets'
                ? 'Danh sách'
                : selectedEl.type === 'card'
                ? 'Thẻ nội dung'
                : selectedEl.type === 'metric'
                ? 'Chỉ số KPI'
                : selectedEl.type === 'chart'
                ? 'Biểu đồ'
                : selectedEl.type === 'image'
                ? 'Hình ảnh'
                : 'Hình khối'}
            </span>

            {selectedEl.type === 'chart' && (
              <div className="flex items-center border border-slate-200 rounded-md overflow-hidden">
                {(['bar', 'line'] as const).map((ct) => (
                  <button
                    key={ct}
                    type="button"
                    onClick={() => {
                      onUpdateElement(selectedEl.id, { chartType: ct });
                      onCommitElementHistory();
                    }}
                    className={`px-2.5 py-1 text-xs font-medium transition-colors ${
                      (selectedEl.chartType || 'bar') === ct
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {ct === 'bar' ? 'Cột' : 'Đường'}
                  </button>
                ))}
              </div>
            )}

            {selectedEl.type !== 'shape' && selectedEl.type !== 'image' && selectedEl.type !== 'chart' && (
              <>
                <div className="flex items-center border border-slate-200 rounded-md">
                  <button
                    type="button"
                    onClick={() => {
                      const cur = selectedEl.fontSize ?? 16;
                      onUpdateElement(selectedEl.id, { fontSize: Math.max(10, cur - 2) });
                      onCommitElementHistory();
                    }}
                    className="p-1 text-slate-600 hover:bg-slate-100"
                    title="Giảm cỡ chữ"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-2 text-xs font-mono tabular-nums text-slate-700">
                    {selectedEl.fontSize ?? 16}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const cur = selectedEl.fontSize ?? 16;
                      onUpdateElement(selectedEl.id, { fontSize: Math.min(72, cur + 2) });
                      onCommitElementHistory();
                    }}
                    className="p-1 text-slate-600 hover:bg-slate-100"
                    title="Tăng cỡ chữ"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onUpdateElement(selectedEl.id, {
                      fontWeight: selectedEl.fontWeight === 'bold' ? 'normal' : 'bold',
                    });
                    onCommitElementHistory();
                  }}
                  className={`p-1.5 rounded-md border transition-colors ${
                    selectedEl.fontWeight === 'bold'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                  title="In đậm"
                >
                  <Bold className="w-3.5 h-3.5" />
                </button>

                <div className="flex items-center border border-slate-200 rounded-md overflow-hidden">
                  {(['left', 'center', 'right'] as const).map((align) => (
                    <button
                      key={align}
                      type="button"
                      onClick={() => {
                        onUpdateElement(selectedEl.id, { textAlign: align });
                        onCommitElementHistory();
                      }}
                      className={`p-1.5 transition-colors ${
                        (selectedEl.textAlign || 'left') === align
                          ? 'bg-slate-100 text-slate-900'
                          : 'text-slate-500 hover:bg-slate-50'
                      }`}
                      title={`Căn ${align}`}
                    >
                      {align === 'left' ? (
                        <AlignLeft className="w-3.5 h-3.5" />
                      ) : align === 'center' ? (
                        <AlignCenter className="w-3.5 h-3.5" />
                      ) : (
                        <AlignRight className="w-3.5 h-3.5" />
                      )}
                    </button>
                  ))}
                </div>
              </>
            )}

            {selectedEl.type === 'image' && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>Thay ảnh từ máy</span>
                </button>
                <button
                  type="button"
                  onClick={() => setUrlEditorOpen((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                    urlEditorOpen
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 bg-slate-100 hover:bg-slate-200'
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>URL ảnh</span>
                </button>
                {urlEditorOpen && (
                  <div className="flex items-center gap-1">
                    <input
                      type="url"
                      value={urlDraft}
                      onChange={(e) => setUrlDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleApplyImageUrl();
                        }
                      }}
                      placeholder="https://..."
                      className="w-44 px-2 py-1 text-xs bg-slate-50 border border-slate-300 rounded-md outline-none focus:border-blue-600 focus:bg-white"
                    />
                    <button
                      type="button"
                      onClick={handleApplyImageUrl}
                      disabled={!urlDraft.trim()}
                      className="px-2 py-1 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-40 whitespace-nowrap"
                    >
                      Áp dụng
                    </button>
                  </div>
                )}
                {onUpdateImageWithAI && (
                  <button
                    type="button"
                    disabled={aiBusy}
                    onClick={() => onUpdateImageWithAI(selectedEl.id)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md whitespace-nowrap disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{aiBusy ? 'Đang phân tích...' : 'AI cập nhật chú thích'}</span>
                  </button>
                )}
              </>
            )}

            <div className="h-4 w-px bg-slate-200 mx-1" />

            <button
              type="button"
              onClick={() => {
                onUpdateElement(selectedEl.id, { zIndex: selectedEl.zIndex + 1 });
                onCommitElementHistory();
              }}
              className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100"
              title="Đưa lên lớp trên"
            >
              <ArrowUpToLine className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                onUpdateElement(selectedEl.id, { zIndex: Math.max(0, selectedEl.zIndex - 1) });
                onCommitElementHistory();
              }}
              className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100"
              title="Đưa xuống lớp dưới"
            >
              <ArrowDownToLine className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDuplicateElement(selectedEl.id)}
              className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100"
              title="Nhân bản phần tử"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDeleteElement(selectedEl.id)}
              className="p-1.5 rounded-md text-red-600 hover:bg-red-50"
              title="Xóa phần tử (Delete)"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="text-xs text-slate-500 whitespace-nowrap">
            Nhấp để chọn và kéo thả phần tử · Nhấp đúp vào chữ để sửa trực tiếp
          </div>
        )}

        {/* Preview Animation + Zoom selector */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onTriggerPreviewAnim}
            title="Chạy thử hiệu ứng chuyển động trên slide này"
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors whitespace-nowrap"
          >
            <Play className="w-3 h-3 fill-current" />
            <span>Xem hiệu ứng</span>
          </button>

          <div className="flex items-center gap-1">
            {(['fit', 0.65, 0.85, 1] as const).map((z) => (
              <button
                key={String(z)}
                type="button"
                onClick={() => setZoomMode(z)}
                className={`px-2 py-1 text-xs font-mono tabular-nums rounded-md transition-colors whitespace-nowrap ${
                  zoomMode === z
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {z === 'fit' ? 'Vừa khung' : `${Math.round(z * 100)}%`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main 16:9 Canvas Workbench */}
      <div
        ref={containerRef}
        className="flex-1 canvas-workbench-bg overflow-auto flex items-center justify-center p-2.5 sm:p-6"
        onClick={() => {
          onSelectElement(null);
          onStopEditElement();
        }}
      >
        <div
          className="rounded-lg shadow-xl ring-1 ring-slate-900/10 overflow-hidden bg-white transition-transform duration-150"
          onClick={(e) => e.stopPropagation()}
        >
          <SlideRenderer
            slide={slide}
            theme={theme}
            scale={activeScale}
            interactive
            animateKey={previewAnimKey > 0 ? previewAnimKey : undefined}
            selectedElementId={selectedElementId}
            editingElementId={editingElementId}
            onSelectElement={onSelectElement}
            onStartEditElement={onStartEditElement}
            onStopEditElement={onStopEditElement}
            onUpdateElement={onUpdateElement}
            onCommitElementHistory={onCommitElementHistory}
          />
        </div>
      </div>

      {/* Collapsible Speaker Notes Bar */}
      <div className="bg-white border-t border-slate-200 shrink-0">
        <div className="px-4 py-2 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setNotesOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900"
          >
            {notesOpen ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5" />
            )}
            <span>Ghi chú thuyết trình</span>
          </button>

          <button
            type="button"
            disabled={aiBusy}
            onClick={onGenerateSpeakerNotes}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded-md transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{aiBusy ? 'NOPE AI đang viết...' : 'NOPE AI gợi ý lời thoại'}</span>
          </button>
        </div>

        {notesOpen && (
          <div className="px-4 pb-3">
            <textarea
              rows={2}
              value={slide.speakerNotes}
              onChange={(e) => onUpdateSlide({ speakerNotes: e.target.value })}
              placeholder="Nhập ghi chú nhắc lời khi trình chiếu hoặc để NOPE AI viết giúp bạn..."
              className="w-full text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 outline-none focus:border-blue-600 focus:bg-white resize-none leading-relaxed"
            />
          </div>
        )}
      </div>
    </div>
  );
};
