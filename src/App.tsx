import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowRight, ArrowUpDown, CarFront, Clock3, Info, LocateFixed, MapPin, Route as RouteIcon, Sparkles } from 'lucide-react';
import { MapCanvas } from './components/MapCanvas';
import { PlaceSearchField } from './components/PlaceSearchField';
import { fetchDrivingRoute, type PlaceSuggestion, type Point, type RouteResult } from './services/providers';

type ActiveField = 'from' | 'to';

function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} м`;
  const kilometres = meters / 1000;
  const digits = kilometres >= 100 ? 0 : 1;
  return `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: digits }).format(kilometres)} км`;
}

function formatDuration(seconds: number): string {
  const totalMinutes = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${totalMinutes} мин`;
  return minutes === 0 ? `${hours} ч` : `${hours} ч ${minutes} мин`;
}

function coordinateLabel(point: { lat: number; lon: number }): string {
  return `На карте · ${point.lat.toFixed(5)}, ${point.lon.toFixed(5)}`;
}

export function App() {
  const [start, setStart] = useState<Point | null>(null);
  const [end, setEnd] = useState<Point | null>(null);
  const [startQuery, setStartQuery] = useState('');
  const [endQuery, setEndQuery] = useState('');
  const [activeField, setActiveField] = useState<ActiveField>('from');
  const [route, setRoute] = useState<RouteResult | null>(null);
  const [routeError, setRouteError] = useState('');
  const [routeLoading, setRouteLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const routeController = useRef<AbortController | null>(null);

  function invalidateRoute() {
    routeController.current?.abort();
    routeController.current = null;
    setRoute(null);
    setRouteError('');
    setRouteLoading(false);
  }

  function changeStartQuery(value: string) {
    invalidateRoute();
    setStartQuery(value);
    setStart((current) => (current?.label === value ? current : null));
  }

  function changeEndQuery(value: string) {
    invalidateRoute();
    setEndQuery(value);
    setEnd((current) => (current?.label === value ? current : null));
  }

  function selectStart(place: PlaceSuggestion) {
    invalidateRoute();
    setStart(place);
    setStartQuery(place.label);
    setActiveField('to');
  }

  function selectEnd(place: PlaceSuggestion) {
    invalidateRoute();
    setEnd(place);
    setEndQuery(place.label);
    setActiveField('to');
  }

  function selectMapPoint(point: { lat: number; lon: number }) {
    invalidateRoute();
    const selected: Point = { ...point, label: coordinateLabel(point) };
    if (activeField === 'from') {
      setStart(selected);
      setStartQuery(selected.label);
      setActiveField('to');
    } else {
      setEnd(selected);
      setEndQuery(selected.label);
    }
  }

  function locateMe() {
    invalidateRoute();
    if (!navigator.geolocation) {
      setRouteError('В этом браузере геолокация недоступна. Укажите точку А поиском или нажатием на карту.');
      return;
    }
    setLocating(true);
    setRouteError('');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const point: Point = { lat: coords.latitude, lon: coords.longitude, label: 'Моё местоположение' };
        setStart(point);
        setStartQuery(point.label);
        setActiveField('to');
        setRoute(null);
        setLocating(false);
      },
      () => {
        setRouteError('Не удалось определить местоположение. Разрешите доступ к геоданным или выберите точку на карте.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }

  async function buildRoute(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (!start || !end) {
      setRouteError('Укажите точку А и точку Б, чтобы проложить маршрут.');
      return;
    }

    routeController.current?.abort();
    const controller = new AbortController();
    routeController.current = controller;
    setRouteLoading(true);
    setRouteError('');
    try {
      const result = await fetchDrivingRoute(start, end, controller.signal);
      setRoute(result);
    } catch (error) {
      if (!controller.signal.aborted) {
        setRoute(null);
        setRouteError(error instanceof Error ? error.message : 'Не удалось построить маршрут. Попробуйте ещё раз.');
      }
    } finally {
      if (!controller.signal.aborted) setRouteLoading(false);
    }
  }

  function swapPoints() {
    invalidateRoute();
    setStart(end);
    setEnd(start);
    setStartQuery(endQuery);
    setEndQuery(startQuery);
    setActiveField('from');
  }

  function clearRoute() {
    invalidateRoute();
    setStart(null);
    setEnd(null);
    setStartQuery('');
    setEndQuery('');
    setActiveField('from');
  }

  return (
    <main className="app-root">
      <MapCanvas
        start={start}
        end={end}
        routeCoordinates={route?.coordinates ?? null}
        onMapClick={selectMapPoint}
        onLocate={locateMe}
        locating={locating}
      />

      <aside className="route-panel" aria-label="Построение автомобильного маршрута">
        <div className="brand-row">
          <div className="brand-mark" aria-hidden="true">
            <RouteIcon size={19} strokeWidth={2.4} />
            <span />
          </div>
          <div className="brand-copy">
            <span className="brand-name">путь</span>
            <span className="brand-caption">ПЛАНИРОВЩИК</span>
          </div>
          <span className="free-badge"><Sparkles size={12} /> бесплатно</span>
        </div>

        <div className="panel-heading">
          <p className="eyebrow"><CarFront size={14} /> МАРШРУТ · АВТОМОБИЛЬ</p>
          <h1>Куда едем?</h1>
          <p className="panel-subtitle">Найдите адрес или поставьте точки на карте.</p>
        </div>

        <form className="route-form" onSubmit={buildRoute}>
          <div className="route-fields">
            <span className="field-connector" aria-hidden="true" />
            <PlaceSearchField
              id="route-from"
              marker="A"
              title="Откуда"
              value={startQuery}
              selectedPoint={start}
              active={activeField === 'from'}
              onChange={changeStartQuery}
              onFocus={() => setActiveField('from')}
              onSelect={selectStart}
            />
            <PlaceSearchField
              id="route-to"
              marker="Б"
              title="Куда"
              value={endQuery}
              selectedPoint={end}
              active={activeField === 'to'}
              onChange={changeEndQuery}
              onFocus={() => setActiveField('to')}
              onSelect={selectEnd}
            />
            <button
              type="button"
              className="swap-button"
              aria-label="Поменять точки местами"
              onClick={swapPoints}
              disabled={!start && !end}
              title="Поменять точки местами"
            >
              <ArrowUpDown size={16} />
            </button>
          </div>

          <div className="form-actions">
            <button className="locate-link" type="button" onClick={locateMe} disabled={locating}>
              <LocateFixed size={15} />
              {locating ? 'Определяем…' : 'Моё местоположение'}
            </button>
            <button className="clear-link" type="button" onClick={clearRoute} disabled={!start && !end && !routeError}>
              Очистить
            </button>
          </div>

          <button className="build-button" type="submit" disabled={!start || !end || routeLoading}>
            <span>{routeLoading ? 'Ищем дорогу…' : 'Проложить маршрут'}</span>
            {routeLoading ? <span className="button-spinner" /> : <ArrowRight size={18} />}
          </button>
        </form>

        {routeError && (
          <div className="route-alert" role="alert">
            <Info size={16} />
            <span>{routeError}</span>
          </div>
        )}

        {route ? (
          <section className="route-result" aria-live="polite" aria-label="Результат маршрута">
            <div className="result-overline">
              <span className="result-state-dot" />
              МАРШРУТ ПОСТРОЕН
            </div>
            <div className="result-metrics">
              <div className="metric-block">
                <span className="metric-value">{formatDistance(route.distanceMeters)}</span>
                <span className="metric-label">расстояние</span>
              </div>
              <div className="metric-divider" />
              <div className="metric-block">
                <span className="metric-value">{formatDuration(route.durationSeconds)}</span>
                <span className="metric-label">в пути</span>
              </div>
            </div>
            <div className="result-places">
              <div className="result-place">
                <span className="result-place__marker result-place__marker--start">A</span>
                <span className="result-place__text">{start?.label}</span>
              </div>
              <div className="result-place">
                <span className="result-place__marker result-place__marker--finish">Б</span>
                <span className="result-place__text">{end?.label}</span>
              </div>
            </div>
            <p className="traffic-note"><Clock3 size={13} /> Время примерное, без учёта пробок</p>
          </section>
        ) : (
          <div className="empty-hint">
            <div className="empty-hint__icon"><MapPin size={17} /></div>
            <div>
              <strong>Маршрут появится здесь</strong>
              <span>Введите адрес или выберите точку на карте</span>
            </div>
          </div>
        )}

        <div className="panel-footer">
          <div className="footer-icon"><Info size={14} /></div>
          <p>
            Планировщик маршрута, не пошаговая навигация. Карта <a href="https://openfreemap.org/" target="_blank" rel="noreferrer">OpenFreeMap</a> на данных <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>, поиск <a href="https://github.com/komoot/photon" target="_blank" rel="noreferrer">Photon</a>, маршрут <a href="https://github.com/Project-OSRM/osrm-backend/wiki/Demo-server" target="_blank" rel="noreferrer">OSRM</a>. Публичный OSRM ограничен 1 запросом в секунду и не гарантирует доступность; время без пробок.
          </p>
        </div>
      </aside>

      <div className="map-brand-chip" aria-hidden="true">
        <MapPin size={13} />
        <span>Планируйте свободно</span>
      </div>
    </main>
  );
}
