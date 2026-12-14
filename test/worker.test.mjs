import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nextStart, provider, toRows } from '../worker/journeys.js';
import worker, { readQuery } from '../worker/worker.js';

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());

function journey({ dep = '20261214T062000', arr = '20261214T082200', baseArr = arr, mode = 'LongDistanceTrain', network = 'Sud-Est', sections = 1 } = {}) {
  const train = {
    type: 'public_transport',
    departure_date_time: dep, arrival_date_time: arr, base_departure_date_time: dep, base_arrival_date_time: baseArr,
    display_informations: { network, company: 'SNCF VOYAGEURS', trip_short_name: '6641', headsign: 'Lyon Perrache' },
    links: [{ type: 'physical_mode', id: `physical_mode:${mode}` }],
    from: { stop_point: { name: 'Paris Gare de Lyon' } }, to: { stop_point: { name: 'Lyon Part Dieu' } },
  };
  return { departure_date_time: dep, sections: [{ type: 'crow_fly' }, ...Array(sections).fill(train)] };
}

test('a direct high-speed train gives one row with its number, times and delay', () => {
  const [row] = toRows([journey({ arr: '20261214T083200', baseArr: '20261214T082200' })]);
  assert.equal(row.train, '6641');
  assert.equal(row.provider, 'TGV INOUI');
  assert.equal(row.duration, 132);
  assert.equal(row.departureDelay, 0);
  assert.equal(row.arrivalDelay, 10);
});

test('local trains, Intercites and journeys with a change give no row', () => {
  assert.equal(toRows([journey({ mode: 'LocalTrain' })]).length, 0);
  assert.equal(toRows([journey({ network: 'Intercités' })]).length, 0);
  assert.equal(toRows([journey({ sections: 2 })]).length, 0);
});

test('the operator comes from the network or the company', () => {
  assert.equal(provider({ network: 'OUIGO', company: 'SNCF VOYAGEURS' }), 'OUIGO');
  assert.equal(provider({ network: 'Eurostar', company: 'EUROSTAR' }), 'Eurostar');
  assert.equal(provider({ network: 'ALLEO', company: 'SNCF VOYAGEURS' }), 'DB SNCF');
  assert.equal(provider({ network: 'Atlantique', company: 'SNCF VOYAGEURS' }), 'TGV INOUI');
});

test('the next page starts one minute after the last departure, also across midnight', () => {
  assert.equal(nextStart([journey({ dep: '20261214T235900' })]), '2026-12-15T00:00');
  assert.equal(nextStart([]), null);
});

test('the query accepts only known stations with a direct link, a near date and a fixed count', () => {
  const q = (o) => readQuery(new URLSearchParams({ from: 'Metz', to: "Paris Gare de l'Est", date: today, ...o }));
  assert.equal(q({}).error, undefined);
  assert.ok(q({ from: 'stop_area:evil' }).error);
  assert.ok(q({ from: '__proto__' }).error);
  assert.ok(q({ to: 'Bordeaux' }).error);
  assert.ok(q({ date: '2020-01-01' }).error);
  assert.ok(q({ time: '25:00' }).error);
  assert.ok(q({ count: '1000' }).error);
});

test('the worker sends the key to Navitia, never to the browser, and caches by the checked query', async (t) => {
  const store = new Map();
  globalThis.caches = { default: { match: async (r) => store.get(r.url)?.clone(), put: async (r, res) => void store.set(r.url, res) } };
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push({ url: String(url), auth: init.headers.authorization });
    return Response.json({ journeys: [journey()] });
  });
  const pending = [];
  const ctx = { waitUntil: (p) => pending.push(p) };
  const env = { SNCF_API_KEY: 'secret-key' };
  const url = `https://x.test/api/journeys?from=Metz&to=${encodeURIComponent("Paris Gare de l'Est")}&date=${today}`;
  const res = await worker.fetch(new Request(url), env, ctx);
  const text = await res.text();
  assert.equal(res.status, 200);
  assert.equal(JSON.parse(text).rows.length, 1);
  assert.ok(!text.includes('secret-key'));
  assert.equal(calls[0].auth, 'secret-key');
  assert.ok(calls[0].url.startsWith('https://api.navitia.io/'));
  await Promise.all(pending);
  await worker.fetch(new Request(`${url}&junk=1`), env, ctx);
  assert.equal(calls.length, 1, 'the second request comes from the cache');
});

test('bad requests never reach Navitia', async (t) => {
  const fetched = t.mock.method(globalThis, 'fetch', async () => Response.json({}));
  const env = { SNCF_API_KEY: 'k' };
  assert.equal((await worker.fetch(new Request('https://x.test/api/journeys?from=a&to=b'), env, {})).status, 400);
  assert.equal((await worker.fetch(new Request('https://x.test/api/journeys', { method: 'POST' }), env, {})).status, 405);
  assert.equal((await worker.fetch(new Request('https://x.test/api/other'), env, {})).status, 404);
  assert.equal(fetched.mock.callCount(), 0);
});
