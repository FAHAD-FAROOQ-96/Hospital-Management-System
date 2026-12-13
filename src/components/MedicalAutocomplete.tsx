'use client';

import React, { useState, useEffect, useRef } from 'react';

type ItemType = 'medicine' | 'test';

export interface MedicineResult {
  id: number;
  medicineName: string;
  genericName?: string | null;
  strength: string;
  status: string;
}

export interface TestResult {
  id: number;
  testName: string;
  category: string;
  status: string;
}

export type AutocompleteResult = (MedicineResult | TestResult) & { isCustom?: boolean; customName?: string };

interface MedicalAutocompleteProps {
  type: ItemType;
  onSelect: (item: AutocompleteResult) => void;
  placeholder?: string;
}

// Debounce hook
function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => {
      clearTimeout(handler);
    };
  }, [value, delay]);

  return debouncedValue;
}

export default function MedicalAutocomplete({ type, onSelect, placeholder }: MedicalAutocompleteProps) {
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query, 300);
  
  const [results, setResults] = useState<AutocompleteResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const [isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  
  const wrapperRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!debouncedQuery.trim() || query !== debouncedQuery) return;
    const controller = new AbortController();
    const endpoint = type === 'medicine' ? '/api/medicines/search' : '/api/tests/search';
    fetch(`${endpoint}?q=${encodeURIComponent(debouncedQuery)}`, { signal: controller.signal })
      .then(async res => {
        if (!res.ok) throw new Error('Search failed');
        const json = await res.json();
        if (controller.signal.aborted) return;
        setResults(json.data || []);
        setError(null);
        setIsOpen(true);
        setSelectedIndex(-1);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setResults([]);
        setError('An error occurred while searching.');
        setIsOpen(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [type, query, debouncedQuery]);

  const handleSelect = (item: AutocompleteResult) => {
    onSelect(item);
    setQuery('');
    setLoading(false);
    setIsOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen || results.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(prev => (prev < results.length - 1 ? prev + 1 : prev));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(prev => (prev > 0 ? prev - 1 : -1));
    } else if (e.key === 'Enter' && selectedIndex >= 0) {
      e.preventDefault();
      handleSelect(results[selectedIndex]);
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  // Auto-scroll logic for keyboard navigation
  useEffect(() => {
    if (isOpen && listRef.current && selectedIndex >= 0) {
      const element = listRef.current.children[selectedIndex] as HTMLElement;
      if (element) {
        element.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [selectedIndex, isOpen]);

  const renderMedicineItem = (item: MedicineResult) => (
    <div className="flex flex-col">
      <span className="font-medium text-gray-900">{item.medicineName}</span>
      <div className="flex justify-between items-center text-sm text-gray-500 mt-1">
        <span>Strength: {item.strength}</span>
        <span className={`px-2 py-0.5 rounded-full text-xs ${item.status === 'AVAILABLE' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'}`}>
          {item.status.replace('_', ' ')}
        </span>
      </div>
    </div>
  );

  const renderTestItem = (item: TestResult) => (
    <div className="flex flex-col">
      <span className="font-medium text-gray-900">{item.testName}</span>
      <div className="flex justify-between items-center text-sm text-gray-500 mt-1">
        <span>Category: {item.category}</span>
        <span className={`px-2 py-0.5 rounded-full text-xs ${item.status === 'AVAILABLE' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
          {item.status.replace('_', ' ')}
        </span>
      </div>
    </div>
  );

  return (
    <div className="relative w-full" ref={wrapperRef}>
      <input
        type="text"
        className="w-full px-4 py-2 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-black placeholder-gray-500"
        placeholder={placeholder || `Search ${type}s...`}
        value={query}
        onChange={event => {
          const value = event.target.value;
          setQuery(value);
          setLoading(Boolean(value.trim()));
          setResults([]);
          setError(null);
          setIsOpen(false);
        }}
        onKeyDown={handleKeyDown}
        onFocus={() => { if (query.trim() && (results.length > 0 || loading || error)) setIsOpen(true); }}
      />
      
      {isOpen && (
        <div className="absolute z-10 w-full mt-1 bg-white rounded-lg shadow-lg border border-gray-200 overflow-hidden">
          {loading ? (
            <div className="p-4 text-center text-sm text-gray-500">Loading...</div>
          ) : error ? (
            <div className="p-4 text-center text-sm text-red-500">{error}</div>
          ) : results.length > 0 ? (
            <ul ref={listRef} className="max-h-60 overflow-y-auto py-1">
              {results.map((item, index) => (
                <li
                  key={item.id}
                  className={`px-4 py-2 cursor-pointer transition-colors ${
                    index === selectedIndex ? 'bg-blue-50' : 'hover:bg-gray-50'
                  }`}
                  onClick={() => handleSelect(item)}
                  onMouseEnter={() => setSelectedIndex(index)}
                >
                  {type === 'medicine' 
                    ? renderMedicineItem(item as MedicineResult)
                    : renderTestItem(item as TestResult)
                  }
                </li>
              ))}
              {/* Option for custom input if no exact match exists */}
              {query.trim().length > 0 && !results.some(r => ('medicineName' in r ? r.medicineName : r.testName) === query.trim()) && (
                <li
                  className={`px-4 py-2 cursor-pointer transition-colors text-blue-600 font-medium ${
                    results.length === selectedIndex ? 'bg-blue-50' : 'hover:bg-gray-50'
                  }`}
                  onClick={() => handleSelect({ 
                    id: -1, 
                    isCustom: true, 
                    customName: query.trim(),
                    ...(type === 'medicine' 
                      ? { medicineName: query.trim(), strength: '', status: 'AVAILABLE' }
                      : { testName: query.trim(), category: 'Custom', status: 'AVAILABLE' })
                  } as AutocompleteResult)}
                  onMouseEnter={() => setSelectedIndex(results.length)}
                >
                  + Add custom {type}: &quot;{query.trim()}&quot;
                </li>
              )}
            </ul>
          ) : (
            <ul ref={listRef} className="max-h-60 overflow-y-auto py-1">
              {query.trim().length > 0 ? (
                <li
                  className="px-4 py-2 cursor-pointer transition-colors text-blue-600 font-medium bg-blue-50 hover:bg-gray-50"
                  onClick={() => handleSelect({ 
                    id: -1, 
                    isCustom: true, 
                    customName: query.trim(),
                    ...(type === 'medicine' 
                      ? { medicineName: query.trim(), strength: '', status: 'AVAILABLE' }
                      : { testName: query.trim(), category: 'Custom', status: 'AVAILABLE' })
                  } as AutocompleteResult)}
                  onMouseEnter={() => setSelectedIndex(0)}
                >
                  + Add custom {type}: &quot;{query.trim()}&quot;
                </li>
              ) : (
                <div className="p-4 text-center text-sm text-gray-500">No matching {type}s found.</div>
              )}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
