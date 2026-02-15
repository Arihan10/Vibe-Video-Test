'use client';

import { useState, useEffect } from 'react';
import type { Effect, CaptionProperties, ColorGradeProperties, BlurProperties } from '@/lib/types';
import { getEffectDefinition } from '@/lib/effects-registry';
import { getAllPresets, type ColorGradingPreset } from '@/lib/color-grading-presets';

interface EffectPropertiesModalProps {
  effect: Effect;
  onClose: () => void;
  onSave: (properties: Effect['properties']) => void;
}

export default function EffectPropertiesModal({ effect, onClose, onSave }: EffectPropertiesModalProps) {
  const [properties, setProperties] = useState(effect.properties);
  const effectDef = getEffectDefinition(effect.type);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [onClose]);

  const handleSave = () => {
    onSave(properties);
    onClose();
  };

  const renderCaptionProperties = (props: CaptionProperties) => {
    return (
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-300 mb-2">Text</label>
          <textarea
            value={props.text}
            onChange={(e) => setProperties({ ...props, text: e.target.value })}
            className="w-full px-3 py-2 bg-[#0f0f0f] border border-gray-700 rounded text-gray-300 focus:outline-none focus:border-blue-500 resize-none"
            rows={3}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Font Size</label>
            <input
              type="number"
              value={props.fontSize}
              onChange={(e) => setProperties({ ...props, fontSize: Number(e.target.value) })}
              className="w-full px-3 py-2 bg-[#0f0f0f] border border-gray-700 rounded text-gray-300 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Font Weight</label>
            <select
              value={props.fontWeight}
              onChange={(e) => setProperties({ ...props, fontWeight: Number(e.target.value) })}
              className="w-full px-3 py-2 bg-[#0f0f0f] border border-gray-700 rounded text-gray-300 focus:outline-none focus:border-blue-500"
            >
              <option value={400}>Normal</option>
              <option value={500}>Medium</option>
              <option value={600}>Semi-bold</option>
              <option value={700}>Bold</option>
              <option value={800}>Extra-bold</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Text Color</label>
            <input
              type="color"
              value={props.color}
              onChange={(e) => setProperties({ ...props, color: e.target.value })}
              className="w-full h-10 bg-[#0f0f0f] border border-gray-700 rounded cursor-pointer"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Highlight Color</label>
            <input
              type="color"
              value={props.highlightColor || '#FFD700'}
              onChange={(e) => setProperties({ ...props, highlightColor: e.target.value })}
              className="w-full h-10 bg-[#0f0f0f] border border-gray-700 rounded cursor-pointer"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Background</label>
            <input
              type="color"
              value={props.backgroundColor || '#000000'}
              onChange={(e) => setProperties({ ...props, backgroundColor: e.target.value })}
              className="w-full h-10 bg-[#0f0f0f] border border-gray-700 rounded cursor-pointer"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Position X (%)</label>
            <input
              type="number"
              value={props.position.x}
              onChange={(e) => setProperties({ ...props, position: { ...props.position, x: Number(e.target.value) } })}
              className="w-full px-3 py-2 bg-[#0f0f0f] border border-gray-700 rounded text-gray-300 focus:outline-none focus:border-blue-500"
              min={0}
              max={100}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Position Y (%)</label>
            <input
              type="number"
              value={props.position.y}
              onChange={(e) => setProperties({ ...props, position: { ...props.position, y: Number(e.target.value) } })}
              className="w-full px-3 py-2 bg-[#0f0f0f] border border-gray-700 rounded text-gray-300 focus:outline-none focus:border-blue-500"
              min={0}
              max={100}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Alignment</label>
            <select
              value={props.alignment}
              onChange={(e) => setProperties({ ...props, alignment: e.target.value as 'left' | 'center' | 'right' })}
              className="w-full px-3 py-2 bg-[#0f0f0f] border border-gray-700 rounded text-gray-300 focus:outline-none focus:border-blue-500"
            >
              <option value="left">Left</option>
              <option value="center">Center</option>
              <option value="right">Right</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Animation In</label>
            <select
              value={props.animation.in}
              onChange={(e) => setProperties({ ...props, animation: { ...props.animation, in: e.target.value as any } })}
              className="w-full px-3 py-2 bg-[#0f0f0f] border border-gray-700 rounded text-gray-300 focus:outline-none focus:border-blue-500"
            >
              <option value="none">None</option>
              <option value="fade">Fade</option>
              <option value="slideUp">Slide Up</option>
              <option value="slideDown">Slide Down</option>
              <option value="scale">Scale</option>
              <option value="bounce">Bounce</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Animation Out</label>
            <select
              value={props.animation.out}
              onChange={(e) => setProperties({ ...props, animation: { ...props.animation, out: e.target.value as any } })}
              className="w-full px-3 py-2 bg-[#0f0f0f] border border-gray-700 rounded text-gray-300 focus:outline-none focus:border-blue-500"
            >
              <option value="none">None</option>
              <option value="fade">Fade</option>
              <option value="slideUp">Slide Up</option>
              <option value="slideDown">Slide Down</option>
              <option value="scale">Scale</option>
            </select>
          </div>
        </div>
      </div>
    );
  };

  const renderColorGradeProperties = (props: ColorGradeProperties) => {
    const presets = getAllPresets();

    const handlePresetSelect = (preset: ColorGradingPreset) => {
      setProperties(preset.properties);
    };

    // Check if current values match a preset (compare all properties)
    const currentPreset = presets.find(
      preset =>
        preset.properties.brightness === props.brightness &&
        preset.properties.contrast === props.contrast &&
        preset.properties.saturation === props.saturation &&
        (preset.properties.temperature ?? 0) === (props.temperature ?? 0) &&
        (preset.properties.tint ?? 0) === (props.tint ?? 0) &&
        (preset.properties.highlights ?? 0) === (props.highlights ?? 0) &&
        (preset.properties.shadows ?? 0) === (props.shadows ?? 0) &&
        (preset.properties.vibrance ?? 0) === (props.vibrance ?? 0) &&
        (preset.properties.hue ?? 0) === (props.hue ?? 0)
    );

    return (
      <div className="space-y-6">
        {/* Presets Section */}
        <div>
          <label className="block text-sm font-medium text-gray-300 mb-3">Presets</label>
          <div className="grid grid-cols-4 gap-2 max-h-64 overflow-y-auto pr-2">
            {presets.map((preset) => {
              const isActive = currentPreset?.id === preset.id;
              return (
                <button
                  key={preset.id}
                  onClick={() => handlePresetSelect(preset)}
                  className={`flex flex-col items-center justify-center gap-1 p-3 rounded-lg border transition-all ${
                    isActive
                      ? 'bg-blue-600 border-blue-500 text-white'
                      : 'bg-[#0f0f0f] border-gray-700 text-gray-300 hover:bg-[#1a1a1a] hover:border-gray-600'
                  }`}
                  title={preset.description}
                >
                  <span className="text-sm font-semibold text-center leading-tight">{preset.name}</span>
                  <span className="text-[10px] opacity-70">{preset.description.split(',')[0]}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Manual Controls */}
        <div className="border-t border-gray-700 pt-4">
          <label className="block text-sm font-medium text-gray-300 mb-3">Manual Adjustments</label>

          <div className="space-y-4">
            {/* Basic Adjustments */}
            <div>
              <label className="block text-sm font-medium text-gray-400 mb-2">
                Brightness: {props.brightness}
              </label>
              <input
                type="range"
                value={props.brightness}
                onChange={(e) => setProperties({ ...props, brightness: Number(e.target.value) })}
                min={-100}
                max={100}
                className="w-full accent-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-400 mb-2">
                Contrast: {props.contrast}
              </label>
              <input
                type="range"
                value={props.contrast}
                onChange={(e) => setProperties({ ...props, contrast: Number(e.target.value) })}
                min={-100}
                max={100}
                className="w-full accent-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-400 mb-2">
                Saturation: {props.saturation}
              </label>
              <input
                type="range"
                value={props.saturation}
                onChange={(e) => setProperties({ ...props, saturation: Number(e.target.value) })}
                min={-100}
                max={100}
                className="w-full accent-blue-500"
              />
            </div>

            {/* Color Temperature & Tint */}
            <div className="border-t border-gray-700/50 pt-3 mt-3">
              <div>
                <label className="block text-sm font-medium text-gray-400 mb-2">
                  Temperature: {props.temperature ?? 0} <span className="text-xs opacity-60">(Cool ← → Warm)</span>
                </label>
                <input
                  type="range"
                  value={props.temperature ?? 0}
                  onChange={(e) => setProperties({ ...props, temperature: Number(e.target.value) })}
                  min={-100}
                  max={100}
                  className="w-full accent-orange-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-400 mb-2">
                Tint: {props.tint ?? 0} <span className="text-xs opacity-60">(Green ← → Magenta)</span>
              </label>
              <input
                type="range"
                value={props.tint ?? 0}
                onChange={(e) => setProperties({ ...props, tint: Number(e.target.value) })}
                min={-100}
                max={100}
                className="w-full accent-pink-500"
              />
            </div>

            {/* Highlights & Shadows */}
            <div className="border-t border-gray-700/50 pt-3 mt-3">
              <div>
                <label className="block text-sm font-medium text-gray-400 mb-2">
                  Highlights: {props.highlights ?? 0}
                </label>
                <input
                  type="range"
                  value={props.highlights ?? 0}
                  onChange={(e) => setProperties({ ...props, highlights: Number(e.target.value) })}
                  min={-100}
                  max={100}
                  className="w-full accent-yellow-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-400 mb-2">
                Shadows: {props.shadows ?? 0}
              </label>
              <input
                type="range"
                value={props.shadows ?? 0}
                onChange={(e) => setProperties({ ...props, shadows: Number(e.target.value) })}
                min={-100}
                max={100}
                className="w-full accent-purple-500"
              />
            </div>

            {/* Advanced */}
            <div className="border-t border-gray-700/50 pt-3 mt-3">
              <div>
                <label className="block text-sm font-medium text-gray-400 mb-2">
                  Vibrance: {props.vibrance ?? 0} <span className="text-xs opacity-60">(Smart saturation)</span>
                </label>
                <input
                  type="range"
                  value={props.vibrance ?? 0}
                  onChange={(e) => setProperties({ ...props, vibrance: Number(e.target.value) })}
                  min={-100}
                  max={100}
                  className="w-full accent-green-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-400 mb-2">
                Hue Shift: {props.hue ?? 0}° <span className="text-xs opacity-60">(Color rotation)</span>
              </label>
              <input
                type="range"
                value={props.hue ?? 0}
                onChange={(e) => setProperties({ ...props, hue: Number(e.target.value) })}
                min={-180}
                max={180}
                className="w-full accent-red-500"
              />
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderBlurProperties = (props: BlurProperties) => {
    return (
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-300 mb-2">
            Blur Strength: {props.strength}px
          </label>
          <input
            type="range"
            value={props.strength}
            onChange={(e) => setProperties({ ...props, strength: Number(e.target.value) })}
            min={0}
            max={20}
            className="w-full"
          />
        </div>
      </div>
    );
  };

  const renderProperties = () => {
    switch (effect.type) {
      case 'caption':
        return renderCaptionProperties(properties as CaptionProperties);
      case 'colorGrade':
        return renderColorGradeProperties(properties as ColorGradeProperties);
      case 'blur':
        return renderBlurProperties(properties as BlurProperties);
      default:
        return <div className="text-gray-400">No properties available</div>;
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={onClose}>
      <div
        className="bg-[#1a1a1a] border border-gray-700 rounded-lg w-full max-w-2xl max-h-[80vh] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-700 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-2xl">{effectDef?.icon}</span>
            <div>
              <h2 className="text-lg font-semibold text-gray-200">{effectDef?.name || 'Effect'} Properties</h2>
              <p className="text-sm text-gray-500">ID: {effect.id}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded hover:bg-gray-700 flex items-center justify-center transition-colors"
          >
            <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {renderProperties()}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-700 flex items-center justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm rounded bg-gray-700 hover:bg-gray-600 text-gray-300 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="px-4 py-2 text-sm rounded bg-blue-600 hover:bg-blue-500 text-white transition-colors"
          >
            Save Changes
          </button>
        </div>
      </div>
    </div>
  );
}
