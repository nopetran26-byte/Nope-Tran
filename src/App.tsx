import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Loader2, X } from 'lucide-react';
import { STARTER_DECKS } from './data/starterDecks';
import { getThemeById } from './data/themes';
import {
  AIChatMessage,
  Deck,
  ElementAnimationType,
  Slide,
  SlideElement,
  SlideElementType,
  SlideLayoutType,
  SlideTransitionType,
} from './types/presentation';
import {
  createElement,
  createId,
  createSlideFromLayout,
  reflowSlideToLayout,
} from './utils/slideLayouts';
import { exportDeckToPptx } from './utils/pptxExport';
import { TopBar } from './components/TopBar';
import { SlideRail } from './components/SlideRail';
import { CanvasStage } from './components/CanvasStage';
import { GammaFlowView } from './components/GammaFlowView';
import { RightPanel } from './components/RightPanel';
import { AIGeneratorModal, StreamGenerateRequest } from './components/AIGeneratorModal';
import { DeckLibraryModal } from './components/DeckLibraryModal';
import { PresentMode } from './components/PresentMode';

const STORAGE_DECKS_KEY = 'nope_slides_decks_v1';
const STORAGE_ACTIVE_ID_KEY = 'nope_slides_active_id_v1';

function loadInitialDecks(): Deck[] {
  try {
    const raw = localStorage.getItem(STORAGE_DECKS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Deck[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return STARTER_DECKS;
}

export default function App() {
  const [decks, setDecks] = useState<Deck[]>(loadInitialDecks);
  const [activeDeckId, setActiveDeckId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_ACTIVE_ID_KEY);
      if (saved) return saved;
    } catch {
      // ignore
    }
    return loadInitialDecks()[0].id;
  });

  const activeDeck = decks.find((d) => d.id === activeDeckId) || decks[0];
  const theme = getThemeById(activeDeck.themeId);

  const [activeSlideId, setActiveSlideId] = useState<string>(
    () => activeDeck.slides[0]?.id || ''
  );
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [editingElementId, setEditingElementId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'canvas' | 'flow'>('canvas');
  const [rightPanelOpen, setRightPanelOpen] = useState(true);

  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [presenting, setPresenting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [previewAnimKey, setPreviewAnimKey] = useState(0);
  const triggerPreviewAnim = useCallback(() => {
    setPreviewAnimKey((k) => k + 1);
  }, []);
  const [streamStatus, setStreamStatus] = useState<{
    active: boolean;
    generatedCount: number;
    totalCount: number;
  } | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [history, setHistory] = useState<{ past: Deck[]; future: Deck[] }>({
    past: [],
    future: [],
  });
  const [draftSnapshot, setDraftSnapshot] = useState<Deck | null>(null);

  const [chatMessages, setChatMessages] = useState<AIChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Xin chào! Tôi là NOPE AI. Bạn có thể tạo bộ slide mới theo thời gian thực, xem trước dàn ý kiểu Gamma, hoặc yêu cầu tôi thêm biểu đồ, lộ trình và sửa trực tiếp từng slide.',
      timestamp: new Date().toISOString(),
    },
  ]);

  useEffect(() => {
    if (!activeDeck.slides.some((s) => s.id === activeSlideId)) {
      setActiveSlideId(activeDeck.slides[0]?.id || '');
      setSelectedElementId(null);
      setEditingElementId(null);
    }
  }, [activeDeck, activeSlideId]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_DECKS_KEY, JSON.stringify(decks));
      localStorage.setItem(STORAGE_ACTIVE_ID_KEY, activeDeck.id);
    } catch {
      // ignore quota error
    }
  }, [decks, activeDeck.id]);

  const activeSlide =
    activeDeck.slides.find((s) => s.id === activeSlideId) || activeDeck.slides[0];

  const replaceActiveDeck = useCallback(
    (updater: (deck: Deck) => Deck, recordHistory = true) => {
      setDecks((prev) =>
        prev.map((d) => {
          if (d.id !== activeDeck.id) return d;
          const next = {
            ...updater(d),
            updatedAt: new Date().toISOString(),
          };
          if (recordHistory) {
            setHistory((h) => ({
              past: [...h.past.slice(-24), d],
              future: [],
            }));
          }
          return next;
        })
      );
    },
    [activeDeck.id]
  );

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      if (h.past.length === 0) return h;
      const previous = h.past[h.past.length - 1];
      setDecks((prevDecks) =>
        prevDecks.map((d) => (d.id === activeDeck.id ? previous : d))
      );
      return {
        past: h.past.slice(0, -1),
        future: [activeDeck, ...h.future],
      };
    });
    setSelectedElementId(null);
    setEditingElementId(null);
  }, [activeDeck]);

  const handleRedo = useCallback(() => {
    setHistory((h) => {
      if (h.future.length === 0) return h;
      const next = h.future[0];
      setDecks((prevDecks) =>
        prevDecks.map((d) => (d.id === activeDeck.id ? next : d))
      );
      return {
        past: [...h.past, activeDeck],
        future: h.future.slice(1),
      };
    });
    setSelectedElementId(null);
    setEditingElementId(null);
  }, [activeDeck]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !isInput) {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && !isInput) {
        e.preventDefault();
        handleRedo();
      } else if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        !isInput &&
        selectedElementId &&
        !editingElementId &&
        viewMode === 'canvas' &&
        !presenting
      ) {
        e.preventDefault();
        replaceActiveDeck((deck) => ({
          ...deck,
          slides: deck.slides.map((s) =>
            s.id === activeSlide.id
              ? { ...s, elements: s.elements.filter((el) => el.id !== selectedElementId) }
              : s
          ),
        }));
        setSelectedElementId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleUndo,
    handleRedo,
    selectedElementId,
    editingElementId,
    viewMode,
    presenting,
    activeSlide?.id,
    replaceActiveDeck,
  ]);

  const handleUpdateElement = (elementId: string, patch: Partial<SlideElement>) => {
    if (!draftSnapshot) {
      setDraftSnapshot(activeDeck);
    }
    replaceActiveDeck(
      (deck) => ({
        ...deck,
        slides: deck.slides.map((s) =>
          s.id === activeSlide.id
            ? {
                ...s,
                elements: s.elements.map((el) =>
                  el.id === elementId ? { ...el, ...patch } : el
                ),
              }
            : s
        ),
      }),
      false
    );
  };

  const handleCommitElementHistory = () => {
    if (draftSnapshot) {
      setHistory((h) => ({
        past: [...h.past.slice(-24), draftSnapshot],
        future: [],
      }));
      setDraftSnapshot(null);
    }
  };

  const handleDeleteElement = (elementId: string) => {
    replaceActiveDeck((deck) => ({
      ...deck,
      slides: deck.slides.map((s) =>
        s.id === activeSlide.id
          ? { ...s, elements: s.elements.filter((el) => el.id !== elementId) }
          : s
      ),
    }));
    if (selectedElementId === elementId) setSelectedElementId(null);
  };

  const handleDuplicateElement = (elementId: string) => {
    const source = activeSlide.elements.find((el) => el.id === elementId);
    if (!source) return;
    const copy: SlideElement = {
      ...source,
      id: createId('el'),
      x: source.x + 24,
      y: source.y + 24,
      zIndex: Math.max(...activeSlide.elements.map((e) => e.zIndex), 0) + 1,
    };
    replaceActiveDeck((deck) => ({
      ...deck,
      slides: deck.slides.map((s) =>
        s.id === activeSlide.id ? { ...s, elements: [...s.elements, copy] } : s
      ),
    }));
    setSelectedElementId(copy.id);
  };

  const handleInsertElement = (type: SlideElementType) => {
    const maxZ = Math.max(...activeSlide.elements.map((e) => e.zIndex), 0);
    const el = createElement(type, theme, maxZ + 1);
    replaceActiveDeck((deck) => ({
      ...deck,
      slides: deck.slides.map((s) =>
        s.id === activeSlide.id ? { ...s, elements: [...s.elements, el] } : s
      ),
    }));
    setSelectedElementId(el.id);
    setViewMode('canvas');
  };

  const handleAddSlide = (layout: SlideLayoutType, afterSlideId?: string) => {
    const newSlide = createSlideFromLayout(layout, theme);
    replaceActiveDeck((deck) => {
      const idx = afterSlideId
        ? deck.slides.findIndex((s) => s.id === afterSlideId)
        : deck.slides.findIndex((s) => s.id === activeSlide.id);
      const insertAt = idx >= 0 ? idx + 1 : deck.slides.length;
      const nextSlides = [...deck.slides];
      nextSlides.splice(insertAt, 0, newSlide);
      return { ...deck, slides: nextSlides };
    });
    setActiveSlideId(newSlide.id);
    setSelectedElementId(null);
  };

  const handleDuplicateSlide = (slideId: string) => {
    const src = activeDeck.slides.find((s) => s.id === slideId);
    if (!src) return;
    const copy: Slide = {
      ...src,
      id: createId('slide'),
      title: `${src.title} (Bản sao)`,
      elements: src.elements.map((el) => ({ ...el, id: createId('el') })),
    };
    replaceActiveDeck((deck) => {
      const idx = deck.slides.findIndex((s) => s.id === slideId);
      const nextSlides = [...deck.slides];
      nextSlides.splice(idx + 1, 0, copy);
      return { ...deck, slides: nextSlides };
    });
    setActiveSlideId(copy.id);
  };

  const handleDeleteSlide = (slideId: string) => {
    if (activeDeck.slides.length <= 1) return;
    const idx = activeDeck.slides.findIndex((s) => s.id === slideId);
    const nextSelected =
      activeDeck.slides[idx + 1]?.id || activeDeck.slides[idx - 1]?.id || '';
    replaceActiveDeck((deck) => ({
      ...deck,
      slides: deck.slides.filter((s) => s.id !== slideId),
    }));
    if (activeSlideId === slideId) {
      setActiveSlideId(nextSelected);
    }
  };

  const handleMoveSlide = (slideId: string, direction: 'up' | 'down') => {
    replaceActiveDeck((deck) => {
      const idx = deck.slides.findIndex((s) => s.id === slideId);
      if (idx < 0) return deck;
      const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (swapIdx < 0 || swapIdx >= deck.slides.length) return deck;
      const nextSlides = [...deck.slides];
      [nextSlides[idx], nextSlides[swapIdx]] = [nextSlides[swapIdx], nextSlides[idx]];
      return { ...deck, slides: nextSlides };
    });
  };

  const handleChangeTheme = (newThemeId: string) => {
    const oldTheme = theme;
    const newTheme = getThemeById(newThemeId);
    replaceActiveDeck((deck) => ({
      ...deck,
      themeId: newThemeId,
      slides: deck.slides.map((slide) => ({
        ...slide,
        backgroundColor: undefined,
        elements: slide.elements.map((el) => {
          let nextColor = el.color;
          let nextBg = el.bgColor;
          let nextBorder = el.borderColor;

          if (el.color === oldTheme.textPrimary) nextColor = newTheme.textPrimary;
          else if (el.color === oldTheme.textSecondary) nextColor = newTheme.textSecondary;
          else if (el.color === oldTheme.accent) nextColor = newTheme.accent;

          if (el.bgColor === oldTheme.surface) nextBg = newTheme.surface;
          else if (el.bgColor === oldTheme.accent) nextBg = newTheme.accent;

          if (el.borderColor === oldTheme.border) nextBorder = newTheme.border;
          else if (el.borderColor === oldTheme.accent) nextBorder = newTheme.accent;

          return {
            ...el,
            color: nextColor,
            bgColor: nextBg,
            borderColor: nextBorder,
          };
        }),
      })),
    }));
  };

  const handleReflowSlide = (slideId: string, layout: SlideLayoutType) => {
    replaceActiveDeck((deck) => ({
      ...deck,
      slides: deck.slides.map((s) =>
        s.id === slideId ? reflowSlideToLayout(s, layout, theme) : s
      ),
    }));
    setSelectedElementId(null);
  };

  // Real-time SSE Streaming Deck Generation
  const handleStartStreamGenerate = async (req: StreamGenerateRequest) => {
    const chosenTheme = getThemeById(req.themeId);
    const newDeckId = createId('deck');
    const placeholderSlide = createSlideFromLayout(
      'cover',
      chosenTheme,
      req.suggestedTitle || 'NOPE AI đang sáng tạo chủ đề...'
    );

    const newDeck: Deck = {
      id: newDeckId,
      title: req.suggestedTitle || 'Đang khởi tạo bài thuyết trình...',
      themeId: chosenTheme.id,
      updatedAt: new Date().toISOString(),
      slides: [placeholderSlide],
    };

    setDecks((prev) => [newDeck, ...prev]);
    setActiveDeckId(newDeckId);
    setActiveSlideId(placeholderSlide.id);
    setHistory({ past: [], future: [] });
    setSelectedElementId(null);
    setErrorBanner(null);
    setAiBusy(true);
    setStreamStatus({ active: true, generatedCount: 0, totalCount: req.slideCount });

    try {
      const response = await fetch('/api/ai/generate-deck-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: req.prompt,
          slideCount: req.slideCount,
          tone: req.tone,
          audience: req.audience,
          outline: req.outline,
          theme: chosenTheme,
        }),
      });

      if (!response.ok || !response.body) {
        throw new Error('Không thể kết nối luồng tạo slide từ NOPE AI.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let sseBuffer = '';
      let firstRealSlideInserted = false;
      let count = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        sseBuffer += decoder.decode(value, { stream: true });

        const lines = sseBuffer.split('\n\n');
        sseBuffer = lines.pop() || '';

        for (const block of lines) {
          const dataLine = block
            .split('\n')
            .find((line) => line.startsWith('data: '));
          if (!dataLine) continue;

          const payload = JSON.parse(dataLine.slice(6)) as {
            type: 'title' | 'slide' | 'done' | 'error';
            deckTitle?: string;
            slide?: Slide;
            error?: string;
          };

          if (payload.type === 'error') {
            throw new Error(payload.error || 'NOPE AI gặp sự cố khi tạo slide.');
          }

          if (payload.type === 'title' && payload.deckTitle) {
            setDecks((prev) =>
              prev.map((d) => (d.id === newDeckId ? { ...d, title: payload.deckTitle! } : d))
            );
          }

          if (payload.type === 'slide' && payload.slide) {
            const incomingSlide = payload.slide;
            count++;
            setStreamStatus({
              active: true,
              generatedCount: count,
              totalCount: req.slideCount,
            });

            setDecks((prev) =>
              prev.map((d) => {
                if (d.id !== newDeckId) return d;
                if (!firstRealSlideInserted) {
                  return { ...d, slides: [incomingSlide] };
                }
                return { ...d, slides: [...d.slides, incomingSlide] };
              })
            );

            if (!firstRealSlideInserted) {
              firstRealSlideInserted = true;
              setActiveSlideId(incomingSlide.id);
            }
          }
        }
      }

      setChatMessages((prev) => [
        ...prev,
        {
          id: createId('msg'),
          role: 'assistant',
          text: `Đã tạo xong ${count} slide theo thời gian thực. Bạn có thể chuyển qua chế độ Gamma Flow để xem tổng thể hoặc chỉnh sửa trực tiếp từng lớp trên Canvas.`,
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Lỗi kết nối NOPE AI.');
    } finally {
      setAiBusy(false);
      setStreamStatus(null);
    }
  };

  const handleTransformSlide = async (slideId: string, action: string) => {
    const targetSlide = activeDeck.slides.find((s) => s.id === slideId);
    if (!targetSlide || aiBusy) return;

    setAiBusy(true);
    setErrorBanner(null);

    try {
      const res = await fetch('/api/ai/transform-slide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slide: targetSlide,
          action,
          deckTitle: activeDeck.title,
          theme,
        }),
      });
      const data = (await res.json()) as {
        slide?: Slide;
        speakerNotesOnly?: string;
        triggerPreview?: boolean;
        reply?: string;
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || 'NOPE AI không thể xử lý slide lúc này.');
      }

      if (data.speakerNotesOnly !== undefined) {
        replaceActiveDeck((deck) => ({
          ...deck,
          slides: deck.slides.map((s) =>
            s.id === slideId ? { ...s, speakerNotes: data.speakerNotesOnly! } : s
          ),
        }));
      } else if (data.slide) {
        const updatedSlide: Slide = { ...data.slide, id: slideId };
        replaceActiveDeck((deck) => ({
          ...deck,
          slides: deck.slides.map((s) => (s.id === slideId ? updatedSlide : s)),
        }));
        if (action === 'animate' || data.triggerPreview) {
          triggerPreviewAnim();
        }
      }

      if (data.reply) {
        setChatMessages((prev) => [
          ...prev,
          {
            id: createId('msg'),
            role: 'assistant',
            text: data.reply!,
            appliedAction: `Đã áp dụng lên slide "${targetSlide.title}"`,
            timestamp: new Date().toISOString(),
          },
        ]);
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Lỗi kết nối NOPE AI.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleSendChatMessage = async (text: string) => {
    const userMsg: AIChatMessage = {
      id: createId('msg'),
      role: 'user',
      text,
      timestamp: new Date().toISOString(),
    };
    setChatMessages((prev) => [...prev, userMsg]);
    setAiBusy(true);
    setErrorBanner(null);

    try {
      const res = await fetch('/api/ai/copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          deckTitle: activeDeck.title,
          currentSlide: activeSlide,
          allSlideTitles: activeDeck.slides.map((s) => s.title),
          theme,
        }),
      });

      const data = (await res.json()) as {
        reply?: string;
        operation?: 'none' | 'animate_current_slide' | 'update_current_slide' | 'add_slides';
        animationPreset?: {
          slideTransition?: SlideTransitionType;
          textAnimation?: ElementAnimationType;
          visualAnimation?: ElementAnimationType;
        };
        slides?: Slide[];
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || 'NOPE AI chưa thể phản hồi lúc này.');
      }

      let appliedAction: string | undefined;

      if (data.operation === 'animate_current_slide') {
        const preset = data.animationPreset || {};
        const slideTransition: SlideTransitionType = preset.slideTransition || 'slide';
        const textAnim: ElementAnimationType = preset.textAnimation || 'slide-up';
        const visualAnim: ElementAnimationType = preset.visualAnimation || 'float';

        replaceActiveDeck((deck) => ({
          ...deck,
          slides: deck.slides.map((s) => {
            if (s.id !== activeSlide.id) return s;
            return {
              ...s,
              transition: slideTransition,
              elements: s.elements.map((el, idx) => {
                const isVisual =
                  el.type === 'image' ||
                  el.type === 'card' ||
                  el.type === 'metric' ||
                  el.type === 'chart';
                const chosenAnim: ElementAnimationType =
                  el.type === 'shape' ? 'fade-in' : isVisual ? visualAnim : textAnim;
                return {
                  ...el,
                  animation: chosenAnim,
                  animationDelay: Number((idx * 0.1).toFixed(2)),
                };
              }),
            };
          }),
        }));
        setViewMode('canvas');
        triggerPreviewAnim();
        appliedAction = `Đã thêm hiệu ứng chuyển động lên slide "${activeSlide.title}"`;
      } else if (data.operation === 'update_current_slide' && data.slides?.[0]) {
        const updated: Slide = { ...data.slides[0], id: activeSlide.id };
        replaceActiveDeck((deck) => ({
          ...deck,
          slides: deck.slides.map((s) => (s.id === activeSlide.id ? updated : s)),
        }));
        if (updated.elements.some((el) => el.animation && el.animation !== 'none')) {
          triggerPreviewAnim();
        }
        appliedAction = `Đã cập nhật slide "${updated.title}"`;
      } else if (data.operation === 'add_slides' && data.slides && data.slides.length > 0) {
        const newSlides = data.slides;
        replaceActiveDeck((deck) => {
          const idx = deck.slides.findIndex((s) => s.id === activeSlide.id);
          const nextSlides = [...deck.slides];
          nextSlides.splice(idx + 1, 0, ...newSlides);
          return { ...deck, slides: nextSlides };
        });
        setActiveSlideId(newSlides[0].id);
        if (newSlides.some((s) => s.elements.some((el) => el.animation && el.animation !== 'none'))) {
          triggerPreviewAnim();
        }
        appliedAction = `Đã thêm ${newSlides.length} slide mới vào bài thuyết trình`;
      }

      setChatMessages((prev) => [
        ...prev,
        {
          id: createId('msg'),
          role: 'assistant',
          text: data.reply || 'Đã thực hiện xong yêu cầu của bạn.',
          appliedAction,
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi kết nối NOPE AI.';
      setErrorBanner(msg);
      setChatMessages((prev) => [
        ...prev,
        {
          id: createId('msg'),
          role: 'assistant',
          text: `Xin lỗi, có sự cố khi xử lý: ${msg}`,
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setAiBusy(false);
    }
  };

  const handleExportPptx = async () => {
    setExporting(true);
    setErrorBanner(null);
    try {
      await exportDeckToPptx(activeDeck, theme);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Không thể xuất tệp .pptx.');
    } finally {
      setExporting(false);
    }
  };

  const handleCreateBlankDeck = () => {
    const defaultTheme = getThemeById('cobalt-studio');
    const newDeck: Deck = {
      id: createId('deck'),
      title: 'Bài thuyết trình mới',
      themeId: defaultTheme.id,
      updatedAt: new Date().toISOString(),
      slides: [createSlideFromLayout('cover', defaultTheme, 'Tiêu đề bài thuyết trình mới')],
    };
    setDecks((prev) => [newDeck, ...prev]);
    setActiveDeckId(newDeck.id);
    setActiveSlideId(newDeck.slides[0].id);
    setHistory({ past: [], future: [] });
  };

  const handleDeleteDeck = (deckId: string) => {
    if (decks.length <= 1) return;
    const remaining = decks.filter((d) => d.id !== deckId);
    setDecks(remaining);
    if (activeDeckId === deckId && remaining[0]) {
      setActiveDeckId(remaining[0].id);
      setActiveSlideId(remaining[0].slides[0]?.id || '');
      setHistory({ past: [], future: [] });
    }
  };

  const selectedElement =
    activeSlide?.elements.find((e) => e.id === selectedElementId) || null;

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-slate-50 text-slate-900">
      <TopBar
        deckTitle={activeDeck.title}
        onChangeTitle={(title) => replaceActiveDeck((d) => ({ ...d, title }))}
        viewMode={viewMode}
        onChangeViewMode={(mode) => {
          setViewMode(mode);
          setSelectedElementId(null);
          setEditingElementId(null);
        }}
        canUndo={history.past.length > 0}
        canRedo={history.future.length > 0}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onInsertElement={handleInsertElement}
        onOpenLibrary={() => setLibraryOpen(true)}
        onOpenAIGenerator={() => setAiModalOpen(true)}
        onExportPptx={handleExportPptx}
        exporting={exporting}
        onPresent={() => setPresenting(true)}
        rightPanelOpen={rightPanelOpen}
        onToggleRightPanel={() => setRightPanelOpen((v) => !v)}
      />

      {streamStatus?.active && (
        <div className="bg-blue-50 border-b border-blue-200 px-4 py-2 flex items-center justify-between text-xs text-blue-800 shrink-0">
          <div className="flex items-center gap-2 font-medium">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-700" />
            <span className="tabular-nums">
              NOPE AI đang dựng slide trực tiếp: {streamStatus.generatedCount} / {streamStatus.totalCount} slide
            </span>
          </div>
          <div className="w-40 h-1.5 bg-blue-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-700 transition-all duration-300"
              style={{
                width: `${Math.min(
                  100,
                  Math.max(10, Math.round((streamStatus.generatedCount / streamStatus.totalCount) * 100))
                )}%`,
              }}
            />
          </div>
        </div>
      )}

      {errorBanner && (
        <div className="bg-red-50 border-b border-red-200 px-4 py-2 flex items-center justify-between text-xs text-red-700 shrink-0">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="p-1 hover:bg-red-100 rounded"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <main className="flex-1 flex min-h-0 overflow-hidden">
        <SlideRail
          slides={activeDeck.slides}
          activeSlideId={activeSlide.id}
          theme={theme}
          onSelectSlide={(id) => {
            setActiveSlideId(id);
            setSelectedElementId(null);
            setEditingElementId(null);
          }}
          onAddSlide={(layout) => handleAddSlide(layout)}
          onDuplicateSlide={handleDuplicateSlide}
          onDeleteSlide={handleDeleteSlide}
          onMoveSlide={handleMoveSlide}
        />

        {viewMode === 'canvas' ? (
          <CanvasStage
            slide={activeSlide}
            theme={theme}
            previewAnimKey={previewAnimKey}
            onTriggerPreviewAnim={triggerPreviewAnim}
            selectedElementId={selectedElementId}
            editingElementId={editingElementId}
            onSelectElement={setSelectedElementId}
            onStartEditElement={setEditingElementId}
            onStopEditElement={() => setEditingElementId(null)}
            onUpdateElement={handleUpdateElement}
            onCommitElementHistory={handleCommitElementHistory}
            onDeleteElement={handleDeleteElement}
            onDuplicateElement={handleDuplicateElement}
            onUpdateSlide={(patch) =>
              replaceActiveDeck((deck) => ({
                ...deck,
                slides: deck.slides.map((s) =>
                  s.id === activeSlide.id ? { ...s, ...patch } : s
                ),
              }))
            }
            onGenerateSpeakerNotes={() =>
              handleTransformSlide(activeSlide.id, 'speaker-notes')
            }
            aiBusy={aiBusy}
          />
        ) : (
          <GammaFlowView
            slides={activeDeck.slides}
            activeSlideId={activeSlide.id}
            theme={theme}
            onSelectSlide={setActiveSlideId}
            onEditInCanvas={(id) => {
              setActiveSlideId(id);
              setViewMode('canvas');
            }}
            onAddSlideAfter={(afterId, layout) => handleAddSlide(layout, afterId)}
            onDuplicateSlide={handleDuplicateSlide}
            onDeleteSlide={handleDeleteSlide}
            onTransformSlide={handleTransformSlide}
            onReflowSlide={handleReflowSlide}
            aiBusy={aiBusy}
          />
        )}

        {rightPanelOpen && (
          <RightPanel
            activeSlide={activeSlide}
            selectedElement={selectedElement}
            theme={theme}
            onChangeTheme={handleChangeTheme}
            onReflowLayout={(layout) => handleReflowSlide(activeSlide.id, layout)}
            onUpdateSlide={(patch) =>
              replaceActiveDeck((deck) => ({
                ...deck,
                slides: deck.slides.map((s) =>
                  s.id === activeSlide.id ? { ...s, ...patch } : s
                ),
              }))
            }
            onUpdateElement={handleUpdateElement}
            onCommitElementHistory={handleCommitElementHistory}
            onTriggerPreviewAnim={triggerPreviewAnim}
            onOpenAIGenerator={() => setAiModalOpen(true)}
            onTransformSlide={(action) => handleTransformSlide(activeSlide.id, action)}
            chatMessages={chatMessages}
            onSendChatMessage={handleSendChatMessage}
            aiBusy={aiBusy}
          />
        )}
      </main>

      <AIGeneratorModal
        open={aiModalOpen}
        currentThemeId={activeDeck.themeId}
        onClose={() => setAiModalOpen(false)}
        onStartStreamGenerate={handleStartStreamGenerate}
      />

      <DeckLibraryModal
        open={libraryOpen}
        decks={decks}
        activeDeckId={activeDeck.id}
        onClose={() => setLibraryOpen(false)}
        onSelectDeck={(id) => {
          const target = decks.find((d) => d.id === id);
          if (target) {
            setActiveDeckId(id);
            setActiveSlideId(target.slides[0]?.id || '');
            setHistory({ past: [], future: [] });
          }
        }}
        onCreateBlankDeck={handleCreateBlankDeck}
        onOpenAIGenerator={() => setAiModalOpen(true)}
        onDeleteDeck={handleDeleteDeck}
      />

      {presenting && (
        <PresentMode
          slides={activeDeck.slides}
          initialSlideId={activeSlide.id}
          theme={theme}
          onExit={() => setPresenting(false)}
        />
      )}
    </div>
  );
}
