// Data access for the board: asks /api/journeys for each route.
export interface Row {
  departure: string; arrival: string; provider: string; train: string; from: string; to: string;
  duration: number; departureDelay: number; arrivalDelay: number;
}
export type Stations = Record<string, string[]>;

const MAX_PAGES = 4; // a train number search reads one day of each route
const PAGE_SIZE = 25; // large pages mean fewer calls to the train data service (its quota counts calls)

/** Now in Paris as { date: 'YYYY-MM-DD', time: 'HH:MM' }, moved by a number of days. */
export function paris(offsetDays = 0) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(Date.now() + offsetDays * 86400000));
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

export async function api<T>(path: string, params: Record<string, string | number> = {}): Promise<T> {
  const res = await fetch(`${path}?${new URLSearchParams(params as Record<string, string>)}`);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(res.status === 429 ? 'Too many requests.' : body.error ?? `error ${res.status}`);
  return body;
}

/** Runs the tasks, four at a time, and returns their results in order. */
async function pool<T>(tasks: (() => Promise<T>)[]) {
  const results: T[] = [];
  let next = 0;
  const worker = async () => {
    while (next < tasks.length) {
      const i = next++;
      results[i] = await tasks[i]();
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, tasks.length) }, worker));
  return results;
}

export const clock = (t: string) => `${t.slice(9, 11)}:${t.slice(11, 13)}`;
export const day = (t: string) => `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}`;
export const isDelayed = (r: Row) => r.departureDelay > 5 || r.arrivalDelay > 5;
export const duration = (minutes: number) => `${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, '0')}`;

type Page = { rows: Row[]; next: string | null };

/** The board of one station: one request for each route. */
export async function loadBoard(stations: Stations, q: { station: string; arrivals: boolean; other: string; date: string; time: string; count: string }) {
  const others = q.other === 'All' ? stations[q.station] ?? [] : [q.other];
  const pages = await pool(others.map((other) => () =>
    api<Page>('/api/journeys', { from: q.arrivals ? other : q.station, to: q.arrivals ? q.station : other, date: q.date, time: q.time || '00:00', count: q.count })));
  const key = q.arrivals ? 'arrival' : 'departure';
  return pages.flatMap((p) => p.rows).sort((a, b) => a[key].localeCompare(b[key]));
}

/** All trains of one route on one day. */
async function wholeDay(from: string, to: string, date: string) {
  const rows: Row[] = [];
  let time = '00:00';
  for (let page = 0; page < MAX_PAGES; page++) {
    const body = await api<Page>('/api/journeys', { from, to, date, time, count: PAGE_SIZE });
    rows.push(...body.rows.filter((r) => day(r.departure) === date));
    if (!body.next || !body.next.startsWith(date)) break;
    time = body.next.slice(11);
  }
  return rows;
}

/** A train number search reads one day of every route. */
export async function findTrain(stations: Stations, number: string, date: string) {
  const routes = Object.entries(stations).flatMap(([from, list]) => list.map((to) => [from, to] as const));
  const found = await pool(routes.map(([from, to]) => () => wholeDay(from, to, date)));
  return found.flat().filter((r) => r.train.toUpperCase().includes(number)).sort((a, b) => a.departure.localeCompare(b.departure));
}
