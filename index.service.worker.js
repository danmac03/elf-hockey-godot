// Keeps the whole game on the device, so that it opens without internet.
// FILES is filled in by site_page.py: every file with the fingerprint (SHA-256) of its content.
// A new version downloads only the files that changed, checks them, and is used the next time the
// game is opened. A download that is cut or mixed up changes nothing: the old version stays.
const FILES = {
	"boot.js": "dcf11d904401527047d4efecd88c0d1034b6188cf67eef91be6c1db5edd5e447",
	"index.144x144.png": "cb2401e7f5fa977cc8f1cb5f7900dfbd2424994159737edff14d12f002cb5449",
	"index.180x180.png": "79a3c8408d6bd9558748d6dca67b08198ec4487f32dad57354061979802a056a",
	"index.192x192.png": "8dfdc2339fa1c39c6f2d15e72ad38a8187c16175ec203cc098219d05e35aa8ea",
	"index.512x512.png": "cd64b7f4b5a6c11f6350045c0592cfb7ac320066e4bd518ad56807498e7b2d9e",
	"index.apple-touch-icon.png": "37e7132066edb1beaea0b70d15ad619ebf6d010d2086be7a081d05f4e334ad91",
	"index.audio.position.worklet.js": "9563a71ccf01e408b2ca37f5a0c9945a49f03c24971c3c7b88bc0c8f047a74a9",
	"index.audio.worklet.js": "5b476a9c9ce642c0ee4256436d1bc31d9c38f868aca0f9a8e2a57c18d2dec2a3",
	"index.full-192.png": "74e1fb7c2e3bc3564004cd434d515e5bb1ef4e4eddcf0c62380c008eb3fe8494",
	"index.full-512.png": "9d64a3f772030e59bb36468c95d0340706c3e920e9c83f635723099a6e8b4486",
	"index.html": "37a0ec9a8cafda07e24644e8c127be2414253e184a4c2d0c497410360fffba38",
	"index.icon.png": "cd64b7f4b5a6c11f6350045c0592cfb7ac320066e4bd518ad56807498e7b2d9e",
	"index.js": "c430d0e8fbfdbb756b1809ef7b5bb5a3131325ed100bd23c8ff9f353129bbd16",
	"index.manifest.json": "b2214c8ae96eef3aefa4f5c4b5d7cab1adf51397242838db656d6169547c77c0",
	"index.pck": "315aba675a60553a78e8a7ded904eb091686ab39577472dfd02aa9c7e05d745e",
	"index.png": "3cb4495c0b98dfbe4b663cbf2b6836473572339beb66d902367893162a70be0e",
	"index.wasm": "ff9a6dd128625680e56144c68144397c3ae8118f7b4af23ade85e5adee4446e0",
	"shell.js": "dd5453af5cbea700911eaac616622390a0502e1338c574637db2ee66750c1590"
};
const STORE = "elf-hockey-godot-files";
const ASIDE = "elf-hockey-godot-aside"; // what the page has just downloaded, see shell.js
const OLD_STORES = "Elf Hockey-sw-cache-"; // of the first version online

const keyOf = (name) => `${name}?v=${FILES[name]}`;

async function printOf(response) {
	const digest = await crypto.subtle.digest("SHA-256", await response.clone().arrayBuffer());
	return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function keep(store, name) {
	const key = keyOf(name);
	if (await store.match(key)) return;
	// the page has just loaded most files, so they are not downloaded twice
	let response = await (await caches.open(ASIDE)).match(name) || await fetch(name, { cache: "force-cache" }).catch(() => null);
	if (!response || !response.ok || await printOf(response) !== FILES[name]) response = await fetch(key, { cache: "no-cache" });
	if (!response.ok) throw new Error(`${name}: ${response.status}`);
	if (await printOf(response) !== FILES[name]) throw new Error(`${name} is not the expected version yet`);
	await store.put(key, response);
}

self.addEventListener("install", (event) => {
	event.waitUntil((async () => {
		const store = await caches.open(STORE);
		// one after the other: all of them at once is too much memory for a telephone that is just starting the game
		for (const name of Object.keys(FILES)) await keep(store, name);
		await caches.delete(ASIDE);
		await self.skipWaiting();
	})());
});

self.addEventListener("activate", (event) => {
	event.waitUntil((async () => {
		const wanted = new Set(Object.keys(FILES).map((name) => new URL(keyOf(name), self.location).href));
		const store = await caches.open(STORE);
		for (const request of await store.keys()) if (!wanted.has(request.url)) await store.delete(request);
		for (const name of await caches.keys()) if (name.startsWith(OLD_STORES)) await caches.delete(name);
	})());
});

function restored(event, work) {
	try { event.waitUntil(work); } catch { /* the page is already gone */ }
}

self.addEventListener("fetch", (event) => {
	const url = new URL(event.request.url);
	const folder = new URL("./", self.location);
	if (event.request.method !== "GET" || url.origin !== folder.origin || !url.pathname.startsWith(folder.pathname)) return;
	const name = url.pathname.slice(folder.pathname.length) || "index.html";
	if (!Object.hasOwn(FILES, name)) return;
	event.respondWith((async () => {
		const store = await caches.open(STORE);
		const kept = await store.match(keyOf(name));
		if (kept) return kept;
		// the other games at this web address may have cleared the files: keep this one again
		restored(event, keep(store, name).catch(() => {}));
		return fetch(event.request);
	})());
});
