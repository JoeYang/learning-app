// The spike's service worker: it keeps the page working with no network. The files it
// keeps are a fixed list (tools/spike/src/build.test.ts checks that the list is the files
// that the build writes), kept under a version, so a new version never mixes with an old one.
"use strict";

var PREFIX = "spike-";
var CACHE = PREFIX + "v1";
var FILES = [
  "index.html",
  "spike.js",
  "manifest.json",
  "item.html",
  "listen.wav",
];

function addressOf(name) {
  return new URL(name, self.location.href).href;
}

// Which of the listed files an address is, or null. The folder itself is the page, and a
// query string is not part of a file's name.
function nameOf(address) {
  var folder = new URL("./", self.location.href);
  var found = new URL(address);
  if (
    found.origin !== folder.origin ||
    found.pathname.indexOf(folder.pathname) !== 0
  ) {
    return null;
  }
  var name = found.pathname.slice(folder.pathname.length) || "index.html";
  return FILES.indexOf(name) === -1 ? null : name;
}

// Install: fetch every file, from the network and not from the browser's own cache, and
// refuse any answer that is not 2xx. A 403 from the gate (no cookies) is the likely one: it
// would otherwise save the login page as the page. One failure fails the install, and the
// half-filled cache is removed, so the old worker (if there is one) stays in charge.
self.addEventListener("install", function (event) {
  event.waitUntil(
    caches
      .open(CACHE)
      .then(function (cache) {
        return Promise.all(
          FILES.map(function (name) {
            return fetch(addressOf(name), { cache: "reload" }).then(
              function (answer) {
                if (!answer.ok) {
                  throw new Error(name + " answered " + answer.status);
                }
                return cache.put(addressOf(name), answer);
              },
            );
          }),
        );
      })
      .then(
        function () {
          return self.skipWaiting();
        },
        function (error) {
          return caches.delete(CACHE).then(function () {
            throw error;
          });
        },
      ),
  );
});

// Activate: remove the caches of old versions (the spike's only: the origin's other caches
// are not ours), and take over the pages that are open.
self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches
      .keys()
      .then(function (names) {
        return Promise.all(
          names
            .filter(function (name) {
              return name.indexOf(PREFIX) === 0 && name !== CACHE;
            })
            .map(function (name) {
              return caches.delete(name);
            }),
        );
      })
      .then(function () {
        return self.clients.claim();
      }),
  );
});

// What a Range header asks for, out of a file of this size: { start, end } (end is
// included), "all" when it is not a range that we can answer (the whole file is sent), or
// "bad" when it asks for bytes past the end.
function rangeOf(header, size) {
  var found = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (found === null || (found[1] === "" && found[2] === "")) {
    return "all";
  }
  if (found[1] === "") {
    var last = Number(found[2]);
    return last === 0
      ? "bad"
      : { start: Math.max(0, size - last), end: size - 1 };
  }
  var start = Number(found[1]);
  // An end before the start is not a range at all.
  if (found[2] !== "" && Number(found[2]) < start) {
    return "all";
  }
  if (start >= size) {
    return "bad";
  }
  var end = found[2] === "" ? size - 1 : Number(found[2]);
  return { start: start, end: Math.min(end, size - 1) };
}

// Safari asks for sound in ranges and plays nothing from a worker that answers with the
// whole file, so a range is answered from the saved copy with a slice.
function answerRange(saved, header) {
  return saved.arrayBuffer().then(function (bytes) {
    var size = bytes.byteLength;
    var range = rangeOf(header, size);
    // A slice has the saved file's own type and validators. A media element that got its
    // first bytes from the network and the next from here takes a slice with other
    // validators for a file that has changed, and (in Chromium) a seek never finishes.
    var headers = new Headers({
      "Content-Type":
        saved.headers.get("Content-Type") || "application/octet-stream",
    });
    ["ETag", "Last-Modified"].forEach(function (name) {
      if (saved.headers.has(name)) {
        headers.set(name, saved.headers.get(name));
      }
    });
    if (range === "all") {
      headers.set("Content-Length", String(size));
      return new Response(bytes, { status: 200, headers: headers });
    }
    if (range === "bad") {
      headers.set("Content-Range", "bytes */" + size);
      return new Response(null, { status: 416, headers: headers });
    }
    headers.set("Content-Length", String(range.end - range.start + 1));
    headers.set(
      "Content-Range",
      "bytes " + range.start + "-" + range.end + "/" + size,
    );
    headers.set("Accept-Ranges", "bytes");
    return new Response(bytes.slice(range.start, range.end + 1), {
      status: 206,
      headers: headers,
    });
  });
}

// Fetch: a listed file comes from the cache, and goes to the network only when the cache
// has not got it. Everything else is the browser's own business.
self.addEventListener("fetch", function (event) {
  var request = event.request;
  if (request.method !== "GET") {
    return;
  }
  var name = nameOf(request.url);
  if (name === null) {
    return;
  }
  event.respondWith(
    caches
      .open(CACHE)
      .then(function (cache) {
        return cache.match(addressOf(name));
      })
      .then(function (saved) {
        if (saved === undefined) {
          return fetch(request);
        }
        var range = request.headers.get("Range");
        return range === null ? saved : answerRange(saved, range);
      }),
  );
});

// The page asks which files the worker has: it shows "Offline ready" only when it has all.
self.addEventListener("message", function (event) {
  var port = event.ports[0];
  if (!event.data || event.data.type !== "status" || !port) {
    return;
  }
  event.waitUntil(
    caches
      .open(CACHE)
      .then(function (cache) {
        return Promise.all(
          FILES.map(function (name) {
            return cache.match(addressOf(name)).then(function (saved) {
              return saved === undefined ? name : null;
            });
          }),
        );
      })
      .then(function (missing) {
        port.postMessage({
          cache: CACHE,
          files: FILES,
          missing: missing.filter(function (name) {
            return name !== null;
          }),
        });
      }),
  );
});
