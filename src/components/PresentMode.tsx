import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, FileText, X } from 'lucide-react';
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
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const calcScale = () => {
      const vw = window.innerWidth - 48;
      const vh = window.innerHeight - (showNotes ? 180 : 96);
      const next = Math.min(vw / CANVAS_WIDTH, vh / CANVAS_HEIGHT);
      setScale(Math.max(0.3, next));
    };
    calcScale();
    window.addEventListener('resize', calcScale);
    return () => window.removeEventListener('resize', calcScale);
  }, [showNotes]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onExit();
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault();
        setIndex((i) => Math.min(slides.length - 1, i + 1));
      }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        setIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [slides.length, onExit]);

  const currentSlide = slides[index] || slides[0];
  const progress = ((index + 1) / slides.length) * 100;
  const variants = getTransitionVariants(currentSlide.transition || 'fade');

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 text-white flex flex-col">
      {/* Progress bar */}
      <div className="h-1 bg-slate-800 w-full shrink-0">
        <div
          className="h-full bg-blue-500 transition-all duration-200"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Stage */}
      <div
        className="flex-1 flex items-center justify-center p-6 cursor-pointer overflow-hidden"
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
      </div>

      {/* Optional Speaker Notes */}
      {showNotes && (
        <div className="mx-auto max-w-3xl w-full px-6 pb-3">
          <div className="bg-slate-900 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-200 leading-relaxed">
            {currentSlide.speakerNotes || 'Slide này chưa có ghi chú thuyết trình.'}
          </div>
        </div>
      )}

      {/* Minimal Bottom Controls */}
      <div className="h-14 px-6 border-t border-slate-900 flex items-center justify-between text-xs text-slate-400 shrink-0">
        <div className="flex items-center gap-3">
          <span className="font-mono tabular-nums text-slate-200">
            {String(index + 1).padStart(2, '0')} / {String(slides.length).padStart(2, '0')}
          </span>
          <span aria-hidden="true">·</span>
          <span className="truncate max-w-xs text-slate-300">{currentSlide.title}</span>
        </div>

        <div className="flex items-center gap-2">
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
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors ${
              showNotes
                ? 'bg-blue-700 text-white'
                : 'bg-slate-900 hover:bg-slate-800 text-slate-300'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Ghi chú</span>
          </button>

          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200"
          >
            <X className="w-3.5 h-3.5" />
            <span>Thoát (Esc)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
