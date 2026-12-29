import { api, type GeoPoint, type Place, type SavedPlace } from '@ride/api';
import { t } from '@ride/i18n';
import { placeText } from '@ride/rides';
import { errorText } from '@ride/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useId, useState, type KeyboardEvent } from 'react';

function useDebounced(value: string, ms: number) {
  const [late, setLate] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setLate(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return late;
}

export const fromSaved = (saved: SavedPlace): Place => ({ name: saved.label, address: saved.address ?? '', location: saved.location });

type Props = { label: string; value: Place | null; onChange: (place: Place) => void; near: GeoPoint; saved?: SavedPlace[]; onFocus?: () => void };

/** A text field that suggests saved places and search results. The arrow keys, Enter and Escape work as in any list. */
export function PlaceInput({ label, value, onChange, near, saved = [], onFocus }: Props) {
  const id = useId();
  const [text, setText] = useState<string | null>(null); // empty while the chosen place is shown
  const [index, setIndex] = useState(0);
  const typed = text?.trim() ?? '';
  const search = useDebounced(typed, 300);
  const found = useQuery({
    queryKey: ['places', search, near],
    queryFn: () => api.map.search(search, near),
    enabled: search.length >= 3,
    staleTime: Infinity,
    retry: false,
    placeholderData: keepPreviousData,
  });
  const matching = saved.filter((s) => s.label.toLowerCase().includes(typed.toLowerCase())).map(fromSaved);
  const options = text === null ? [] : [...matching, ...(typed.length >= 3 ? (found.data ?? []) : [])];
  const active = Math.min(index, options.length - 1);

  const choose = (place: Place | undefined) => {
    if (!place) return;
    onChange(place);
    setText(null);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = active + (e.key === 'ArrowDown' ? 1 : -1);
      setIndex((next + options.length) % Math.max(options.length, 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      choose(options[active]);
    } else if (e.key === 'Escape') {
      setText(null);
    }
  };
  const hint = found.error && typed.length >= 3 ? errorText(found.error)
    : typed.length >= 3 && search === typed && found.data?.length === 0 && !matching.length ? t('Nothing found. Try another name or choose the place on the map.') : null;

  return (
    <div className="relative">
      <label htmlFor={id} className="mb-1 block font-medium">{label}</label>
      <input id={id} type="text" role="combobox" autoComplete="off" maxLength={100} aria-expanded={options.length > 0} aria-controls={`${id}-list`} aria-autocomplete="list"
        aria-activedescendant={options.length ? `${id}-${active}` : undefined} placeholder={t('Search for a place')}
        className="min-h-11 w-full rounded-lg border border-line bg-card px-3 text-ink"
        value={text ?? (value ? placeText(value) : '')}
        onFocus={(e) => { e.target.select(); if (!value) setText(''); onFocus?.(); }}
        onBlur={() => setText(null)}
        onChange={(e) => { setText(e.target.value); setIndex(0); }}
        onKeyDown={onKeyDown} />
      <div id={`${id}-list`} role="listbox" aria-label={label} hidden={!options.length} className="absolute inset-x-0 z-20 mt-1 max-h-72 overflow-auto rounded-lg border border-line bg-card shadow-lg">
        {options.map((place, i) => (
          // The pointer goes down before the field loses the focus and the list closes
          <div key={`${place.name}-${place.location.latitude}-${place.location.longitude}`} id={`${id}-${i}`} role="option" aria-selected={i === active} tabIndex={-1}
            onPointerDown={(e) => { e.preventDefault(); choose(place); }} className={`cursor-pointer px-3 py-2 ${i === active ? 'bg-accent-soft' : ''}`}>
            <span className="block font-medium">{place.name}</span>
            <span className="block truncate text-sm text-muted">{place.address}</span>
          </div>
        ))}
      </div>
      {hint && <p role="status" className="mt-1 text-sm text-muted">{hint}</p>}
    </div>
  );
}
