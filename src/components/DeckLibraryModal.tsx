import React from 'react';
import { FilePlus2, Sparkles, Trash2, X } from 'lucide-react';
import { Deck } from '../types/presentation';
import { getThemeById } from '../data/themes';
import { SlideRenderer } from './SlideRenderer';

interface DeckLibraryModalProps {
  open: boolean;
  decks: Deck[];
  activeDeckId: string;
  onClose: () => void;
  onSelectDeck: (deckId: string) => void;
  onCreateBlankDeck: () => void;
  onOpenAIGenerator: () => void;
  onDeleteDeck: (deckId: string) => void;
}

export const DeckLibraryModal: React.FC<DeckLibraryModalProps> = ({
  open,
  decks,
  activeDeckId,
  onClose,
  onSelectDeck,
  onCreateBlankDeck,
  onOpenAIGenerator,
  onDeleteDeck,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-4xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2
              className="text-base font-bold text-slate-900"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Thư viện bài thuyết trình
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Chọn bộ slide đã lưu hoặc khởi tạo dự án mới
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAIGenerator();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Tạo bằng NOPE AI</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onCreateBlankDeck();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>Slide trống mới</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {decks.map((deck) => {
            const theme = getThemeById(deck.themeId);
            const firstSlide = deck.slides[0];
            const isActive = deck.id === activeDeckId;

            return (
              <div
                key={deck.id}
                className={`group rounded-xl border overflow-hidden transition-all bg-white flex flex-col ${
                  isActive
                    ? 'border-blue-600 ring-2 ring-blue-600/15'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectDeck(deck.id);
                    onClose();
                  }}
                  className="bg-slate-100 p-3 flex items-center justify-center overflow-hidden"
                >
                  {firstSlide && (
                    <div className="rounded-md overflow-hidden shadow-xs pointer-events-none">
                      <SlideRenderer slide={firstSlide} theme={theme} scale={0.24} />
                    </div>
                  )}
                </button>

                <div className="p-3.5 flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectDeck(deck.id);
                      onClose();
                    }}
                    className="text-left min-w-0 flex-1"
                  >
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {deck.title}
                    </div>
                    <div className="text-xs text-slate-500 mt-1 flex items-center gap-1.5 tabular-nums">
                      <span>{deck.slides.length} slide</span>
                      <span aria-hidden="true">·</span>
                      <span>{theme.name}</span>
                    </div>
                  </button>

                  {decks.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteDeck(deck.id)}
                      title="Xóa bài thuyết trình"
                      className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50 opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
