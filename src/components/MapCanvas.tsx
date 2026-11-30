import { useEffect, useRef } from 'react';
import { GeoJSONSource, LngLatBounds, Map as MapLibreMap, Marker, setWorkerUrl } from 'maplibre-gl';
import mapWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { LocateFixed, Minus, Plus, Route as RouteIcon } from 'lucide-react';
import { MAP_STYLE_URL, type Point } from '../services/providers';

type MapCanvasProps = {
  start: Point | null;
  end: Point | null;
  routeCoordinates: [number, number][] | null;
  onMapClick: (point: { lat: number; lon: number }) => void;
  onLocate: () => void;
  locating: boolean;
};

type RouteState = Pick<MapCanvasProps, 'start' | 'end' | 'routeCoordinates'>;

const defaultCenter: [number, number] = [37.6184, 55.7512];
const routeSourceId = 'planned-driving-route';

function createPointMarker(marker: 'A' | 'Б', point: Point) {
  const modifier = marker === 'A' ? 'start' : 'finish';
  const element = document.createElement('div');
  element.className = 'map-point-marker';
  element.title = `Точка ${marker}: ${point.label}`;
  element.setAttribute('role', 'img');
  element.setAttribute('aria-label', marker === 'A' ? 'Точка отправления' : 'Точка назначения');

  const pin = document.createElement('span');
  pin.className = `map-point map-point--${modifier}`;
  const label = document.createElement('span');
  label.textContent = marker;
  pin.append(label);
  element.append(pin);
  return element;
}

function createRouteFeatureCollection(coordinates: [number, number][] | null) {
  return {
    type: 'FeatureCollection' as const,
    features: coordinates && coordinates.length > 1
      ? [{
          type: 'Feature' as const,
          properties: {},
          geometry: { type: 'LineString' as const, coordinates },
        }]
      : [],
  };
}

export function MapCanvas({ start, end, routeCoordinates, onMapClick, onLocate, locating }: MapCanvasProps) {
  const mapElement = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const startMarker = useRef<Marker | null>(null);
  const endMarker = useRef<Marker | null>(null);
  const clickRef = useRef(onMapClick);
  const stateRef = useRef<RouteState>({ start, end, routeCoordinates });
  clickRef.current = onMapClick;
  stateRef.current = { start, end, routeCoordinates };

  function syncMarkers() {
    const map = mapRef.current;
    if (!map) return;

    startMarker.current?.remove();
    endMarker.current?.remove();
    startMarker.current = stateRef.current.start
      ? new Marker({ element: createPointMarker('A', stateRef.current.start), anchor: 'bottom' })
          .setLngLat([stateRef.current.start.lon, stateRef.current.start.lat])
          .addTo(map)
      : null;
    endMarker.current = stateRef.current.end
      ? new Marker({ element: createPointMarker('Б', stateRef.current.end), anchor: 'bottom' })
          .setLngLat([stateRef.current.end.lon, stateRef.current.end.lat])
          .addTo(map)
      : null;
  }

  function syncRoute() {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;

    if (!map.getSource(routeSourceId)) {
      map.addSource(routeSourceId, {
        type: 'geojson',
        data: createRouteFeatureCollection(null),
      });
      map.addLayer({
        id: `${routeSourceId}-casing`,
        type: 'line',
        source: routeSourceId,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#fffefa', 'line-width': 11, 'line-opacity': 0.9 },
      });
      map.addLayer({
        id: `${routeSourceId}-line`,
        type: 'line',
        source: routeSourceId,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#65a30d', 'line-width': 6, 'line-opacity': 0.96 },
      });
    }

    const source = map.getSource(routeSourceId);
    if (source?.type === 'geojson') {
      (source as GeoJSONSource).setData(createRouteFeatureCollection(stateRef.current.routeCoordinates));
    }

    if (stateRef.current.routeCoordinates?.length) {
      frameRoute();
      return;
    }

    const focusPoint = stateRef.current.end ?? stateRef.current.start;
    if (focusPoint) {
      map.flyTo({
        center: [focusPoint.lon, focusPoint.lat],
        zoom: Math.max(map.getZoom(), 9),
        duration: 650,
      });
    }
  }

  function syncMapState() {
    syncMarkers();
    syncRoute();
  }

  useEffect(() => {
    if (!mapElement.current) return;

    setWorkerUrl(mapWorkerUrl);
    const map = new MapLibreMap({
      container: mapElement.current,
      style: MAP_STYLE_URL,
      center: defaultCenter,
      zoom: 5,
      minZoom: 2,
      maxZoom: 19,
      attributionControl: { compact: false },
    });

    map.on('click', (event) => {
      clickRef.current({ lat: event.lngLat.lat, lon: event.lngLat.lng });
    });
    map.on('load', syncMapState);
    mapRef.current = map;

    return () => {
      startMarker.current?.remove();
      endMarker.current?.remove();
      map.remove();
      mapRef.current = null;
      startMarker.current = null;
      endMarker.current = null;
    };
  }, []);

  useEffect(() => {
    syncMarkers();
    syncRoute();
  }, [start, end, routeCoordinates]);

  function frameRoute() {
    const map = mapRef.current;
    const coordinates = stateRef.current.routeCoordinates;
    if (!map || !coordinates?.length) return;

    const [first, ...rest] = coordinates;
    const bounds = new LngLatBounds(first, first);
    rest.forEach((coordinate) => bounds.extend(coordinate));

    const desktop = window.matchMedia('(min-width: 900px)').matches;
    map.fitBounds(bounds, {
      padding: {
        top: desktop ? 72 : Math.round(window.innerHeight * 0.68),
        left: desktop ? 414 : 24,
        bottom: desktop ? 64 : 72,
        right: 32,
      },
      maxZoom: 16,
      duration: 850,
    });
  }

  return (
    <div className="map-shell">
      <div ref={mapElement} className="map-canvas" aria-label="Интерактивная карта OpenStreetMap на OpenFreeMap" />
      <div className="map-toolbar" aria-label="Управление картой">
        <button type="button" className="map-tool" aria-label="Увеличить масштаб" onClick={() => mapRef.current?.zoomIn()}>
          <Plus size={19} />
        </button>
        <button type="button" className="map-tool" aria-label="Уменьшить масштаб" onClick={() => mapRef.current?.zoomOut()}>
          <Minus size={19} />
        </button>
        <span className="map-toolbar__divider" />
        <button type="button" className="map-tool" aria-label="Моё местоположение" onClick={onLocate} disabled={locating}>
          <LocateFixed size={18} className={locating ? 'locate-spin' : ''} />
        </button>
        {routeCoordinates?.length ? (
          <>
            <span className="map-toolbar__divider" />
            <button type="button" className="map-tool map-tool--route" aria-label="Показать весь маршрут" onClick={frameRoute}>
              <RouteIcon size={18} />
            </button>
          </>
        ) : null}
      </div>
      <div className="map-instruction" aria-live="polite">
        <span className="map-instruction__dot" />
        Нажмите на карту, чтобы поставить точку
      </div>
    </div>
  );
}
