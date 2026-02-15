import type { ColorGradeProperties } from './types';

export interface ColorGradingPreset {
  id: string;
  name: string;
  icon: string;
  properties: ColorGradeProperties;
  description: string;
}

/**
 * Instagram-style color grading presets
 *
 * Values are calibrated to work with our brightness/contrast/saturation system
 * where -100 to +100 is the range for each property.
 */
export const COLOR_GRADING_PRESETS: ColorGradingPreset[] = [
  {
    id: 'none',
    name: 'Original',
    icon: '',
    properties: {
      brightness: 0,
      contrast: 0,
      saturation: 0,
      temperature: 0,
      tint: 0,
      highlights: 0,
      shadows: 0,
      vibrance: 0,
      hue: 0,
    },
    description: 'No color grading applied',
  },
  {
    id: 'clarendon',
    name: 'Clarendon',
    icon: '',
    properties: {
      brightness: 10,
      contrast: 20,
      saturation: 15,
      temperature: 5,
      tint: 0,
      highlights: 10,
      shadows: -5,
      vibrance: 10,
      hue: 0,
    },
    description: 'Bright, vibrant, high contrast',
  },
  {
    id: 'gingham',
    name: 'Gingham',
    icon: '',
    properties: {
      brightness: 5,
      contrast: -10,
      saturation: -20,
      temperature: -5,
      tint: 5,
      highlights: 5,
      shadows: 10,
      vibrance: -15,
      hue: 0,
    },
    description: 'Soft, vintage, muted colors',
  },
  {
    id: 'juno',
    name: 'Juno',
    icon: '',
    properties: {
      brightness: 8,
      contrast: 15,
      saturation: 25,
      temperature: -10,
      tint: -5,
      highlights: 5,
      shadows: 0,
      vibrance: 20,
      hue: 5,
    },
    description: 'Enhanced greens and blues',
  },
  {
    id: 'lark',
    name: 'Lark',
    icon: '',
    properties: {
      brightness: 15,
      contrast: -5,
      saturation: 10,
      temperature: 10,
      tint: 0,
      highlights: 15,
      shadows: 20,
      vibrance: 5,
      hue: 0,
    },
    description: 'Light, airy, desaturated shadows',
  },
  {
    id: 'ludwig',
    name: 'Ludwig',
    icon: '',
    properties: {
      brightness: 5,
      contrast: 10,
      saturation: -15,
      temperature: -5,
      tint: 0,
      highlights: -5,
      shadows: 5,
      vibrance: -10,
      hue: 0,
    },
    description: 'Muted, cinematic look',
  },
  {
    id: 'valencia',
    name: 'Valencia',
    icon: '',
    properties: {
      brightness: 8,
      contrast: 5,
      saturation: 20,
      temperature: 15,
      tint: -5,
      highlights: 5,
      shadows: -10,
      vibrance: 15,
      hue: 3,
    },
    description: 'Warm, golden tones',
  },
  {
    id: 'xpro2',
    name: 'X-Pro II',
    icon: '',
    properties: {
      brightness: -5,
      contrast: 30,
      saturation: 10,
      temperature: -10,
      tint: 5,
      highlights: -15,
      shadows: -20,
      vibrance: 15,
      hue: 0,
    },
    description: 'High contrast, dramatic',
  },
  {
    id: 'nashville',
    name: 'Nashville',
    icon: '',
    properties: {
      brightness: 10,
      contrast: -10,
      saturation: -20,
      temperature: 20,
      tint: -10,
      highlights: 15,
      shadows: 10,
      vibrance: -10,
      hue: 0,
    },
    description: 'Warm, vintage, faded',
  },
  {
    id: 'lo-fi',
    name: 'Lo-Fi',
    icon: '',
    properties: {
      brightness: -10,
      contrast: 35,
      saturation: 15,
      temperature: 0,
      tint: 0,
      highlights: -20,
      shadows: -25,
      vibrance: 20,
      hue: 0,
    },
    description: 'Rich colors, deep shadows',
  },
  {
    id: 'brooklyn',
    name: 'Brooklyn',
    icon: '',
    properties: {
      brightness: 5,
      contrast: 15,
      saturation: 5,
      temperature: -8,
      tint: 3,
      highlights: 5,
      shadows: -5,
      vibrance: 8,
      hue: 0,
    },
    description: 'Subtle, slightly cooler tones',
  },
  {
    id: 'moon',
    name: 'Moon',
    icon: '',
    properties: {
      brightness: -15,
      contrast: 10,
      saturation: -30,
      temperature: -20,
      tint: 5,
      highlights: -10,
      shadows: 10,
      vibrance: -25,
      hue: 0,
    },
    description: 'Cool, desaturated, moody',
  },
  {
    id: 'rise',
    name: 'Rise',
    icon: '',
    properties: {
      brightness: 12,
      contrast: -8,
      saturation: -10,
      temperature: 15,
      tint: -5,
      highlights: 20,
      shadows: 15,
      vibrance: 0,
      hue: 0,
    },
    description: 'Soft, warm, dreamy',
  },
  {
    id: 'hudson',
    name: 'Hudson',
    icon: '',
    properties: {
      brightness: 8,
      contrast: 12,
      saturation: -15,
      temperature: -15,
      tint: 10,
      highlights: 10,
      shadows: 5,
      vibrance: -10,
      hue: 0,
    },
    description: 'Cool, faded, vintage',
  },
  {
    id: 'sierra',
    name: 'Sierra',
    icon: '',
    properties: {
      brightness: 5,
      contrast: 15,
      saturation: 10,
      temperature: 10,
      tint: -5,
      highlights: 10,
      shadows: -10,
      vibrance: 12,
      hue: 0,
    },
    description: 'Warm tones, enhanced contrast',
  },
  {
    id: 'willow',
    name: 'Willow',
    icon: '',
    properties: {
      brightness: -5,
      contrast: 10,
      saturation: -35,
      temperature: -10,
      tint: 5,
      highlights: 0,
      shadows: 5,
      vibrance: -30,
      hue: 0,
    },
    description: 'Monochrome-ish, cool tones',
  },
];

/**
 * Get a preset by ID
 */
export function getPreset(id: string): ColorGradingPreset | undefined {
  return COLOR_GRADING_PRESETS.find(preset => preset.id === id);
}

/**
 * Get all presets
 */
export function getAllPresets(): ColorGradingPreset[] {
  return COLOR_GRADING_PRESETS;
}
