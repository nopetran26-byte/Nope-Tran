import React, { useState, useRef, useEffect } from 'react';
import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from 'lucide-react';
import { Slide, SlideLayoutType, SlideTheme } from '../types/presentation';
import { LAYOUT_OPTIONS } from '../utils/slideLayouts';
import { SlideRenderer } from './SlideRenderer';

interface SlideRailProps {
  slides: Slide[];
  activeSlideId: string;
  theme: SlideTheme;
  onSelectSlide: (id: string) => void;
  onAddSlide: (layout: SlideLayoutType) => void;
  onDuplicateSlide: (id: string) => void;
  onDeleteSlide: (id: string) => void;
  onMoveSlide: (id: string, direction: 'up' | 'down') => void;
}

export const SlideRail: React.FC<SlideRailProps> = ({
  slides,
  activeSlideId,
  theme,
  onSelectSlide,
  onAddSlide,
  onDuplicateSlide,
  onDeleteSlide,
  onMoveSlide,
}) => {
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, []);

  return (
    <aside className="w-56 shrink-0 bg-white border-r border-slate-200 flex flex-col h-full">
      <div className="p-3 border-b border-slate-100 flex items-center justify-between gap-2 relative" ref={pickerRef}>
        <span className="text-xs font-semibold text-slate-500 tabular-nums">
          {slides.length} slide
        </span>
        <button
          type="button"
          onClick={() => setPickerOpen((v) => !v)}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Thêm slide</span>
        </button>

        {pickerOpen && (
          <div className="absolute left-3 top-11 w-60 bg-white border border-slate-200 rounded-xl shadow-xl p-1.5 z-40">
            <div className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
              Chọn bố cục slide mới
            </div>
            {LAYOUT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  onAddSlide(opt.id);
                  setPickerOpen(false);
                }}
                className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <div className="text-xs font-semibold text-slate-800">{opt.label}</div>
                <div className="text-[11px] text-slate-500">{opt.description}</div>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {slides.map((slide, index) => {
          const isActive = slide.id === activeSlideId;
          return (
            <div key={slide.id} className="group relative">
              <div className="flex items-start gap-2">
                <span className="text-[11px] font-mono text-slate-400 tabular-nums pt-1 w-4 text-right shrink-0">
                  {String(index + 1).padStart(2, '0')}
                </span>

                <button
                  type="button"
                  onClick={() => onSelectSlide(slide.id)}
                  className={`relative rounded-lg overflow-hidden border transition-all text-left shrink-0 ${
                    isActive
                      ? 'border-blue-600 ring-2 ring-blue-600/20'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <SlideRenderer slide={slide} theme={theme} scale={0.175} />
                </button>
              </div>

              {/* Hover quick actions */}
              <div className="mt-1 pl-6 flex items-center justify-between opacity-0 group-hover:opacity-100 transition-opacity">
                <span className="text-[11px] text-slate-500 truncate max-w-[92px]">
                  {slide.title}
                </span>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => onMoveSlide(slide.id, 'up')}
                    title="Di chuyển lên"
                    className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={index === slides.length - 1}
                    onClick={() => onMoveSlide(slide.id, 'down')}
                    title="Di chuyển xuống"
                    className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicateSlide(slide.id)}
                    title="Nhân bản slide"
                    className="p-1 text-slate-400 hover:text-slate-700"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={slides.length <= 1}
                    onClick={() => onDeleteSlide(slide.id)}
                    title="Xóa slide"
                    className="p-1 text-slate-400 hover:text-red-600 disabled:opacity-30"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
};
