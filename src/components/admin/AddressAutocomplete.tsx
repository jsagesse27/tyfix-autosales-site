'use client';

import { useState, useEffect, useRef, useCallback } from 'react';

interface NominatimResult {
  display_name: string;
  place_id: number;
}

interface AddressAutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}

export default function AddressAutocomplete({ value, onChange, placeholder, className }: AddressAutocompleteProps) {
  const [suggestions, setSuggestions] = useState<NominatimResult[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const debounceRef = useRef<NodeJS.Timeout | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const fetchSuggestions = useCallback(async (query: string) => {
    if (query.length < 4) {
      setSuggestions([]);
      setOpen(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&countrycodes=us&limit=6&email=tyfixautosales@gmail.com&q=${encodeURIComponent(query)}`,
        { headers: { 'Accept-Language': 'en-US' } }
      );
      if (res.ok) {
        const data: NominatimResult[] = await res.json();
        setSuggestions(data);
        setOpen(true);
      }
    } catch {
      // Silently fail — user can still type freely
    } finally {
      setLoading(false);
    }
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    onChange(val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => fetchSuggestions(val), 600); // Respect rate limit but make it feel responsive
  };

  const handleSelect = (displayName: string) => {
    onChange(displayName);
    setSuggestions([]);
    setOpen(false);
  };

  // Close on outside click or touch
  useEffect(() => {
    const handleOutsideInteraction = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideInteraction);
    document.addEventListener('touchstart', handleOutsideInteraction);
    return () => {
      document.removeEventListener('mousedown', handleOutsideInteraction);
      document.removeEventListener('touchstart', handleOutsideInteraction);
    };
  }, []);

  return (
    <div ref={containerRef} className="relative">
      <input
        type="text"
        className={className || 'input-field'}
        value={value}
        onChange={handleChange}
        placeholder={placeholder || 'Start typing an address...'}
        autoComplete="street-address"
        onFocus={() => suggestions.length > 0 && setOpen(true)}
      />
      {loading && (
        <div className="absolute right-3 top-1/2 -translate-y-1/2">
          <div className="w-4 h-4 border-2 border-gray-300 border-t-primary rounded-full animate-spin" />
        </div>
      )}
      {open && (
        <ul className="absolute z-50 mt-1 w-full bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden text-sm max-h-56 overflow-y-auto">
          {suggestions.length > 0 ? (
            suggestions.map((s) => (
              <li
                key={s.place_id}
                onMouseDown={(e) => { e.preventDefault(); handleSelect(s.display_name); }}
                onTouchStart={(e) => { e.preventDefault(); handleSelect(s.display_name); }}
                className="px-4 py-3 cursor-pointer hover:bg-primary/5 hover:text-primary transition-colors border-b border-gray-50 last:border-0 leading-snug touch-manipulation"
              >
                {s.display_name}
              </li>
            ))
          ) : (
            <li className="px-4 py-3 text-gray-500 italic text-center">No suggestions found</li>
          )}
          <li className="px-3 py-1.5 text-[10px] text-gray-400 text-right bg-gray-50">
            Powered by OpenStreetMap
          </li>
        </ul>
      )}
    </div>
  );
}
