// Renders engines to a sheet: node test/engines.js out.png '[["2jz",{}]]' [columns]
const { chromium } = require('playwright');
const serve = require('./serve');
const [out, list, cols] = process.argv.slice(2);
(async () => {
  const { srv, url } = await serve();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message + ' ' + e.stack));
  await page.goto(url + 'test/engines.html');
  await page.evaluate(([list, cols]) => window.shots(list, cols), [JSON.parse(list), Number(cols) || 2]);
  await page.screenshot({ path: out, fullPage: true });
  if (errors.length) console.log(errors);
  await browser.close(); srv.close();
})();
