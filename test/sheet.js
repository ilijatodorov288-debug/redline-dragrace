// Renders cars onto one sheet: node test/sheet.js out.png [ids,comma,separated] [columns]
const { chromium } = require('playwright');
const serve = require('./serve');
const [out, list, cols, look] = process.argv.slice(2);
(async () => {
  const { srv, url } = await serve();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url + 'test/sheet.html');
  await page.evaluate(([list, cols, look]) => window.sheet(list, cols, look), [list || '', Number(cols) || 3, look ? JSON.parse(look) : {}]);
  await page.screenshot({ path: out, fullPage: true });
  if (errors.length) console.log(errors);
  await browser.close(); srv.close();
})();
