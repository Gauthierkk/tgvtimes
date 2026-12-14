// The API of the board. The pages in public/ are static files; only /api/* runs this code.
// It keeps the Navitia key secret and lets the browser ask only for the stations in stations.js.
import { nextStart, toRows } from './journeys.js';
import { STATIONS } from './stations.js';

const NAVITIA = 'https://api.navitia.io/v1/coverage/sncf/journeys';
const COUNTS = ['5', '10', '25'];
const CACHE_SECONDS = 60; // today and tomorrow: delays change
const CACHE_SECONDS_LATER = 600; // later days: the timetable only

const json = (body, status = 200, cache = 'no-store') =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache, 'x-content-type-options': 'nosniff' },
  });

/** Today in Paris as YYYY-MM-DD, moved by a number of days. */
function parisDay(offsetDays = 0) {
  const now = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(now);
}

/** Reads and checks the query. Returns { error } or the checked values. */
export function readQuery(params) {
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const date = params.get('date') ?? '';
  const time = params.get('time') ?? '00:00';
  const count = params.get('count') ?? '10';
  if (!Object.hasOwn(STATIONS, from) || !Object.hasOwn(STATIONS, to)) return { error: 'unknown station' };
  if (!STATIONS[from].connections.includes(to)) return { error: 'no direct link between these stations' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < parisDay(-1) || date > parisDay(61)) return { error: 'date out of range' };
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return { error: 'bad time' };
  if (!COUNTS.includes(count)) return { error: 'bad count' };
  return { from, to, date, time, count };
}

async function journeys(q, env) {
  const url = new URL(NAVITIA);
  url.searchParams.set('from', STATIONS[q.from].id);
  url.searchParams.set('to', STATIONS[q.to].id);
  url.searchParams.set('datetime', `${q.date.replaceAll('-', '')}T${q.time.replace(':', '')}00`);
  url.searchParams.set('count', q.count);
  url.searchParams.set('max_nb_transfers', '0');
  url.searchParams.set('data_freshness', 'realtime');
  url.searchParams.set('disable_geojson', 'true');
  const res = await fetch(url, { headers: { authorization: env.SNCF_API_KEY }, signal: AbortSignal.timeout(15000) });
  // Navitia answers 404 "no_solution" when no train runs. That is an empty board, not an error.
  if (res.status === 404) return json({ rows: [], next: null }, 200, `public, max-age=${q.date > parisDay(1) ? CACHE_SECONDS_LATER : CACHE_SECONDS}`);
  if (!res.ok) {
    console.error(`navitia ${res.status} for ${q.from} > ${q.to}`);
    return json({ error: 'The train data service did not answer.' }, 502);
  }
  const list = (await res.json()).journeys ?? [];
  return json({ rows: toRows(list), next: nextStart(list) }, 200, `public, max-age=${q.date > parisDay(1) ? CACHE_SECONDS_LATER : CACHE_SECONDS}`);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (request.method !== 'GET') return json({ error: 'method not allowed' }, 405);
    if (url.pathname === '/api/stations') {
      const stations = Object.fromEntries(Object.entries(STATIONS).map(([name, s]) => [name, s.connections]));
      return json({ stations }, 200, 'public, max-age=3600');
    }
    if (url.pathname !== '/api/journeys') return json({ error: 'not found' }, 404);
    const q = readQuery(url.searchParams);
    if (q.error) return json({ error: q.error }, 400);
    if (!env.SNCF_API_KEY) return json({ error: 'The server has no API key.' }, 500);

    // One cache entry for each checked query, so extra or reordered parameters cannot bypass it.
    const key = new Request(`${url.origin}/api/journeys?${new URLSearchParams(q)}`);
    const cache = caches.default;
    const hit = await cache.match(key);
    if (hit) return hit;
    try {
      const res = await journeys(q, env);
      if (res.ok) ctx.waitUntil(cache.put(key, res.clone()));
      return res;
    } catch (e) {
      console.error(e);
      return json({ error: 'The train data service did not answer.' }, 502);
    }
  },
};
