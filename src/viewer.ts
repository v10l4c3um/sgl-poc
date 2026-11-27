import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { publisherOrigin, send, viewerOrigin, type Card } from './shared.js';

const fixture = {
  uri: publisherOrigin + '/articles/harbour?edition=local#story',
  title: 'A new path around the harbour',
  description: 'Field Notes reports on a new route along the waterfront.',
};

export function readCard(embed: unknown): Card | undefined {
  if (typeof embed !== 'object' || !embed) return;
  const view = embed as { $type?: unknown; external?: Partial<Card> };
  if (view.$type !== 'app.bsky.embed.external#view') return;
  const card = view.external;
  if (typeof card?.uri !== 'string' || typeof card.title !== 'string' ||
      typeof card.description !== 'string') return;
  const uri = URL.parse(card.uri);
  if (!uri || !['http:', 'https:'].includes(uri.protocol)) return;
  const thumb = typeof card.thumb === 'string' ? URL.parse(card.thumb) : null;
  return { uri: uri.href, title: card.title, description: card.description,
    thumb: thumb?.protocol === 'https:' ? thumb.href : undefined };
}

export function startViewer() {
  return createServer(async (request, response) => {
    const url = new URL(request.url ?? '/', viewerOrigin);
    if (url.pathname === '/app.js') {
      return send(response, 200, 'text/javascript', await readFile(new URL('./app.js', import.meta.url), 'utf8'));
    }
    if (url.pathname === '/api/card') {
      const uri = url.searchParams.get('uri');
      let embed: unknown = { $type: 'app.bsky.embed.external#view', external: fixture };
      if (uri !== null) {
        if (!/^at:\/\/(did:[^/]+|[a-z\d.-]+)\/app\.bsky\.feed\.post\/[a-z\d._~:-]+$/i.test(uri)) {
          return send(response, 400, 'text/plain', 'Enter a post AT-URI.');
        }
        const upstream = new URL('https://public.api.bsky.app/xrpc/app.bsky.feed.getPostThread');
        upstream.search = new URLSearchParams({ uri, depth: '0', parentHeight: '0' }).toString();
        try {
          const result = await fetch(upstream, { signal: AbortSignal.timeout(5000) });
          if (result.status === 400 || result.status === 404) {
            return send(response, 404, 'text/plain', 'Public post not found.');
          }
          if (!result.ok) throw new Error('AppView request failed');
          const data = await result.json();
          embed = data.thread?.post?.embed;
        } catch {
          return send(response, 502, 'text/plain', 'Could not load the public post.');
        }
      }
      const card = readCard(embed);
      if (!card) return send(response, 404, 'text/plain', 'This post has no external link card.');
      return send(response, 200, 'application/json', JSON.stringify(card));
    }
    if (url.pathname !== '/') return send(response, 404, 'text/plain', 'Not found');
    return send(response, 200, 'text/html; charset=utf-8', `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>AT Protocol link viewer</title>
<style>
body{margin:0;background:#f3f5f3;color:#152924;font:16px/1.5 system-ui}
main{max-width:42rem;margin:auto;padding:3rem 1.25rem}
h1{line-height:1.15}form{display:flex;flex-wrap:wrap;gap:.5rem;margin-bottom:1rem}
label{flex-basis:100%;font-weight:600}input{flex:1;min-width:0}
input,button,.demo-link{box-sizing:border-box;border:1px solid #80958c;border-radius:8px;padding:.6rem;font:inherit}
button,.demo-link{background:#173f33;color:white;cursor:pointer;text-decoration:none}
article{background:white;padding:1.2rem;border-radius:14px;border:1px solid #cbd6cf;margin-top:1.25rem}
article a{color:#173f33}article a img{display:block;max-width:100%;max-height:200px;margin:.4rem 0}
aside{display:flex;align-items:center;gap:.8rem;background:#edf4ee;border-radius:8px;padding:.65rem;margin-top:.9rem}
aside img{width:94px;height:auto}small{display:block}
</style>
<main data-publisher="${publisherOrigin}">
<h1>AT Protocol link viewer</h1>
<form><label for="uri">Public post AT-URI</label><input id="uri" name="uri" required placeholder="at://did:plc:…/app.bsky.feed.post/…"><button>Load post</button></form>
<a class="demo-link" href="/#demo-card">Open demo card</a>
<p id="status" role="status"></p><div id="demo-card"></div>
</main><script type="module" src="/app.js"></script></html>`);
  }).listen(4173, '127.0.0.1', () => console.log(`Viewer: ${viewerOrigin}`));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) startViewer();
