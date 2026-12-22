/* NEON CITY · first OASIS world. Since 2026-11-29 one card for every cyberpunk district:
   Halcyon Ward (index.html), The Megacity (../neon-district/index.html) and Classic NEON DRIVE (play.html, untouched).
   The district picker is districts.html. */
OASIS.registerWorld({
  id: 'neon-city', order: 0, name: 'NEON CITY', status: 'playable',
  entry: 'worlds/neon-city/districts.html',
  districts: ['worlds/neon-city/index.html', 'worlds/neon-district/index.html'],
  classic: 'worlds/neon-city/play.html',     // the original NEON DRIVE V26a, still playable
  genre: 'Open world · Driving · Cyberpunk',
  tagline: 'Rain, neon and a city that remembers you. Two districts: the Halcyon Ward and the endless Megacity.',
  features: ['Two districts: the Halcyon Ward and a procedural Megacity where every seed is a new city', 'Walk or drive anywhere: seamless first-person and cockpit views', 'The VEYRA R in the Megacity: drift, nitro, hover mode and four cameras', 'Characters who remember your name, your favours and your crashes', 'Jobs, races and deliveries that pay OASIS Credits', 'Rain, wet reflections, lightning and living traffic'],
  palette: ['#0a0618', '#38f2ff', '#ff3fd2'],
  art: OASIS.art.neonCity
});
