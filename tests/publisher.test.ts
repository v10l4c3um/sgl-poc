import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createPublisher } from '../src/publisher.js';
import { viewerOrigin, type Offer } from '../src/shared.js';

test('publisher matches valid offers and serves ordinary articles on invalid offers', async (t) => {
  let time = 0;
  const server = createPublisher(() => time).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address !== 'string');
  const origin = `http://127.0.0.1:${address.port}`;

  const offerResponse = await fetch(origin + '/api/sponsor-offers', {
    method: 'POST',
    headers: { Origin: viewerOrigin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ articlePath: '/articles/harbour' }),
  });
  assert.equal(offerResponse.status, 200);
  assert.equal(offerResponse.headers.get('cache-control'), 'no-store');
  assert.equal(offerResponse.headers.get('access-control-allow-origin'), viewerOrigin);
  const offer: Offer = await offerResponse.json();
  const query = '?sponsor_offer=' + offer.offerId;
  const matching = await fetch(origin + '/articles/harbour' + query);
  assert.equal(matching.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(matching.headers.get('cache-control'), 'no-store');
  assert.ok((await matching.text()).includes(`data-creative-id="${offer.creative.id}"`));

  const fallback = async (path: string) => {
    const response = await fetch(origin + path);
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /<h1>/);
    assert.doesNotMatch(html, /data-creative-id/);
  };
  await fallback('/articles/harbour');
  await fallback('/articles/harbour?sponsor_offer=missing');
  await fallback('/articles/library' + query);
  time = offer.expiresAt;
  await fallback('/articles/harbour' + query);
});
