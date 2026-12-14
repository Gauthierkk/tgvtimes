// The page: reads the filters, asks /api/journeys for each route, and draws the board.
const form = document.getElementById('filters');
const f = form.elements;
const message = document.getElementById('message');
const table = document.getElementById('board');
const stats = document.getElementById('stats');
const title = document.getElementById('title');
const MAX_PAGES = 4; // a train number search reads one day of each route
const PAGE_SIZE = 25; // large pages mean fewer calls to the train data service (its quota counts calls)
let stations = {};
let run = 0;

/** Now in Paris as { date: 'YYYY-MM-DD', time: 'HH:MM' }, moved by a number of days. */
function paris(offsetDays = 0) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(Date.now() + offsetDays * 86400000));
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

function options(select, values) {
  select.replaceChildren(...values.map((v) => new Option(v)));
}

async function api(path, params) {
  const res = await fetch(`${path}?${new URLSearchParams(params)}`);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `error ${res.status}`);
  return body;
}

/** Runs the tasks, four at a time, and returns their results in order. */
async function pool(tasks) {
  const results = [];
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

const clock = (t) => `${t.slice(9, 11)}:${t.slice(11, 13)}`;
const day = (t) => `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}`;
const delayed = (r) => r.departureDelay > 5 || r.arrivalDelay > 5;

function draw(rows, heading, note) {
  title.textContent = heading;
  message.textContent = note;
  table.hidden = stats.hidden = rows.length === 0;
  table.tBodies[0].replaceChildren(
    ...rows.map((r) => {
      const tr = document.createElement('tr');
      if (delayed(r)) tr.className = 'delayed';
      const cells = [
        day(r.departure), r.provider, r.train, r.from, r.to, clock(r.departure), clock(r.arrival),
        `${Math.floor(r.duration / 60)}h${String(r.duration % 60).padStart(2, '0')}`,
        r.departureDelay, r.arrivalDelay, delayed(r) ? 'Delayed' : 'On Time',
      ];
      tr.append(...cells.map((c) => Object.assign(document.createElement('td'), { textContent: c })));
      return tr;
    }),
  );
  if (!rows.length) return;
  const late = rows.filter(delayed).length;
  document.getElementById('stat-delayed').textContent = late;
  document.getElementById('stat-ontime').textContent = rows.length - late;
  const mean = rows.reduce((sum, r) => sum + r.arrivalDelay, 0) / rows.length;
  document.getElementById('stat-delay').textContent = `${Math.round(mean)} min`;
}

/** All trains of one route on one day, for the train number search. */
async function wholeDay(from, to, date) {
  const rows = [];
  let time = '00:00';
  for (let page = 0; page < MAX_PAGES; page++) {
    const body = await api('/api/journeys', { from, to, date, time, count: PAGE_SIZE });
    rows.push(...body.rows.filter((r) => day(r.departure) === date));
    if (!body.next || !body.next.startsWith(date)) break;
    time = body.next.slice(11);
  }
  return rows;
}

async function search() {
  const mine = ++run;
  const mode = f.mode.value;
  const date = f.date.value;
  const provider = f.provider.value;
  let rows, heading, sortBy = 'departure';
  if (mode === 'train' && !f.number.value.trim()) return draw([], '', 'Enter a train number to search.');
  draw([], '', 'Loading train schedules...');
  try {
    if (mode === 'board') {
      const station = f.station.value;
      const arrivals = f.type.value === 'arrivals';
      const others = f.other.value === 'All' ? stations[station] : [f.other.value];
      const pages = await pool(others.map((other) => () =>
        api('/api/journeys', {
          from: arrivals ? other : station, to: arrivals ? station : other, date, time: f.time.value || '00:00', count: f.count.value,
        })));
      rows = pages.flatMap((p) => p.rows);
      sortBy = arrivals ? 'arrival' : 'departure';
      const link = f.other.value === 'All' ? '' : ` ${arrivals ? 'from' : 'to'} ${f.other.value}`;
      heading = `${station} - ${arrivals ? 'Arrivals' : 'Departures'}${link}`;
    } else {
      const number = f.number.value.trim().toUpperCase();
      const routes = Object.entries(stations).flatMap(([from, list]) => list.map((to) => [from, to]));
      const found = await pool(routes.map(([from, to]) => () => wholeDay(from, to, date)));
      rows = found.flat().filter((r) => r.train.toUpperCase().includes(number));
      heading = `Train Number: ${number}`;
    }
  } catch (e) {
    if (mine === run) draw([], '', `Error: ${e.message} Try again in a minute.`);
    return;
  }
  if (mine !== run) return; // a newer search started
  if (provider !== 'All') rows = rows.filter((r) => r.provider === provider);
  rows.sort((a, b) => a[sortBy].localeCompare(b[sortBy]));
  const when = new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  draw(rows, heading, rows.length ? `${rows.length} direct high-speed train(s) on ${when}` : 'No direct high-speed trains found.');
}

function syncForm() {
  const mode = f.mode.value;
  for (const el of form.querySelectorAll('[data-mode]')) el.hidden = el.dataset.mode !== mode;
  const keep = f.other.value;
  options(f.other, ['All', ...(stations[f.station.value] ?? [])]);
  if ([...f.other.options].some((o) => o.value === keep)) f.other.value = keep;
  document.getElementById('other-label').textContent = f.type.value === 'arrivals' ? 'Origin' : 'Destination';
}

form.addEventListener('submit', (e) => { e.preventDefault(); search(); });
form.addEventListener('change', (e) => {
  syncForm();
  // The board reloads on each change. A train number search costs many requests, so it waits for the button.
  if (f.mode.value === 'board' && e.target.name !== 'number') search();
  else if (e.target.name === 'mode') draw([], '', '');
});

const now = paris();
f.date.value = f.date.min = now.date;
f.date.max = paris(60).date;
f.time.value = `${now.time.slice(0, 3)}${String(Math.floor(+now.time.slice(3) / 5) * 5).padStart(2, '0')}`;
try {
  stations = (await api('/api/stations', {})).stations;
  options(f.station, Object.keys(stations));
  f.station.value = 'Marseille Saint-Charles';
  syncForm();
  search();
} catch (e) {
  draw([], '', `Error: ${e.message}`);
}
