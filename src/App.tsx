import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Loader2, X } from 'lucide-react';
import { STARTER_DECKS } from './data/starterDecks';
import { cloneDeckFromTemplate, DeckTemplate } from './data/templateDecks';
import { getThemeById } from './data/themes';
import {
  AIChatMessage,
  AIImageAttachment,
  Deck,
  GeminiModelId,
  Slide,
  SlideElement,
  SlideElementType,
  SlideLayoutType,
  SlideTheme,
} from './types/presentation';
import {
  createElement,
  createId,
  createSlideFromLayout,
  reflowSlideToLayout,
} from './utils/slideLayouts';
import { exportDeckToPptx } from './utils/pptxExport';
import {
  AIRetryStatus,
  applyAnimationPresetToSlide,
  CopilotAction,
  copilotWithAI,
  DEFAULT_GEMINI_MODEL,
  generateSingleSlideWithAI,
  getEffectiveGeminiApiKey,
  isApiKeyErrorMessage,
  streamDeckWithAI,
  subscribeAIRetryStatus,
  transformSlideWithAI,
  updateImageContentWithAI,
} from './services/nopeAi';
import { TopBar } from './components/TopBar';
import { SlideRail } from './components/SlideRail';
import { CanvasStage } from './components/CanvasStage';
import { GammaFlowView } from './components/GammaFlowView';
import { RightPanel } from './components/RightPanel';
import { AIGeneratorModal, StreamGenerateRequest } from './components/AIGeneratorModal';
import { AddSlideAIModal, InsertSlidePosition } from './components/AddSlideAIModal';
import { DeckLibraryModal } from './components/DeckLibraryModal';
import { PresentMode } from './components/PresentMode';
import { BrandIntroOverlay } from './components/BrandIntroOverlay';
import { TempApiKeyBox } from './components/TempApiKeyBox';

const STORAGE_DECKS_KEY = 'nope_slides_decks_v3';
const LEGACY_STORAGE_KEYS = ['nope_slides_decks_v2', 'nope_slides_decks_v1'];
const STORAGE_ACTIVE_ID_KEY = 'nope_slides_active_id_v1';
const STORAGE_ACTIVE_SLIDE_ID_KEY = 'nope_slides_active_slide_id_v1';
const LEGACY_STARTER_IDS = new Set([
  'deck_nope_intro',
  'deck_edu_climate',
  'deck_hardware_launch',
]);

function loadInitialDecks(): Deck[] {
  try {
    const rawV3 = localStorage.getItem(STORAGE_DECKS_KEY);
    if (rawV3) {
      const parsed = JSON.parse(rawV3) as Deck[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }

    for (const legacyKey of LEGACY_STORAGE_KEYS) {
      const rawLegacy = localStorage.getItem(legacyKey);
      if (rawLegacy) {
        const parsedLegacy = JSON.parse(rawLegacy) as Deck[];
        if (Array.isArray(parsedLegacy) && parsedLegacy.length > 0) {
          const customDecks = parsedLegacy.filter((d) => !LEGACY_STARTER_IDS.has(d.id));
          if (customDecks.length > 0) {
            return [...customDecks, ...STARTER_DECKS];
          }
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  return STARTER_DECKS;
}

function isConclusionSlide(slide?: Slide): boolean {
  if (!slide) return false;
  const title = (slide.title || '').toLowerCase();
  const heading = (
    slide.elements.find((e) => e.type === 'heading')?.content || ''
  ).toLowerCase();
  const combined = `${title} ${heading}`;
  return [
    'kết luận',
    'tổng kết',
    'lời cảm ơn',
    'cảm ơn',
    'hỏi đáp',
    'q&a',
    'conclusion',
    'summary',
    'thank',
  ].some((kw) => combined.includes(kw));
}

function applyThemeToSlides(
  slides: Slide[],
  oldTheme: SlideTheme,
  newTheme: SlideTheme
): Slide[] {
  return slides.map((slide) => {
    const isHeroPhotoSlide = slide.layout === 'hero-image';
    return {
      ...slide,
      backgroundColor: undefined,
      elements: slide.elements.map((el) => {
        if (el.type === 'shape') {
          const rawBg = el.bgColor || '';
          if (rawBg.includes('gradient(') || rawBg.includes('rgba(')) {
            return el;
          }
          if (isHeroPhotoSlide) {
            return { ...el, bgColor: newTheme.accent };
          }
          return {
            ...el,
            bgColor: el.bgColor === oldTheme.border ? newTheme.border : newTheme.accent,
          };
        }
        if (el.type === 'card') {
          const isHighlighted = el.borderColor === oldTheme.accent;
          return {
            ...el,
            color: el.color === oldTheme.accent ? newTheme.accent : newTheme.textPrimary,
            bgColor: newTheme.surface,
            borderColor: isHighlighted ? newTheme.accent : newTheme.border,
          };
        }
        if (el.type === 'metric' || el.type === 'chart') {
          return {
            ...el,
            color: newTheme.accent,
            bgColor: newTheme.surface,
            borderColor: newTheme.border,
          };
        }

        if (
          isHeroPhotoSlide &&
          (el.color === '#FFFFFF' || el.color === '#E2E8F0' || el.color === '#93C5FD')
        ) {
          return el;
        }

        let nextColor = newTheme.textPrimary;
        if (el.color === oldTheme.accent) nextColor = newTheme.accent;
        else if (el.color === oldTheme.textSecondary) nextColor = newTheme.textSecondary;

        return {
          ...el,
          color: nextColor,
        };
      }),
    };
  });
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

  const [activeSlideId, setActiveSlideId] = useState<string>(() => {
    try {
      const savedSlide = localStorage.getItem(STORAGE_ACTIVE_SLIDE_ID_KEY);
      if (savedSlide && activeDeck.slides.some((s) => s.id === savedSlide)) {
        return savedSlide;
      }
    } catch {
      // ignore
    }
    return activeDeck.slides[0]?.id || '';
  });
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [editingElementId, setEditingElementId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'canvas' | 'flow'>('canvas');
  const [rightPanelOpen, setRightPanelOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );

  const [showBrandIntro, setShowBrandIntro] = useState(true);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [addSlideAIOpen, setAddSlideAIOpen] = useState(false);
  const [addSlideAIBusy, setAddSlideAIBusy] = useState(false);
  const [addSlideAIError, setAddSlideAIError] = useState<string | null>(null);
  const [aiModel, setAiModel] = useState<GeminiModelId>(DEFAULT_GEMINI_MODEL);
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
  const [retryStatus, setRetryStatus] = useState<AIRetryStatus | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  useEffect(() => {
    return subscribeAIRetryStatus(setRetryStatus);
  }, []);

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
      if (activeSlideId) {
        localStorage.setItem(STORAGE_ACTIVE_SLIDE_ID_KEY, activeSlideId);
      }
    } catch {
      // ignore quota error
    }
  }, [decks, activeDeck.id, activeSlideId]);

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
      themeId: newTheme.id,
      slides: applyThemeToSlides(deck.slides, oldTheme, newTheme),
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

  // Client-side Deck Generation via @google/genai (JSON generateContent)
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

    setAiModel(req.model);
    setDecks((prev) => [newDeck, ...prev]);
    setActiveDeckId(newDeckId);
    setActiveSlideId(placeholderSlide.id);
    setHistory({ past: [], future: [] });
    setSelectedElementId(null);
    setErrorBanner(null);
    setAiBusy(true);
    setStreamStatus({ active: true, generatedCount: 0, totalCount: req.slideCount });

    try {
      let firstRealSlideInserted = false;
      let count = 0;
      let hasAnimatedSlides = false;

      await streamDeckWithAI({
        prompt: req.prompt,
        slideCount: req.slideCount,
        tone: req.tone,
        audience: req.audience,
        motionStyle: req.motionStyle,
        model: req.model,
        outline: req.outline,
        images: req.images,
        theme: chosenTheme,
        onTitle: (deckTitle) => {
          setDecks((prev) =>
            prev.map((d) => (d.id === newDeckId ? { ...d, title: deckTitle } : d))
          );
        },
        onSlide: (incomingSlide) => {
          count++;
          if (incomingSlide.elements.some((el) => el.animation && el.animation !== 'none')) {
            hasAnimatedSlides = true;
          }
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
        },
      });

      if (hasAnimatedSlides) {
        triggerPreviewAnim();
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

  const handleAddSlideWithAI = async (req: {
    idea: string;
    position: InsertSlidePosition;
    model: GeminiModelId;
    images?: AIImageAttachment[];
  }) => {
    setAiModel(req.model);
    setAddSlideAIBusy(true);
    setAddSlideAIError(null);

    try {
      const slides = activeDeck.slides;
      const lastIsConclusion =
        slides.length >= 2 && isConclusionSlide(slides[slides.length - 1]);
      const currentIdx = slides.findIndex((s) => s.id === activeSlide.id);

      let insertIndex = slides.length;
      let insertContext = 'Chèn vào cuối bài thuyết trình';

      if (
        req.position === 'before_conclusion' ||
        (req.position === 'smart' && lastIsConclusion)
      ) {
        insertIndex = lastIsConclusion ? slides.length - 1 : slides.length;
        insertContext = lastIsConclusion
          ? `Chèn ngay trước slide Kết luận "${slides[slides.length - 1].title}"`
          : 'Chèn vào cuối bài thuyết trình';
      } else if (req.position === 'after_current' || req.position === 'smart') {
        insertIndex = currentIdx >= 0 ? currentIdx + 1 : slides.length;
        insertContext = `Chèn ngay sau slide "${activeSlide.title}"`;
      }

      const newSlide = await generateSingleSlideWithAI({
        idea: req.idea,
        deckTitle: activeDeck.title,
        existingSlides: slides.map((s) => ({ title: s.title, layout: s.layout })),
        insertContext,
        theme,
        model: req.model,
        images: req.images,
      });

      replaceActiveDeck((deck) => {
        const nextSlides = [...deck.slides];
        const safeIdx = Math.max(0, Math.min(insertIndex, nextSlides.length));
        nextSlides.splice(safeIdx, 0, newSlide);
        return { ...deck, slides: nextSlides };
      });

      setActiveSlideId(newSlide.id);
      setSelectedElementId(null);
      setEditingElementId(null);
      triggerPreviewAnim();
      setAddSlideAIOpen(false);

      setChatMessages((prev) => [
        ...prev,
        {
          id: createId('msg'),
          role: 'assistant',
          text: `Đã tạo và chèn slide mới "${newSlide.title}" đồng bộ với chủ đề ${theme.name}.`,
          appliedAction: `Chèn slide tại vị trí #${insertIndex + 1}`,
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setAddSlideAIError(
        err instanceof Error ? err.message : 'Không thể tạo slide mới lúc này.'
      );
    } finally {
      setAddSlideAIBusy(false);
    }
  };

  const handleTransformSlide = async (slideId: string, action: string) => {
    const targetSlide = activeDeck.slides.find((s) => s.id === slideId);
    if (!targetSlide || aiBusy) return;

    if (action === 'animate-all') {
      replaceActiveDeck((deck) => ({
        ...deck,
        slides: deck.slides.map((s) =>
          applyAnimationPresetToSlide(s, {
            slideTransition: s.layout === 'cover' ? 'zoom' : 'slide',
            textAnimation: 'slide-up',
            visualAnimation: 'float',
          })
        ),
      }));
      setViewMode('canvas');
      triggerPreviewAnim();
      setChatMessages((prev) => [
        ...prev,
        {
          id: createId('msg'),
          role: 'assistant',
          text: `Đã áp dụng hiệu ứng chuyển động đồng bộ cho toàn bộ ${activeDeck.slides.length} slide trong bài thuyết trình.`,
          appliedAction: `Hiệu ứng toàn bài (${activeDeck.slides.length} slide)`,
          timestamp: new Date().toISOString(),
        },
      ]);
      return;
    }

    setAiBusy(true);
    setErrorBanner(null);

    try {
      const data = await transformSlideWithAI({
        slide: targetSlide,
        action,
        deckTitle: activeDeck.title,
        theme,
        model: aiModel,
      });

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
            text: data.reply,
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

  const handleUpdateImageWithAI = async (elementId: string) => {
    const targetSlide = activeSlide;
    const imageEl = targetSlide?.elements.find(
      (e) => e.id === elementId && e.type === 'image'
    );
    if (!targetSlide || !imageEl || aiBusy) return;

    setAiBusy(true);
    setErrorBanner(null);

    try {
      const result = await updateImageContentWithAI({
        slide: targetSlide,
        imageElement: imageEl,
        theme,
        model: aiModel,
      });

      const updateMap = new Map(
        (result.elementUpdates || []).map((u) => [u.elementId, u])
      );

      replaceActiveDeck(
        (deck) => ({
          ...deck,
          slides: deck.slides.map((s) => {
            if (s.id !== targetSlide.id) return s;
            return {
              ...s,
              speakerNotes: result.speakerNotes || s.speakerNotes,
              elements: s.elements.map((el) => {
                if (el.id === elementId) {
                  return { ...el, content: result.caption };
                }
                const patch = updateMap.get(el.id);
                if (!patch) return el;
                return {
                  ...el,
                  content: patch.content !== undefined ? patch.content : el.content,
                  subcontent:
                    patch.subcontent !== undefined ? patch.subcontent : el.subcontent,
                  items:
                    Array.isArray(patch.items) && patch.items.length > 0
                      ? patch.items
                      : el.items,
                };
              }),
            };
          }),
        }),
        true
      );

      setChatMessages((prev) => [
        ...prev,
        {
          id: createId('msg'),
          role: 'assistant',
          text: `${result.reply}\nChú thích ảnh: "${result.caption}"`,
          appliedAction: 'Cập nhật chú thích & nội dung đi kèm ảnh',
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Lỗi phân tích ảnh bằng NOPE AI.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleSendChatMessage = async (
    text: string,
    images?: AIImageAttachment[]
  ) => {
    const displayText =
      text.trim() ||
      (images && images.length > 0
        ? `Đính kèm ${images.length} hình ảnh để xử lý trên slide.`
        : '');

    const userMsg: AIChatMessage = {
      id: createId('msg'),
      role: 'user',
      text: displayText,
      images:
        images && images.length > 0
          ? images.map((img) => ({ name: img.name, dataUrl: img.dataUrl }))
          : undefined,
      timestamp: new Date().toISOString(),
    };
    setChatMessages((prev) => [...prev, userMsg]);
    setAiBusy(true);
    setErrorBanner(null);

    try {
      const data = await copilotWithAI({
        message: text,
        deckTitle: activeDeck.title,
        currentSlide: activeSlide,
        selectedElementId,
        allSlideTitles: activeDeck.slides.map((s) => s.title),
        theme,
        model: aiModel,
        images,
      });

      let nextDeck: Deck = activeDeck;
      let workingTheme = theme;
      let focusSlideId = activeSlide.id;
      let newSelectedElementId: string | null = selectedElementId;
      let shouldTriggerAnim = false;
      let shouldSwitchToCanvas = false;
      let addedElementsCount = 0;
      const appliedLabels: string[] = [];

      const applyToFocusSlide = (fn: (s: Slide) => Slide) => {
        nextDeck = {
          ...nextDeck,
          slides: nextDeck.slides.map((s) => (s.id === focusSlideId ? fn(s) : s)),
        };
      };

      for (const act of data.actions as CopilotAction[]) {
        if (act.type === 'UPDATE_BACKGROUND' && act.backgroundColor) {
          if (act.scope === 'all') {
            nextDeck = {
              ...nextDeck,
              slides: nextDeck.slides.map((s) => ({
                ...s,
                backgroundColor: act.backgroundColor,
              })),
            };
            appliedLabels.push('Đổi nền toàn bài');
          } else {
            applyToFocusSlide((s) => ({ ...s, backgroundColor: act.backgroundColor }));
            appliedLabels.push('Đổi nền slide hiện tại');
          }
          shouldSwitchToCanvas = true;
        } else if (act.type === 'UPDATE_STYLE') {
          const target = act.target || 'all_text';
          applyToFocusSlide((s) => ({
            ...s,
            elements: s.elements.map((el) => {
              if (el.type === 'image' || el.type === 'shape') return el;
              const matches =
                target === 'selected'
                  ? selectedElementId
                    ? el.id === selectedElementId
                    : true
                  : target === 'heading'
                  ? el.type === 'heading'
                  : target === 'body'
                  ? el.type === 'text' ||
                    el.type === 'bullets' ||
                    el.type === 'card' ||
                    el.type === 'metric'
                  : true;
              if (!matches) return el;

              let nextFontSize = el.fontSize;
              if (typeof act.fontSize === 'number' && act.fontSize > 0) {
                nextFontSize = Math.max(10, Math.min(72, act.fontSize));
              } else if (typeof act.fontSizeDelta === 'number' && act.fontSizeDelta !== 0) {
                nextFontSize = Math.max(
                  10,
                  Math.min(72, (el.fontSize || 16) + act.fontSizeDelta)
                );
              }

              return {
                ...el,
                color: act.color || el.color,
                fontSize: nextFontSize,
                fontFamily: act.fontFamily || el.fontFamily,
                textAlign: act.textAlign || el.textAlign,
                fontWeight: act.fontWeight || el.fontWeight,
              };
            }),
          }));
          shouldSwitchToCanvas = true;
          appliedLabels.push('Cập nhật kiểu chữ / màu sắc');
        } else if (act.type === 'UPDATE_CONTENT') {
          const updateMap = new Map(
            (act.elementUpdates || []).map((u) => [u.elementId, u])
          );
          applyToFocusSlide((s) => ({
            ...s,
            title: act.title || s.title,
            speakerNotes:
              act.speakerNotes !== undefined ? act.speakerNotes : s.speakerNotes,
            elements: s.elements.map((el) => {
              const patch = updateMap.get(el.id);
              if (!patch) return el;
              return {
                ...el,
                content: patch.content !== undefined ? patch.content : el.content,
                subcontent:
                  patch.subcontent !== undefined ? patch.subcontent : el.subcontent,
                badge: patch.badge !== undefined ? patch.badge : el.badge,
                items:
                  Array.isArray(patch.items) && patch.items.length > 0
                    ? patch.items
                    : el.items,
              };
            }),
          }));
          shouldSwitchToCanvas = true;
          appliedLabels.push('Chỉnh sửa nội dung trên slide');
        } else if (act.type === 'UPDATE_IMAGE') {
          const currentFocusSlide = nextDeck.slides.find((s) => s.id === focusSlideId);
          if (currentFocusSlide) {
            const fallbackImage = currentFocusSlide.elements.find((e) => e.type === 'image');
            const targetId =
              (act.targetElementId &&
              currentFocusSlide.elements.some((e) => e.id === act.targetElementId)
                ? act.targetElementId
                : undefined) ||
              (selectedElementId &&
              currentFocusSlide.elements.some(
                (e) => e.id === selectedElementId && e.type === 'image'
              )
                ? selectedElementId
                : undefined) ||
              fallbackImage?.id;

            const attachedUrl =
              typeof act.attachedImageIndex === 'number' &&
              images?.[act.attachedImageIndex]
                ? images[act.attachedImageIndex].dataUrl
                : act.imageUrl;

            if (targetId) {
              applyToFocusSlide((s) => ({
                ...s,
                elements: s.elements.map((el) =>
                  el.id === targetId
                    ? {
                        ...el,
                        imageUrl: attachedUrl || el.imageUrl,
                        content: act.content !== undefined ? act.content : el.content,
                      }
                    : el
                ),
              }));
              newSelectedElementId = targetId;
              shouldSwitchToCanvas = true;
              appliedLabels.push('Cập nhật hình ảnh & chú thích');
            } else if (attachedUrl) {
              const maxZ = Math.max(
                ...currentFocusSlide.elements.map((e) => e.zIndex),
                0
              );
              const base = createElement('image', workingTheme, maxZ + 1);
              const insertedImg: SlideElement = {
                ...base,
                imageUrl: attachedUrl,
                content: act.content ?? base.content,
              };
              applyToFocusSlide((s) => ({
                ...s,
                elements: [...s.elements, insertedImg],
              }));
              newSelectedElementId = insertedImg.id;
              shouldSwitchToCanvas = true;
              shouldTriggerAnim = true;
              appliedLabels.push('Chèn ảnh đính kèm lên slide');
            }
          }
        } else if (act.type === 'ADD_ELEMENT') {
          const currentFocusSlide = nextDeck.slides.find((s) => s.id === focusSlideId);
          if (currentFocusSlide) {
            const maxZ = Math.max(
              ...currentFocusSlide.elements.map((e) => e.zIndex),
              0
            );
            const elType = act.elementType || 'card';
            const base = createElement(elType, workingTheme, maxZ + 1);
            const resolvedImgUrl =
              elType === 'image'
                ? typeof act.attachedImageIndex === 'number' &&
                  images?.[act.attachedImageIndex]
                  ? images[act.attachedImageIndex].dataUrl
                  : act.imageUrl || images?.[0]?.dataUrl || base.imageUrl
                : base.imageUrl;

            const newEl: SlideElement = {
              ...base,
              x: Math.min(620, base.x + addedElementsCount * 36),
              y: Math.min(340, base.y + addedElementsCount * 24),
              content: act.content ?? base.content,
              subcontent: act.subcontent ?? base.subcontent,
              badge: act.badge ?? base.badge,
              items:
                Array.isArray(act.items) && act.items.length > 0
                  ? act.items
                  : base.items,
              chartType: act.chartType ?? base.chartType,
              chartData:
                Array.isArray(act.chartData) && act.chartData.length >= 2
                  ? act.chartData
                  : base.chartData,
              imageUrl: resolvedImgUrl,
              bgColor: act.bgColor ?? base.bgColor,
              color: act.color ?? base.color,
            };
            addedElementsCount++;
            applyToFocusSlide((s) => ({
              ...s,
              elements: [...s.elements, newEl],
            }));
            newSelectedElementId = newEl.id;
            shouldSwitchToCanvas = true;
            shouldTriggerAnim = true;
            appliedLabels.push(
              elType === 'image' ? 'Chèn hình ảnh lên slide' : `Thêm ${elType} lên slide`
            );
          }
        } else if (act.type === 'APPLY_THEME' && act.themeId) {
          const nextTheme = getThemeById(act.themeId);
          nextDeck = {
            ...nextDeck,
            themeId: nextTheme.id,
            slides: applyThemeToSlides(nextDeck.slides, workingTheme, nextTheme),
          };
          workingTheme = nextTheme;
          appliedLabels.push(`Áp dụng chủ đề ${nextTheme.name}`);
        } else if (act.type === 'ANIMATE_SLIDE') {
          const preset = act.animationPreset || {};
          applyToFocusSlide((s) => applyAnimationPresetToSlide(s, preset));
          shouldSwitchToCanvas = true;
          shouldTriggerAnim = true;
          appliedLabels.push('Thêm hiệu ứng động cho slide');
        } else if (act.type === 'ANIMATE_DECK') {
          const preset = act.animationPreset || {};
          nextDeck = {
            ...nextDeck,
            slides: nextDeck.slides.map((s) => applyAnimationPresetToSlide(s, preset)),
          };
          shouldSwitchToCanvas = true;
          shouldTriggerAnim = true;
          appliedLabels.push(`Hiệu ứng toàn bài (${nextDeck.slides.length} slide)`);
        } else if (act.type === 'REPLACE_SLIDE' && act.slides?.[0]) {
          const replacement: Slide = { ...act.slides[0], id: focusSlideId };
          applyToFocusSlide(() => replacement);
          shouldSwitchToCanvas = true;
          if (replacement.elements.some((el) => el.animation && el.animation !== 'none')) {
            shouldTriggerAnim = true;
          }
          appliedLabels.push(`Cập nhật bố cục slide "${replacement.title}"`);
        } else if (
          act.type === 'ADD_SLIDES' &&
          act.slides &&
          act.slides.length > 0
        ) {
          const newSlides = act.slides;
          const nextSlides = [...nextDeck.slides];
          const conclusionLast =
            nextSlides.length >= 2 &&
            isConclusionSlide(nextSlides[nextSlides.length - 1]);
          let insertIdx = nextSlides.findIndex((s) => s.id === focusSlideId) + 1;

          if (act.insertPosition === 'before_conclusion' && conclusionLast) {
            insertIdx = nextSlides.length - 1;
          } else if (act.insertPosition === 'end') {
            insertIdx = nextSlides.length;
          } else if (insertIdx <= 0) {
            insertIdx = nextSlides.length;
          }

          nextSlides.splice(insertIdx, 0, ...newSlides);
          nextDeck = { ...nextDeck, slides: nextSlides };
          focusSlideId = newSlides[0].id;
          if (
            newSlides.some((s) =>
              s.elements.some((el) => el.animation && el.animation !== 'none')
            )
          ) {
            shouldTriggerAnim = true;
          }
          appliedLabels.push(`Thêm ${newSlides.length} slide mới`);
        }
      }

      if (appliedLabels.length > 0) {
        replaceActiveDeck(() => nextDeck, true);
        if (focusSlideId !== activeSlide.id) {
          setActiveSlideId(focusSlideId);
        }
        if (newSelectedElementId !== selectedElementId) {
          setSelectedElementId(newSelectedElementId);
        }
        if (shouldSwitchToCanvas) {
          setViewMode('canvas');
        }
        if (shouldTriggerAnim) {
          triggerPreviewAnim();
        }
      }

      setChatMessages((prev) => [
        ...prev,
        {
          id: createId('msg'),
          role: 'assistant',
          text: data.reply || 'Đã thực hiện xong yêu cầu của bạn.',
          appliedAction:
            appliedLabels.length > 0 ? appliedLabels.join(' · ') : undefined,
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
    const defaultTheme = getThemeById('minimal-light');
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

  const handleUseTemplate = (template: DeckTemplate) => {
    const cloned = cloneDeckFromTemplate(template);
    setDecks((prev) => [cloned, ...prev]);
    setActiveDeckId(cloned.id);
    setActiveSlideId(cloned.slides[0]?.id || '');
    setHistory({ past: [], future: [] });
    triggerPreviewAnim();
  };

  const handleExportJsonBackup = () => {
    const payload = {
      app: 'NOPE Slides',
      version: 3,
      exportedAt: new Date().toISOString(),
      activeDeckId: activeDeck.id,
      decks,
    };
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `nope-slides-backup-${dateStamp}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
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
        theme={theme}
        onChangeTheme={handleChangeTheme}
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
        onCreateBlankDeck={handleCreateBlankDeck}
        onExportJsonBackup={handleExportJsonBackup}
        onOpenAIGenerator={() => setAiModalOpen(true)}
        onExportPptx={handleExportPptx}
        exporting={exporting}
        onPresent={() => setPresenting(true)}
        rightPanelOpen={rightPanelOpen}
        onToggleRightPanel={() => setRightPanelOpen((v) => !v)}
        onShowIntro={() => setShowBrandIntro(true)}
      />

      {streamStatus?.active && (
        <div
          className={`border-b px-4 py-2 flex items-center justify-between text-xs shrink-0 transition-colors ${
            retryStatus
              ? 'bg-amber-50 border-amber-200 text-amber-800'
              : 'bg-blue-50 border-blue-200 text-blue-800'
          }`}
        >
          <div className="flex items-center gap-2 font-medium">
            <Loader2
              className={`w-3.5 h-3.5 animate-spin ${
                retryStatus ? 'text-amber-700' : 'text-blue-700'
              }`}
            />
            <span className="tabular-nums">
              {retryStatus
                ? retryStatus.message
                : `NOPE AI đang dựng slide trực tiếp: ${streamStatus.generatedCount} / ${streamStatus.totalCount} slide`}
            </span>
          </div>
          <div
            className={`w-40 h-1.5 rounded-full overflow-hidden ${
              retryStatus ? 'bg-amber-200' : 'bg-blue-200'
            }`}
          >
            <div
              className={`h-full transition-all duration-300 ${
                retryStatus ? 'bg-amber-600' : 'bg-blue-700'
              }`}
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

      {!streamStatus?.active && retryStatus && !aiModalOpen && !addSlideAIOpen && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-1.5 flex items-center gap-2 text-xs text-amber-800 shrink-0">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-700 shrink-0" />
          <span>{retryStatus.message}</span>
        </div>
      )}

      {errorBanner && (
        <div className="bg-red-50 border-b border-red-200 px-4 py-2 space-y-2 text-xs text-red-700 shrink-0">
          <div className="flex items-center justify-between gap-2">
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
          {(isApiKeyErrorMessage(errorBanner) || !getEffectiveGeminiApiKey()) && (
            <div className="max-w-xl">
              <TempApiKeyBox
                compact
                onSaved={() => {
                  setErrorBanner(null);
                  setAddSlideAIError(null);
                }}
              />
            </div>
          )}
        </div>
      )}

      <main className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden relative">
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
          onOpenAddSlideAI={() => {
            setAddSlideAIError(null);
            setAddSlideAIOpen(true);
          }}
          onDuplicateSlide={handleDuplicateSlide}
          onDeleteSlide={handleDeleteSlide}
          onMoveSlide={handleMoveSlide}
        />

        <div className="order-1 md:order-2 flex-1 flex min-w-0 min-h-0">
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
              onUpdateImageWithAI={handleUpdateImageWithAI}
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
        </div>

        {rightPanelOpen && (
          <div className="order-3 md:order-3 md:flex md:h-full">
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
              onOpenAddSlideAI={() => {
                setAddSlideAIError(null);
                setAddSlideAIOpen(true);
              }}
              onTransformSlide={(action) => handleTransformSlide(activeSlide.id, action)}
              aiModel={aiModel}
              onChangeAiModel={setAiModel}
              chatMessages={chatMessages}
              onSendChatMessage={handleSendChatMessage}
              onUpdateImageWithAI={handleUpdateImageWithAI}
              aiBusy={aiBusy}
              onClose={() => setRightPanelOpen(false)}
            />
          </div>
        )}
      </main>

      <AIGeneratorModal
        open={aiModalOpen}
        currentThemeId={activeDeck.themeId}
        defaultModel={aiModel}
        onClose={() => setAiModalOpen(false)}
        onStartStreamGenerate={handleStartStreamGenerate}
      />

      <AddSlideAIModal
        open={addSlideAIOpen}
        deckTitle={activeDeck.title}
        theme={theme}
        hasConclusionSlide={
          activeDeck.slides.length >= 2 &&
          isConclusionSlide(activeDeck.slides[activeDeck.slides.length - 1])
        }
        activeSlideTitle={activeSlide.title}
        model={aiModel}
        onChangeModel={setAiModel}
        busy={addSlideAIBusy}
        error={addSlideAIError}
        onClose={() => {
          if (!addSlideAIBusy) setAddSlideAIOpen(false);
        }}
        onSubmit={handleAddSlideWithAI}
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
        onUseTemplate={handleUseTemplate}
        onCreateBlankDeck={handleCreateBlankDeck}
        onExportJsonBackup={handleExportJsonBackup}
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

      <BrandIntroOverlay
        open={showBrandIntro}
        onDismiss={() => setShowBrandIntro(false)}
      />
    </div>
  );
}
