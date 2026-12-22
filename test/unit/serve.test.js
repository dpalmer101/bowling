import assert from 'node:assert/strict';
import { request } from 'node:http';
import { after, before, test } from 'node:test';
import { serve } from '../../tools/serve.js';

let server;
before(async () => { server = await serve(); });
after(() => server.close());

// fetch() normalises "../", so traversal needs a raw request.
const get = path => new Promise((ok, fail) => {
  request({ port: server.address().port, host: '127.0.0.1', path, agent: false }, res => {
    let body = '';
    res.on('data', d => { body += d; }).on('end', () => ok({ status: res.statusCode, type: res.headers['content-type'], body }));
  }).on('error', fail).end();
});

test('serves the page at the root', async () => {
  const r = await get('/');
  assert.equal(r.status, 200);
  assert.match(r.type, /text\/html/);
  assert.match(r.body, /<title>Bowling<\/title>/);
});

test('serves modules with a JavaScript type', async () => {
  assert.match((await get('/js/main.js')).type, /text\/javascript/);
});

test('returns 404 for missing files', async () => {
  assert.equal((await get('/nope.js')).status, 404);
});

test('does not serve files outside the site', async () => {
  for (const path of ['/../package.json', '/%2e%2e/package.json', '/..%2fpackage.json', '/%00', '/%zz']) {
    assert.equal((await get(path)).status, 404, path);
  }
});
