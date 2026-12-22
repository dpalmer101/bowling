import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { launch } from '../../tools/chrome.js';
import { serve } from '../../tools/serve.js';

let server, page;
before(async () => {
  server = await serve();
  page = await launch();
});
after(async () => {
  await page?.close();
  server?.close();
});

test('loads without errors and shows the copyright line', async () => {
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.until("document.documentElement.dataset.ready === 'true'");
  assert.match(await page.evaluate('document.body.innerText'), /© 2026 Dan Palmer/);
  assert.deepEqual(page.errors, []);
});
