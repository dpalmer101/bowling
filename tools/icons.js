// Redraws the PNG icons from icon.svg, because phones do not accept SVG for Home Screen icons.
import { fileURLToPath } from 'node:url';
import { launch } from './chrome.js';
import { serve } from './serve.js';

const server = await serve();
for (const size of [180, 192, 512]) {
  const page = await launch({ width: size, height: size });
  await page.goto(`http://127.0.0.1:${server.address().port}/icons/icon.svg`);
  await page.screenshot(fileURLToPath(new URL(`../site/icons/icon-${size}.png`, import.meta.url)));
  await page.close();
}
server.close();
