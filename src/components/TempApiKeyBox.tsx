import React, { useState } from 'react';
import { Check, Eye, EyeOff, KeyRound, Trash2 } from 'lucide-react';
import {
  getStoredTempApiKey,
  hasEnvGeminiApiKey,
  setStoredTempApiKey,
} from '../services/nopeAi';

interface TempApiKeyBoxProps {
  compact?: boolean;
  onSaved?: () => void;
}

export const TempApiKeyBox: React.FC<TempApiKeyBoxProps> = ({
  compact = false,
  onSaved,
}) => {
  const hasEnv = hasEnvGeminiApiKey();
  const [value, setValue] = useState(() => getStoredTempApiKey());
  const [showKey, setShowKey] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const hasTempSaved = Boolean(getStoredTempApiKey());

  if (hasEnv) {
    return (
      <div className="px-2.5 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800 flex items-center gap-1.5">
        <Check className="w-3.5 h-3.5 shrink-0" />
        <span>Đang ưu tiên dùng khóa VITE_GEMINI_API_KEY từ môi trường.</span>
      </div>
    );
  }

  const handleSave = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!value.trim()) return;
    setStoredTempApiKey(value.trim());
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
    onSaved?.();
  };

  const handleClear = () => {
    setValue('');
    setStoredTempApiKey('');
    onSaved?.();
  };

  return (
    <div
      className={
        compact
          ? 'space-y-1.5'
          : 'p-2.5 rounded-lg bg-amber-50/80 border border-amber-200/90 space-y-1.5'
      }
    >
      <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-amber-900">
        <span className="inline-flex items-center gap-1">
          <KeyRound className="w-3 h-3 shrink-0" />
          <span>Nhập tạm Gemini API Key (dùng thử trình duyệt)</span>
        </span>
        {savedNotice && (
          <span className="text-emerald-700 font-semibold">Đã lưu!</span>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <div className="relative flex-1 min-w-0">
          <input
            type={showKey ? 'text' : 'password'}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleSave();
              }
            }}
            placeholder="Dán API Key (AIza...)"
            aria-label="Nhập tạm Gemini API Key"
            className="w-full pr-7 pl-2.5 py-1.5 text-xs text-slate-900 bg-white border border-slate-300 rounded-md outline-none focus:border-blue-600"
          />
          <button
            type="button"
            onClick={() => setShowKey((v) => !v)}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-700"
            aria-label={showKey ? 'Ẩn API Key' : 'Hiện API Key'}
          >
            {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
        </div>

        <button
          type="button"
          onClick={() => handleSave()}
          disabled={!value.trim()}
          className="px-2.5 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
        >
          Lưu key
        </button>

        {hasTempSaved && (
          <button
            type="button"
            onClick={handleClear}
            title="Xóa API Key đã lưu tạm"
            className="p-1.5 text-slate-500 hover:text-red-600 bg-white border border-slate-200 rounded-md transition-colors shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};
