# TGV Times

A station board for direct high-speed trains in France: departures, arrivals, delays, and a
search by train number.

Live: https://tgvtimes.gauthierkelly.com

## How it works

- `public/` holds the page (plain HTML, CSS and JavaScript). Cloudflare serves it as static files.
- `src/worker.js` is a Cloudflare Worker. It answers `/api/stations` and `/api/journeys`.
- The Worker calls the [Navitia SNCF API](https://doc.navitia.io/) with a secret key. The browser
  never gets the key.
- The Worker accepts only the stations in `src/stations.js`, and it caches each answer for 60 s.
- `src/journeys.js` turns Navitia journeys into board rows. A train is high-speed when its
  physical mode is `LongDistanceTrain`. The operator comes from the network and company names.

Both parts fit in the Cloudflare free plan: static files are free, and the Worker runs only for
`/api/*`.

## Data source

Navitia ended its free plan in 2026. The app uses an old free key. If that key stops, the API
answers with an error and the board shows "The train data service did not answer". Then shut the
app down, or move it to the SNCF open data (https://ressources.data.sncf.com).

## Commands

```sh
npm install
npm test          # unit tests, no network
npm run dev       # local server on port 8789 (needs SNCF_API_KEY in .dev.vars)
npm run deploy    # wrangler deploy
```

Set the key once: `wrangler secret put SNCF_API_KEY`. The value is in Bitwarden Secrets Manager.

## Add a station

1. Find its ID: `GET https://api.navitia.io/v1/coverage/sncf/places?q=<name>&type[]=stop_area`.
2. Add it to `src/stations.js` with its direct links, in both directions.
3. Run `npm test`, then `npm run deploy`.

## License

MIT
