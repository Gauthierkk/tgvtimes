import { ArrowRight, CircleCheck, Clock, OctagonAlert, Search, Timer, TrainFront, TriangleAlert } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { api, clock, day, duration, findTrain, isDelayed, loadBoard, paris, type Row, type Stations } from '@/lib/board';

const PROVIDERS = ['All', 'TGV INOUI', 'OUIGO', 'TGV Lyria', 'Eurostar', 'DB SNCF', 'Trenitalia', 'Renfe'];
const DOT: Record<string, string> = {
  'TGV INOUI': 'bg-rose-600', OUIGO: 'bg-fuchsia-500', 'TGV Lyria': 'bg-red-500', Eurostar: 'bg-yellow-400',
  'DB SNCF': 'bg-red-700', Trenitalia: 'bg-emerald-600', Renfe: 'bg-violet-600',
};

function Field({ label, children, className = '' }: { label: string; children: React.ReactNode; className?: string }) {
  return <div className={`flex min-w-0 flex-col gap-1.5 ${className}`}><Label className="text-xs text-muted-foreground">{label}</Label>{children}</div>;
}

function Pick({ value, onChange, options, label }: { value: string; onChange: (v: string) => void; options: string[]; label: string }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-full" aria-label={label}><SelectValue /></SelectTrigger>
      <SelectContent>{options.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
    </Select>
  );
}

function Stat({ label, value, icon: Icon, tone = '' }: { label: string; value: string; icon: typeof Clock; tone?: string }) {
  return (
    <Card size="sm">
      <CardContent className="flex items-center gap-3">
        <div className={`flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted ${tone}`}><Icon className="size-4" /></div>
        <div><div className="text-xs text-muted-foreground">{label}</div><div className="text-xl font-semibold tabular-nums">{value}</div></div>
      </CardContent>
    </Card>
  );
}

function Delay({ minutes }: { minutes: number }) {
  if (minutes <= 0) return <span className="text-muted-foreground">0</span>;
  return <span className={minutes > 5 ? 'font-medium text-amber-600 dark:text-amber-400' : ''}>+{minutes}</span>;
}

export default function App() {
  const start = useMemo(() => paris(), []);
  const [stations, setStations] = useState<Stations>({});
  const [mode, setMode] = useState('board');
  const [station, setStation] = useState('Marseille Saint-Charles');
  const [type, setType] = useState('departures');
  const [other, setOther] = useState('All');
  const [date, setDate] = useState(start.date);
  const [time, setTime] = useState(`${start.time.slice(0, 3)}${String(Math.floor(+start.time.slice(3) / 5) * 5).padStart(2, '0')}`);
  const [provider, setProvider] = useState('All');
  const [count, setCount] = useState('10');
  const [number, setNumber] = useState('');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [heading, setHeading] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const run = useRef(0);

  useEffect(() => {
    api<{ stations: Stations }>('/api/stations').then((body) => setStations(body.stations)).catch((e) => { setError(e.message); setLoading(false); });
  }, []);

  const arrivals = type === 'arrivals';
  const links = stations[station] ?? [];
  const otherValue = other === 'All' || links.includes(other) ? other : 'All';

  async function search(task: () => Promise<Row[]>, title: string) {
    const mine = ++run.current;
    setLoading(true);
    setError('');
    try {
      const found = await task();
      if (mine !== run.current) return; // a newer search started
      setRows(found);
      setHeading(title);
    } catch (e) {
      if (mine === run.current) { setRows(null); setError(`${e instanceof Error ? e.message : e} Try again in a minute.`); }
    } finally {
      if (mine === run.current) setLoading(false);
    }
  }

  // The board reloads on each change. A train number search costs many requests, so it waits for the button.
  useEffect(() => {
    if (mode !== 'board' || !stations[station] || !date) return;
    const link = otherValue === 'All' ? '' : ` ${arrivals ? 'from' : 'to'} ${otherValue}`;
    search(() => loadBoard(stations, { station, arrivals, other: otherValue, date, time, count }), `${station} · ${arrivals ? 'Arrivals' : 'Departures'}${link}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, stations, station, arrivals, otherValue, date, time, count]);

  function searchTrain(event: React.FormEvent) {
    event.preventDefault();
    const wanted = number.trim().toUpperCase();
    if (!wanted) { setRows(null); setNote('Enter a train number to search.'); return; }
    setNote('');
    search(() => findTrain(stations, wanted, date), `Train ${wanted}`);
  }

  const shown = useMemo(() => (rows ?? []).filter((r) => provider === 'All' || r.provider === provider), [rows, provider]);
  const late = shown.filter(isDelayed).length;
  const mean = shown.length ? Math.round(shown.reduce((sum, r) => sum + r.arrivalDelay, 0) / shown.length) : 0;
  const when = date ? new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '';
  const dateField = <Field label="Travel date"><Input type="date" value={date} min={start.date} max={paris(60).date} onChange={(e) => e.target.value && setDate(e.target.value)} /></Field>;
  const providerField = <Field label="Provider"><Pick label="Provider" value={provider} onChange={setProvider} options={PROVIDERS} /></Field>;

  return (
    <div className="min-h-svh bg-muted/40">
      <header className="border-b bg-background">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-4 sm:px-6">
          <div className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground"><TrainFront className="size-5" /></div>
          <div>
            <h1 className="text-base font-semibold leading-tight">High-Speed Rail Station Board</h1>
            <p className="text-xs text-muted-foreground">Direct high-speed trains in France. All times are Paris time.</p>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-6 sm:px-6">
        <Card>
          <CardContent className="flex flex-col gap-4">
            <Tabs value={mode} onValueChange={(v) => { run.current++; setMode(v); setRows(null); setNote(''); setError(''); setLoading(v === 'board'); }}>
              <TabsList>
                <TabsTrigger value="board">Station board</TabsTrigger>
                <TabsTrigger value="train">Train number</TabsTrigger>
              </TabsList>
            </Tabs>
            {mode === 'board' ? (
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-12">
                <Field label="Station" className="col-span-2 lg:col-span-3"><Pick label="Station" value={station} onChange={setStation} options={Object.keys(stations).length ? Object.keys(stations) : [station]} /></Field>
                <Field label="Show" className="col-span-2 lg:col-span-2">
                  <ToggleGroup type="single" variant="outline" value={type} onValueChange={(v) => v && setType(v)} className="w-full">
                    <ToggleGroupItem value="departures" className="flex-1">Departures</ToggleGroupItem>
                    <ToggleGroupItem value="arrivals" className="flex-1">Arrivals</ToggleGroupItem>
                  </ToggleGroup>
                </Field>
                <Field label={arrivals ? 'Origin' : 'Destination'} className="col-span-2 lg:col-span-3"><Pick label={arrivals ? 'Origin' : 'Destination'} value={otherValue} onChange={setOther} options={['All', ...links]} /></Field>
                <div className="lg:col-span-2">{dateField}</div>
                <Field label="After" className="lg:col-span-2"><Input type="time" step={300} value={time} onChange={(e) => setTime(e.target.value)} /></Field>
                <div className="lg:col-span-3">{providerField}</div>
                <Field label="Trains per route" className="lg:col-span-2"><Pick label="Trains per route" value={count} onChange={setCount} options={['5', '10', '25']} /></Field>
              </div>
            ) : (
              <form onSubmit={searchTrain} className="grid grid-cols-2 items-end gap-4 lg:grid-cols-12">
                <Field label="Train number" className="col-span-2 lg:col-span-3"><Input value={number} onChange={(e) => setNumber(e.target.value)} placeholder="e.g. 6611" maxLength={8} autoComplete="off" inputMode="numeric" /></Field>
                <div className="lg:col-span-3">{dateField}</div>
                <div className="lg:col-span-3">{providerField}</div>
                <Button type="submit" disabled={loading} className="col-span-2 lg:col-span-3"><Search />Search trains</Button>
              </form>
            )}
          </CardContent>
        </Card>

        {error && <Alert variant="destructive"><OctagonAlert /><AlertTitle>Could not load the trains</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}

        {rows && shown.length > 0 && (
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat label="Trains" value={String(shown.length)} icon={TrainFront} />
            <Stat label="On time" value={String(shown.length - late)} icon={CircleCheck} tone="text-emerald-600 dark:text-emerald-400" />
            <Stat label="Delayed" value={String(late)} icon={TriangleAlert} tone={late ? 'text-amber-600 dark:text-amber-400' : ''} />
            <Stat label="Average arrival delay" value={`${mean} min`} icon={Timer} />
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle>{loading ? 'Loading train schedules…' : heading || 'Train number search'}</CardTitle>
            <CardDescription>
              {loading ? (mode === 'train' ? 'This search reads every route. It can take a few seconds.' : when)
                : rows ? (shown.length ? `${shown.length} direct high-speed train${shown.length > 1 ? 's' : ''} on ${when}` : 'No direct high-speed trains found.')
                : note || 'Enter a train number, then select Search trains.'}
            </CardDescription>
          </CardHeader>
          {(loading || shown.length > 0) && (
            <CardContent>
              {loading ? (
                <div className="flex flex-col gap-2">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Departure</TableHead><TableHead>Arrival</TableHead><TableHead>Train</TableHead><TableHead>Route</TableHead>
                      <TableHead className="text-right">Duration</TableHead><TableHead className="text-right">Dep. delay</TableHead><TableHead className="text-right">Arr. delay</TableHead><TableHead className="text-right">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {shown.map((r) => (
                      <TableRow key={`${r.train}${r.departure}${r.from}${r.to}`}>
                        <TableCell><div className="text-base font-semibold tabular-nums">{clock(r.departure)}</div>{day(r.departure) !== date && <div className="text-xs text-muted-foreground">{day(r.departure)}</div>}</TableCell>
                        <TableCell className="text-base tabular-nums text-muted-foreground">{clock(r.arrival)}</TableCell>
                        <TableCell>
                          <div className="font-medium tabular-nums">{r.train}</div>
                          <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><span className={`size-2 rounded-full ${DOT[r.provider] ?? 'bg-muted-foreground'}`} aria-hidden />{r.provider}</div>
                        </TableCell>
                        <TableCell><div className="flex flex-wrap items-center gap-x-1.5">{r.from}<ArrowRight className="size-3.5 text-muted-foreground" />{r.to}</div></TableCell>
                        <TableCell className="text-right tabular-nums">{duration(r.duration)}</TableCell>
                        <TableCell className="text-right tabular-nums"><Delay minutes={r.departureDelay} /></TableCell>
                        <TableCell className="text-right tabular-nums"><Delay minutes={r.arrivalDelay} /></TableCell>
                        <TableCell className="text-right">
                          {isDelayed(r)
                            ? <Badge variant="outline" className="border-amber-500/50 text-amber-700 dark:text-amber-400"><TriangleAlert />Delayed</Badge>
                            : <Badge variant="outline" className="border-emerald-500/40 text-emerald-700 dark:text-emerald-400"><CircleCheck />On time</Badge>}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          )}
        </Card>
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Clock className="size-3.5" />Delays are in minutes. Train data: Navitia (SNCF).</p>
      </main>
    </div>
  );
}
