// Transform properties for positioning and effects
export interface Transform {
  x: number;
  y: number;
  scale: number;
  rotation: number;
}

// Individual clip within a layer
export interface Clip {
  id: string;
  src: string;
  sourceStart: number;
  sourceEnd: number;
  timelineStart: number;
  timelineEnd: number;
  transform: Transform;
  opacity?: number;
}

// Layer containing multiple clips
export interface Layer {
  id: string;
  zIndex: number;
  clips: Clip[];
}

// Complete edit data structure
export interface EditData {
  duration: number;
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
