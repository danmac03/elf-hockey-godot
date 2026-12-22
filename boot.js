const GODOT_CONFIG = {"args":[],"canvasResizePolicy":2,"emscriptenPoolSize":8,"ensureCrossOriginIsolationHeaders":false,"executable":"index","experimentalVK":false,"fileSizes":{"index.pck":6579588,"index.wasm":32012415},"focusCanvas":true,"gdextensionLibs":[],"godotPoolSize":4,"serviceWorker":"index.service.worker.js"};
const GODOT_THREADS_ENABLED = false;

(function () {
	const french = /^fr/i.test(navigator.language || "");
	const words = french ? {
		first: "HOCKEY", second: "DES LUTINS", load: "Les lutins mettent leurs patins", slow: "Internet est lent, mais ça avance",
		start: "On prépare la glace", ready: "C'est parti", wrong: "Oups! Le jeu n'a pas pu s'ouvrir.", again: "Réessayer",
	} : {
		first: "ELF", second: "HOCKEY", load: "The elves lace up their skates", slow: "Slow internet, but it is coming",
		start: "Getting the ice ready", ready: "Here we go", wrong: "Oops! The game could not open.", again: "Try again",
	};
	const LOADED = 0.8; // this much of the way is the download, the rest is the start of the game
	const part = (id) => document.getElementById(id);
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
		part("why").textContent = String((error && error.message) || error || "");
		box.classList.add("stuck");
	}

	function finish() {
		if (over || box.classList.contains("stuck")) return;
		over = true;
		clearInterval(watch);
		part("what").textContent = words.ready;
		slide(1, 0.25, "ease-out");
		setTimeout(() => box.classList.add("over"), 250);
		setTimeout(() => box.remove(), 700);
	}
	// the game calls this when its first picture is there (src/ui/web_app.gd)
	window.elfLoading = { done: finish };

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
