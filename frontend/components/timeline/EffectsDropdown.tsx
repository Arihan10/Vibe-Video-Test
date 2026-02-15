'use client';

import { useState, useRef, useEffect } from 'react';
import { useEditor } from '@/contexts/EditorContext';
import { getAllEffects } from '@/lib/effects-registry';
import type { Effect, EffectType } from '@/lib/types';

export default function EffectsDropdown() {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);
  const { editData, addEffect } = useEditor();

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

  const handleAddEffect = (effectType: EffectType, layerId: string) => {
    const effectDef = allEffects.find(e => e.type === effectType);
    if (!effectDef) return;

    const newEffect: Effect = {
      id: `${effectType}_${Date.now()}`,
      type: effectType,
      timelineStart: 0,
      timelineEnd: 5, // Default 5 seconds
      properties: { ...effectDef.defaultProperties },
    };

    addEffect(layerId, newEffect);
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
          <div className="max-h-80 overflow-y-auto">
            {filteredEffects.length === 0 ? (
              <div className="p-4 text-center text-sm text-gray-500">
                No effects found
              </div>
            ) : (
              filteredEffects.map((effect) => (
                <div key={effect.type} className="border-b border-gray-800 last:border-b-0">
                  <div className="px-3 py-2 bg-[#0f0f0f]/50">
                    <div className="flex items-center gap-2 text-xs text-gray-400">
                      <span>{effect.icon}</span>
                      <span className="font-medium">{effect.name}</span>
                      <span className="ml-auto px-2 py-0.5 rounded bg-gray-700/50 text-[10px]">
                        {effect.category}
                      </span>
                    </div>
                  </div>

                  {/* Layer selection */}
                  <div className="px-3 py-1 bg-[#1a1a1a]">
                    <div className="text-[10px] text-gray-500 mb-1">Add to layer:</div>
                    <div className="flex flex-col gap-1">
                      {effectsLayers.map((layer) => (
                        <button
                          key={layer.id}
                          onClick={() => handleAddEffect(effect.type, layer.id)}
                          className="px-2 py-1 text-xs text-left rounded hover:bg-gray-700/50 text-gray-300 transition-colors"
                        >
                          {layer.name || layer.id}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
