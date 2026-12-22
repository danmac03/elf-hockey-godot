// Loaded before the game: catches Chrome's offer to install the game as an app, and notices when a new
// version has been stored. The game reads this through src/ui/web_app.gd.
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
	return {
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
		reload: () => location.reload(),
	};
})();
