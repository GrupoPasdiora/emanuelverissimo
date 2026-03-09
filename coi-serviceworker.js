/*! coi-serviceworker v0.1.7 - Guido Zuidhof and contributors, licensed under MIT */
let coepCredentialless = false;
if (typeof window === 'undefined') {
  self.addEventListener("install", () => self.skipWaiting());
  self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

  self.addEventListener("message", (ev) => {
    if (ev.data && ev.data.type === "deregister") {
      self.registration
        .unregister()
        .then(() => {
          return self.clients.matchAll();
        })
        .then((clients) => {
          clients.forEach((client) => client.navigate(client.url));
        });
    }
  });

  self.addEventListener("fetch", function (event) {
    const r = event.request;
    if (r.cache === "only-if-cached" && r.mode !== "same-origin") return;

    const request =
      coepCredentialless && r.mode === "no-cors"
        ? new Request(r, { credentials: "omit" })
        : r;

    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.status === 0) return response;

          const newHeaders = new Headers(response.headers);
          newHeaders.set(
            "Cross-Origin-Embedder-Policy",
            coepCredentialless ? "credentialless" : "require-corp"
          );
          newHeaders.set("Cross-Origin-Opener-Policy", "same-origin");

          return new Response(response.body, {
            status: response.status,
            statusText: response.statusText,
            headers: newHeaders,
          });
        })
        .catch((e) => console.error(e))
    );
  });
} else {
  (() => {
    const reloadedByCOI = window.sessionStorage.getItem("coiReloadedByCOI");
    window.sessionStorage.removeItem("coiReloadedByCOI");

    const coepDegrading = matchMedia("(display-mode: minimal-ui)").matches;

    if (coepDegrading) {
      window.isSecureContext &&
        caches
          .match(window.location.href)
          .then((r) => (r ? r.headers : undefined))
          .then((headers) => {
            if (
              headers &&
              headers.get("Cross-Origin-Opener-Policy") === "same-origin" &&
              headers.get("Cross-Origin-Embedder-Policy") === "require-corp"
            ) {
              window.sessionStorage.setItem("coiReloadedByCOI", "true");
              window.location.reload();
            }
          });
      return;
    }

    if (reloadedByCOI === "true") return;

    if (
      window.crossOriginIsolated !== false &&
      window.SharedArrayBuffer !== undefined
    )
      return;

    if (!window.isSecureContext) {
      !reloadedByCOI &&
        console.log(
          "COOP/COEP Service Worker: Not a secure context, cannot register"
        );
      return;
    }

    // In some environments (e.g. Firefox private mode) service workers
    // can't be registered. Fall back gracefully.
    if (!("serviceWorker" in navigator)) {
      console.log("COOP/COEP: Service workers not supported");
      return;
    }

    navigator.serviceWorker
      .register(window.document.currentScript.src)
      .then(
        (registration) => {
          registration.addEventListener("updatefound", () => {
            if (
              registration.installing &&
              !navigator.serviceWorker.controller
            ) {
              registration.installing.addEventListener(
                "statechange",
                function () {
                  if (this.state === "activated") {
                    window.sessionStorage.setItem(
                      "coiReloadedByCOI",
                      "true"
                    );
                    window.location.reload();
                  }
                }
              );
            }
          });

          if (registration.active && !navigator.serviceWorker.controller) {
            window.sessionStorage.setItem("coiReloadedByCOI", "true");
            window.location.reload();
          }
        },
        (err) => {
          console.error(
            "COOP/COEP Service Worker failed to register:",
            err
          );
        }
      );
  })();
}
