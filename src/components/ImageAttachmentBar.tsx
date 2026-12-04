import React, { useRef } from 'react';
import { ImagePlus, X } from 'lucide-react';
import { AIImageAttachment } from '../types/presentation';
import { MAX_ATTACHED_IMAGES, processImageFiles } from '../utils/imageAttachment';

interface ImageAttachmentBarProps {
  images: AIImageAttachment[];
  onChange: (next: AIImageAttachment[]) => void;
  disabled?: boolean;
  compact?: boolean;
  buttonLabel?: string;
}

export const ImageAttachmentBar: React.FC<ImageAttachmentBarProps> = ({
  images,
  onChange,
  disabled = false,
  compact = false,
  buttonLabel = 'Đính kèm ảnh',
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (fileList.length === 0) return;

    const added = await processImageFiles(fileList, images.length);
    if (added.length > 0) {
      onChange([...images, ...added].slice(0, MAX_ATTACHED_IMAGES));
    }
  };

  const handleRemove = (id: string) => {
    onChange(images.filter((img) => img.id !== id));
  };

  const atLimit = images.length >= MAX_ATTACHED_IMAGES;

  return (
    <div className={compact ? 'space-y-2' : 'space-y-2'}>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleFileChange}
        className="hidden"
      />

      {images.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {images.map((img, idx) => (
            <div
              key={img.id}
              className="group relative w-14 h-14 rounded-lg border border-slate-200 bg-slate-100 overflow-hidden shrink-0"
              title={img.name}
            >
              <img
                src={img.dataUrl}
                alt={img.name}
                className="w-full h-full object-cover"
              />
              <span className="absolute left-1 bottom-1 px-1 py-0.2 bg-slate-900/75 text-white text-[9px] font-mono rounded">
                #{idx + 1}
              </span>
              {!disabled && (
                <button
                  type="button"
                  onClick={() => handleRemove(img.id)}
                  aria-label={`Bỏ ảnh ${img.name}`}
                  className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-slate-900/80 text-white flex items-center justify-center hover:bg-red-600 transition-colors"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 flex-wrap">
        <button
          type="button"
          disabled={disabled || atLimit}
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-blue-50 hover:text-blue-700 border border-slate-200/80 rounded-md transition-colors disabled:opacity-45 whitespace-nowrap"
        >
          <ImagePlus className="w-3.5 h-3.5" />
          <span>{atLimit ? `Đã đủ ${MAX_ATTACHED_IMAGES} ảnh` : buttonLabel}</span>
        </button>
        <span className="text-[11px] text-slate-400">
          Chọn tệp hoặc dán Ctrl+V (tối đa {MAX_ATTACHED_IMAGES} ảnh)
        </span>
      </div>
    </div>
  );
};
