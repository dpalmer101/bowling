import assert from 'node:assert/strict';
import { after, afterEach, before } from 'node:test';
import { launch } from '../../tools/chrome.js';
import { serve } from '../../tools/serve.js';

// Starts a server and Chrome for a test file. `open` loads the page, with saved data cleared unless told otherwise.
export function browser(options = { touch: true }) {
  let server, page;
  before(async () => {
    server = await serve();
    page = await launch(options);
  });
  after(async () => {
    await page?.close();
    server?.close();
  });
  afterEach(() => assert.deepEqual(page.errors, []));

  const open = async ({ keep = false } = {}) => {
    const url = `http://127.0.0.1:${server.address().port}/`;
    const ready = "document.documentElement.dataset.ready === 'true'";
    await page.goto(url);
    if (!keep) {
      await page.evaluate('localStorage.clear()');
      await page.goto(url);
    }
    await page.until(ready);
  };
  return { page: () => page, open };
}
