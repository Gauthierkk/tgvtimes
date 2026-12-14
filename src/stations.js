// The stations the board knows, with their Navitia stop point and their direct high-speed links.
// A stop point (the train platforms) is used, not the stop area (the whole station). The trains are the
// same, but an answer for a stop area is 4 to 5 times larger: it lists every line of the station for
// each journey. Checked on all routes on 2026-12-14. Each station has one stop point for these trains.
const SNC = (uuid, kind = 'LMU') => `stop_point:SNC:VSP:FR::${kind}:${uuid}:`;

export const STATIONS = {
  'Bordeaux': { id: SNC('730a5a90-cb0a-11e8-8bfa-f784c1c7c611'), connections: ['Paris Montparnasse'] },
  'Paris Montparnasse': { id: SNC('95203eb0-cb0a-11e8-8bfa-f784c1c7c611'), connections: ['Bordeaux'] },
  'Aix-en-Provence TGV': {
    id: SNC('7dfc7a50-cb0a-11e8-8bfa-f784c1c7c611'),
    connections: ['Paris Gare de Lyon', 'Lyon Part-Dieu', 'Marseille Saint-Charles'],
  },
  'Marseille Saint-Charles': {
    id: SNC('8d630b30-cb0a-11e8-8bfa-f784c1c7c611'),
    connections: ['Paris Gare de Lyon', 'Lyon Part-Dieu', 'Aix-en-Provence TGV'],
  },
  'Paris Gare de Lyon': {
    id: SNC('6451bcf0-cb0a-11e8-8bfa-f784c1c7c611'),
    connections: ['Aix-en-Provence TGV', 'Lyon Part-Dieu', 'Marseille Saint-Charles'],
  },
  'Lyon Part-Dieu': {
    id: SNC('6af3bc70-cb0a-11e8-8bfa-f784c1c7c611'),
    connections: ['Aix-en-Provence TGV', 'Paris Gare de Lyon', 'Marseille Saint-Charles'],
  },
  "Paris Gare de l'Est": { id: SNC('6cbbab30-cb0a-11e8-8bfa-f784c1c7c611'), connections: ['Metz'] },
  'Metz': { id: SNC('67f856c0-cb0a-11e8-8bfa-f784c1c7c611'), connections: ["Paris Gare de l'Est"] },
  'Paris Gare du Nord': { id: SNC('ab071640-cb0a-11e8-8bfa-f784c1c7c611'), connections: ['London St Pancras'] },
  'London St Pancras': {
    id: SNC('72ac91c0-3a69-11e9-8417-bb1d8a705241', 'LMO'),
    connections: ['Paris Gare du Nord'],
  },
};
