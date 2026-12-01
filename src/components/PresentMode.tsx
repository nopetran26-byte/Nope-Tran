import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  Maximize2,
  Minimize2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Slide, SlideTheme, SlideTransitionType } from '../types/presentation';
import { CANVAS_HEIGHT, CANVAS_WIDTH } from '../utils/slideLayouts';
import { SlideRenderer } from './SlideRenderer';

interface PresentModeProps {
  slides: Slide[];
  initialSlideId: string;
  theme: SlideTheme;
  onExit: () => void;
}

function getTransitionVariants(transition?: SlideTransitionType) {
  switch (transition) {
    case 'slide':
      return {
        initial: { opacity: 0, x: 48 },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: -48 },
      };
    case 'zoom':
      return {
        initial: { opacity: 0, scale: 0.94 },
        animate: { opacity: 1, scale: 1 },
        exit: { opacity: 0, scale: 1.03 },
      };
    case 'fade':
      return {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
      };
    case 'none':
    default:
      return {
        initial: { opacity: 1 },
        animate: { opacity: 1 },
        exit: { opacity: 1 },
      };
  }
}

export const PresentMode: React.FC<PresentModeProps> = ({
  slides,
  initialSlideId,
  theme,
  onExit,
}) => {
  const initialIndex = Math.max(
    0,
    slides.findIndex((s) => s.id === initialSlideId)
  );
  const [index, setIndex] = useState(initialIndex);
  const [showNotes, setShowNotes] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [scale, setScale] = useState(1);

  const rootRef = useRef<HTMLDivElement>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const calcScale = () => {
      const vw = Math.max(260, window.innerWidth - (window.innerWidth < 640 ? 24 : 48));
      const vh = Math.max(180, window.innerHeight - (showNotes ? 190 : 96));
      const next = Math.min(vw / CANVAS_WIDTH, vh / CANVAS_HEIGHT);
      setScale(Math.max(0.24, next));
    };
    calcScale();
    window.addEventListener('resize', calcScale);
    return () => window.removeEventListener('resize', calcScale);
  }, [showNotes]);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {
          // ignore sandboxed exit error
        });
      }
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {
            // ignore
          });
        }
        onExit();
      } else if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault();
        setIndex((i) => Math.min(slides.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        setIndex((i) => Math.max(0, i - 1));
      } else if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setShowNotes((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [slides.length, onExit]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && rootRef.current?.requestFullscreen) {
        await rootRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // ignore if iframe disallows fullscreen API
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!touchStartRef.current) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - touchStartRef.current.x;
    const dy = touch.clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0) {
        setIndex((i) => Math.min(slides.length - 1, i + 1));
      } else {
        setIndex((i) => Math.max(0, i - 1));
      }
    }
  };

  const currentSlide = slides[index] || slides[0];
  const progress = ((index + 1) / slides.length) * 100;
  const variants = getTransitionVariants(currentSlide.transition || 'fade');

  return (
    <div
      ref={rootRef}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="fixed inset-0 z-50 bg-slate-950 text-white flex flex-col select-none"
    >
      {/* Progress bar */}
      <div className="h-1 bg-slate-800 w-full shrink-0">
        <div
          className="h-full bg-blue-500 transition-all duration-200"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Stage */}
      <div
        className="flex-1 flex items-center justify-center p-3 sm:p-6 cursor-pointer overflow-hidden relative"
        onClick={() => setIndex((i) => Math.min(slides.length - 1, i + 1))}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={`${currentSlide.id}-${index}`}
            initial={variants.initial}
            animate={variants.animate}
            exit={variants.exit}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            className="rounded-lg overflow-hidden shadow-2xl ring-1 ring-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <SlideRenderer
              slide={currentSlide}
              theme={theme}
              scale={scale}
              animateKey={`${currentSlide.id}-${index}`}
            />
          </motion.div>
        </AnimatePresence>

        {/* Compact Floating Speaker Notes Panel */}
        {showNotes && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute bottom-3 left-1/2 -translate-x-1/2 w-[calc(100%-1.5rem)] max-w-xl bg-slate-900/95 backdrop-blur-md border border-slate-700/80 rounded-xl px-4 py-3 shadow-2xl z-20"
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-semibold text-blue-400">
                Ghi chú thuyết trình
              </span>
              <button
                type="button"
                onClick={() => setShowNotes(false)}
                className="p-0.5 text-slate-400 hover:text-white rounded"
                aria-label="Ẩn ghi chú thuyết trình"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed max-h-24 overflow-y-auto">
              {currentSlide.speakerNotes || 'Slide này chưa có ghi chú thuyết trình.'}
            </p>
          </div>
        )}
      </div>

      {/* Minimal Bottom Controls */}
      <div className="h-14 px-3 sm:px-6 border-t border-slate-900 flex items-center justify-between gap-2 text-xs text-slate-400 shrink-0">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <span className="font-mono tabular-nums text-slate-200 whitespace-nowrap shrink-0">
            {String(index + 1).padStart(2, '0')} / {String(slides.length).padStart(2, '0')}
          </span>
          <span className="hidden sm:inline" aria-hidden="true">
            ·
          </span>
          <span className="hidden sm:inline truncate max-w-xs text-slate-300">
            {currentSlide.title}
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            disabled={index === 0}
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 disabled:opacity-35"
            aria-label="Slide trước"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={index === slides.length - 1}
            onClick={() => setIndex((i) => Math.min(slides.length - 1, i + 1))}
            className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 disabled:opacity-35"
            aria-label="Slide tiếp theo"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowNotes((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap ${
              showNotes
                ? 'bg-blue-700 text-white'
                : 'bg-slate-900 hover:bg-slate-800 text-slate-300'
            }`}
            title="Bật/tắt Ghi chú thuyết trình (N)"
          >
            <FileText className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Ghi chú thuyết trình</span>
            <span className="sm:hidden">Ghi chú</span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="hidden sm:inline-flex items-center justify-center p-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300"
            title={isFullscreen ? 'Thu nhỏ màn hình' : 'Toàn màn hình'}
            aria-label={isFullscreen ? 'Thu nhỏ màn hình' : 'Toàn màn hình'}
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 whitespace-nowrap"
          >
            <X className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Thoát (Esc)</span>
            <span className="sm:hidden">Thoát</span>
          </button>
        </div>
      </div>
    </div>
  );
};
