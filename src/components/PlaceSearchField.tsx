import { useEffect, useState } from 'react';
import { LoaderCircle, MapPin, Search, X } from 'lucide-react';
import { searchAddresses, type PlaceSuggestion, type Point } from '../services/providers';

type PlaceSearchFieldProps = {
  id: string;
  marker: 'A' | 'Б';
  title: string;
  value: string;
  selectedPoint: Point | null;
  active: boolean;
  onChange: (value: string) => void;
  onFocus: () => void;
  onSelect: (suggestion: PlaceSuggestion) => void;
};

export function PlaceSearchField({
  id,
  marker,
  title,
  value,
  selectedPoint,
  active,
  onChange,
  onFocus,
  onSelect,
}: PlaceSearchFieldProps) {
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    const query = value.trim();
    if (query.length < 3 || query === selectedPoint?.label) {
      setSuggestions([]);
      setLoading(false);
      setSearchError('');
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setSearchError('');
      try {
        const matches = await searchAddresses(query, controller.signal);
        setSuggestions(matches);
        if (matches.length === 0) setSearchError('Ничего не найдено. Попробуйте другой адрес или выберите точку на карте.');
      } catch (error) {
        if (!controller.signal.aborted) {
          setSuggestions([]);
          setSearchError('Поиск временно недоступен. Можно выбрать точку нажатием на карту.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 800);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [value, selectedPoint?.label]);

  const showPanel = focused && (suggestions.length > 0 || searchError.length > 0);

  return (
    <div className={`place-field ${active ? 'place-field--active' : ''}`}>
      <span className={`point-marker point-marker--${marker === 'A' ? 'start' : 'finish'}`} aria-hidden="true">
        {marker}
      </span>
      <div className="place-field__body">
        <label htmlFor={id}>{title}</label>
        <div className="place-field__input-row">
          <input
            id={id}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onFocus={() => {
              setFocused(true);
              onFocus();
            }}
            onBlur={() => setFocused(false)}
            placeholder={marker === 'A' ? 'Адрес или место отправления' : 'Адрес или место назначения'}
            autoComplete="off"
            spellCheck={false}
            aria-autocomplete="list"
            aria-controls={`${id}-suggestions`}
            aria-expanded={showPanel}
            role="combobox"
          />
          {loading ? (
            <LoaderCircle className="place-field__icon place-field__spinner" size={18} aria-label="Идёт поиск" />
          ) : value ? (
            <button className="field-clear" type="button" aria-label={`Очистить поле «${title}»`} onClick={() => onChange('')}>
              <X size={16} />
            </button>
          ) : (
            <Search className="place-field__icon" size={18} aria-hidden="true" />
          )}
        </div>

        {showPanel && (
          <div className="suggestion-list" id={`${id}-suggestions`} role="listbox">
            {suggestions.map((suggestion) => (
              <button
                className="suggestion-item"
                type="button"
                key={suggestion.id}
                role="option"
                aria-selected="false"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  onSelect(suggestion);
                  setSuggestions([]);
                  setSearchError('');
                }}
              >
                <span className="suggestion-item__icon"><MapPin size={16} /></span>
                <span className="suggestion-item__label">{suggestion.label}</span>
              </button>
            ))}
            {searchError && <p className="suggestion-empty">{searchError}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
