// Transform properties for positioning and effects
export interface Transform {
  x: number;
  y: number;
  scale: number;
  rotation: number;
}

// Word in transcript
export interface Word {
  text: string;
  start: number; // seconds (timeline position)
  end: number;   // seconds (timeline position)
  speaker?: string;
}

// Segment: A reusable piece of source video with transcript
export interface Segment {
  id: string;
  src: string;
  sourceStart: number;
  sourceEnd: number;
  duration?: number; // Actual duration of the source video (for validation)
  thumbnails?: string[]; // Array of thumbnail data URLs
  clipId?: string; // Associated clip ID
  sourceVideo?: string; // Path to source video file
  timelineStart?: number; // Position on timeline (seconds)
  timelineEnd?: number; // Position on timeline (seconds)
  text?: string; // Transcript text for this segment
  words?: Word[]; // Word-level timestamps
}

// Audio properties for clips
export interface AudioProperties {
  muted: boolean;
  gain: number; // 0.0 to 2.0, where 1.0 is original volume
  fadeIn: number; // Fade in duration in seconds
  fadeOut: number; // Fade out duration in seconds
}

// Individual clip within a layer (references a segment)
export interface Clip {
  id: string;
  segmentId: string;
  timelineStart: number;
  timelineEnd: number;
  trimStart?: number; // Offset from segment's sourceStart (default 0)
  trimEnd?: number;   // Offset from segment's sourceStart (default segment duration)
  transform: Transform;
  opacity?: number;
  zIndex?: number;    // Rendering priority (higher = on top)
  layer?: string;     // Layer identifier (e.g., "main", "broll")

  // Audio properties (only applies to A-roll video clips with embedded audio)
  audio?: AudioProperties;

  // Legacy support (will be migrated to segments)
  src?: string;
  sourceStart?: number;
  sourceEnd?: number;
}

// Layer containing multiple clips or effects
export interface Layer {
  id: string;
  name: string;
  type: 'video' | 'effects';
  zIndex: number;
  clips?: Clip[];
  effects?: Effect[];
  locked?: boolean;
  visible?: boolean;
  captionsOnly?: boolean; // If true, only caption effects can be added to this layer
}

// Complete edit data structure
export interface EditData {
  duration: number;
  segments?: Segment[]; // Optional for legacy data
  layers: Layer[];
}

// Transcript word with timing
export interface TranscriptWord {
  id: string;
  text: string;
  start: number;
  end: number;
  isSilence?: boolean;
}

// Complete transcript
export interface Transcript {
  words: TranscriptWord[];
}

// Suggestion card data
export interface Suggestion {
  id: number;
  title: string;
  thumbnail: string;
  description?: string;
}

// Chat message
export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

// Effects
export type EffectType =
  | 'caption'
  | 'colorGrade'
  | 'blur'
  | 'glitch'
  | 'zoom'
  | 'volume';

export interface Effect {
  id: string;
  type: EffectType;
  timelineStart: number;
  timelineEnd: number;
  properties: EffectProperties;
}

export interface EffectProperties {
  [key: string]: unknown;
}

// Caption word with timing for highlighting
export interface CaptionWord {
  text: string;
  start: number; // Relative to caption start time
  end: number; // Relative to caption start time
}

// Caption effect properties
export interface CaptionProperties extends EffectProperties {
  text: string;
  words?: CaptionWord[]; // Optional word-level timestamps for highlighting
  fontSize: number;
  fontFamily: string;
  fontWeight: number;
  color: string;
  highlightColor?: string; // Color for currently spoken word
  backgroundColor?: string;
  padding: number;
  borderRadius: number;
  position: { x: number; y: number }; // percentage (0-100)
  alignment: 'left' | 'center' | 'right';
  animation: {
    in: 'none' | 'fade' | 'slideUp' | 'slideDown' | 'scale' | 'bounce';
    out: 'none' | 'fade' | 'slideUp' | 'slideDown' | 'scale';
    inDuration: number; // seconds
    outDuration: number; // seconds
  };
  shadow?: {
    enabled: boolean;
    blur: number;
    offsetX: number;
    offsetY: number;
    color: string;
  };
}

// Color grading properties
export interface ColorGradeProperties extends EffectProperties {
  brightness: number; // -100 to 100
  contrast: number; // -100 to 100
  saturation: number; // -100 to 100
  temperature?: number; // -100 to 100 (cool to warm)
  tint?: number; // -100 to 100 (green to magenta)
  highlights?: number; // -100 to 100 (darken to brighten highlights)
  shadows?: number; // -100 to 100 (darken to brighten shadows)
  vibrance?: number; // -100 to 100 (less saturated colors get more boost)
  hue?: number; // -180 to 180 (hue shift in degrees)
}

// Blur properties
export interface BlurProperties extends EffectProperties {
  strength: number; // 0 to 20
}

// Effect definition for registry
export interface EffectDefinition {
  type: EffectType;
  name: string;
  category: 'visual' | 'text' | 'audio';
  icon: string;
  defaultProperties: EffectProperties;
}
