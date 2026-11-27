import { randomUUID } from 'node:crypto';
import { type IncomingMessage, type ServerResponse } from 'node:http';

import { pilotAdvertisers, pilotArticles, pilotCreativePaths, pilotMedia, renderPilotCreative } from './pilot-creatives.js';
import { escapeHtml, send } from './shared.js';

export function createPilotHandler(now: () => number) {
  const pilotGrants = new Map<string, Set<string>>();
  const pilotViews = new Set<string>();
  type ArticleKey = keyof typeof pilotArticles;
  type Creative = Pick<typeof pilotArticles[ArticleKey], 'format' | 'advertiser'>;
  const placements = new Map<string, {slug: ArticleKey; creative: Creative; expiresAt: number}>();
  const offerHeaders = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' };

  return async (request: IncomingMessage, response: ServerResponse, url: URL) => {
    const { pathname } = url;
    if (pathname === '/.well-known/sponsored-access' && request.method === 'GET') {
      response.setHeader('Access-Control-Allow-Origin', '*');
      return send(response, 200, 'application/json', JSON.stringify({version: 1, endpoint: '/pilot/offers'}));
    }
    if (pathname === '/pilot/offers') {
      for (const [key, value] of Object.entries(offerHeaders)) response.setHeader(key, value);
      if (request.method === 'OPTIONS') {
        response.setHeader('Access-Control-Allow-Methods', 'POST');
        response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        return send(response, 204, 'text/plain');
      }
      if (request.method !== 'POST') return send(response, 405, 'text/plain');
      let articleUrl: URL | null = null;
      let formats: unknown;
      try {
        let body = '';
        for await (const chunk of request) {
          body += chunk;
          if (body.length > 4096) return send(response, 413, 'text/plain');
        }
        const input: unknown = JSON.parse(body);
        if (input && typeof input === 'object') {
          if ('articleUrl' in input && typeof input.articleUrl === 'string') {
            articleUrl = URL.parse(input.articleUrl);
          }
          if ('formats' in input) formats = input.formats;
        }
      } catch {
        return send(response, 400, 'text/plain');
      }
      const origin = url.origin;
      if (!articleUrl || !Array.isArray(formats)) return send(response, 400, 'text/plain');
      const slug = articleUrl.pathname.split('/').at(-1) as ArticleKey;
      if (articleUrl.origin !== origin || articleUrl.pathname !== '/pilot/article/' + slug ||
          !Object.hasOwn(pilotArticles, slug)) return send(response, 204, 'text/plain');
      const creative = [pilotArticles[slug], pilotArticles.library].find(item => formats.includes(item.format));
      if (!creative) return send(response, 204, 'text/plain');
      const id = randomUUID();
      const time = now();
      const expiresAt = time + 15 * 60_000;
      for (const [key, placement] of placements) {
        if (placement.expiresAt <= time) placements.delete(key);
      }
      placements.set(id, {slug, creative, expiresAt});
      return send(response, 200, 'application/json', JSON.stringify({
        articleUrl: articleUrl.href, id, expiresAt,
        advertiser: {name: pilotAdvertisers[creative.advertiser].name, url: origin + '/pilot/advertiser/' + creative.advertiser},
        creative: {format: creative.format, version: creative.format + '-v1', url: origin + pilotCreativePaths[creative.format]},
        redemptionUrl: origin + '/pilot/offer/' + slug + '?offer=' + id,
      }));
    }
    if (pathname === '/pilot/article/no-offer' && request.method === 'GET') {
      return send(response, 200, 'text/html', '<h1>Local news digest</h1><p>Subscribe to read the full article.</p>');
    }
    if (pathname === '/pilot/original-thumbnail.svg' && request.method === 'GET') {
      return send(response, 200, 'image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 300"><rect width="600" height="300" fill="#24435b"/><text x="300" y="160" fill="white" text-anchor="middle" font-size="34">Field Notes · Editorial preview</text></svg>');
    }
    if (pathname === '/pilot/ledger' && request.method === 'GET') {
      response.setHeader('Cache-Control', 'no-store');
      return send(response, 200, 'text/html', `<!doctype html><title>Pilot ledger</title><h1>Simulated billable opens</h1><p>${pilotViews.size}</p>`);
    }
    const advertiserPath = /^\/pilot\/advertiser\/(harbour-cycles|open-bookshop)$/.exec(pathname);
    if (advertiserPath && request.method === 'GET') {
      const advertiser = pilotAdvertisers[advertiserPath[1] as keyof typeof pilotAdvertisers];
      return send(response, 200, 'text/html; charset=utf-8', `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(advertiser.name)}</title>
<style>body{max-width:38rem;margin:4rem auto;padding:0 1rem;font:18px/1.5 system-ui;color:#18282e}header{padding-bottom:1rem;border-bottom:1px solid #d9dddd;font-weight:700}small{color:#50575a}</style>
<header>${escapeHtml(advertiser.name)}</header>
<main><h1>${escapeHtml(advertiser.headline)}</h1><p>${escapeHtml(advertiser.description)}</p><small>Demo advertiser page</small></main>
</html>`);
    }
    const media = pilotMedia.get(pathname);
    if (media && (request.method === 'GET' || request.method === 'HEAD')) {
      response.writeHead(200, {
        'Content-Type': media.type,
        'Content-Length': media.contents.length,
        'Access-Control-Allow-Origin': '*',
      });
      return response.end(request.method === 'HEAD' ? undefined : media.contents);
    }
    const pilot = /^\/pilot\/(offer|article|redeem|confirm)\/(harbour|library|archive)$/.exec(pathname);
    if (pilot) {
      const [, action, slug] = pilot;
      const article = pilotArticles[slug as keyof typeof pilotArticles];
      const { title } = article;
      const offerId = url.searchParams.get('offer');
      const placement = offerId ? placements.get(offerId) : undefined;
      const validOffer = placement?.slug === slug && placement.expiresAt > now();
      const offerQuery = offerId ? '?offer=' + encodeURIComponent(offerId) : '';
      if (offerId && !validOffer && (action === 'offer' || action === 'redeem')) {
        return send(response, 410, 'text/html', `<h1>Sponsored offer unavailable</h1><a href="/pilot/article/${slug}">See ordinary access options</a>`);
      }
      const session = request.headers.cookie?.match(/(?:^|; )pilot_session=([a-f0-9-]+)/)?.[1];
      response.setHeader('Cache-Control', 'no-store');
      if (action === 'offer' && request.method === 'GET') {
        return send(response, 200, 'text/html; charset=utf-8', `<!doctype html><title>${title}</title>
<h1>${title}</h1><p>Sponsored access · Field Notes</p>
<script>
async function redeem() {
  if (document.visibilityState !== 'visible' || document.prerendering) return;
  document.removeEventListener('visibilitychange', redeem);
  document.removeEventListener('prerenderingchange', redeem);
  const result = await fetch('/pilot/redeem/${slug}${offerQuery}', {method:'POST'});
  if (result.ok) location.replace('/pilot/article/${slug}${offerQuery}');
  else document.querySelector('p').textContent = 'Sponsored access is unavailable. Contact Field Notes for subscription options.';
}
document.addEventListener('visibilitychange', redeem);
document.addEventListener('prerenderingchange', redeem);
redeem();
</script>`);
      }
      if (action === 'redeem' && request.method === 'POST') {
        if (request.headers.origin !== 'http://' + request.headers.host) return send(response, 403, 'text/plain');
        const id = session && pilotGrants.has(session) ? session : randomUUID();
        const grants = pilotGrants.get(id) ?? new Set<string>();
        grants.add(slug);
        pilotGrants.set(id, grants);
        response.setHeader('Set-Cookie', `pilot_session=${id}; Path=/pilot; HttpOnly; SameSite=Lax`);
        return send(response, 204, 'text/plain');
      }
      const granted = session && pilotGrants.get(session)?.has(slug);
      if (action === 'confirm' && request.method === 'POST') {
        if (request.headers.origin !== 'http://' + request.headers.host || !granted) return send(response, 403, 'text/plain');
        pilotViews.add(session + ':' + slug);
        return send(response, 204, 'text/plain');
      }
      if (action === 'article' && request.method === 'GET') {
        return send(response, 200, 'text/html; charset=utf-8', `<!doctype html><title>${title}</title><h1>${title}</h1>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
body{max-width:42rem;margin:2.5rem auto;padding:0 1rem;color:#18282e;font:17px/1.55 system-ui}
aside{padding:1rem;border:1px solid #d9dddd;border-left:2px solid #5b43f4;border-radius:.65rem;background:#f5f6f6;display:grid;gap:.5rem}
small{color:#50575a}.icon-ad{display:flex;align-items:center;gap:.75rem}iframe{width:100%;height:108px;border:0}
.banner{width:100%;aspect-ratio:3/1}
aside{position:relative}.advertiser-link{display:block;color:inherit}.advertiser-link:after{content:"";position:absolute;inset:0;cursor:pointer}
.advertiser-link iframe{pointer-events:none}.banner,iframe{display:block}
</style>
${granted ? `<p>Sponsored access granted.</p><p>${escapeHtml(article.text)}</p>
${validOffer ? renderPilotCreative(placement.creative) : offerId ? '' : renderPilotCreative(article)}
<script>
function confirmOpen() {
  if (document.visibilityState !== 'visible' || document.prerendering) return;
  document.removeEventListener('visibilitychange', confirmOpen);
  document.removeEventListener('prerenderingchange', confirmOpen);
  fetch('/pilot/confirm/${slug}', {method:'POST', keepalive:true});
}
document.addEventListener('visibilitychange', confirmOpen);
document.addEventListener('prerenderingchange', confirmOpen);
confirmOpen();
</script>` : '<p>This article requires a subscription. Contact Field Notes for access.</p>'}`);
      }
      return send(response, 405, 'text/plain');
    }
    return send(response, 404, 'text/html', '<h1>Sponsored offer unavailable</h1><p>Contact Field Notes for subscription options.</p>');
  };
}
