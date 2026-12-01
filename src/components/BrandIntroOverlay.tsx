import React, { useEffect } from 'react';
import { ArrowRight } from 'lucide-react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';

interface BrandIntroOverlayProps {
  open: boolean;
  onDismiss: () => void;
}

export const BrandIntroOverlay: React.FC<BrandIntroOverlayProps> = ({
  open,
  onDismiss,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        onDismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    const timer = window.setTimeout(() => {
      onDismiss();
    }, 2800);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(timer);
    };
  }, [open, onDismiss]);

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            onClick={onDismiss}
            className="fixed inset-0 z-50 bg-slate-50/95 backdrop-blur-md flex items-center justify-center p-6 cursor-pointer"
          >
            <motion.div
              initial={{ opacity: 0, y: 16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.98 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-xl p-8 sm:p-10 cursor-default"
            >
              <div className="flex flex-col sm:flex-row items-center gap-7 sm:gap-9">
                <div className="w-32 h-32 sm:w-36 sm:h-36 rounded-2xl border border-slate-200 bg-white p-2 flex items-center justify-center shrink-0 overflow-hidden">
                  <img
                    src="/assets/aistudio/image_d5cb5e27.png"
                    alt="Logo NOPE Slides"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                </div>

                <div className="flex-1 text-center sm:text-left min-w-0">
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 text-xs font-semibold tracking-wide text-blue-700 mb-2">
                    <span>Chủ tịch</span>
                    <span className="text-slate-300" aria-hidden="true">
                      /
                    </span>
                    <span className="text-slate-900 font-bold">NOPE TRAN</span>
                  </div>

                  <h1
                    className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    NOPE Slides
                  </h1>

                  <p className="mt-2.5 text-sm text-slate-600 leading-relaxed max-w-md">
                    Không gian thiết kế bài thuyết trình thế hệ mới, kết hợp chỉnh sửa trực quan và trợ lý sáng tạo NOPE AI.
                  </p>

                  <div className="mt-6 flex items-center justify-center sm:justify-start gap-4">
                    <button
                      type="button"
                      onClick={onDismiss}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>Vào Studio</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-xs text-slate-400 whitespace-nowrap">
                      Tự động mở sau giây lát
                    </span>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
};
