/*
 * The supplied pictures: highway scenery, the drag strip, the filling station, the pump, the dyno bay,
 * the parking lot and what moves on it, the dealership, the gauge cluster and its small dials, the
 * player's character and Mia's, and the race and drag tyres.
 * Loaded once at start; whatever draws them leaves them out until they arrive.
 */
(function (G) {
  'use strict';
  const NAMES = [
    'alpine-far', 'alpine-road', 'sunset-far', 'sunset-road', 'city-far', 'city-road',
    'strip-start', 'strip-mid', 'strip-finish', 'strip-out', 'strip-barrier',
    'station', 'pump', 'hero', 'hero-side', 'dyno-room', 'dyno-roll',
    'lot', 'palms', 'sea', 'bushes', 'mia', 'dealer',
    'dash-basic', 'dash-color', 'dash-parts', 'dial-fuel', 'needle-fuel', 'dial-boost', 'needle-boost',
    'tyre-race', 'tyre-drag',
  ];
  const KEEP = 8; // resized copies held at once

  const got = {};
  const sized = new Map();
  let loading = null;

  function load() {
    loading = loading || Promise.all(NAMES.map((name) => G.PHOTO.picture(`img/${name}.webp`)
      .then((img) => { got[name] = img; })
      .catch((e) => console.warn('picture not loaded:', name, e.message))));
    return loading;
  }

  // A picture resized to `w` x `h` device pixels, so that drawing it each frame is a plain copy.
  function fitted(name, w, h) {
    const src = got[name];
    if (!src) return null;
    const key = [name, w, h].join();
    let copy = sized.get(key);
    if (copy) sized.delete(key);
    else copy = G.PHOTO.shrink(src, w, h);
    sized.set(key, copy);
    if (sized.size > KEEP) {
      const [oldest, old] = sized.entries().next().value;
      old.width = old.height = 0; // hands the memory back at once on a phone
      sized.delete(oldest);
    }
    return copy;
  }

  G.ART = { load, fitted, get: (name) => got[name] || null };
})(window.G);
