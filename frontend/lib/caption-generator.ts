import type { Effect, CaptionProperties, CaptionWord, TranscriptWord, Transcript } from './types';

export interface CaptionGeneratorOptions {
  maxWordsPerCaption?: number; // Maximum words per caption screen (default: 4)
  minDuration?: number; // Minimum duration for a caption (default: 0.5s)
  maxDuration?: number; // Maximum duration for a caption (default: 3s)
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: number;
  color?: string;
  highlightColor?: string;
  backgroundColor?: string;
  position?: { x: number; y: number };
}

const DEFAULT_OPTIONS: Required<CaptionGeneratorOptions> = {
  maxWordsPerCaption: 4,
  minDuration: 0.5,
  maxDuration: 3.0,
  fontSize: 24,
  fontFamily: 'Inter, sans-serif',
  fontWeight: 700,
  color: '#FFFFFF',
  highlightColor: '#FFD700', // Gold highlight for active word
  backgroundColor: '#000000CC',
  position: { x: 50, y: 85 },
};

/**
 * Groups transcript words into phrase segments for captions
 * Uses natural pauses and word count limits to create readable captions
 */
function groupWordsIntoPhrases(
  words: TranscriptWord[],
  maxWordsPerCaption: number,
  maxDuration: number
): TranscriptWord[][] {
  const phrases: TranscriptWord[][] = [];
  let currentPhrase: TranscriptWord[] = [];

  for (const word of words) {
    // Skip silence markers
    if (word.isSilence) {
      if (currentPhrase.length > 0) {
        phrases.push([...currentPhrase]);
        currentPhrase = [];
      }
      continue;
    }

    currentPhrase.push(word);

    // Check if we should end this phrase
    const phraseStart = currentPhrase[0].start;
    const phraseDuration = word.end - phraseStart;
    const shouldEnd =
      currentPhrase.length >= maxWordsPerCaption ||
      phraseDuration >= maxDuration;

    if (shouldEnd) {
      phrases.push([...currentPhrase]);
      currentPhrase = [];
    }
  }

  // Add remaining words
  if (currentPhrase.length > 0) {
    phrases.push(currentPhrase);
  }

  return phrases;
}

/**
 * Generates caption effects from a transcript
 * Each caption shows a phrase with word-level highlighting
 */
export function generateCaptionsFromTranscript(
  transcript: Transcript,
  layerId: string,
  options: CaptionGeneratorOptions = {}
): Effect[] {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const effects: Effect[] = [];

  // Group words into phrases
  const phrases = groupWordsIntoPhrases(
    transcript.words,
    opts.maxWordsPerCaption,
    opts.maxDuration
  );

  // Create caption effect for each phrase
  phrases.forEach((phrase, index) => {
    if (phrase.length === 0) return;

    const firstWord = phrase[0];
    const lastWord = phrase[phrase.length - 1];
    const timelineStart = firstWord.start;
    const timelineEnd = lastWord.end;
    const duration = timelineEnd - timelineStart;

    // Skip if duration is too short
    if (duration < opts.minDuration) return;

    // Build caption text and word timings
    const text = phrase.map(w => w.text).join(' ');
    const words: CaptionWord[] = phrase.map(w => ({
      text: w.text,
      start: w.start - timelineStart, // Relative to caption start
      end: w.end - timelineStart,
    }));

    const properties: CaptionProperties = {
      text,
      words,
      fontSize: opts.fontSize,
      fontFamily: opts.fontFamily,
      fontWeight: opts.fontWeight,
      color: opts.color,
      highlightColor: opts.highlightColor,
      backgroundColor: opts.backgroundColor,
      padding: 16,
      borderRadius: 8,
      position: opts.position,
      alignment: 'center',
      animation: {
        in: 'slideUp',
        out: 'fade',
        inDuration: 0.2,
        outDuration: 0.15,
      },
      shadow: {
        enabled: true,
        blur: 8,
        offsetX: 0,
        offsetY: 2,
        color: '#00000080',
      },
    };

    effects.push({
      id: `auto_caption_${index + 1}`,
      type: 'caption',
      timelineStart,
      timelineEnd,
      properties,
    });
  });

  return effects;
}
