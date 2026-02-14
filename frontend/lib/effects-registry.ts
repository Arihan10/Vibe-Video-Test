import type { EffectDefinition, CaptionProperties, ColorGradeProperties, BlurProperties } from './types';

export const EFFECTS_REGISTRY: Record<string, EffectDefinition> = {
  caption: {
    type: 'caption',
    name: 'Caption',
    category: 'text',
    icon: '💬',
    defaultProperties: {
      text: 'Enter text here',
      fontSize: 32,
      fontFamily: 'Inter, sans-serif',
      fontWeight: 700,
      color: '#FFFFFF',
      highlightColor: '#FFD700',
      backgroundColor: '#000000',
      padding: 12,
      borderRadius: 8,
      position: { x: 50, y: 85 }, // Bottom center
      alignment: 'center',
      animation: {
        in: 'fade',
        out: 'fade',
        inDuration: 0.2,
        outDuration: 0.2,
      },
      shadow: {
        enabled: true,
        blur: 4,
        offsetX: 0,
        offsetY: 2,
        color: '#00000080',
      },
    } as CaptionProperties,
  },

  colorGrade: {
    type: 'colorGrade',
    name: 'Color Grading',
    category: 'visual',
    icon: '🎨',
    defaultProperties: {
      brightness: 0,
      contrast: 0,
      saturation: 0,
    } as ColorGradeProperties,
  },

  blur: {
    type: 'blur',
    name: 'Blur',
    category: 'visual',
    icon: '🌫️',
    defaultProperties: {
      strength: 5,
    } as BlurProperties,
  },
};

export function getEffectDefinition(type: string): EffectDefinition | undefined {
  return EFFECTS_REGISTRY[type];
}

export function getAllEffects(): EffectDefinition[] {
  return Object.values(EFFECTS_REGISTRY);
}
