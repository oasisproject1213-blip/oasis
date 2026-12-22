/* CYBER CITY: Classic NEON DRIVE (cyber-city.html = play.html + graphics guard; play.html is never modified) is the city since 2026-12-22. HALCYON is retired (halcyon.html, unlinked).
   The id stays neon-city so saves and OASIS Credits carry over. OASIS CITY 1 takes over this entry when it is better than Classic. */
OASIS.registerWorld({
  id: 'neon-city', order: 0, name: 'CYBER CITY', status: 'playable',
  entry: 'worlds/neon-city/cyber-city.html',
  districts: ['worlds/neon-city/cyber-city.html', 'worlds/neon-district/index.html'],
  classic: 'worlds/neon-city/cyber-city.html',
  genre: 'Open world · Driving · Cyberpunk',
  tagline: 'NEON DRIVE, the game that started OASIS. 353 vehicles, one city, and police who are watching.',
  features: ['353 vehicles: cars, bikes, trucks, helicopters, planes and boats', 'Drive, walk, fly and sail around one big city', 'Police, races, shops and a car market', 'A harbour, an airfield and a metro', 'Cash you earn converts to OASIS Credits'],
  palette: ['#0a0618', '#38f2ff', '#ff3fd2'],
  art: OASIS.art.neonCity
});
