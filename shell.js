// For the page around a game: goes in front of its own shell.js (tools/site_page.py puts it there).
// A finger can leave without the page hearing of it. An iPhone never uses its number again, so the game would wait for that
// finger for ever, and the joystick stands still. The next touch tells which fingers are really there: the engine hears then
// that the others have left.
window.fingers = (() => {
	const down = new Map();
	let awayAt = -Infinity;
	window.addEventListener("touchstart", (event) => {
		const here = new Set([...event.touches].map((touch) => touch.identifier));
		for (const [number, { touch, on }] of down) {
			if (here.has(number)) continue;
			down.delete(number);
			awayAt = performance.now();
			on.dispatchEvent(Object.assign(new Event("touchend"), { changedTouches: [touch] }));
		}
		for (const touch of event.changedTouches) down.set(touch.identifier, { touch, on: event.target });
	}, true);
	for (const end of ["touchend", "touchcancel"])
		window.addEventListener(end, (event) => { for (const touch of event.changedTouches) down.delete(touch.identifier); }, true);
	// the phone takes a touch away (a call, a swipe from the edge): the engine hears only that it ended
	window.addEventListener("touchcancel", () => { awayAt = performance.now(); }, true);
	// a finger that left a moment ago did not do so by itself
	return { takenAway: () => performance.now() - awayAt < 200 };
})();

// Loaded before the game: catches Chrome's offer to install the game as an app, and notices when a new
// version has been stored. The game reads this through src/ui/web_app.gd.
// The first visit loads the game and then keeps it for playing without internet (offline_worker.js). The two big files
// are put aside while they come in, so that they are not downloaded a second time for that.
(() => {
	const worker = navigator.serviceWorker;
	if (!worker || worker.controller || !window.caches) return;
	const real = window.fetch;
	window.fetch = async (what, how) => {
		const response = await real(what, how);
		const name = String(what && what.url || what).split("?")[0].split("/").pop();
		if (response.ok && /^index\.(wasm|pck)$/.test(name)) {
			const copy = response.clone();
			caches.open("elf-hockey-godot-aside").then((store) => store.put(name, copy)).catch(() => {});
		}
		return response;
	};
})();

// The engine first builds every 3D shader for all kinds of lamps, and only then the one it draws with. The game has the
// sun alone (src/view/arena.gd); without the lamps each of those is built in a fifth of the time, and the start with it.
// A lamp in the game (OmniLight3D, SpotLight3D, AreaLight3D) would stay dark on the web: take its word out here first.
(() => {
	const gl = window.WebGL2RenderingContext && WebGL2RenderingContext.prototype;
	if (!gl) return;
	const give = gl.shaderSource;
	const none = ["LIGHT_OMNI", "LIGHT_SPOT", "LIGHT_AREA", "LIGHTMAP"].map((lamp) => `#define DISABLE_${lamp}\n`).join("");
	gl.shaderSource = function (shader, text) {
		// the first line has to stay the first: #version
		if (text.includes("DISABLE_LIGHT_AREA")) text = text.replace("\n", "\n" + none);
		give.call(this, shader, text);
	};
})();

// After every picture the engine asks the graphics card whether SCISSOR_TEST is on, and the browser then waits until the
// card has done everything before it: half of the time of a picture. It was the engine itself that switched it on or
// off, so the answer is remembered here.
(() => {
	const gl = window.WebGL2RenderingContext && WebGL2RenderingContext.prototype;
	if (!gl) return;
	const { enable, disable, getParameter } = gl;
	const SCISSOR_TEST = 0x0C11;
	const cuts = new WeakMap(); // for each canvas, once it was switched; the page starts again when one is lost
	gl.enable = function (what) {
		if (what === SCISSOR_TEST) cuts.set(this, true);
		enable.call(this, what);
	};
	gl.disable = function (what) {
		if (what === SCISSOR_TEST) cuts.set(this, false);
		disable.call(this, what);
	};
	gl.getParameter = function (what) {
		return what === SCISSOR_TEST && cuts.has(this) ? cuts.get(this) : getParameter.call(this, what);
	};
})();

// The engine gives the browser a voice to read with, but not its language. This page is an English one, so an Android
// phone then read the French questions with its English voice.
(() => {
	const speech = window.speechSynthesis;
	if (!speech) return;
	const speak = speech.speak;
	speech.speak = (line) => {
		if (line.voice && !line.lang) line.lang = line.voice.lang.replace("_", "-");
		speak.call(speech, line);
	};
})();

window.elfHockey = (() => {
	let offer = null;
	let fresh = false;
	let done = false;
	let waited = false;
	addEventListener("beforeinstallprompt", (event) => {
		event.preventDefault(); // the button in the game asks, instead of a banner over it
		offer = event;
	});
	addEventListener("appinstalled", () => { offer = null; done = true; });
	setTimeout(() => { waited = true; }, 5000); // Chrome makes its offer soon after the start, or not at all
	const worker = navigator.serviceWorker;
	// a page that already had a stored version gets the new one with a reload
	if (worker && worker.controller) worker.addEventListener("controllerchange", () => { fresh = true; });
	// looks for a new version at every opening, and when coming back to the app; without internet nothing happens
	const look = () => worker && worker.getRegistration().then((r) => r && r.update()).catch(() => {});
	look();
	document.addEventListener("visibilitychange", () => { if (!document.hidden) look(); });
	const asApp = () => navigator.standalone === true
		|| ["standalone", "fullscreen"].some((mode) => matchMedia(`(display-mode: ${mode})`).matches);
	const apple = /iPhone|iPad|iPod/.test(navigator.userAgent)
		|| (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
	// The browser may throw away what a page stored when the device is full: ask it to keep the progress.
	// Chrome and Safari decide by themselves; Firefox would ask the child, so it is not asked there.
	if (("onbeforeinstallprompt" in window || apple) && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
	const download = (file) => {
		const link = document.createElement("a");
		link.href = URL.createObjectURL(file);
		link.download = file.name;
		document.body.append(link);
		link.click();
		link.remove();
		setTimeout(() => URL.revokeObjectURL(link.href), 60000);
	};
	return {
		// The copy of a profile, see src/ui/copy_file.gd. On a phone the share sheet, else a download. Chrome's share
		// sheet refuses .json, although canShare says yes, and a second try would need another tap: there the same text
		// goes as a .txt. told(how, name): "shared", "saved" or "cancelled"
		giveFile: (name, text, told) => {
			const file = new File([text], name, { type: "application/json" });
			const shared = apple ? file : new File([text], name.replace(/json$/, "txt"), { type: "text/plain" });
			const save = () => { download(file); told("saved", file.name); };
			const phone = matchMedia("(pointer: coarse)").matches;
			if (!phone || !navigator.canShare || !navigator.canShare({ files: [shared] })) { save(); return; }
			navigator.share({ files: [shared] }).then(() => told("shared", shared.name),
				(error) => { if (error.name === "AbortError") told("cancelled", ""); else save(); });
		},
		// The browser's own file picker. told(problem, text): "", "big" or "broken"; nothing when no file is picked
		askFile: (most, told) => {
			const input = document.createElement("input");
			input.type = "file";
			// an iPhone then goes straight to Files; elsewhere the kind of a .json is not always known, and it would be grey
			if (apple) input.accept = ".json,.txt,application/json,text/plain";
			input.hidden = true;
			input.addEventListener("cancel", () => input.remove());
			input.addEventListener("change", () => {
				const file = input.files[0];
				input.remove();
				if (!file) return;
				if (file.size > most) told("big", "");
				else file.text().then((text) => told("", text), () => told("broken", ""));
			});
			document.body.append(input);
			input.click();
		},
		// "ready": install() opens the browser's own question; "apple": only the Share menu can; "menu": the browser
		// can install but makes no offer now (it was closed before, or the game is installed): its own menu still can;
		// "": nothing to offer
		state: () => {
			if (offer) return "ready";
			if (asApp() || done) return "";
			if (apple) return "apple";
			return waited && "onbeforeinstallprompt" in window ? "menu" : "";
		},
		install: () => {
			if (!offer) return;
			const asked = offer;
			offer = null; // each offer can be used once
			asked.prompt();
		},
		fresh: () => fresh,
		// The game asks here, because the policy of the page forbids it to run its own JavaScript (eval).
		touchLost: () => window.fingers.takenAway(), // see addons/thumb_stick/fingers.js, which goes in front of this file
		online: () => navigator.onLine !== false,
		reload: () => location.reload(),
	};
})();
