import React, { useEffect, useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { motion, MotionConfig } from 'motion/react';
import { ElementAnimationType, Slide, SlideElement, SlideTheme } from '../types/presentation';
import { CANVAS_HEIGHT, CANVAS_WIDTH } from '../utils/slideLayouts';

interface SlideRendererProps {
  slide: Slide;
  theme: SlideTheme;
  scale: number;
  interactive?: boolean;
  /** Incrementing or changing this key triggers entrance animations */
  animateKey?: string | number;
  selectedElementId?: string | null;
  editingElementId?: string | null;
  onSelectElement?: (id: string | null) => void;
  onStartEditElement?: (id: string) => void;
  onStopEditElement?: () => void;
  onUpdateElement?: (id: string, patch: Partial<SlideElement>) => void;
  onCommitElementHistory?: () => void;
}

function getMotionProps(
  animation: ElementAnimationType | undefined,
  delay: number,
  shouldAnimate: boolean
) {
  if (!shouldAnimate || !animation || animation === 'none') {
    return {};
  }

  switch (animation) {
    case 'fade-in':
      return {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        transition: { duration: 0.45, delay, ease: [0.16, 1, 0.3, 1] as const },
      };
    case 'slide-up':
      return {
        initial: { opacity: 0, y: 24 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.5, delay, ease: [0.16, 1, 0.3, 1] as const },
      };
    case 'slide-left':
      return {
        initial: { opacity: 0, x: 32 },
        animate: { opacity: 1, x: 0 },
        transition: { duration: 0.5, delay, ease: [0.16, 1, 0.3, 1] as const },
      };
    case 'zoom-in':
      return {
        initial: { opacity: 0, scale: 0.9 },
        animate: { opacity: 1, scale: 1 },
        transition: { duration: 0.45, delay, ease: [0.16, 1, 0.3, 1] as const },
      };
    case 'float':
      return {
        initial: { opacity: 0, y: 12 },
        animate: {
          opacity: 1,
          y: [0, -7, 0],
        },
        transition: {
          opacity: { duration: 0.4, delay },
          y: {
            duration: 3.4,
            delay: delay + 0.35,
            repeat: Infinity,
            ease: 'easeInOut' as const,
          },
        },
      };
    default:
      return {};
  }
}

function SlideImage({ el, theme }: { el: SlideElement; theme: SlideTheme }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [el.imageUrl]);

  if (!el.imageUrl || failed) {
    return (
      <div
        className="w-full h-full flex flex-col items-center justify-center p-4 text-center border"
        style={{
          backgroundColor: theme.surface,
          borderColor: theme.border,
          borderRadius: el.borderRadius ?? 12,
          color: theme.textSecondary,
        }}
      >
        <ImageIcon className="w-8 h-8 mb-2 opacity-60" />
        <span className="text-xs font-medium line-clamp-2">{el.content || 'Hình ảnh minh họa'}</span>
      </div>
    );
  }

  return (
    <img
      src={el.imageUrl}
      alt={el.content || 'Slide visual'}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      draggable={false}
      className="w-full h-full object-cover select-none"
      style={{
        borderRadius: el.borderRadius ?? 12,
        boxShadow: theme.isDark
          ? '0 14px 36px -10px rgba(0, 0, 0, 0.5)'
          : '0 12px 32px -10px rgba(15, 23, 42, 0.16)',
        border: `1px solid ${theme.border}`,
      }}
    />
  );
}

function SlideChart({
  el,
  theme,
  isEditing,
  shouldAnimate,
  onUpdateElement,
  onStopEditElement,
  onCommitElementHistory,
}: {
  el: SlideElement;
  theme: SlideTheme;
  isEditing: boolean;
  shouldAnimate: boolean;
  onUpdateElement?: (id: string, patch: Partial<SlideElement>) => void;
  onStopEditElement?: () => void;
  onCommitElementHistory?: () => void;
}) {
  const data =
    el.chartData && el.chartData.length > 0
      ? el.chartData
      : [
          { label: 'Q1', value: 20 },
          { label: 'Q2', value: 45 },
          { label: 'Q3', value: 70 },
          { label: 'Q4', value: 95 },
        ];
  const maxVal = Math.max(...data.map((d) => d.value), 1);
  const accent = el.color || theme.accent;
  const chartW = 420;
  const chartH = 180;
  const gradId = `chartGrad_${el.id}`;

  if (isEditing) {
    const serialized = data.map((d) => `${d.label}: ${d.value}`).join('\n');
    return (
      <div
        className="w-full h-full p-4 border flex flex-col gap-2"
        style={{
          backgroundColor: el.bgColor || theme.surface,
          borderColor: el.borderColor || theme.border,
          borderRadius: el.borderRadius ?? 12,
        }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <input
          type="text"
          value={el.content}
          onChange={(e) => onUpdateElement?.(el.id, { content: e.target.value })}
          className="text-sm font-semibold bg-transparent border-b border-current/20 pb-1 outline-none"
          style={{ color: theme.textPrimary }}
          placeholder="Tiêu đề biểu đồ"
        />
        <textarea
          autoFocus
          value={serialized}
          onChange={(e) => {
            const parsed = e.target.value
              .split('\n')
              .map((line) => {
                const [lbl, val] = line.split(':');
                const num = Number((val || '').trim());
                if (!lbl?.trim() || Number.isNaN(num)) return null;
                return { label: lbl.trim(), value: num };
              })
              .filter((x): x is { label: string; value: number } => Boolean(x));
            if (parsed.length > 0) {
              onUpdateElement?.(el.id, { chartData: parsed });
            }
          }}
          onBlur={() => {
            onStopEditElement?.();
            onCommitElementHistory?.();
          }}
          className="flex-1 text-xs font-mono bg-transparent resize-none outline-none"
          style={{ color: theme.textPrimary }}
          placeholder="Nhãn: Giá trị (mỗi dòng 1 mục)"
        />
      </div>
    );
  }

  const lineCoords = data.map((d, idx) => {
    const px =
      data.length === 1 ? chartW / 2 : 36 + (idx / (data.length - 1)) * (chartW - 72);
    const py = chartH - 28 - (d.value / maxVal) * (chartH - 56);
    return { px, py, ...d };
  });

  const areaPoints =
    lineCoords.length > 1
      ? `${lineCoords[0].px},${chartH - 26} ${lineCoords
          .map((p) => `${p.px},${p.py}`)
          .join(' ')} ${lineCoords[lineCoords.length - 1].px},${chartH - 26}`
      : '';

  return (
    <div
      className="w-full h-full p-5 border flex flex-col justify-between overflow-hidden"
      style={{
        backgroundColor: el.bgColor || theme.surface,
        borderColor: el.borderColor || theme.border,
        borderRadius: el.borderRadius ?? 12,
        boxShadow: theme.isDark
          ? '0 10px 30px -12px rgba(0, 0, 0, 0.45)'
          : '0 8px 24px -10px rgba(15, 23, 42, 0.08)',
      }}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <span
          className="text-sm font-semibold truncate"
          style={{ fontFamily: theme.displayFont, color: theme.textPrimary }}
        >
          {el.content || 'Biểu đồ số liệu'}
        </span>
        {el.chartUnit && (
          <span
            className="text-[11px] font-mono tabular-nums"
            style={{ color: theme.textSecondary }}
          >
            Đơn vị: {el.chartUnit}
          </span>
        )}
      </div>

      <div className="flex-1 min-h-0 flex items-end">
        {el.chartType === 'line' ? (
          <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-full overflow-visible">
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={accent} stopOpacity={0.28} />
                <stop offset="100%" stopColor={accent} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            {[0.25, 0.5, 0.75, 1].map((t) => {
              const y = chartH - 28 - t * (chartH - 52);
              return (
                <line
                  key={t}
                  x1={16}
                  y1={y}
                  x2={chartW - 16}
                  y2={y}
                  stroke={theme.border}
                  strokeDasharray="3 3"
                  strokeWidth={1}
                />
              );
            })}
            {areaPoints && <polygon points={areaPoints} fill={`url(#${gradId})`} />}
            <polyline
              fill="none"
              stroke={accent}
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
              points={lineCoords.map((p) => `${p.px},${p.py}`).join(' ')}
            />
            {lineCoords.map((p, idx) => (
              <g key={idx}>
                <circle
                  cx={p.px}
                  cy={p.py}
                  r={5.5}
                  fill={theme.surface}
                  stroke={accent}
                  strokeWidth={3}
                />
                <text
                  x={p.px}
                  y={p.py - 11}
                  textAnchor="middle"
                  fontSize={11}
                  fontWeight="600"
                  fill={theme.textPrimary}
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {p.value}
                </text>
                <text
                  x={p.px}
                  y={chartH - 6}
                  textAnchor="middle"
                  fontSize={11}
                  fill={theme.textSecondary}
                >
                  {p.label}
                </text>
              </g>
            ))}
          </svg>
        ) : (
          <div className="w-full h-full flex items-end justify-around gap-3 pt-4 pb-1">
            {data.map((d, idx) => {
              const pct = Math.max(10, Math.round((d.value / maxVal) * 100));
              return (
                <div
                  key={idx}
                  className="flex-1 h-full flex flex-col items-center justify-end gap-1.5 min-w-0"
                >
                  <span
                    className="text-xs font-mono font-semibold tabular-nums"
                    style={{ color: theme.textPrimary }}
                  >
                    {d.value}
                    {el.chartUnit ? ` ${el.chartUnit}` : ''}
                  </span>
                  <div className="w-full max-w-[54px] flex-1 flex items-end">
                    <motion.div
                      initial={shouldAnimate ? { scaleY: 0 } : false}
                      animate={{ scaleY: 1 }}
                      transition={{
                        duration: 0.55,
                        delay: (el.animationDelay ?? 0) + idx * 0.08,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      className="w-full rounded-t-md"
                      style={{
                        height: `${pct}%`,
                        transformOrigin: 'bottom',
                        background: `linear-gradient(180deg, ${accent} 0%, ${accent}CC 100%)`,
                      }}
                    />
                  </div>
                  <span
                    className="text-xs font-medium truncate max-w-full"
                    style={{ color: theme.textSecondary }}
                  >
                    {d.label}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export const SlideRenderer: React.FC<SlideRendererProps> = ({
  slide,
  theme,
  scale,
  interactive = false,
  animateKey,
  selectedElementId,
  editingElementId,
  onSelectElement,
  onStartEditElement,
  onStopEditElement,
  onUpdateElement,
  onCommitElementHistory,
}) => {
  const [snapGuide, setSnapGuide] = useState<{ x: boolean; y: boolean }>({ x: false, y: false });
  const bg = slide.backgroundColor || theme.bg;
  const sortedElements = [...slide.elements].sort((a, b) => a.zIndex - b.zIndex);
  const shouldAnimate = animateKey !== undefined;

  const handleElementPointerDown = (e: React.PointerEvent, el: SlideElement) => {
    if (!interactive || editingElementId === el.id) return;
    e.stopPropagation();
    onSelectElement?.(el.id);

    const startX = e.clientX;
    const startY = e.clientY;
    const origX = el.x;
    const origY = el.y;
    let moved = false;

    const handleMove = (moveEvent: PointerEvent) => {
      const dx = (moveEvent.clientX - startX) / scale;
      const dy = (moveEvent.clientY - startY) / scale;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) moved = true;

      let nextX = Math.round(origX + dx);
      let nextY = Math.round(origY + dy);

      const elCenterX = nextX + el.w / 2;
      const elCenterY = nextY + el.h / 2;
      const snapX = Math.abs(elCenterX - CANVAS_WIDTH / 2) < 8;
      const snapY = Math.abs(elCenterY - CANVAS_HEIGHT / 2) < 8;

      if (snapX) nextX = Math.round(CANVAS_WIDTH / 2 - el.w / 2);
      if (snapY) nextY = Math.round(CANVAS_HEIGHT / 2 - el.h / 2);

      setSnapGuide({ x: snapX, y: snapY });
      onUpdateElement?.(el.id, { x: nextX, y: nextY });
    };

    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      setSnapGuide({ x: false, y: false });
      if (moved) {
        onCommitElementHistory?.();
      }
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const handleResizePointerDown = (
    e: React.PointerEvent,
    el: SlideElement,
    corner: 'nw' | 'ne' | 'sw' | 'se'
  ) => {
    if (!interactive) return;
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const orig = { x: el.x, y: el.y, w: el.w, h: el.h };

    const handleMove = (moveEvent: PointerEvent) => {
      const dx = (moveEvent.clientX - startX) / scale;
      const dy = (moveEvent.clientY - startY) / scale;
      let { x, y, w, h } = orig;

      if (corner.includes('e')) w = Math.max(40, Math.round(orig.w + dx));
      if (corner.includes('s')) h = Math.max(24, Math.round(orig.h + dy));
      if (corner.includes('w')) {
        const nextW = Math.max(40, Math.round(orig.w - dx));
        x = Math.round(orig.x + (orig.w - nextW));
        w = nextW;
      }
      if (corner.includes('n')) {
        const nextH = Math.max(24, Math.round(orig.h - dy));
        y = Math.round(orig.y + (orig.h - nextH));
        h = nextH;
      }

      onUpdateElement?.(el.id, { x, y, w, h });
    };

    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      onCommitElementHistory?.();
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div
        style={{
          width: CANVAS_WIDTH * scale,
          height: CANVAS_HEIGHT * scale,
          position: 'relative',
          overflow: 'hidden',
        }}
        onPointerDown={() => {
          if (interactive) {
            onSelectElement?.(null);
            onStopEditElement?.();
          }
        }}
      >
        <div
          style={{
            width: CANVAS_WIDTH,
            height: CANVAS_HEIGHT,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
            backgroundColor: bg.includes('gradient(') ? theme.bg : bg,
            backgroundImage: bg.includes('gradient(')
              ? bg
              : theme.isDark
              ? `radial-gradient(circle at 88% 12%, ${theme.accent}1E 0%, transparent 46%), radial-gradient(circle at 12% 92%, ${theme.accent}12 0%, transparent 42%)`
              : `radial-gradient(circle at 88% 12%, ${theme.accent}12 0%, transparent 46%), radial-gradient(circle at 12% 92%, ${theme.accent}0A 0%, transparent 42%)`,
            fontFamily: theme.bodyFont,
            color: theme.textPrimary,
            position: 'relative',
          }}
          className="select-none"
        >
          {interactive && snapGuide.x && (
            <div
              className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-px pointer-events-none z-50"
              style={{ backgroundColor: theme.accent }}
            />
          )}
          {interactive && snapGuide.y && (
            <div
              className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-px pointer-events-none z-50"
              style={{ backgroundColor: theme.accent }}
            />
          )}

          {sortedElements.map((el) => {
            const isSelected = interactive && selectedElementId === el.id;
            const isEditing = interactive && editingElementId === el.id;
            const animProps = getMotionProps(
              el.animation,
              el.animationDelay ?? 0,
              shouldAnimate && !isEditing
            );

            return (
              <div
                key={el.id}
                onPointerDown={(e) => handleElementPointerDown(e, el)}
                onDoubleClick={(e) => {
                  if (!interactive) return;
                  e.stopPropagation();
                  if (el.type !== 'shape' && el.type !== 'image') {
                    onStartEditElement?.(el.id);
                  }
                }}
                style={{
                  position: 'absolute',
                  left: el.x,
                  top: el.y,
                  width: el.w,
                  height: el.h,
                  zIndex: el.zIndex,
                  opacity: el.opacity ?? 1,
                  cursor: interactive ? (isEditing ? 'text' : 'move') : 'default',
                }}
                className={interactive ? 'group' : ''}
              >
                <motion.div
                  key={`${el.id}-${animateKey ?? 'static'}`}
                  className="w-full h-full"
                  {...animProps}
                >
                  {el.type === 'shape' && (
                    <div
                      className="w-full h-full"
                      style={{
                        background: el.bgColor || theme.surface,
                        border: el.borderColor ? `1px solid ${el.borderColor}` : 'none',
                        borderRadius: el.borderRadius ?? 8,
                      }}
                    />
                  )}

                  {el.type === 'image' && <SlideImage el={el} theme={theme} />}

                  {el.type === 'chart' && (
                    <SlideChart
                      el={el}
                      theme={theme}
                      isEditing={isEditing}
                      shouldAnimate={shouldAnimate}
                      onUpdateElement={onUpdateElement}
                      onStopEditElement={onStopEditElement}
                      onCommitElementHistory={onCommitElementHistory}
                    />
                  )}

                  {(el.type === 'heading' || el.type === 'text') &&
                    (isEditing ? (
                      <textarea
                        autoFocus
                        value={el.content}
                        onChange={(e) => onUpdateElement?.(el.id, { content: e.target.value })}
                        onBlur={() => {
                          onStopEditElement?.();
                          onCommitElementHistory?.();
                        }}
                        onPointerDown={(e) => e.stopPropagation()}
                        className="w-full h-full bg-transparent resize-none outline-none p-1"
                        style={{
                          fontFamily:
                            el.fontFamily ||
                            (el.type === 'heading' ? theme.displayFont : theme.bodyFont),
                          fontSize: el.fontSize ?? (el.type === 'heading' ? 32 : 16),
                          fontWeight: el.fontWeight ?? (el.type === 'heading' ? 'bold' : 'normal'),
                          textAlign: el.textAlign ?? 'left',
                          color:
                            el.color ||
                            (el.type === 'heading' ? theme.textPrimary : theme.textSecondary),
                          lineHeight: el.type === 'heading' ? 1.18 : 1.5,
                        }}
                      />
                    ) : (
                      <div
                        className="w-full h-full overflow-hidden whitespace-pre-wrap"
                        style={{
                          fontFamily:
                            el.fontFamily ||
                            (el.type === 'heading' ? theme.displayFont : theme.bodyFont),
                          fontSize: el.fontSize ?? (el.type === 'heading' ? 32 : 16),
                          fontWeight: el.fontWeight ?? (el.type === 'heading' ? 'bold' : 'normal'),
                          textAlign: el.textAlign ?? 'left',
                          color:
                            el.color ||
                            (el.type === 'heading' ? theme.textPrimary : theme.textSecondary),
                          lineHeight: el.type === 'heading' ? 1.18 : 1.5,
                          textWrap: el.type === 'heading' ? 'balance' : 'pretty',
                        }}
                      >
                        {el.content}
                      </div>
                    ))}

                  {el.type === 'bullets' &&
                    (isEditing ? (
                      <textarea
                        autoFocus
                        value={(el.items || []).join('\n')}
                        onChange={(e) =>
                          onUpdateElement?.(el.id, {
                            items: e.target.value.split('\n'),
                          })
                        }
                        onBlur={() => {
                          onStopEditElement?.();
                          onCommitElementHistory?.();
                        }}
                        onPointerDown={(e) => e.stopPropagation()}
                        className="w-full h-full bg-transparent resize-none outline-none p-1 leading-relaxed"
                        style={{
                          fontFamily: el.fontFamily || theme.bodyFont,
                          fontSize: el.fontSize ?? 16,
                          fontWeight: el.fontWeight ?? 'normal',
                          textAlign: el.textAlign ?? 'left',
                          color: el.color || theme.textPrimary,
                        }}
                        placeholder="Mỗi dòng là một gạch đầu dòng..."
                      />
                    ) : (
                      <ul
                        className="w-full h-full space-y-3 overflow-hidden"
                        style={{
                          fontFamily: el.fontFamily || theme.bodyFont,
                          fontSize: el.fontSize ?? 16,
                          fontWeight: el.fontWeight ?? 'normal',
                          textAlign: el.textAlign ?? 'left',
                          color: el.color || theme.textPrimary,
                          lineHeight: 1.48,
                        }}
                      >
                        {(el.items || []).filter(Boolean).map((item, idx) => (
                          <li key={idx} className="flex items-start gap-3">
                            <span
                              className="mt-2 w-2 h-2 rounded-[2px] rotate-45 shrink-0"
                              style={{ backgroundColor: theme.accent }}
                            />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    ))}

                  {(el.type === 'card' || el.type === 'metric') && (
                    <div
                      className="w-full h-full p-5 flex flex-col justify-between border overflow-hidden"
                      style={{
                        backgroundColor: el.bgColor || theme.surface,
                        borderColor: el.borderColor || theme.border,
                        borderRadius: el.borderRadius ?? 12,
                        boxShadow: theme.isDark
                          ? '0 10px 30px -12px rgba(0, 0, 0, 0.45)'
                          : '0 8px 24px -10px rgba(15, 23, 42, 0.08)',
                      }}
                    >
                      {isEditing ? (
                        <div
                          className="flex flex-col gap-2 h-full"
                          onPointerDown={(e) => e.stopPropagation()}
                        >
                          <input
                            type="text"
                            value={el.badge || ''}
                            onChange={(e) => onUpdateElement?.(el.id, { badge: e.target.value })}
                            placeholder="Nhãn nhỏ..."
                            className="text-xs font-semibold uppercase tracking-wide bg-transparent border-b border-current/20 pb-1 outline-none"
                            style={{ color: theme.accent }}
                          />
                          <input
                            type="text"
                            autoFocus
                            value={el.content}
                            onChange={(e) => onUpdateElement?.(el.id, { content: e.target.value })}
                            className="font-bold bg-transparent border-b border-current/20 pb-1 outline-none"
                            style={{
                              fontFamily: theme.displayFont,
                              fontSize: el.type === 'metric' ? 32 : 18,
                              color: el.color || theme.textPrimary,
                            }}
                          />
                          <textarea
                            value={el.subcontent || ''}
                            onChange={(e) =>
                              onUpdateElement?.(el.id, { subcontent: e.target.value })
                            }
                            onBlur={() => {
                              onStopEditElement?.();
                              onCommitElementHistory?.();
                            }}
                            className="flex-1 text-sm bg-transparent resize-none outline-none"
                            style={{ color: theme.textSecondary }}
                          />
                        </div>
                      ) : (
                        <>
                          <div>
                            <div
                              className="h-[3px] w-8 rounded-full mb-3"
                              style={{ backgroundColor: theme.accent }}
                            />
                            {el.badge && (
                              <div
                                className="text-xs font-semibold tracking-wider uppercase mb-2 tabular-nums"
                                style={{ color: theme.accent }}
                              >
                                {el.badge}
                              </div>
                            )}
                            <div
                              className={el.type === 'metric' ? 'tabular-nums tracking-tight' : ''}
                              style={{
                                fontFamily:
                                  el.type === 'metric' ? 'var(--font-mono)' : theme.displayFont,
                                fontSize: el.fontSize ?? (el.type === 'metric' ? 44 : 18),
                                fontWeight: 700,
                                lineHeight: 1.18,
                                color:
                                  el.color ||
                                  (el.type === 'metric' ? theme.accent : theme.textPrimary),
                              }}
                            >
                              {el.content}
                            </div>
                          </div>
                          {el.subcontent && (
                            <p
                              className="text-[13.5px] leading-relaxed mt-2.5 whitespace-pre-line"
                              style={{ color: theme.textSecondary }}
                            >
                              {el.subcontent}
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </motion.div>

                {interactive && !isSelected && !isEditing && (
                  <div className="absolute inset-0 border border-transparent group-hover:border-blue-500/40 pointer-events-none rounded-[2px]" />
                )}

                {isSelected && (
                  <div className="absolute -inset-px border-2 border-blue-600 pointer-events-none">
                    {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => {
                      const posClass =
                        corner === 'nw'
                          ? '-top-1.5 -left-1.5 cursor-nwse-resize'
                          : corner === 'ne'
                          ? '-top-1.5 -right-1.5 cursor-nesw-resize'
                          : corner === 'sw'
                          ? '-bottom-1.5 -left-1.5 cursor-nesw-resize'
                          : '-bottom-1.5 -right-1.5 cursor-nwse-resize';

                      return (
                        <div
                          key={corner}
                          onPointerDown={(e) => handleResizePointerDown(e, el, corner)}
                          className={`pointer-events-auto absolute w-3 h-3 bg-white border-2 border-blue-600 rounded-[2px] ${posClass}`}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </MotionConfig>
  );
};
