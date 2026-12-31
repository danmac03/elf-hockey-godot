const GODOT_CONFIG = {"args":[],"canvasResizePolicy":2,"emscriptenPoolSize":8,"ensureCrossOriginIsolationHeaders":false,"executable":"index","experimentalVK":false,"fileSizes":{"index.pck":10828096,"index.wasm":32012415},"focusCanvas":true,"gdextensionLibs":[],"godotPoolSize":4,"serviceWorker":"index.service.worker.js"};
const GODOT_THREADS_ENABLED = false;

(function () {
	const french = /^fr/i.test(navigator.language || "");
	const words = french ? {
		first: "HOCKEY", second: "DES LUTINS", load: "Les lutins mettent leurs patins", slow: "Internet est lent, mais ça avance",
		start: "On prépare la glace", ready: "C'est parti", wrong: "Oups! Le jeu n'a pas pu s'ouvrir.", again: "Réessayer",
		lost: "On refait la glace, ça revient tout de suite.", old: "Il faut iOS 16.4 ou plus récent (Réglages, Général, Mise à jour logicielle).",
	} : {
		first: "ELF", second: "HOCKEY", load: "The elves lace up their skates", slow: "Slow internet, but it is coming",
		start: "Getting the ice ready", ready: "Here we go", wrong: "Oops! The game could not open.", again: "Try again",
		lost: "The ice is being redone, back in a moment.", old: "It needs iOS 16.4 or newer (Settings, General, Software Update).",
	};
	const LOADED = 0.8; // this much of the way is the download, the rest is the start of the game
	const part = (id) => document.getElementById(id);
	const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

	// Notes for the next opening. A telephone that runs out of memory closes the page without a word: then the starts
	// that never got as far as playing are counted, and the game opens lighter.
	const note = (store, name, value) => {
		try {
			if (value === undefined) return Number(store.getItem(name)) || 0;
			store.setItem(name, value);
		} catch { /* no storage in a private window */ }
		return 0;
	};
	const failed = note(localStorage, "elf-hockey-failed-starts");
	note(localStorage, "elf-hockey-failed-starts", failed + 1);
	const light = failed >= 2 ? 2 : apple ? 1 : 0; // 1: no smoothed edges, 2: a coarser picture too
	const played = () => note(localStorage, "elf-hockey-failed-starts", 0);
	addEventListener("pagehide", () => { if (!over) note(localStorage, "elf-hockey-failed-starts", failed); }); // closed by hand

	// An iPhone has three points in a pixel: nine times the picture, and it does not have the memory for that.
	const sharp = Object.getOwnPropertyDescriptor(window, "devicePixelRatio");
	if (light > 0 && sharp && sharp.get && sharp.configurable) {
		const most = light > 1 ? 1.25 : 2;
		Object.defineProperty(window, "devicePixelRatio", { configurable: true, get: () => Math.min(sharp.get.call(window), most) });
	}
	const box = part("loading");
	let over = false;
	let starting = false; // everything is here, the game starts
	let heard = performance.now();
	let shown = 0;

	document.documentElement.lang = french ? "fr" : "en";
	for (const id of ["first", "second", "again"]) part(id).textContent = words[id];
	document.querySelector("h1").classList.toggle("long", french);
	part("wrong").textContent = words.wrong;
	part("what").textContent = words.load;
	part("again").addEventListener("click", () => location.reload());

	// The puck slides to a share of the way (0 to 1), in some seconds.
	function slide(share, seconds, how) {
		shown = Math.max(shown, share);
		part("way").style.transition = `transform ${seconds}s ${how || "linear"}`;
		part("way").style.transform = `translateX(${shown * 100}%)`;
		part("rink").setAttribute("aria-valuenow", Math.round(shown * 100));
	}

	function trouble(error) {
		console.error(error);
		if (over) return;
		clearInterval(watch);
		const simd = window.WebAssembly && WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]));
		const system = (navigator.userAgent.match(/OS (\d+[_\d]*) like Mac|Version\/([\d.]+)|Chrome\/(\d+)/) || []).slice(1).find(Boolean) || "";
		part("why").textContent = apple && !simd ? words.old : `${(error && error.message) || error || ""} (${system.replace(/_/g, ".")}, ${failed + 1})`;
		box.classList.add("stuck");
	}

	function finish() {
		if (over || box.classList.contains("stuck")) return;
		over = true;
		clearInterval(watch);
		part("what").textContent = words.ready;
		slide(1, 0.25, "ease-out");
		setTimeout(() => box.classList.add("over"), 250);
		setTimeout(() => { if (box.classList.contains("over")) box.remove(); }, 700);
		setTimeout(played, 8000);
	}
	// the game calls done when its first picture is there, and asks how light it must be (src/ui/web_app.gd)
	window.elfLoading = { done: finish, light };

	// The browser takes the picture away when the telephone needs its memory, often while the game is in the background.
	// The engine only says "please reload the page", and an app has no button for that: the page opens itself again, and
	// asks first when that did not help. The progress is stored after every question, so nothing is lost.
	const open = () => location.reload();
	part("canvas").addEventListener("webglcontextlost", (event) => {
		event.preventDefault();
		event.stopImmediatePropagation();
		const soon = performance.now() < 60000; // lost right after the start: a reload alone will not help for long
		const times = soon ? note(sessionStorage, "elf-hockey-lost") + 1 : 1;
		note(sessionStorage, "elf-hockey-lost", times);
		if (soon) note(localStorage, "elf-hockey-failed-starts", Math.max(failed + 1, 2));
		over = true;
		clearInterval(watch);
		document.body.append(box); // it was taken away when the game began
		box.classList.remove("over");
		box.classList.add("stuck");
		part("wrong").textContent = words.lost;
		part("why").textContent = "";
		if (times > 3) return; // only the button is left
		if (document.hidden) document.addEventListener("visibilitychange", open, { once: true });
		else setTimeout(open, 1200);
	});

	const watch = setInterval(() => {
		if (performance.now() - heard > 8000) part("what").textContent = words.slow;
	}, 1000);

	function onProgress(current, total) {
		if (starting) return;
		heard = performance.now();
		part("what").textContent = words.load;
		if (current > 0 && total > 0) {
			const share = Math.min(current / total, 1);
			slide(share * LOADED, 0.4);
			part("much").textContent = `${Math.floor(shown * 100)} %`;
		}
	}

	// Waits until the page has really been drawn (a hidden page draws nothing).
	const drawn = () => new Promise((go) => {
		requestAnimationFrame(() => requestAnimationFrame(go));
		setTimeout(go, 200);
	});

	const engine = new Engine(Object.assign({}, GODOT_CONFIG, { onProgress }));
	const missing = Engine.getMissingFeatures({ threads: GODOT_THREADS_ENABLED });
	if (missing.length !== 0) {
		trouble(new Error(missing.join(" ")));
		return;
	}
	const pack = `${GODOT_CONFIG.executable}.pck`;
	Promise.all([engine.init(GODOT_CONFIG.executable), engine.preloadFile(pack, pack)]).then(async () => {
		starting = true;
		clearInterval(watch);
		part("what").textContent = words.start;
		part("much").textContent = "";
		// from here the page is stuck for some seconds, but this slide goes on
		slide(0.97, 10, "cubic-bezier(0.15, 0.4, 0.5, 1)");
		await drawn();
		await engine.start({ args: ["--main-pack", pack].concat(GODOT_CONFIG.args || []) });
		setTimeout(finish, 20000); // should the game never call
	}).catch(trouble);
}());
