/* NaijaPlan offline worker. `npm run build` fills in the three lines below and writes the result to out/sw.js. */
const VERSION = "__VERSION__";
/** Everything the app needs, apart from the 3D code. */
const CORE = __CORE__;
/** The 3D code. Big, so it is saved when someone opens the 3D view or asks for it. */
const LATER = __LATER__;

const SCOPE = self.registration.scope, PREFIX = `naijaplan|${SCOPE}|`, CACHE = PREFIX + VERSION;
const HAS_3D = new URL("__3d", SCOPE).href;
const known = new Set([...CORE, ...LATER]), href = (path) => new URL(path, SCOPE).href;
const find = async (path) => (await caches.open(CACHE)).match(href(path), { ignoreVary: true });

/** Files under _next/static have their contents in their name, so a copy from the last version saves a download. */
async function keep(path) {
  const cache = await caches.open(CACHE), url = href(path), fixed = path.startsWith("_next/static/");
  const had = fixed && (await caches.match(url, { ignoreVary: true }));
  if (had) return cache.put(url, had);
  const res = await fetch(url, { cache: fixed ? "default" : "no-cache" });
  if (!res.ok || res.redirected) throw new Error(`Could not save ${path}`);
  return cache.put(url, res);
}
async function keep3d() {
  await Promise.all(LATER.map(keep));
  await (await caches.open(CACHE)).put(HAS_3D, new Response("yes"));
}

self.addEventListener("install", (e) => e.waitUntil((async () => {
  await Promise.all(CORE.map(keep));
  if (await caches.match(HAS_3D)) await keep3d().catch(() => {});
})()));

/** A new version waits until the person presses Update or closes the app, so a page never mixes two versions. */
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
  await self.clients.claim();
})()));

self.addEventListener("message", (e) => {
  if (e.data === "update") self.skipWaiting();
  if (e.data === "has-3d") e.waitUntil(caches.open(CACHE).then((c) => c.match(HAS_3D)).then((r) => e.ports[0].postMessage(!!r)));
  if (e.data === "save-3d") e.waitUntil(keep3d().then(() => e.ports[0].postMessage(true), () => e.ports[0].postMessage(false)));
});

async function answer(request, path, page) {
  const had = await find(path);
  if (had) return had;
  if (known.has(path)) {
    const res = await fetch(request);
    if (res.ok && !res.redirected) {
      const cache = await caches.open(CACHE);
      await cache.put(href(path), res.clone());
      if (LATER.includes(path) && (await Promise.all(LATER.map(find))).every(Boolean)) await cache.put(HAS_3D, new Response("yes"));
    }
    return res;
  }
  try { return await fetch(request); } catch (error) {
    // Every real page is saved, so an address we do not know is a page that does not exist.
    const none = page && (await find("404/"));
    if (none) return new Response(none.body, { status: 404, headers: none.headers });
    throw error;
  }
}

self.addEventListener("fetch", (e) => {
  const { request } = e, url = new URL(request.url), page = request.mode === "navigate";
  if (request.method !== "GET" || !url.href.startsWith(SCOPE)) return;
  let path = decodeURI(url.pathname.slice(new URL(SCOPE).pathname.length)).replace(/(^|\/)index\.html$/, "$1");
  if (page && !known.has(path) && known.has(`${path}/`)) path += "/";
  if (!page && !known.has(path)) return;
  const reply = answer(request, path, page);
  // The engine's worker reads its settings from the end of its own address. A saved response carries the plain
  // address, which would lose them. A fresh response has none, so the browser keeps the one it asked for.
  e.respondWith(request.destination === "worker" ? reply.then((r) => new Response(r.body, { status: r.status, headers: r.headers })) : reply);
});
