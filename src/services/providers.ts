export const MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
export const PHOTON_API_URL = 'https://photon.komoot.io/api/';
export const OSRM_API_URL = 'https://router.project-osrm.org/route/v1/driving';

export type Point = {
  lat: number;
  lon: number;
  label: string;
};

export type RouteResult = {
  coordinates: [number, number][];
  distanceMeters: number;
  durationSeconds: number;
};

export type PlaceSuggestion = Point & {
  id: string;
  label: string;
};

type PhotonFeature = {
  type: 'Feature';
  geometry: {
    type: 'Point';
    coordinates: [number, number];
  };
  properties: Record<string, string | number | undefined>;
};

type PhotonResponse = {
  features?: PhotonFeature[];
};

let lastRouteRequestAt = 0;

export async function searchAddresses(query: string, signal: AbortSignal): Promise<PlaceSuggestion[]> {
  const params = new URLSearchParams({ q: query, limit: '6', lang: 'ru' });
  const response = await fetch(`${PHOTON_API_URL}?${params.toString()}`, { signal });
  if (!response.ok) throw new Error('Поиск адресов временно недоступен.');

  const data = (await response.json()) as PhotonResponse;
  return (data.features ?? []).map((feature, index) => {
    const properties = feature.properties;
    const street = [properties.street, properties.housenumber].filter(Boolean).join(' ');
    const primary = String(street || properties.name || properties.city || 'Место');
    const locality = [properties.city, properties.district, properties.state, properties.country]
      .map((value) => String(value ?? '').trim())
      .filter((value, position, all) => value && value.toLocaleLowerCase() !== primary.toLocaleLowerCase() && all.indexOf(value) === position);
    const label = [primary, ...locality].join(', ');
    const [lon, lat] = feature.geometry.coordinates;
    return {
      id: `${properties.osm_type ?? 'place'}-${properties.osm_id ?? `${lat}-${lon}`}-${index}`,
      lat,
      lon,
      label,
    };
  });
}

export async function fetchDrivingRoute(start: Point, end: Point, signal: AbortSignal): Promise<RouteResult> {
  const wait = Math.max(0, 1000 - (Date.now() - lastRouteRequestAt));
  if (signal.aborted) throw new DOMException('Запрос отменён.', 'AbortError');
  if (wait > 0) {
    await new Promise<void>((resolve, reject) => {
      const onAbort = () => {
        window.clearTimeout(timer);
        reject(new DOMException('Запрос отменён.', 'AbortError'));
      };
      const timer = window.setTimeout(() => {
        signal.removeEventListener('abort', onAbort);
        resolve();
      }, wait);
      signal.addEventListener('abort', onAbort, { once: true });
    });
  }
  if (signal.aborted) throw new DOMException('Запрос отменён.', 'AbortError');
  lastRouteRequestAt = Date.now();

  const coordinates = `${start.lon},${start.lat};${end.lon},${end.lat}`;
  const params = new URLSearchParams({ overview: 'full', geometries: 'geojson', steps: 'false' });
  const response = await fetch(`${OSRM_API_URL}/${coordinates}?${params.toString()}`, { signal });
  if (!response.ok) throw new Error('Сервис маршрутов сейчас не отвечает. Попробуйте ещё раз позже.');

  const data = (await response.json()) as {
    code?: string;
    routes?: Array<{
      geometry?: { coordinates?: [number, number][] };
      distance?: number;
      duration?: number;
    }>;
  };
  const route = data.routes?.[0];
  if (data.code !== 'Ok' || !route?.geometry?.coordinates?.length) {
    throw new Error('Не удалось проложить маршрут между этими точками. Проверьте адреса и попробуйте снова.');
  }

  return {
    coordinates: route.geometry.coordinates,
    distanceMeters: route.distance ?? 0,
    durationSeconds: route.duration ?? 0,
  };
}
