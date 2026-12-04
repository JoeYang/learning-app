// The spike page. A throwaway: it tests R1 to R4 of the design on the phone. Plain
// JavaScript, with no build step and no library, so that the page is as the browser sees it.
(function () {
  "use strict";

  function $(id) {
    return document.getElementById(id);
  }

  // ---------- the log: on the screen, and in localStorage so that it outlives the page ----------

  var LOG_KEY = "spike.log";
  var LOG_LIMIT = 200;
  var lines = [];
  try {
    lines = JSON.parse(localStorage.getItem(LOG_KEY) || "[]");
    if (!Array.isArray(lines)) {
      lines = [];
    }
  } catch {
    lines = [];
  }

  function log(text) {
    lines.push(new Date().toISOString() + " " + text);
    if (lines.length > LOG_LIMIT) {
      lines = lines.slice(-LOG_LIMIT);
    }
    try {
      localStorage.setItem(LOG_KEY, JSON.stringify(lines));
    } catch {
      // Storage may be full or refused. The screen still has the line.
    }
    $("log").value = lines.join("\n");
    $("log").scrollTop = $("log").scrollHeight;
  }

  // ---------- the saved item: IndexedDB, as the app will keep its saved items ----------

  function openDb() {
    return new Promise(function (resolve, reject) {
      var request = indexedDB.open("spike", 1);
      request.onupgradeneeded = function () {
        request.result.createObjectStore("items", { keyPath: "id" });
      };
      request.onsuccess = function () {
        resolve(request.result);
      };
      request.onerror = function () {
        reject(request.error);
      };
    });
  }

  // Runs one request on the store of items and closes the database again, so that a test
  // (or the phone) can delete it at any time.
  function inStore(mode, make) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var transaction = db.transaction("items", mode);
        var request = make(transaction.objectStore("items"));
        transaction.oncomplete = function () {
          db.close();
          resolve(request.result);
        };
        transaction.onerror = transaction.onabort = function () {
          db.close();
          reject(transaction.error || new Error("IndexedDB failed"));
        };
      });
    });
  }

  function getSavedItem() {
    return inStore("readonly", function (store) {
      return store.get("item");
    });
  }

  function saveItem(record) {
    return inStore("readwrite", function (store) {
      return store.put(record);
    });
  }

  // The saved copy if there is one; else the file, which is then saved with its date.
  function loadItem() {
    return getSavedItem()
      .catch(function (error) {
        log("item: the saved copy could not be read (" + error.name + ")");
        return undefined;
      })
      .then(function (saved) {
        if (saved) {
          log("item: using the copy saved " + saved.savedAt);
          return { record: saved, saved: true };
        }
        return fetch("item.html", { credentials: "same-origin" })
          .then(function (answer) {
            if (!answer.ok) {
              throw new Error("item.html answered " + answer.status);
            }
            return answer.text();
          })
          .then(function (text) {
            var record = {
              id: "item",
              text: text,
              savedAt: new Date().toISOString(),
            };
            return saveItem(record).then(
              function () {
                log("item: fetched and saved");
                return { record: record, saved: true };
              },
              function (error) {
                log("item: fetched, but not saved (" + error.name + ")");
                return { record: record, saved: false };
              },
            );
          });
      });
  }

  // ---------- the frame ----------

  var frame = null;
  var firstSoundTaps = 0;

  function setReport(id, text) {
    // textContent only: what the frame says is shown, never run as markup.
    $(id).textContent = String(text).slice(0, 120);
  }

  function showFrame(loaded) {
    var record = loaded.record;
    // A blob: address of the saved text: a service worker cannot serve a sandboxed frame,
    // so the app hands it its own copy. The sandbox is set before the address, so that the
    // first load is already sandboxed. No allow-same-origin: the frame has no origin.
    var url = URL.createObjectURL(
      new Blob([record.text], { type: "text/html" }),
    );
    frame = document.createElement("iframe");
    frame.id = "item";
    frame.title = "Item";
    frame.setAttribute("sandbox", "allow-scripts");
    frame.src = url;
    $("item-holder").append(frame);
    window.addEventListener("pagehide", function () {
      URL.revokeObjectURL(url);
    });
    setReport(
      "item-state",
      loaded.saved
        ? "Item saved " + record.savedAt
        : "Item shown, but not saved",
    );
  }

  function plural(count, word) {
    return count + " " + word + (count === 1 ? "" : "s");
  }

  // How the frame made the sound that it was told to play.
  function how(data) {
    return data.how === "data"
      ? "the data address"
      : "a blob: address made in the frame";
  }

  var reports = {
    hello: function (data, event) {
      setReport("r-origin", data.origin);
      setReport("r-message-origin", event.origin);
      setReport("r-protocol", data.protocol);
      setReport("r-cookies", data.cookies);
      setReport("r-storage", data.storage);
      setReport("r-parent", data.parent);
      log(
        "item: frame is up; origin " +
          data.origin +
          ", cookies " +
          data.cookies +
          ", storage " +
          data.storage +
          ", page " +
          data.parent,
      );
    },
    tap: function (data) {
      setReport("r-taps", Number(data.count));
    },
    sound: function (data) {
      var taps = Number(data.taps);
      if (firstSoundTaps === 0) {
        firstSoundTaps = taps;
        log(
          "R4 sound started after " +
            plural(taps, "tap") +
            ", from " +
            how(data),
        );
      }
      setReport("r-sound", "started after " + plural(firstSoundTaps, "tap"));
      setReport("r-how", how(data));
      // A deck needs a tap for each slide, so it needs the screen on while it plays.
      takeLock("the deck's sound started");
    },
    refused: function (data) {
      log(
        "R4 sound refused (" +
          data.name +
          ") at tap " +
          Number(data.taps) +
          ", from " +
          how(data),
      );
      setReport("r-sound", "refused (" + data.name + ")");
      setReport("r-how", how(data));
    },
    time: function (data) {
      setReport("r-time", Number(data.seconds).toFixed(1) + " s");
    },
    stopped: function (data) {
      setReport("r-time", Number(data.seconds).toFixed(1) + " s");
      setReport("r-sound", "stopped");
      dropLock("the deck stopped");
    },
    ended: function () {
      setReport("r-sound", "ended");
      dropLock("the deck stopped");
    },
    "audio-error": function (data) {
      log(
        "R4 the frame's audio failed, code " +
          Number(data.code) +
          ", from " +
          how(data),
      );
      setReport("r-sound", "failed (code " + Number(data.code) + ")");
      setReport("r-how", how(data));
    },
  };

  // Only what the frame that this page made says is taken in: any other window, and any
  // message of an unknown kind, is ignored and noted.
  window.addEventListener("message", function (event) {
    if (frame === null || event.source !== frame.contentWindow) {
      log("ignored a message from another window");
      return;
    }
    var data = event.data;
    var kind = data && typeof data === "object" ? data.type : undefined;
    if (
      typeof kind !== "string" ||
      !Object.prototype.hasOwnProperty.call(reports, kind)
    ) {
      log("ignored a message of an unknown kind from the frame");
      return;
    }
    reports[kind](data, event);
  });

  // ---------- what the phone keeps: the Home Screen app's own storage (R3) ----------

  var FIRST_SEEN_KEY = "spike.firstSeen";

  function reportDisplay() {
    var standalone =
      navigator.standalone === true ||
      (window.matchMedia &&
        window.matchMedia("(display-mode: standalone)").matches);
    log(
      "R3 display: " +
        (standalone ? "Home Screen app" : "Safari or browser tab"),
    );
  }

  // The time of the first open: if it is still there a week later, the storage was kept.
  function reportFirstSeen() {
    try {
      var earlier = localStorage.getItem(FIRST_SEEN_KEY);
      if (earlier) {
        log("R3 first seen: " + earlier + " (an earlier open)");
        return;
      }
      var now = new Date().toISOString();
      localStorage.setItem(FIRST_SEEN_KEY, now);
      log("R3 first seen: " + now + " (this open is the first)");
    } catch (error) {
      log("R3 first seen: storage refused (" + error.name + ")");
    }
  }

  function reportSavedItem() {
    return getSavedItem().then(
      function (saved) {
        log("R3 saved item: " + (saved ? saved.savedAt : "none"));
      },
      function (error) {
        log("R3 saved item: error (" + error.name + ")");
      },
    );
  }

  function megabytes(bytes) {
    return (bytes / 1e6).toFixed(1) + " MB";
  }

  // One call of navigator.storage: a browser without it says "not supported", and a call
  // that is refused says the name of its error.
  function askStorage(name, say) {
    var storage = navigator.storage;
    if (!storage || typeof storage[name] !== "function") {
      log("R3 " + name + "(): not supported");
      return Promise.resolve();
    }
    return Promise.resolve()
      .then(function () {
        return storage[name]();
      })
      .then(
        function (answer) {
          log("R3 " + name + "(): " + say(answer));
        },
        function (error) {
          log("R3 " + name + "(): refused (" + error.name + ")");
        },
      );
  }

  function reportStorage() {
    return askStorage("persist", function (granted) {
      return granted ? "granted" : "not granted";
    })
      .then(function () {
        return askStorage("persisted", function (kept) {
          return kept ? "yes" : "no";
        });
      })
      .then(function () {
        return askStorage("estimate", function (estimate) {
          var share = estimate.quota
            ? " (" + Math.round((100 * estimate.usage) / estimate.quota) + "%)"
            : "";
          return (
            "used " +
            megabytes(estimate.usage) +
            " of " +
            megabytes(estimate.quota) +
            share
          );
        });
      });
  }

  // ---------- the screen kept on, for a deck (R1) ----------

  var wakeLock = null;
  var wantLock = false;
  var requesting = false;
  var releaseWhy = "by the browser";

  function showKeepButton() {
    $("keep-awake").textContent = wakeLock
      ? "Let the screen sleep"
      : "Keep screen on";
  }

  function takeLock(why) {
    wantLock = true;
    if (!navigator.wakeLock) {
      log("R1 wake lock: not supported");
      return;
    }
    if (wakeLock || requesting) {
      return;
    }
    requesting = true;
    navigator.wakeLock.request("screen").then(
      function (lock) {
        requesting = false;
        wakeLock = lock;
        showKeepButton();
        log("R1 wake lock: taken (" + why + ")");
        lock.addEventListener("release", function () {
          if (wakeLock === lock) {
            wakeLock = null;
          }
          showKeepButton();
          log("R1 wake lock: released (" + releaseWhy + ")");
          releaseWhy = "by the browser";
        });
      },
      function (error) {
        requesting = false;
        log("R1 wake lock: refused (" + error.name + ")");
      },
    );
  }

  function dropLock(why) {
    wantLock = false;
    if (wakeLock) {
      releaseWhy = why;
      wakeLock.release();
    }
  }

  function setupWakeLock() {
    log(
      "R1 wake lock API: " + (navigator.wakeLock ? "present" : "not supported"),
    );
    $("keep-awake").addEventListener("click", function () {
      if (wakeLock) {
        dropLock("the button");
      } else {
        takeLock("the button");
      }
    });
    // The phone lets go of the lock when the page goes to the back: take it again when the
    // page comes back, if it is still wanted.
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible" && wantLock && !wakeLock) {
        takeLock("the page came back to the front");
      }
    });
  }

  // ---------- the listen: played by this page, with lock-screen controls (R1) ----------

  function at(audio) {
    return audio.currentTime.toFixed(1) + " s";
  }

  function setupMediaSession(audio) {
    if (!navigator.mediaSession) {
      log("R1 media session API: not supported");
      return;
    }
    log("R1 media session API: present");
    navigator.mediaSession.metadata = new MediaMetadata({
      title: "Spike listen",
      artist: "Joe's Learning App",
      album: "Spike",
    });
    // What the lock screen asks of the page: play, pause, 10 seconds back or on, stop.
    var actions = {
      play: function () {
        return audio.play().catch(function (error) {
          log("R1 media session play failed (" + error.name + ")");
        });
      },
      pause: function () {
        audio.pause();
      },
      seekbackward: function (details) {
        var offset = (details && details.seekOffset) || 10;
        audio.currentTime = Math.max(0, audio.currentTime - offset);
      },
      seekforward: function (details) {
        var offset = (details && details.seekOffset) || 10;
        audio.currentTime = Math.min(
          audio.duration || Infinity,
          audio.currentTime + offset,
        );
      },
      stop: function () {
        audio.pause();
        audio.currentTime = 0;
      },
    };
    Object.keys(actions).forEach(function (name) {
      try {
        navigator.mediaSession.setActionHandler(name, function (details) {
          log("R1 media session action: " + name + " at " + at(audio));
          return actions[name](details);
        });
      } catch (error) {
        log(
          "R1 media session " + name + ": not supported (" + error.name + ")",
        );
      }
    });
  }

  function setPlaybackState(state) {
    if (navigator.mediaSession) {
      navigator.mediaSession.playbackState = state;
    }
  }

  function setupListen() {
    var audio = $("listen");
    function say(text) {
      $("listen-state").textContent = text;
    }
    $("listen-play").addEventListener("click", function () {
      audio.play().catch(function (error) {
        say("refused (" + error.name + ")");
        log("R1 listen: refused (" + error.name + ")");
      });
    });
    $("listen-pause").addEventListener("click", function () {
      audio.pause();
    });
    audio.addEventListener("playing", function () {
      say("playing");
      setPlaybackState("playing");
      log("R1 listen: playing at " + at(audio));
    });
    audio.addEventListener("pause", function () {
      say("paused");
      setPlaybackState("paused");
      log("R1 listen: paused at " + at(audio));
    });
    audio.addEventListener("ended", function () {
      say("ended");
      log("R1 listen: ended");
    });
    audio.addEventListener("error", function () {
      var code = audio.error ? audio.error.code : 0;
      say("failed (code " + code + ")");
      log("R1 listen: failed, code " + code);
    });
    audio.addEventListener("timeupdate", function () {
      $("listen-time").textContent = at(audio);
    });
    // What happened while the screen was locked shows here when the page comes back.
    document.addEventListener("visibilitychange", function () {
      log(
        "page " +
          document.visibilityState +
          "; the listen is " +
          (audio.paused ? "paused" : "playing") +
          " at " +
          at(audio),
      );
    });
    setupMediaSession(audio);
  }

  // ---------- the service worker: the page works with no network ----------

  function setStatus(text) {
    $("status").textContent = text;
  }

  function withTimeout(promise, ms, message) {
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () {
        reject(new Error(message));
      }, ms);
      promise.then(
        function (value) {
          clearTimeout(timer);
          resolve(value);
        },
        function (error) {
          clearTimeout(timer);
          reject(error);
        },
      );
    });
  }

  // Asks the worker which of its files it has. The page may say "Offline ready" only when
  // the worker controls it and has them all.
  function askWorker() {
    return new Promise(function (resolve) {
      var channel = new MessageChannel();
      channel.port1.onmessage = function (event) {
        resolve(event.data);
      };
      navigator.serviceWorker.controller.postMessage({ type: "status" }, [
        channel.port2,
      ]);
    });
  }

  function startWorker() {
    if (!("serviceWorker" in navigator)) {
      setStatus("Not offline ready: this browser has no service worker");
      log("SW: not supported");
      return;
    }
    // Listened for before the worker is registered, so that the change cannot be missed.
    var controlled = new Promise(function (resolve) {
      if (navigator.serviceWorker.controller) {
        resolve();
      } else {
        navigator.serviceWorker.addEventListener(
          "controllerchange",
          function () {
            resolve();
          },
          { once: true },
        );
      }
    });
    navigator.serviceWorker
      .register("sw.js", { scope: "./" })
      .then(function (registration) {
        log("SW: registered, scope " + registration.scope);
        var worker =
          registration.installing ||
          registration.waiting ||
          registration.active;
        if (worker) {
          worker.addEventListener("statechange", function () {
            log("SW: " + worker.state);
            if (
              worker.state === "redundant" &&
              !navigator.serviceWorker.controller
            ) {
              setStatus(
                "Not offline ready: the worker did not install (a file was refused?)",
              );
            }
          });
        }
        return withTimeout(
          Promise.all([navigator.serviceWorker.ready, controlled]),
          20000,
          "the worker did not take over in 20 s (a hard reload skips it)",
        );
      })
      .then(function () {
        return withTimeout(askWorker(), 5000, "the worker did not answer");
      })
      .then(function (status) {
        if (status.missing.length > 0) {
          setStatus("Not offline ready: missing " + status.missing.join(", "));
          log("SW: missing " + status.missing.join(", "));
        } else {
          setStatus("Offline ready");
          log("SW: offline ready, cache " + status.cache);
        }
      })
      .catch(function (error) {
        setStatus("Not offline ready: " + error.message);
        log("SW: " + error.name + ": " + error.message);
      });
  }

  // ---------- start ----------

  // Something of the page's own for the frame to be refused: the frame looks for it.
  try {
    document.cookie = "spike-probe=1; path=/spike/; SameSite=Strict";
  } catch (error) {
    log("the page could not set its probe cookie (" + error.name + ")");
  }
  log("---- opened: " + navigator.userAgent);
  reportDisplay();
  reportFirstSeen();
  setupWakeLock();
  setupListen();
  startWorker();
  loadItem()
    .then(showFrame, function (error) {
      setReport("item-state", "Item not saved");
      log("item: not saved, and not fetched: " + error.message);
    })
    .then(reportSavedItem)
    .then(reportStorage);

  $("ask-storage").addEventListener("click", function () {
    reportSavedItem().then(reportStorage);
  });

  $("copy").addEventListener("click", function () {
    var box = $("log");
    function selectIt() {
      box.focus();
      box.select();
      box.setSelectionRange(0, box.value.length);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(box.value).then(
        function () {
          log("the log was copied");
        },
        function (error) {
          log(
            "copy refused (" +
              error.name +
              "): the log is selected, copy it by hand",
          );
          selectIt();
        },
      );
    } else {
      log("copy is not supported: the log is selected, copy it by hand");
      selectIt();
    }
  });
})();
