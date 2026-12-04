import PptxGenJS from 'pptxgenjs';
import { Deck, SlideTheme } from '../types/presentation';
import { CANVAS_HEIGHT, CANVAS_WIDTH } from './slideLayouts';

const PPTX_W = 10;
const PPTX_H = 5.625;

function toInchX(px: number): number {
  return Number(((px / CANVAS_WIDTH) * PPTX_W).toFixed(3));
}
function toInchY(px: number): number {
  return Number(((px / CANVAS_HEIGHT) * PPTX_H).toFixed(3));
}
function stripHash(hex?: string): string | undefined {
  if (!hex) return undefined;
  return hex.replace('#', '').slice(0, 6);
}

async function fetchImageAsBase64(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function exportDeckToPptx(deck: Deck, theme: SlideTheme): Promise<void> {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9';
  pptx.title = deck.title;
  pptx.author = 'NOPE Slides · NOPE AI';

  for (const slideData of deck.slides) {
    const slide = pptx.addSlide();
    const bgHex = stripHash(slideData.backgroundColor || theme.bg) || 'FFFFFF';
    slide.background = { color: bgHex };

    if (slideData.speakerNotes) {
      slide.addNotes(slideData.speakerNotes);
    }

    const sorted = [...slideData.elements].sort((a, b) => a.zIndex - b.zIndex);

    for (const el of sorted) {
      const x = toInchX(el.x);
      const y = toInchY(el.y);
      const w = toInchX(el.w);
      const h = toInchY(el.h);

      if (el.type === 'shape') {
        const bgVal = el.bgColor || '';
        const isGradientOrRgba =
          bgVal.includes('gradient(') || bgVal.includes('rgba(');
        slide.addShape(pptx.ShapeType.rect, {
          x,
          y,
          w,
          h,
          fill: isGradientOrRgba
            ? { color: '0F172A', transparency: 48 }
            : { color: stripHash(bgVal || theme.surface) || 'F1F5F9' },
          line: el.borderColor
            ? { color: stripHash(el.borderColor), width: 1 }
            : { type: 'none' },
        });
      } else if (el.type === 'heading' || el.type === 'text') {
        const ptSize = Math.max(10, Math.round((el.fontSize || 16) * 0.72));
        slide.addText(el.content || '', {
          x,
          y,
          w,
          h,
          fontSize: ptSize,
          bold: el.fontWeight === 'bold' || el.fontWeight === 'semibold',
          color: stripHash(el.color || theme.textPrimary) || '18181B',
          align: el.textAlign || 'left',
          valign: 'top',
          margin: 4,
          wrap: true,
        });
      } else if (el.type === 'bullets') {
        const ptSize = Math.max(11, Math.round((el.fontSize || 16) * 0.72));
        const items = (el.items || []).map((item) => ({
          text: item,
          options: { bullet: true, breakLine: true },
        }));
        if (items.length > 0) {
          slide.addText(items, {
            x,
            y,
            w,
            h,
            fontSize: ptSize,
            color: stripHash(el.color || theme.textPrimary) || '18181B',
            valign: 'top',
            margin: 6,
            paraSpaceAfter: 8,
          });
        }
      } else if (el.type === 'card' || el.type === 'metric') {
        slide.addShape(pptx.ShapeType.roundRect, {
          x,
          y,
          w,
          h,
          rectRadius: 0.08,
          fill: { color: stripHash(el.bgColor || theme.surface) || 'FFFFFF' },
          line: { color: stripHash(el.borderColor || theme.border) || 'E2E8F0', width: 1 },
        });

        const textRuns: Array<{ text: string; options?: Record<string, unknown> }> = [];
        if (el.badge) {
          textRuns.push({
            text: `${el.badge}\n`,
            options: {
              fontSize: 10,
              bold: true,
              color: stripHash(theme.accent) || '1D4ED8',
              breakLine: true,
            },
          });
        }
        textRuns.push({
          text: `${el.content}\n`,
          options: {
            fontSize: el.type === 'metric' ? 30 : 15,
            bold: true,
            color: stripHash(el.color || theme.textPrimary) || '18181B',
            breakLine: true,
          },
        });
        if (el.subcontent) {
          textRuns.push({
            text: el.subcontent,
            options: {
              fontSize: 11,
              color: stripHash(theme.textSecondary) || '52525B',
            },
          });
        }

        slide.addText(textRuns, {
          x: x + 0.18,
          y: y + 0.18,
          w: Math.max(0.5, w - 0.36),
          h: Math.max(0.5, h - 0.36),
          valign: 'top',
          margin: 4,
          wrap: true,
        });
      } else if (el.type === 'chart' && el.chartData && el.chartData.length > 0) {
        const chartKind = el.chartType === 'line' ? pptx.ChartType.line : pptx.ChartType.bar;
        slide.addChart(
          chartKind,
          [
            {
              name: el.content || 'Dữ liệu',
              labels: el.chartData.map((d) => d.label),
              values: el.chartData.map((d) => d.value),
            },
          ],
          {
            x,
            y,
            w,
            h,
            showTitle: Boolean(el.content),
            title: el.content || '',
            titleFontSize: 12,
            titleColor: stripHash(theme.textPrimary) || '18181B',
            chartColors: [stripHash(el.color || theme.accent) || '1D4ED8'],
            catAxisLabelColor: stripHash(theme.textSecondary) || '52525B',
            valAxisLabelColor: stripHash(theme.textSecondary) || '52525B',
            showLegend: false,
            showValue: true,
          }
        );
      } else if (el.type === 'image' && el.imageUrl) {
        const dataUrl = el.imageUrl.startsWith('data:')
          ? el.imageUrl
          : await fetchImageAsBase64(el.imageUrl);
        if (dataUrl) {
          slide.addImage({
            data: dataUrl,
            x,
            y,
            w,
            h,
          });
        }
      }
    }
  }

  const safeName = (deck.title || 'NOPE-Slides')
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .trim()
    .replace(/\s+/g, '-');
  await pptx.writeFile({ fileName: `${safeName || 'NOPE-Slides'}.pptx` });
}
