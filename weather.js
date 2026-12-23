// Météo par Open-Meteo : sans compte ni clé. Seule une position arrondie (environ 1 km) est envoyée.

const STORE = 'kairo:meteo', FRESH = 30 * 60000;
let cache = null;
try { cache = JSON.parse(localStorage.getItem(STORE)); } catch { /* rien en mémoire */ }

const idOf = place => `${place.lat},${place.lon}`;
export const weather = place => (place && cache?.id === idOf(place) ? cache.data : null);
export const roundPlace = ({ name, lat, lon }) => ({ name, lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100 });

// Renvoie true si de nouvelles données sont arrivées.
export async function refreshWeather(place) {
  if (!place || (cache?.id === idOf(place) && Date.now() - cache.at < FRESH)) return false;
  const query = new URLSearchParams({
    latitude: place.lat, longitude: place.lon, timezone: 'auto', forecast_days: 6,
    current: 'temperature_2m,apparent_temperature,weather_code,is_day',
    hourly: 'temperature_2m,weather_code,precipitation_probability,is_day',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
  });
  try {
    const response = await fetch(`https://api.open-meteo.com/v1/forecast?${query}`);
    if (!response.ok) return false;
    cache = { id: idOf(place), at: Date.now(), data: await response.json() };
    try { localStorage.setItem(STORE, JSON.stringify(cache)); } catch { /* stockage plein : on garde en mémoire */ }
    return true;
  } catch { return false; }
}

export async function searchCity(name) {
  const query = new URLSearchParams({ name, count: 6, language: 'fr' });
  const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${query}`);
  if (!response.ok) throw new Error('Service indisponible');
  return ((await response.json()).results ?? []).map(r => ({ name: r.name, detail: [r.admin1, r.country].filter(Boolean).join(', '), lat: r.latitude, lon: r.longitude }));
}

const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const CLOUD = 'M7 18a4 4 0 0 1-.4-8A5.500 5.500 0 0 1 17.200 9.600 4.200 4.200 0 0 1 17 18z', HIGH = 'M7 15a4 4 0 0 1-.4-8A5.500 5.500 0 0 1 17.200 6.600 4.200 4.200 0 0 1 17 15z';
const DRAW = {
  sun: svg('<circle cx="12" cy="12" r="4.200"/><path d="M12 3v1.800M12 19.200V21M3 12h1.800M19.200 12H21M5.600 5.600l1.300 1.300M17.100 17.100l1.300 1.300M5.600 18.400l1.300-1.300M17.100 6.900l1.300-1.300"/>'),
  moon: svg('<path d="M19 14.500A7.500 7.500 0 0 1 9.500 5a7.500 7.500 0 1 0 9.500 9.500z"/>'),
  cloud: svg(`<path d="${CLOUD}"/>`),
  partly: svg(`<path d="${CLOUD}"/><path d="M8.500 6.500A3.500 3.500 0 0 1 14 5M9 2.500v.8M5 4.500l.6.6M14.500 2.800l-.4.7"/>`),
  fog: svg('<path d="M5 9h14M4 13h11M18 13h2M6 17h12"/>'),
  rain: svg(`<path d="${HIGH}M9 18l-.8 2M13 18l-.8 2M17 18l-.8 2"/>`),
  snow: svg(`<path d="${HIGH}M9 19h.01M12.500 20.500h.01M16 19h.01" stroke-width="2"/>`),
  storm: svg(`<path d="${HIGH}M12.500 15l-2 3h3l-2 3"/>`),
};
export function describe(code, isDay = 1) {
  if (code === 0) return [isDay ? 'sun' : 'moon', isDay ? 'Ensoleillé' : 'Ciel dégagé'];
  if (code === 1) return [isDay ? 'sun' : 'moon', 'Peu nuageux'];
  if (code === 2) return ['partly', 'Éclaircies'];
  if (code === 3) return ['cloud', 'Couvert'];
  if (code <= 48) return ['fog', 'Brouillard'];
  if (code <= 57) return ['rain', 'Bruine'];
  if (code <= 67) return ['rain', 'Pluie'];
  if (code <= 77) return ['snow', 'Neige'];
  if (code <= 82) return ['rain', 'Averses'];
  if (code <= 86) return ['snow', 'Averses de neige'];
  return ['storm', 'Orage'];
}
export const weatherIcon = (code, isDay) => DRAW[describe(code, isDay)[0]];

// Les prochaines heures à partir de l'heure en cours du lieu.
export function nextHours(data, count = 12) {
  const from = Math.max(0, data.hourly.time.findIndex(t => t.slice(0, 13) === data.current.time.slice(0, 13)));
  return data.hourly.time.slice(from, from + count).map((t, i) => ({
    hour: `${Number(t.slice(11, 13))} h`, temp: Math.round(data.hourly.temperature_2m[from + i]), code: data.hourly.weather_code[from + i],
    isDay: data.hourly.is_day[from + i], rain: data.hourly.precipitation_probability[from + i] ?? 0,
  }));
}
