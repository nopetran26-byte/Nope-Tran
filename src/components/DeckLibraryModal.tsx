import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  FileJson,
  FilePlus2,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { Deck } from '../types/presentation';
import { DECK_TEMPLATES, DeckTemplate } from '../data/templateDecks';
import { getThemeById } from '../data/themes';
import { SlideRenderer } from './SlideRenderer';
import { NopeLogo } from './NopeLogo';

interface DeckLibraryModalProps {
  open: boolean;
  decks: Deck[];
  activeDeckId: string;
  onClose: () => void;
  onSelectDeck: (deckId: string) => void;
  onUseTemplate: (template: DeckTemplate) => void;
  onCreateBlankDeck: () => void;
  onExportJsonBackup: () => void;
  onOpenAIGenerator: () => void;
  onDeleteDeck: (deckId: string) => void;
}

export const DeckLibraryModal: React.FC<DeckLibraryModalProps> = ({
  open,
  decks,
  activeDeckId,
  onClose,
  onSelectDeck,
  onUseTemplate,
  onCreateBlankDeck,
  onExportJsonBackup,
  onOpenAIGenerator,
  onDeleteDeck,
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredDecks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return decks;
    return decks.filter((d) => d.title.toLowerCase().includes(q));
  }, [decks, searchQuery]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-6xl bg-slate-50 rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Modern Gamma-style Header */}
        <div className="bg-white px-4 sm:px-6 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <NopeLogo className="w-9 h-9 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2
                  className="text-base sm:text-lg font-bold text-slate-900 truncate"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Thư viện NOPE Slides
                </h2>
                <span className="text-xs text-slate-400 hidden sm:inline">·</span>
                <span className="text-xs text-slate-500 hidden sm:inline whitespace-nowrap">
                  Tự động lưu cục bộ
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                Chọn mẫu thiết kế sẵn, khởi tạo bằng NOPE AI hoặc tiếp tục dự án của bạn
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAIGenerator();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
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
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>Tạo bài mới</span>
            </button>
            <button
              type="button"
              onClick={onExportJsonBackup}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <FileJson className="w-3.5 h-3.5" />
              <span>Xuất file JSON sao lưu</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng thư viện"
              className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 ml-auto md:ml-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Workspace Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-8">
          {/* Section 1: Templates Gallery (Mẫu có sẵn) */}
          <section>
            <div className="flex items-baseline justify-between mb-3.5">
              <div>
                <h3
                  className="text-sm sm:text-base font-bold text-slate-900"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Mẫu có sẵn
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Nhấp vào bất kỳ chủ đề mẫu nào để mở ngay và tùy biến theo nội dung của bạn
                </p>
              </div>
              <span className="text-xs text-slate-500 tabular-nums hidden sm:inline">
                {DECK_TEMPLATES.length} chủ đề chuẩn
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {DECK_TEMPLATES.map((tpl) => {
                const tplTheme = getThemeById(tpl.deck.themeId);
                const coverSlide = tpl.deck.slides[0];

                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      onUseTemplate(tpl);
                      onClose();
                    }}
                    className="group text-left rounded-xl border border-slate-200 hover:border-blue-600 bg-white overflow-hidden transition-all flex flex-col hover:shadow-md"
                  >
                    <div className="bg-slate-100 p-2.5 flex items-center justify-center overflow-hidden border-b border-slate-100">
                      {coverSlide && (
                        <div className="rounded-md overflow-hidden shadow-xs pointer-events-none transition-transform duration-200 group-hover:scale-[1.02]">
                          <SlideRenderer slide={coverSlide} theme={tplTheme} scale={0.22} />
                        </div>
                      )}
                    </div>

                    <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5 tabular-nums">
                          <span>{tpl.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>{tpl.deck.slides.length} slide</span>
                        </div>
                        <div className="text-sm font-semibold text-slate-900 mt-1 group-hover:text-blue-700 transition-colors">
                          {tpl.title}
                        </div>
                        <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                          {tpl.description}
                        </p>
                      </div>

                      <div className="pt-1 flex items-center gap-1 text-xs font-semibold text-blue-700">
                        <span>Mở mẫu ngay</span>
                        <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <div className="h-px bg-slate-200" />

          {/* Section 2: Saved Decks (Auto-saved in localStorage) */}
          <section>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h3
                  className="text-sm sm:text-base font-bold text-slate-900"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Bài thuyết trình của bạn
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {decks.length} bài thuyết trình đã lưu tự động
                </p>
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm bài thuyết trình..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-blue-600"
                />
              </div>
            </div>

            {filteredDecks.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
                <p className="text-sm font-medium text-slate-700">
                  Không tìm thấy bài thuyết trình phù hợp
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Thử từ khóa khác hoặc tạo bài thuyết trình mới ngay phía trên.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredDecks.map((deck) => {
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
                            {isActive && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-blue-700 font-medium">Đang mở</span>
                              </>
                            )}
                          </div>
                        </button>

                        {decks.length > 1 && (
                          <button
                            type="button"
                            onClick={() => onDeleteDeck(deck.id)}
                            title="Xóa bài thuyết trình"
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
