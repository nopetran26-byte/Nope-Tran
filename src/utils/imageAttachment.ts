import type React from 'react';
import { AIImageAttachment } from '../types/presentation';
import { createId } from './slideLayouts';

const MAX_DIMENSION = 1600;
export const MAX_ATTACHED_IMAGES = 4;

function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Không thể đọc dữ liệu ảnh.'));
      }
    };
    reader.onerror = () => reject(new Error('Lỗi khi đọc tệp ảnh.'));
    reader.readAsDataURL(file);
  });
}

function splitDataUrl(dataUrl: string): { mimeType: string; base64: string } {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    return { mimeType: 'image/jpeg', base64: dataUrl };
  }
  return { mimeType: match[1], base64: match[2] };
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Không thể giải mã hình ảnh.'));
    img.src = src;
  });
}

/**
 * Reads an image file (from picker or Ctrl+V clipboard), resizes oversized photos
 * cleanly so localStorage and Gemini inlineData stay fast, and returns base64 + dataUrl.
 */
export async function processImageFile(file: File): Promise<AIImageAttachment> {
  const rawDataUrl = await readFileAsDataUrl(file);
  const rawParts = splitDataUrl(rawDataUrl);

  // Preserve animated GIFs directly
  if (file.type === 'image/gif') {
    return {
      id: createId('img'),
      name: file.name || 'image.gif',
      mimeType: rawParts.mimeType,
      base64: rawParts.base64,
      dataUrl: rawDataUrl,
    };
  }

  try {
    const img = await loadHtmlImage(rawDataUrl);
    const { naturalWidth, naturalHeight } = img;
    const needsResize =
      naturalWidth > MAX_DIMENSION ||
      naturalHeight > MAX_DIMENSION ||
      file.size > 900 * 1024;

    if (!needsResize) {
      return {
        id: createId('img'),
        name: file.name || 'pasted-image.png',
        mimeType: rawParts.mimeType,
        base64: rawParts.base64,
        dataUrl: rawDataUrl,
      };
    }

    const scale = Math.min(1, MAX_DIMENSION / Math.max(naturalWidth, naturalHeight));
    const targetW = Math.max(1, Math.round(naturalWidth * scale));
    const targetH = Math.max(1, Math.round(naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        id: createId('img'),
        name: file.name || 'image.png',
        mimeType: rawParts.mimeType,
        base64: rawParts.base64,
        dataUrl: rawDataUrl,
      };
    }

    ctx.drawImage(img, 0, 0, targetW, targetH);
    const targetMime =
      file.type === 'image/png' && file.size < 1.5 * 1024 * 1024
        ? 'image/png'
        : 'image/jpeg';
    const optimizedUrl = canvas.toDataURL(targetMime, 0.86);
    const parts = splitDataUrl(optimizedUrl);

    return {
      id: createId('img'),
      name: file.name || 'image.jpg',
      mimeType: parts.mimeType,
      base64: parts.base64,
      dataUrl: optimizedUrl,
    };
  } catch {
    return {
      id: createId('img'),
      name: file.name || 'image.png',
      mimeType: rawParts.mimeType,
      base64: rawParts.base64,
      dataUrl: rawDataUrl,
    };
  }
}

export async function processImageFiles(
  files: File[],
  existingCount = 0
): Promise<AIImageAttachment[]> {
  const remaining = Math.max(0, MAX_ATTACHED_IMAGES - existingCount);
  const selected = files
    .filter((f) => f.type.startsWith('image/'))
    .slice(0, remaining);
  return Promise.all(selected.map((f) => processImageFile(f)));
}

export function extractClipboardImageFiles(e: React.ClipboardEvent): File[] {
  const items = e.clipboardData?.items;
  if (!items) return [];
  const files: File[] = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.kind === 'file' && item.type.startsWith('image/')) {
      const f = item.getAsFile();
      if (f) {
        files.push(
          f.name && f.name !== 'image.png'
            ? f
            : new File([f], `anh-dan-${Date.now()}-${i + 1}.png`, { type: f.type || 'image/png' })
        );
      }
    }
  }
  return files;
}

/**
 * Converts an existing slide imageUrl (data URL, relative asset, or CORS-enabled URL)
 * into inlineData for Gemini multimodal inspection.
 */
export async function imageUrlToInlineData(
  imageUrl: string
): Promise<{ mimeType: string; data: string } | null> {
  if (!imageUrl) return null;
  if (imageUrl.startsWith('data:')) {
    const { mimeType, base64 } = splitDataUrl(imageUrl);
    return { mimeType, data: base64 };
  }
  try {
    const res = await fetch(imageUrl);
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob.type.startsWith('image/')) return null;
    const dataUrl = await readFileAsDataUrl(blob);
    const { mimeType, base64 } = splitDataUrl(dataUrl);
    return { mimeType, data: base64 };
  } catch {
    return null;
  }
}
