/*
 * The player's character: the supplied picture, breathing and shifting its weight very slightly.
 * It is drawn as thin strips that are each nudged a little, so none of the picture is repainted.
 */
(function (G) {
  'use strict';
  const BREATH = 3.8; // seconds per breath
  const SWAY = 7.4; // seconds per slow shift of weight
  const STRIPS = 48;
  // Down the body, as parts of its height: the shoulders rise with a breath, the waist stays put.
  const SHOULDERS = 0.2, CHEST = 0.27, WAIST = 0.47;

  const smooth = (v) => v * v * (3 - 2 * v);
  const lifted = (v) => (v <= SHOULDERS ? 1 : v >= WAIST ? 0 : smooth((WAIST - v) / (WAIST - SHOULDERS)));

  /*
   * Stands the character on (x, y), `tall` high, in the context's own units.
   * t: seconds, which drives the breathing.
   */
  function draw(ctx, x, y, tall, t) {
    const source = G.ART.get('hero');
    if (!source) return;
    // Worked out in screen pixels, so that the strips meet exactly.
    const m = ctx.getTransform();
    const h = Math.round(tall * m.d), w = Math.round((h * source.width) / source.height);
    const picture = G.ART.fitted('hero', w, h);
    const left = m.a * x + m.e - w / 2, top = m.d * y + m.f - h;

    const breath = (1 - Math.cos((t * 2 * Math.PI) / BREATH)) / 2;
    const lean = Math.sin((t * 2 * Math.PI) / SWAY) * 0.004 * h;
    const rise = (v) => Math.round(top + v * h - breath * 0.006 * h * lifted(v));

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (let i = 0; i < STRIPS; i++) {
      const from = Math.round((i * h) / STRIPS), to = Math.round(((i + 1) * h) / STRIPS);
      const mid = (from + to) / 2 / h;
      const wide = w * (1 + breath * 0.016 * Math.exp(-(((mid - CHEST) / 0.07) ** 2)));
      const y0 = rise(from / h);
      // Feet stay planted: the higher the strip, the more it sways.
      ctx.drawImage(picture, 0, from, w, to - from, left - (wide - w) / 2 + lean * (1 - mid), y0, wide, rise(to / h) - y0);
    }
    ctx.restore();
  }

  G.HERO = { draw };
})(window.G);
