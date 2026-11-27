import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { escapeHtml, publisherOrigin, send, viewerOrigin, type Offer } from './shared.js';

import { createPilotHandler } from './pilot-publisher.js';

const articles = new Map([
  ['/articles/harbour', 'A new path around the harbour'],
  ['/articles/library', 'A new chapter for the library'],
]);
const creatives = [
  { id: 'bike-v1', title: 'Explore by bike', imageUrl: '/creative/bike-v1.svg', color: '#224e45', art: '<circle cx="38" cy="51" r="16"/><circle cx="102" cy="51" r="16"/><path d="M38 51l23-28 17 28H38m40 0 19-35 5 35M54 23h15m23-7h14"/>' },
  { id: 'books-v1', title: 'Find your next read', imageUrl: '/creative/books-v1.svg', color: '#593c6c', art: '<path d="M70 60V24Q50 8 25 20v36q25-9 45 4 20-13 45-4V20Q90 8 70 24"/>' },
];

export function createPublisher(now = Date.now) {
  const offers = new Map<string, { articlePath: string; offer: Offer }>();
  const handlePilot = createPilotHandler(now);
  let next = 0;
  return createServer(async (request, response) => {
    const url = new URL(request.url ?? '/', publisherOrigin);
    const { pathname } = url;
    if (pathname.startsWith('/pilot/') || (pathname === '/.well-known/sponsored-access' && request.method === 'GET')) {
      return handlePilot(request, response, url);
    }
    if (pathname === '/api/sponsor-offers') {
      response.setHeader('Cache-Control', 'no-store');
      response.setHeader('Vary', 'Origin');
      if (request.headers.origin !== viewerOrigin) return send(response, 403, 'text/plain');
      response.setHeader('Access-Control-Allow-Origin', viewerOrigin);
      if (request.method === 'OPTIONS') {
        response.setHeader('Access-Control-Allow-Methods', 'POST');
        response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        return send(response, 204, 'text/plain');
      }
      if (request.method !== 'POST') return send(response, 405, 'text/plain');
      let articlePath: unknown;
      try {
        let body = '';
        for await (const chunk of request) {
          body += chunk;
          if (body.length > 2048) {
            send(response, 413, 'text/plain');
            return;
          }
        }
        articlePath = JSON.parse(body)?.articlePath;
      } catch {
        return send(response, 400, 'text/plain');
      }
      if (typeof articlePath !== 'string' || !articles.has(articlePath)) {
        return send(response, 404, 'text/plain');
      }
      const time = now();
      for (const [id, entry] of offers) {
        if (entry.offer.expiresAt <= time) offers.delete(id);
      }
      const { id, title, imageUrl } = creatives[next];
      next = (next + 1) % creatives.length;
      const offer = { offerId: randomUUID(), expiresAt: time + 15 * 60_000, creative: { id, title, imageUrl } };
      offers.set(offer.offerId, { articlePath, offer });
      return send(response, 200, 'application/json', JSON.stringify(offer));
    }
    if (request.method !== 'GET') return send(response, 405, 'text/plain');
    const asset = creatives.find(({ imageUrl }) => imageUrl === pathname);
    if (asset) {
      return send(response, 200, 'image/svg+xml',
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 76" width="140" height="76"><rect width="140" height="76" rx="8" fill="${asset.color}"/><g fill="none" stroke="white" stroke-width="3" stroke-linejoin="round">${asset.art}</g></svg>`);
    }
    const title = articles.get(pathname);
    if (!title) return send(response, 404, 'text/plain', 'Article not found');
    const reference = url.searchParams.get('sponsor_offer');
    const entry = reference ? offers.get(reference) : undefined;
    const creative = entry?.articlePath === pathname && entry.offer.expiresAt > now()
      ? entry.offer.creative : undefined;
    if (url.searchParams.has('sponsor_offer')) {
      response.setHeader('Cache-Control', 'no-store');
      response.setHeader('Referrer-Policy', 'no-referrer');
    }
    return send(response, 200, 'text/html; charset=utf-8', `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>body{font:18px/1.6 system-ui;max-width:42rem;margin:4rem auto;padding:0 1.25rem;color:#172b28}aside{background:#edf4ee;padding:1rem;border-radius:10px;display:grid;gap:.4rem;justify-items:start}</style>
<header>Field Notes · Demo Publisher</header><main id="story"><h1>${escapeHtml(title)}</h1>
<p>Local reporting about places, people, and the work of making a neighbourhood.</p>
${creative ? `<aside data-creative-id="${creative.id}" aria-label="Sponsored"><small>Sponsored</small><strong>${escapeHtml(creative.title)}</strong><img src="${creative.imageUrl}" width="140" height="76" alt=""></aside>` : ''}
</main>
${url.searchParams.has('sponsor_offer') ? '<script>const articleUrl = new URL(location.href); articleUrl.searchParams.delete("sponsor_offer"); history.replaceState(null, "", articleUrl);</script>' : ''}
</html>`);
  });
}

export function startPublisher() {
  return createPublisher().listen(4174, '127.0.0.1', () => console.log(`Publisher: ${publisherOrigin}`));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) startPublisher();
