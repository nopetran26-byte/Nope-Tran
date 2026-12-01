import React, { useState, useRef, useEffect } from 'react';
import {
  BarChart3,
  Check,
  Download,
  FileJson,
  FilePlus2,
  FolderOpen,
  Heading1,
  Image as ImageIcon,
  KeyRound,
  Layers,
  LayoutGrid,
  List,
  MoreHorizontal,
  Palette,
  Play,
  Plus,
  Redo2,
  Sparkles,
  Square,
  Type as TypeIcon,
  Undo2,
  Hash,
} from 'lucide-react';
import { SLIDE_THEMES } from '../data/themes';
import { SlideElementType, SlideTheme } from '../types/presentation';
import { getEffectiveGeminiApiKey, hasEnvGeminiApiKey } from '../services/nopeAi';
import { NopeLogo } from './NopeLogo';
import { TempApiKeyBox } from './TempApiKeyBox';

interface TopBarProps {
  deckTitle: string;
  onChangeTitle: (title: string) => void;
  theme: SlideTheme;
  onChangeTheme: (themeId: string) => void;
  viewMode: 'canvas' | 'flow';
  onChangeViewMode: (mode: 'canvas' | 'flow') => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onInsertElement: (type: SlideElementType) => void;
  onOpenLibrary: () => void;
  onCreateBlankDeck: () => void;
  onExportJsonBackup: () => void;
  onOpenAIGenerator: () => void;
  onExportPptx: () => void;
  exporting: boolean;
  onPresent: () => void;
  rightPanelOpen: boolean;
  onToggleRightPanel: () => void;
  onShowIntro?: () => void;
}

const INSERT_ITEMS: { type: SlideElementType; label: string; icon: React.ReactNode }[] = [
  { type: 'heading', label: 'Tiêu đề lớn', icon: <Heading1 className="w-4 h-4" /> },
  { type: 'text', label: 'Đoạn văn bản', icon: <TypeIcon className="w-4 h-4" /> },
  { type: 'bullets', label: 'Danh sách ý', icon: <List className="w-4 h-4" /> },
  { type: 'card', label: 'Thẻ nội dung', icon: <LayoutGrid className="w-4 h-4" /> },
  { type: 'metric', label: 'Chỉ số KPI', icon: <Hash className="w-4 h-4" /> },
  { type: 'chart', label: 'Biểu đồ số liệu', icon: <BarChart3 className="w-4 h-4" /> },
  { type: 'image', label: 'Hình ảnh', icon: <ImageIcon className="w-4 h-4" /> },
  { type: 'shape', label: 'Khối hình học', icon: <Square className="w-4 h-4" /> },
];

export const TopBar: React.FC<TopBarProps> = ({
  deckTitle,
  onChangeTitle,
  theme,
  onChangeTheme,
  viewMode,
  onChangeViewMode,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onInsertElement,
  onOpenLibrary,
  onCreateBlankDeck,
  onExportJsonBackup,
  onOpenAIGenerator,
  onExportPptx,
  exporting,
  onPresent,
  rightPanelOpen,
  onToggleRightPanel,
  onShowIntro,
}) => {
  const [insertOpen, setInsertOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [apiSettingsOpen, setApiSettingsOpen] = useState(false);
  const [, setKeyTick] = useState(0);

  const insertRef = useRef<HTMLDivElement>(null);
  const themeRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      const target = e.target as Node;
      if (insertRef.current && !insertRef.current.contains(target)) {
        setInsertOpen(false);
      }
      if (themeRef.current && !themeRef.current.contains(target)) {
        setThemeMenuOpen(false);
      }
      if (moreRef.current && !moreRef.current.contains(target)) {
        setMoreMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, []);

  return (
    <header className="h-13 md:h-14 shrink-0 bg-white border-b border-slate-200 px-3 md:px-4 flex items-center justify-between gap-2 md:gap-4 z-30">
      {/* Zone 1: SVG Logo + Wordmark + Chairman + Library + Editable Title + Undo/Redo */}
      <div className="flex items-center gap-1.5 md:gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onShowIntro}
          title="Xem giới thiệu thương hiệu NOPE Slides"
          className="flex items-center gap-2 rounded-lg py-1 px-1 -ml-1 hover:bg-slate-50 transition-colors shrink-0"
        >
          <NopeLogo className="w-7 h-7 md:w-8 md:h-8 shrink-0" />
          <span
            className="text-sm md:text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            NOPE Slides
          </span>
        </button>

        <div className="hidden 2xl:flex items-center gap-1.5 text-xs text-slate-500 whitespace-nowrap shrink-0">
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span>Chủ tịch</span>
          <span className="font-semibold text-slate-800">NOPE TRAN</span>
        </div>

        <span className="hidden sm:inline text-slate-300 select-none" aria-hidden="true">
          /
        </span>

        <button
          type="button"
          onClick={onOpenLibrary}
          className="inline-flex items-center gap-1.5 px-2 md:px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap shrink-0"
          title="Thư viện & Mẫu có sẵn"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Thư viện</span>
        </button>

        <input
          type="text"
          value={deckTitle}
          onChange={(e) => onChangeTitle(e.target.value)}
          aria-label="Tên bài thuyết trình"
          className="hidden sm:block text-sm font-medium text-slate-900 bg-transparent border border-transparent hover:border-slate-200 focus:border-blue-600 focus:bg-slate-50 rounded-md px-2 py-1 outline-none w-28 md:w-40 lg:w-48 truncate transition-colors"
        />

        <div className="hidden xl:flex items-center gap-0.5 border-l border-slate-200 pl-2">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Hoàn tác (Ctrl+Z)"
            className="p-1.5 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-35 disabled:pointer-events-none transition-colors"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="Làm lại (Ctrl+Y)"
            className="p-1.5 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-35 disabled:pointer-events-none transition-colors"
          >
            <Redo2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Zone 2 (Desktop >= 768px): Mode Switcher + 1-Click Themes + Insert Element */}
      <div className="hidden md:flex items-center gap-2 shrink-0">
        <div className="flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200/80">
          <button
            type="button"
            onClick={() => onChangeViewMode('canvas')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              viewMode === 'canvas'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Canvas</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeViewMode('flow')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              viewMode === 'flow'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Gamma Flow</span>
          </button>
        </div>

        {/* 1-Click Theme Picker */}
        <div className="relative" ref={themeRef}>
          <button
            type="button"
            onClick={() => setThemeMenuOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            title="Đổi chủ đề giao diện cho toàn bộ slide"
          >
            <span
              className="w-3 h-3 rounded-full border border-black/15 shrink-0"
              style={{ backgroundColor: theme.accent }}
            />
            <span>Chủ đề</span>
          </button>

          {themeMenuOpen && (
            <div className="absolute left-0 mt-1.5 w-64 bg-white border border-slate-200 rounded-xl shadow-xl p-1.5 z-50">
              <div className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Chủ đề giao diện (1 click)
              </div>
              {SLIDE_THEMES.map((t) => {
                const active = t.id === theme.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      onChangeTheme(t.id);
                      setThemeMenuOpen(false);
                    }}
                    className={`w-full px-2.5 py-2 rounded-lg text-left flex items-center justify-between gap-2 transition-colors ${
                      active ? 'bg-blue-50 text-blue-900' : 'hover:bg-slate-100 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex items-center gap-0.5 shrink-0">
                        <span
                          className="w-3.5 h-3.5 rounded-sm border border-black/15"
                          style={{ backgroundColor: t.bg }}
                        />
                        <span
                          className="w-3.5 h-3.5 rounded-sm"
                          style={{ backgroundColor: t.accent }}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{t.name}</div>
                        <div className="text-[11px] text-slate-500 truncate">{t.description}</div>
                      </div>
                    </div>
                    {active && <Check className="w-3.5 h-3.5 text-blue-700 shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Insert Element */}
        <div className="relative" ref={insertRef}>
          <button
            type="button"
            onClick={() => setInsertOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Chèn phần tử</span>
            <span className="lg:hidden">Chèn</span>
          </button>

          {insertOpen && (
            <div className="absolute left-0 mt-1.5 w-48 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-50">
              {INSERT_ITEMS.map((item) => (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => {
                    onInsertElement(item.type);
                    setInsertOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 flex items-center gap-2.5 transition-colors"
                >
                  <span className="text-slate-500">{item.icon}</span>
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Zone 3: Actions + Mobile Compact Menu */}
      <div className="flex items-center gap-1.5 md:gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenAIGenerator}
          className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200/80 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Tạo bằng NOPE AI</span>
        </button>

        <button
          type="button"
          onClick={onToggleRightPanel}
          className={`inline-flex items-center gap-1.5 px-2.5 md:px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
            rightPanelOpen
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>NOPE AI</span>
        </button>

        <button
          type="button"
          onClick={onPresent}
          className="inline-flex items-center gap-1.5 px-3 md:px-4 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>Trình chiếu</span>
        </button>

        {/* Compact Menu for secondary tools (Mobile <768px & Desktop extra actions) */}
        <div className="relative" ref={moreRef}>
          <button
            type="button"
            onClick={() => setMoreMenuOpen((v) => !v)}
            aria-label="Menu công cụ khác"
            title="Công cụ, lưu trữ & xuất tệp"
            className="p-1.5 md:px-2.5 md:py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors inline-flex items-center justify-center"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>

          {moreMenuOpen && (
            <div className="absolute right-0 mt-1.5 w-64 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-50 max-h-[80vh] overflow-y-auto">
              {/* Mobile-only navigation & tools */}
              <div className="md:hidden border-b border-slate-100 pb-1.5 mb-1.5">
                <div className="px-3 py-1 text-[11px] font-semibold text-slate-400">
                  Chế độ & Tạo nhanh
                </div>
                <div className="px-3 py-1 grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onChangeViewMode('canvas');
                      setMoreMenuOpen(false);
                    }}
                    className={`py-1.5 text-xs font-medium rounded-md border ${
                      viewMode === 'canvas'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    Canvas
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onChangeViewMode('flow');
                      setMoreMenuOpen(false);
                    }}
                    className={`py-1.5 text-xs font-medium rounded-md border ${
                      viewMode === 'flow'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    Gamma Flow
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onOpenAIGenerator();
                    setMoreMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left text-xs font-semibold text-blue-700 hover:bg-blue-50 flex items-center gap-2.5"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Tạo trọn bộ bằng NOPE AI</span>
                </button>
                <div className="px-3 py-1.5 flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!canUndo}
                    onClick={() => {
                      onUndo();
                      setMoreMenuOpen(false);
                    }}
                    className="flex-1 py-1.5 text-xs font-medium rounded-md bg-slate-100 text-slate-700 disabled:opacity-40 inline-flex items-center justify-center gap-1"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    <span>Hoàn tác</span>
                  </button>
                  <button
                    type="button"
                    disabled={!canRedo}
                    onClick={() => {
                      onRedo();
                      setMoreMenuOpen(false);
                    }}
                    className="flex-1 py-1.5 text-xs font-medium rounded-md bg-slate-100 text-slate-700 disabled:opacity-40 inline-flex items-center justify-center gap-1"
                  >
                    <Redo2 className="w-3.5 h-3.5" />
                    <span>Làm lại</span>
                  </button>
                </div>

                {/* Mobile quick theme swatches */}
                <div className="px-3 pt-1.5 pb-1">
                  <div className="text-[11px] font-medium text-slate-500 mb-1.5 flex items-center gap-1">
                    <Palette className="w-3 h-3" />
                    <span>Đổi chủ đề nhanh (1 click)</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {SLIDE_THEMES.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          onChangeTheme(t.id);
                          setMoreMenuOpen(false);
                        }}
                        title={t.name}
                        className={`w-8 h-6 rounded-md border flex items-center justify-center transition-transform ${
                          t.id === theme.id
                            ? 'ring-2 ring-blue-600 border-blue-600'
                            : 'border-slate-200'
                        }`}
                        style={{ backgroundColor: t.bg }}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: t.accent }}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Mobile quick insert */}
              <div className="md:hidden border-b border-slate-100 pb-1.5 mb-1.5">
                <div className="px-3 py-1 text-[11px] font-semibold text-slate-400">
                  Chèn phần tử vào slide
                </div>
                <div className="grid grid-cols-2 gap-1 px-2">
                  {INSERT_ITEMS.slice(0, 6).map((item) => (
                    <button
                      key={item.type}
                      type="button"
                      onClick={() => {
                        onInsertElement(item.type);
                        setMoreMenuOpen(false);
                      }}
                      className="px-2 py-1.5 text-left text-[11px] font-medium text-slate-700 hover:bg-slate-100 rounded-md flex items-center gap-1.5"
                    >
                      <span className="text-slate-500">{item.icon}</span>
                      <span className="truncate">{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Workspace file actions (All screen sizes) */}
              <button
                type="button"
                onClick={() => {
                  onCreateBlankDeck();
                  setMoreMenuOpen(false);
                }}
                className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 flex items-center gap-2.5"
              >
                <FilePlus2 className="w-4 h-4 text-slate-500" />
                <span>Tạo bài mới</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenLibrary();
                  setMoreMenuOpen(false);
                }}
                className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 flex items-center gap-2.5"
              >
                <FolderOpen className="w-4 h-4 text-slate-500" />
                <span>Thư viện & Mẫu có sẵn</span>
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={() => {
                  onExportPptx();
                  setMoreMenuOpen(false);
                }}
                className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 flex items-center gap-2.5 disabled:opacity-50"
              >
                <Download className="w-4 h-4 text-slate-500" />
                <span>{exporting ? 'Đang xuất .pptx...' : 'Xuất PowerPoint (.pptx)'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onExportJsonBackup();
                  setMoreMenuOpen(false);
                }}
                className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 flex items-center gap-2.5"
              >
                <FileJson className="w-4 h-4 text-slate-500" />
                <span>Xuất file JSON sao lưu</span>
              </button>

              <div className="border-t border-slate-100 mt-1.5 pt-1.5">
                <button
                  type="button"
                  onClick={() => setApiSettingsOpen((v) => !v)}
                  className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 flex items-center justify-between gap-2"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <KeyRound className="w-4 h-4 text-slate-500" />
                    <span>Cài đặt API Key</span>
                  </span>
                  <span
                    className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                      hasEnvGeminiApiKey() || getEffectiveGeminiApiKey()
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {hasEnvGeminiApiKey()
                      ? 'Môi trường'
                      : getEffectiveGeminiApiKey()
                      ? 'Đã lưu tạm'
                      : 'Chưa có'}
                  </span>
                </button>
                {apiSettingsOpen && (
                  <div className="px-3 pt-1 pb-2">
                    <TempApiKeyBox compact onSaved={() => setKeyTick((t) => t + 1)} />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
