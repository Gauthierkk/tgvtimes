// The stations the board knows, with their Navitia stop area and their direct high-speed links.
// The IDs come from /coverage/sncf/places (checked 2026-12-13). The API accepts only these.
const SNC = (uuid, kind = 'LMU') => `stop_area:SNC:FR::${kind}:${uuid}:`;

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
    id: 'stop_area:IDFM:73626',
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
