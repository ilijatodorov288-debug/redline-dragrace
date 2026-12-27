// Touch helpers: pull a card off a parts list and sweep the picture until the spot lights up.
module.exports = async function dragger(page) {
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [at] : [] });
  const centre = (sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel);
  const glide = async (from, to, steps = 8) => {
    for (let i = 1; i <= steps; i++) await touch('touchMove', { x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps });
  };
  // Returns whether a drop spot was found; `over` is called while the part hovers on it.
  async function dragOnto(card, picture, over) {
    await page.locator(card).scrollIntoViewIfNeeded();
    const from = await centre(card);
    await touch('touchStart', from);
    const measure = () => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, picture);
    // Pulling the card out grows the picture to fill the screen, so measure it after that.
    await glide(from, { x: from.x + 40, y: from.y });
    await page.waitForTimeout(150);
    const box = await measure();
    await glide({ x: from.x + 40, y: from.y }, { x: from.x, y: box.y + 20 });
    for (let j = 1; j <= 9; j++) {
      for (let i = 1; i <= 9; i++) {
        await touch('touchMove', { x: box.x + (box.w * i) / 10, y: box.y + (box.h * j) / 10 });
        // Moves are delivered with the next frame: wait for it before looking.
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r))));
        if (await page.evaluate(() => !!document.querySelector('.ghost.over'))) {
          if (over) await over();
          await touch('touchEnd');
          await page.waitForTimeout(250);
          return true;
        }
      }
    }
    await touch('touchEnd');
    return false;
  }
  return { cdp, touch, centre, glide, dragOnto };
};
