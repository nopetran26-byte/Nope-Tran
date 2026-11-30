import React from 'react';
import { Copy, Edit3, Plus, Sparkles, Trash2 } from 'lucide-react';
import { Slide, SlideLayoutType, SlideTheme } from '../types/presentation';
import { LAYOUT_OPTIONS } from '../utils/slideLayouts';
import { SlideRenderer } from './SlideRenderer';

interface GammaFlowViewProps {
  slides: Slide[];
  activeSlideId: string;
  theme: SlideTheme;
  onSelectSlide: (id: string) => void;
  onEditInCanvas: (id: string) => void;
  onAddSlideAfter: (afterId: string, layout: SlideLayoutType) => void;
  onDuplicateSlide: (id: string) => void;
  onDeleteSlide: (id: string) => void;
  onTransformSlide: (slideId: string, action: string) => void;
  onReflowSlide: (slideId: string, layout: SlideLayoutType) => void;
  aiBusy: boolean;
}

export const GammaFlowView: React.FC<GammaFlowViewProps> = ({
  slides,
  activeSlideId,
  theme,
  onSelectSlide,
  onEditInCanvas,
  onAddSlideAfter,
  onDuplicateSlide,
  onDeleteSlide,
  onTransformSlide,
  onReflowSlide,
  aiBusy,
}) => {
  return (
    <div className="flex-1 h-full overflow-y-auto bg-slate-100/80 py-8 px-6">
      <div className="max-w-[820px] mx-auto space-y-6">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <div>
            <h2
              className="text-lg font-bold text-slate-900"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Chế độ Gamma Flow
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Cuộn dọc để duyệt toàn bộ câu chuyện · Chuyển nhanh sang Canvas khi cần kéo thả từng lớp
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {slides.length} thẻ nội dung
          </span>
        </div>

        {slides.map((slide, idx) => {
          const isActive = slide.id === activeSlideId;
          const layoutLabel =
            LAYOUT_OPTIONS.find((l) => l.id === slide.layout)?.label || slide.layout;

          return (
            <div key={slide.id} className="space-y-4">
              <div
                onClick={() => onSelectSlide(slide.id)}
                className={`bg-white rounded-xl border transition-all overflow-hidden ${
                  isActive
                    ? 'border-blue-600 shadow-md ring-2 ring-blue-600/10'
                    : 'border-slate-200 hover:border-slate-300 shadow-xs'
                }`}
              >
                {/* Card Meta Header (Zero-pill discipline: clean unboxed text with middot) */}
                <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between gap-4 bg-slate-50/60">
                  <div className="flex items-center gap-2 text-xs text-slate-500 min-w-0">
                    <span className="font-mono font-semibold text-slate-800 tabular-nums">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-slate-700 truncate">{slide.title}</span>
                    <span aria-hidden="true">·</span>
                    <span>{layoutLabel}</span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <select
                      aria-label="Đổi bố cục"
                      value={slide.layout}
                      onChange={(e) =>
                        onReflowSlide(slide.id, e.target.value as SlideLayoutType)
                      }
                      onClick={(e) => e.stopPropagation()}
                      className="text-xs text-slate-700 bg-white border border-slate-200 rounded-md px-2 py-1 outline-none hover:border-slate-300"
                    >
                      {LAYOUT_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      disabled={aiBusy}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectSlide(slide.id);
                        onTransformSlide(slide.id, 'polish');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors disabled:opacity-50 whitespace-nowrap"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>NOPE AI trau chuốt</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEditInCanvas(slide.id);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Sửa Canvas</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDuplicateSlide(slide.id);
                      }}
                      title="Nhân bản"
                      className="p-1.5 text-slate-500 hover:text-slate-800 rounded-md hover:bg-slate-100"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      disabled={slides.length <= 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteSlide(slide.id);
                      }}
                      title="Xóa thẻ"
                      className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50 disabled:opacity-30"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Live 16:9 Card Surface */}
                <div className="flex justify-center bg-slate-100/50 p-4">
                  <div className="rounded-lg overflow-hidden shadow-sm ring-1 ring-slate-900/5">
                    <SlideRenderer slide={slide} theme={theme} scale={0.78} />
                  </div>
                </div>
              </div>

              {/* Between-card insert divider */}
              <div className="flex items-center gap-3 py-1">
                <div className="flex-1 h-px bg-slate-200" />
                <button
                  type="button"
                  onClick={() => onAddSlideAfter(slide.id, 'cards')}
                  className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 hover:border-slate-300 rounded-md transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Chèn thẻ mới</span>
                </button>
                <div className="flex-1 h-px bg-slate-200" />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
