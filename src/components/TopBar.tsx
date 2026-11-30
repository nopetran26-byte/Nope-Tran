import React, { useState, useRef, useEffect } from 'react';
import {
  BarChart3,
  Download,
  FolderOpen,
  Heading1,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  List,
  Play,
  Plus,
  Redo2,
  Sparkles,
  Square,
  Type as TypeIcon,
  Undo2,
  Hash,
} from 'lucide-react';
import { SlideElementType } from '../types/presentation';

interface TopBarProps {
  deckTitle: string;
  onChangeTitle: (title: string) => void;
  viewMode: 'canvas' | 'flow';
  onChangeViewMode: (mode: 'canvas' | 'flow') => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onInsertElement: (type: SlideElementType) => void;
  onOpenLibrary: () => void;
  onOpenAIGenerator: () => void;
  onExportPptx: () => void;
  exporting: boolean;
  onPresent: () => void;
  rightPanelOpen: boolean;
  onToggleRightPanel: () => void;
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
  viewMode,
  onChangeViewMode,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onInsertElement,
  onOpenLibrary,
  onOpenAIGenerator,
  onExportPptx,
  exporting,
  onPresent,
  rightPanelOpen,
  onToggleRightPanel,
}) => {
  const [insertOpen, setInsertOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setInsertOpen(false);
      }
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, []);

  return (
    <header className="h-14 shrink-0 bg-white border-b border-slate-200 px-4 flex items-center justify-between gap-4 z-30">
      {/* Zone 1: Brand + Library + Editable Title + Undo/Redo */}
      <div className="flex items-center gap-3 min-w-0">
        <span
          className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          NOPE Slides
        </span>

        <span className="text-slate-300 select-none" aria-hidden="true">
          /
        </span>

        <button
          type="button"
          onClick={onOpenLibrary}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap shrink-0"
          title="Thư viện bài thuyết trình"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span>Thư viện</span>
        </button>

        <input
          type="text"
          value={deckTitle}
          onChange={(e) => onChangeTitle(e.target.value)}
          aria-label="Tên bài thuyết trình"
          className="text-sm font-medium text-slate-900 bg-transparent border border-transparent hover:border-slate-200 focus:border-blue-600 focus:bg-slate-50 rounded-md px-2 py-1 outline-none w-44 sm:w-56 truncate transition-colors"
        />

        <div className="hidden md:flex items-center gap-0.5 border-l border-slate-200 pl-2">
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

      {/* Zone 2: Mode Switcher + Insert Element */}
      <div className="flex items-center gap-3 shrink-0">
        <div className="flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200/80">
          <button
            type="button"
            onClick={() => onChangeViewMode('canvas')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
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
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              viewMode === 'flow'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Gamma Flow</span>
          </button>
        </div>

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setInsertOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Chèn phần tử</span>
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

      {/* Zone 3: NOPE AI + Export + Present Primary CTA */}
      <div className="flex items-center gap-2 shrink-0">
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
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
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
          onClick={onExportPptx}
          disabled={exporting}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{exporting ? 'Đang xuất...' : 'Xuất .pptx'}</span>
        </button>

        <button
          type="button"
          onClick={onPresent}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>Trình chiếu</span>
        </button>
      </div>
    </header>
  );
};
