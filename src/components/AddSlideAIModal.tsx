import React, { useEffect, useState } from 'react';
import { Loader2, Sparkles, X } from 'lucide-react';
import { AIImageAttachment, GeminiModelId, SlideTheme } from '../types/presentation';
import {
  extractClipboardImageFiles,
  MAX_ATTACHED_IMAGES,
  processImageFiles,
} from '../utils/imageAttachment';
import {
  AIRetryStatus,
  getEffectiveGeminiApiKey,
  isApiKeyErrorMessage,
  subscribeAIRetryStatus,
} from '../services/nopeAi';
import { ImageAttachmentBar } from './ImageAttachmentBar';
import { TempApiKeyBox } from './TempApiKeyBox';

export type InsertSlidePosition =
  | 'smart'
  | 'after_current'
  | 'before_conclusion'
  | 'end';

interface AddSlideAIModalProps {
  open: boolean;
  deckTitle: string;
  theme: SlideTheme;
  hasConclusionSlide: boolean;
  activeSlideTitle: string;
  model: GeminiModelId;
  onChangeModel: (model: GeminiModelId) => void;
  busy: boolean;
  error?: string | null;
  onClose: () => void;
  onSubmit: (req: {
    idea: string;
    position: InsertSlidePosition;
    model: GeminiModelId;
    images?: AIImageAttachment[];
  }) => void;
}

export const AddSlideAIModal: React.FC<AddSlideAIModalProps> = ({
  open,
  deckTitle,
  theme,
  hasConclusionSlide,
  activeSlideTitle,
  model,
  onChangeModel,
  busy,
  error,
  onClose,
  onSubmit,
}) => {
  const [idea, setIdea] = useState('');
  const [attachedImages, setAttachedImages] = useState<AIImageAttachment[]>([]);
  const [position, setPosition] = useState<InsertSlidePosition>('smart');
  const [retryStatus, setRetryStatus] = useState<AIRetryStatus | null>(null);
  const [, setKeyVersion] = useState(0);

  useEffect(() => {
    return subscribeAIRetryStatus(setRetryStatus);
  }, []);

  useEffect(() => {
    if (open) {
      setPosition(hasConclusionSlide ? 'before_conclusion' : 'after_current');
    } else {
      setAttachedImages([]);
    }
  }, [open, hasConclusionSlide]);

  if (!open) return null;

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pastedFiles = extractClipboardImageFiles(e);
    if (pastedFiles.length === 0) return;
    e.preventDefault();
    const added = await processImageFiles(pastedFiles, attachedImages.length);
    if (added.length > 0) {
      setAttachedImages((prev) => [...prev, ...added].slice(0, MAX_ATTACHED_IMAGES));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    onSubmit({ idea: idea.trim(), position, model, images: attachedImages });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-blue-700" />
            <h2
              className="text-sm font-bold text-slate-900"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Thêm slide bằng NOPE AI
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 disabled:opacity-40"
            aria-label="Đóng hộp thoại thêm slide"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-500 bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2">
            <span className="truncate">
              Bài: <strong className="text-slate-800">{deckTitle}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 shrink-0 ml-2">
              <span
                className="w-3 h-3 rounded-xs border border-black/15"
                style={{ backgroundColor: theme.bg }}
              />
              <span className="font-medium text-slate-700">{theme.name}</span>
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Ý tưởng hoặc nội dung muốn bổ sung (có thể để trống)
            </label>
            <textarea
              rows={3}
              value={idea}
              onChange={(e) => setIdea(e.target.value)}
              onPaste={handlePaste}
              disabled={busy}
              placeholder="Ví dụ: Bổ sung slide phân tích chi phí... Hoặc dán/đính kèm ảnh (Ctrl+V) để NOPE AI chèn ảnh hoặc chuyển thành slide mới."
              className="w-full px-3 py-2.5 text-xs text-slate-900 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-blue-600 focus:bg-white resize-none disabled:opacity-60"
            />
            <div className="mt-2">
              <ImageAttachmentBar
                images={attachedImages}
                onChange={setAttachedImages}
                disabled={busy}
                compact
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Vị trí chèn slide mới
              </label>
              <select
                value={position}
                onChange={(e) => setPosition(e.target.value as InsertSlidePosition)}
                disabled={busy}
                className="w-full px-2.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg outline-none focus:border-blue-600"
              >
                {hasConclusionSlide && (
                  <option value="before_conclusion">
                    Trước slide Kết luận (Đề xuất)
                  </option>
                )}
                <option value="after_current">
                  Sau slide đang chọn ({activeSlideTitle.slice(0, 22)})
                </option>
                <option value="end">Cuối bài thuyết trình</option>
                {!hasConclusionSlide && (
                  <option value="smart">Tự động theo mạch bài</option>
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Mô hình NopeAI
              </label>
              <select
                value={model}
                onChange={(e) => onChangeModel(e.target.value as GeminiModelId)}
                disabled={busy}
                className="w-full px-2.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg outline-none focus:border-blue-600"
              >
                <option value="gemini-3-flash">NopeAI Flash (Nhanh)</option>
                <option value="gemini-3.1-pro-preview">NopeAI Pro (Chuyên sâu)</option>
              </select>
            </div>
          </div>

          {busy && retryStatus && (
            <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-700 shrink-0" />
              <span>{retryStatus.message}</span>
            </div>
          )}

          {error && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          {(!getEffectiveGeminiApiKey() || isApiKeyErrorMessage(error)) && (
            <TempApiKeyBox onSaved={() => setKeyVersion((v) => v + 1)} />
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              {busy ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>NOPE AI đang tạo slide...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    {idea.trim() || attachedImages.length > 0
                      ? 'Tạo & chèn slide'
                      : 'AI tự đề xuất & chèn'}
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
