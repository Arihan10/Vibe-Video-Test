'use client';

import { useState, useRef, useEffect } from 'react';
import { useEditor } from '@/contexts/EditorContext';
import { usePlayer } from '@/contexts/PlayerContext';
import { getAllEffects } from '@/lib/effects-registry';
import type { Effect, EffectType } from '@/lib/types';

export default function EffectsDropdown() {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);
  const { editData, addEffect, selectedClipId, selectedLayerId } = useEditor();
  const { currentTime } = usePlayer();

  const allEffects = getAllEffects();
  const filteredEffects = allEffects.filter(effect =>
    effect.name.toLowerCase().includes(search.toLowerCase()) ||
    effect.category.toLowerCase().includes(search.toLowerCase())
  );

  // Get effects layers only
  const effectsLayers = editData.layers.filter(layer => layer.type === 'effects');
  const hasEffectsLayers = effectsLayers.length > 0;

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setSearch('');
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleAddEffect = (effectType: EffectType, layerId?: string) => {
    const effectDef = allEffects.find(e => e.type === effectType);
    if (!effectDef) return;

    // Use provided layer or default to first effects layer
    const targetLayerId = layerId || effectsLayers[0]?.id;
    if (!targetLayerId) return;

    // Get start time from selected clip or current playhead time
    let startTime = currentTime;
    if (selectedClipId && selectedLayerId) {
      const selectedLayer = editData.layers.find(l => l.id === selectedLayerId);
      const selectedClip = selectedLayer?.clips?.find(c => c.id === selectedClipId);
      if (selectedClip) {
        startTime = selectedClip.timelineStart;
      }
    }

    const newEffect: Effect = {
      id: `${effectType}_${Date.now()}`,
      type: effectType,
      timelineStart: startTime,
      timelineEnd: startTime + 5, // Default 5 seconds
      properties: { ...effectDef.defaultProperties },
    };

    addEffect(targetLayerId, newEffect);
    setIsOpen(false);
    setSearch('');
  };

  if (!hasEffectsLayers) {
    return (
      <div
        className="px-3 py-1.5 text-xs rounded bg-gray-700/40 text-gray-400 border border-gray-700 cursor-not-allowed"
        title="Create an effect layer first"
      >
        <svg className="w-3.5 h-3.5 inline mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
        </svg>
        <span>Add Effect</span>
      </div>
    );
  }

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="px-3 py-1.5 text-xs rounded bg-green-600/20 hover:bg-green-600/30 text-green-300 border border-green-600/40 transition-colors flex items-center gap-1.5"
        title="Add effect"
      >
        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
        </svg>
        <span>Add Effect</span>
        <svg className={`w-3 h-3 transition-transform ${isOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {isOpen && (
        <div className="absolute top-full mt-1 left-0 w-72 bg-[#1a1a1a] border border-gray-700 rounded-lg shadow-xl z-50">
          {/* Search */}
          <div className="p-2 border-b border-gray-700">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search effects..."
              className="w-full px-3 py-1.5 text-sm bg-[#0f0f0f] border border-gray-700 rounded text-gray-300 placeholder-gray-500 focus:outline-none focus:border-blue-500"
              autoFocus
            />
          </div>

          {/* Effects list */}
          <div className="max-h-80 overflow-y-auto py-1">
            {filteredEffects.length === 0 ? (
              <div className="p-4 text-center text-sm text-gray-500">
                No effects found
              </div>
            ) : (
              filteredEffects.map((effect) => (
                <button
                  key={effect.type}
                  onClick={() => handleAddEffect(effect.type)}
                  className="w-full px-3 py-2 flex items-center gap-2 text-sm text-left hover:bg-gray-700/50 text-gray-300 transition-colors"
                >
                  <span className="text-base">{effect.icon}</span>
                  <span>{effect.name}</span>
                  <span className="ml-auto px-2 py-0.5 rounded bg-gray-700/50 text-[10px] text-gray-400">
                    {effect.category}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
