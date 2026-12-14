// Turns Navitia journeys into the rows of the board. No network here, so the tests can run it.

const HIGH_SPEED = 'physical_mode:LongDistanceTrain';

/** "20261214T062000" to minutes since 1970, with the wall-clock time read as UTC. */
function minutes(t) {
  return Date.UTC(+t.slice(0, 4), +t.slice(4, 6) - 1, +t.slice(6, 8), +t.slice(9, 11), +t.slice(11, 13)) / 60000;
}

/** The operator of a train. The API has no field for it, so the network and company names decide. */
export function provider(info) {
  const network = (info.network ?? '').toLowerCase();
  const company = (info.company ?? '').toLowerCase();
  if (network.includes('ouigo')) return 'OUIGO';
  if (network.includes('eurostar') || company.includes('eurostar')) return 'Eurostar';
  if (network.includes('lyria') || company.includes('lyria')) return 'TGV Lyria';
  if (network.includes('alleo') || company.includes('deutsche bahn')) return 'DB SNCF';
  if (network.includes('trenitalia') || company.includes('trenitalia')) return 'Trenitalia';
  if (network.includes('renfe') || company.includes('renfe')) return 'Renfe';
  if (company.includes('sncf')) return 'TGV INOUI';
  return info.company || info.network || 'Other';
}

/** One row for each direct high-speed train. Other journeys (changes, local trains) give no row. */
export function toRows(journeys) {
  const rows = [];
  for (const journey of journeys) {
    const trains = (journey.sections ?? []).filter((s) => s.type === 'public_transport');
    if (trains.length !== 1) continue;
    const train = trains[0];
    const info = train.display_informations ?? {};
    const highSpeed = (train.links ?? []).some((l) => l.type === 'physical_mode' && l.id === HIGH_SPEED);
    if (!highSpeed || /intercit/i.test(info.network ?? '')) continue;
    const departure = train.departure_date_time;
    const arrival = train.arrival_date_time;
    const delay = (base, actual) => (base && actual ? minutes(actual) - minutes(base) : 0);
    rows.push({
      departure,
      arrival,
      provider: provider(info),
      train: info.trip_short_name || info.headsign || '',
      from: train.from?.stop_point?.name ?? train.from?.name ?? '',
      to: train.to?.stop_point?.name ?? train.to?.name ?? '',
      duration: minutes(arrival) - minutes(departure),
      departureDelay: delay(train.base_departure_date_time, departure),
      arrivalDelay: delay(train.base_arrival_date_time, arrival),
    });
  }
  return rows;
}

/** Where the next page starts: one minute after the last departure. Null if there is no journey. */
export function nextStart(journeys) {
  // The list is not always in time order, so take the latest departure.
  const last = journeys.map((j) => j.departure_date_time).sort().at(-1);
  if (!last) return null;
  const d = new Date((minutes(last) + 1) * 60000).toISOString();
  return `${d.slice(0, 10)}T${d.slice(11, 16)}`;
}
