export type SlideElementType =
  | 'heading'
  | 'text'
  | 'bullets'
  | 'card'
  | 'metric'
  | 'chart'
  | 'image'
  | 'shape';

export type SlideLayoutType =
  | 'cover'
  | 'hero-image'
  | 'split'
  | 'image-left'
  | 'image-right'
  | 'cards'
  | 'media-cards'
  | 'metrics'
  | 'chart'
  | 'timeline'
  | 'comparison'
  | 'bullets'
  | 'quote'
  | 'blank';

export type ElementAnimationType =
  | 'none'
  | 'fade-in'
  | 'slide-up'
  | 'slide-left'
  | 'zoom-in'
  | 'float';

export type SlideTransitionType = 'none' | 'fade' | 'slide' | 'zoom';

export interface ChartDataPoint {
  label: string;
  value: number;
}

export type GeminiModelId = 'gemini-3-flash' | 'gemini-3.1-pro-preview';

export interface AIImageAttachment {
  id: string;
  name: string;
  mimeType: string;
  base64: string;
  dataUrl: string;
}

export interface SlideElement {
  id: string;
  type: SlideElementType;
  /** Logical canvas coordinates (960 x 540) */
  x: number;
  y: number;
  w: number;
  h: number;
  zIndex: number;
  content: string;
  subcontent?: string;
  badge?: string;
  items?: string[];
  chartType?: 'bar' | 'line';
  chartData?: ChartDataPoint[];
  chartUnit?: string;
  imageUrl?: string;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: 'normal' | 'medium' | 'semibold' | 'bold';
  textAlign?: 'left' | 'center' | 'right';
  color?: string;
  bgColor?: string;
  borderColor?: string;
  borderRadius?: number;
  opacity?: number;
  animation?: ElementAnimationType;
  animationDelay?: number;
}

export interface Slide {
  id: string;
  title: string;
  layout: SlideLayoutType;
  backgroundColor?: string;
  transition?: SlideTransitionType;
  speakerNotes: string;
  imageKeyword?: string;
  elements: SlideElement[];
}

export interface SlideTheme {
  id: string;
  name: string;
  description: string;
  isDark: boolean;
  bg: string;
  surface: string;
  textPrimary: string;
  textSecondary: string;
  accent: string;
  accentText: string;
  border: string;
  displayFont: string;
  bodyFont: string;
}

export interface Deck {
  id: string;
  title: string;
  themeId: string;
  updatedAt: string;
  slides: Slide[];
}

export interface AIChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  images?: Array<{ name: string; dataUrl: string }>;
  appliedAction?: string;
  timestamp: string;
}

export interface AIOutlineItem {
  id: string;
  title: string;
  layout: SlideLayoutType;
  summary: string;
}
