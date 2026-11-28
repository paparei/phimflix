// Static files in ./public are served by Workers Static Assets before this runs;
// this Worker only handles /api/* — a cached proxy to phim.nguonc.com.
const UPSTREAM = 'https://phim.nguonc.com';
const TTL = 300; // seconds; NguonC listings update a few times per hour.

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    if (request.method !== 'GET') return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET' } });

    const cache = caches.default;
    const key = new Request(url.toString(), { method: 'GET' });
    const hit = await cache.match(key);
    if (hit) return hit;

    let upstream;
    try {
      upstream = await fetch(UPSTREAM + url.pathname + url.search, {
        headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (phimflix-worker)' },
        cf: { cacheTtl: TTL, cacheEverything: true },
      });
    } catch {
      return Response.json({ status: 'error', message: 'Upstream unreachable' }, { status: 502 });
    }

    const res = new Response(upstream.body, upstream);
    res.headers.delete('Set-Cookie');
    if (upstream.ok) {
      res.headers.set('Cache-Control', `public, max-age=${TTL}`);
      ctx.waitUntil(cache.put(key, res.clone()));
    } else {
      res.headers.set('Cache-Control', 'no-store');
    }
    return res;
  },
};
