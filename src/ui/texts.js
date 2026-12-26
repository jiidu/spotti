// Texts that are chosen in code. The fixed ones are in index.html.

export const BAIL_REASONS = {
  rail: 'Kaide tuli vastaan',
  stairs: 'Portaat tuli vastaan',
  flip: 'Flippi jäi kesken',
  angle: 'Lauta jäi vinoon',
  balance: 'Tasapaino petti',
  void: 'Tyhjyys kutsui',
};

export const QUALITY_LABELS = { clean: 'Puhdas', ok: 'Ländätty', sketchy: 'Niukin naukin' };

export const CONNECTION_ERRORS = {
  badRoom: 'Spotin koodissa on 3–12 kirjainta tai numeroa.',
  full: 'Spotti on täynnä.',
  closed: 'Palvelimeen ei saada yhteyttä. Voit skeitata yksin.',
};

export const CAMERA_LABELS = {
  director: 'Ohjaaja',
  follow: 'Seuraa',
  side: 'Sivu',
  fisheye: 'Kalansilmä',
  stairs: 'Portaiden alta',
  rail: 'Kaide',
  drone: 'Yläilma',
  free: 'Vapaa',
};

export const speedLabel = (speed) =>
  speed === 'director' ? 'Ohjaaja' : `${String(speed).replace('.', ',')}×`;

export const clipTitle = (clip) =>
  clip.landed ? clip.title : `Kaatui: ${BAIL_REASONS[clip.reason] ?? 'tuntematon syy'}`;

export const formatPoints = (points) => `${points.toLocaleString('fi-FI')} p`;

export const formatSeconds = (seconds) => `${seconds.toFixed(2).replace('.', ',')} s`;
