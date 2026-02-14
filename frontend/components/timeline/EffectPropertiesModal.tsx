'use client';

import { useState, useEffect } from 'react';
import type { Effect, CaptionProperties, ColorGradeProperties, BlurProperties } from '@/lib/types';
import { getEffectDefinition } from '@/lib/effects-registry';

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
    return (
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-300 mb-2">
            Brightness: {props.brightness}
          </label>
          <input
            type="range"
            value={props.brightness}
            onChange={(e) => setProperties({ ...props, brightness: Number(e.target.value) })}
            min={-100}
            max={100}
            className="w-full"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-300 mb-2">
            Contrast: {props.contrast}
          </label>
          <input
            type="range"
            value={props.contrast}
            onChange={(e) => setProperties({ ...props, contrast: Number(e.target.value) })}
            min={-100}
            max={100}
            className="w-full"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-300 mb-2">
            Saturation: {props.saturation}
          </label>
          <input
            type="range"
            value={props.saturation}
            onChange={(e) => setProperties({ ...props, saturation: Number(e.target.value) })}
            min={-100}
            max={100}
            className="w-full"
          />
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
