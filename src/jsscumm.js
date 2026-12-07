var ScummVM = {
  width: 320,
  height: 200,
  // The engine always renders at the logical 320x200 above; `scale` only
  // enlarges the visible canvas. Set it to 1 for the previous behaviour.
  scale: 2,
  // 320x200 was shown on 4:3 monitors, so its pixels were not square. This
  // stretches the picture back to the shape it was drawn for: 200 * 1.2 = 240
  // rows, i.e. a 640x480 canvas at scale 2. Set it to 1 for square pixels.
  pixelAspect: 1.2,
  engines: {},
  engine: null,
  canvas: null,
  context: null,
  debugLevel: 3
};

// The newest line goes at the top of the log, and opening the log shows
// the top, so the latest is the first thing read.
var logScreen = null;
function log(message) {
  // window.console.log(message);
  var el = document.getElementById("console");
  if (!el) return;
  if (!logScreen) {
    logScreen = el.parentNode;
    var details = logScreen.parentNode;
    details.addEventListener("toggle", function() {
      if (details.open) logScreen.scrollTop = 0;
    });
  }
  el.insertAdjacentHTML("afterbegin", message + "<br />");
  // keep the newest few hundred lines; it used to grow for the whole game
  if (el.childNodes.length > 1000)
    while (el.childNodes.length > 600) el.removeChild(el.lastChild);
}

function debug(level, message) {
  if(level <= ScummVM.debugLevel)
    log(message);
}

function error(message) {
  log("ERROR "+message);
}

function assert(condition) {
  if(!condition) {
    log("ASSERTION FAILED!");
  }
}

(function(){
  var canvas = document.getElementById("jsscummvm");
  ScummVM.load = function(game) {
    var t = ScummVM, v8 = !!(t.source && t.source.version >= 8);
    t.canvas = canvas;
    // v8 (The Curse of Monkey Island) is drawn at 640x480, square pixels,
    // shown as is; the older games at 320x200, doubled and stretched to 4:3
    t.width = v8 ? 640 : 320;
    t.height = v8 ? 480 : 200;
    t.scale = v8 ? 1 : 2;
    t.pixelAspect = v8 ? 1 : 1.2;
    t.init_graphics();
    t.engine = ScummVM.engines.SCUMM;
    // shutdown() leaves this set; clear it or the new run quits on its
    // first tick.
    t.engine._shouldQuit = false;
    t.engine.init(game, t.source && t.source.version);
    t.engine.go();
  };

  // Stop the engine and blank the screen. The main loop is a setInterval
  // that schedules a setTimeout per frame, so killing the interval can
  // still leave one frame pending -- _shouldQuit makes that frame bail out
  // before it draws, rather than painting over the blanked screen.
  ScummVM.shutdown = function() {
    var t = ScummVM, e = t.engine;
    if(e) {
      e._shouldQuit = true;
      if(e._timer) { window.clearTimeout(e._timer); e._timer = 0; }
      if(e.shutdownSound) e.shutdownSound();
    }
    t.engine = null;
    if(t.context) {
      t.context.fillStyle = "black";
      t.context.fillRect(0, 0, t.width, t.height);
      t.present();
    }
  };
  ScummVM.init_graphics = function() {
    var t = this;

    // Everything in the engine draws through t.context at 320x200. Point it
    // at an offscreen buffer of exactly that size and blow the buffer up to
    // the visible canvas in present(), so the canvas can be as large as we
    // like without the engine ever knowing about it.
    t.buffer = document.createElement("canvas");
    t.buffer.width = t.width;
    t.buffer.height = t.height;
    t.context = t.buffer.getContext('2d');

    t.canvas.width = t.width * t.scale;
    t.canvas.height = Math.round(t.height * t.scale * t.pixelAspect);
    t.displayContext = t.canvas.getContext('2d');
    // Nearest-neighbour, so upscaled pixel art stays crisp rather than blurry.
    t.displayContext.imageSmoothingEnabled = false;
    t.displayContext.mozImageSmoothingEnabled = false;
    t.displayContext.webkitImageSmoothingEnabled = false;
    t.displayContext.msImageSmoothingEnabled = false;

    t.context.fillRect(0,0,t.width,t.height);
    t.present();
  };

  ScummVM.present = function() {
    var t = this, e = t.engine;
    // a screen shake moves the picture down a few lines
    var shake = e && e._shakePos ? Math.round(e._shakePos * t.canvas.height / t.height) : 0;
    if (shake) {
      t.displayContext.fillStyle = "black";
      t.displayContext.fillRect(0, 0, t.canvas.width, shake);
    }
    t.displayContext.drawImage(t.buffer,
      0, 0, t.width, t.height,
      0, shake, t.canvas.width, t.canvas.height);

    // The cursor goes on last, onto the visible canvas rather than the
    // buffer, so it can be moved by calling present() again without
    // smearing and without waiting for the next engine frame.
    // (none while a movie plays: smush_player.cpp hides it)
    if (e && e.drawCursorTo && !e._smushActive) {
      e.drawCursorTo(t.displayContext,
                     t.canvas.width / t.width,
                     t.canvas.height / t.height);
    }
  };

  // --- mouse ------------------------------------------------------------
  // The canvas is displayed at an arbitrary size; the engine thinks in
  // 320x200. Map through the element's rect rather than its backing store,
  // since CSS scales it to fit the window.
  function toScreen(e) {
    var t = ScummVM, r = t.canvas.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    return {
      x: Math.floor((e.clientX - r.left) / r.width  * t.width),
      y: Math.floor((e.clientY - r.top)  / r.height * t.height)
    };
  }

  function track(e) {
    var p = toScreen(e), eng = ScummVM.engine;
    if (!p || !eng) return;
    eng._mouse.x = p.x;
    eng._mouse.y = p.y;
    // repaint immediately: the engine frame rate is far too low to move a
    // cursor at
    if (ScummVM.buffer) ScummVM.present();
  }

  canvas.addEventListener("mousemove", track);

  // Keep the cursor pulsing (and present) even when neither the pointer nor
  // the engine is moving -- the engine's own frame rate is far too low.
  window.setInterval(function () {
    if (ScummVM.buffer && ScummVM.engine) ScummVM.present();
  }, 60);

  canvas.addEventListener("mousedown", function(e) {
    var eng = ScummVM.engine;
    track(e);
    if (!eng) return;
    // MS_DOWN | MS_CLICKED: processInput consumes the CLICKED bit each frame
    if (e.button === 0) eng._leftBtnPressed  |= MS_DOWN | MS_CLICKED;
    if (e.button === 2) eng._rightBtnPressed |= MS_DOWN | MS_CLICKED;
    e.preventDefault();
  });

  canvas.addEventListener("mouseup", function(e) {
    var eng = ScummVM.engine;
    if (!eng) return;
    if (e.button === 0) eng._leftBtnPressed  &= ~MS_DOWN;
    if (e.button === 2) eng._rightBtnPressed &= ~MS_DOWN;
  });

  // right click is a verb action in SCUMM, not a context menu
  canvas.addEventListener("contextmenu", function(e) { e.preventDefault(); });

  // Keys go to the engine as ScummVM's processKeyboard sees them: Esc skips
  // a cutscene, '.' a line of speech, space pauses, the rest reach the
  // game's input script (verb shortcuts and so on). keydown, because Esc
  // never fires keypress.
  // A key for the game, as processKeyboard takes it, from the keyboard
  // (below) or from a touch screen's keys. False if the game does not take
  // it: not running, the save menu up, or not a key it uses.
  // Rooms where the game takes typed text, Backspace included: Monkey
  // Island 2's copy protection (ScummVM's virtual keyboard rooms)
  var TYPING_ROOMS = {monkey2: 108};
  ScummVM.pressKey = function(key, code, ctrl) {
    var eng = ScummVM.engine, ascii;
    if (!eng || !eng._timer || eng._menuOpen) return false;
    // Backspace skips a scene as Esc does: in full screen a browser may
    // keep Esc for itself
    if (key == "Backspace" && TYPING_ROOMS[eng._game] !== eng._currentRoom) {
      key = "Escape";
      code = "Escape";
    }
    if (key.length == 1) ascii = key.charCodeAt(0) & 0xFF;
    else ascii = {Enter: 13, Tab: 9, Escape: 27, Backspace: 8}[key] || 0;
    if (!ascii && !/^F[1-9]$/.test(code)) return false;
    // queued, one taken a frame: keys typed faster than the game's frames
    // (a copy protection answer, say) would otherwise overwrite each other
    if (eng._keyQueue.length < 16) eng._keyQueue.push({code: code, ascii: ascii, ctrl: !!ctrl});
    return true;
  };

  window.document.addEventListener("keydown", function(e) {
    if (e.metaKey || e.altKey) return;
    if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    // nor while a box (the feed's, the shelf's) is up
    if (document.querySelector("dialog[open]")) return;
    // Enter or Space on a focused control is for the control
    if (e.target && /^(speaker-knob|sound-switch|info-switch)$/.test(e.target.id) && /^(Enter| )$/.test(e.key)) return;
    if (e.target && e.target.classList && e.target.classList.contains("vkey") && /^(Enter| )$/.test(e.key)) return;
    if (ScummVM.pressKey(e.key, e.code, e.ctrlKey)) e.preventDefault();
  });

  // --- the speakers' light and knob --------------------------------------
  // Browsers hold sound back until the first click or key press on the
  // page, unless they trust the site. While held back the light on the
  // speaker is red; once sound may play
  // (and the game's AudioContext, if it has one yet, is running) it turns
  // green. The knob mutes the game (sound.js), and so does the sound button
  // on the monitor that stands in for it when the speakers are hidden; the
  // light is red while the sound is off.
  var desk = document.querySelector(".desk"),
      soundControls = [document.getElementById("speaker-knob"), document.getElementById("sound-switch")],
      activated = false, watched = null,
      // whether the sound was on but held back when the button went down
      // (the press itself lets it play, so by the click it no longer is)
      heldAtPress = false;

  // The controls show the choice -- sound on or off -- which the session
  // keeps (sound.js); that the browser is still holding it back after a
  // reload is the light's to say
  function updateSoundControls() {
    var on = !ScummVM.muted;
    if (desk) desk.classList.toggle("is-sound-off", !!ScummVM.muted);
    soundControls.forEach(function(el) {
      if (!el) return;
      el.setAttribute("aria-pressed", on ? "true" : "false");
      el.title = !on ? "Sound off: click to turn it on"
        : desk && desk.classList.contains("is-muted") ? "Sound on, held back by the browser: click to hear it"
        : "Sound on: click to mute the game";
    });
  }

  soundControls.forEach(function(el) {
    if (!el) return;
    el.addEventListener("click", function(e) {
      // On, but held back by the browser since the page was reloaded (the
      // light red): this click is what lets the sound play, so it starts
      // it rather than switching it off
      var held = heldAtPress;
      heldAtPress = false;
      if (!held && ScummVM.setMuted) ScummVM.setMuted(!ScummVM.muted);
      updateSoundControls();
      window.setTimeout(updateSpeakerLight, 200);
      // after a mouse click, give the keyboard back to the game
      if (e.detail) el.blur();
    });
  });
  updateSoundControls();

  function updateSpeakerLight() {
    var ctx = ScummVM.audioContext, ok;
    if (ctx && ctx !== watched) {
      watched = ctx;
      ctx.addEventListener("statechange", updateSpeakerLight);
    }
    // Once the game has its AudioContext, the light follows it: a browser
    // that lets the page play sound without a click (Chrome, for a site
    // played often) starts it running, and that is green with no click.
    // (suspended by the save menu is still sound that may play)
    if (ctx) ok = ctx.state == "running" || !!ScummVM.soundSuspended;
    else ok = activated || !!(navigator.userActivation && navigator.userActivation.hasBeenActive) ||
      !!(navigator.getAutoplayPolicy && navigator.getAutoplayPolicy("audiocontext") == "allowed");
    if (!desk) return;
    desk.classList.toggle("is-muted", !ok);
    desk.querySelectorAll(".speaker").forEach(function(el) {
      if (ok) el.removeAttribute("title");
      else el.title = "Click the page to turn the sound on";
    });
    updateSoundControls();
  }

  ["mousedown", "keydown", "touchstart"].forEach(function(type) {
    window.addEventListener(type, function() {
      heldAtPress = !ScummVM.muted && !!desk && desk.classList.contains("is-muted");
      activated = true;
      updateSpeakerLight();
      // the AudioContext resumes asynchronously; statechange covers it once
      // it exists, this covers the one created by this same gesture
      window.setTimeout(updateSpeakerLight, 200);
    }, true);
  });
  updateSpeakerLight();
  // sound.js, which reads whether the sound was left on, loads after this
  document.addEventListener("DOMContentLoaded", updateSpeakerLight);
  // the game made its AudioContext (sound.js)
  window.addEventListener("jsscumm-audiocontext", updateSpeakerLight);

  // --- the Info switch ----------------------------------------------------
  // At the top of the page: info mode shows the engine log, the
  // instructions and the credits on the plain page, in place of the 90s
  // desk around the computer (all CSS, in index.html). Kept in
  // localStorage; the head script applies it before the first paint.
  var root = document.documentElement, infoSwitch = document.getElementById("info-switch");
  if (infoSwitch) {
    infoSwitch.setAttribute("aria-pressed", root.classList.contains("has-info") ? "true" : "false");
    infoSwitch.addEventListener("click", function(e) {
      var on = root.classList.toggle("has-info");
      root.classList.toggle("has-room", !on);
      infoSwitch.setAttribute("aria-pressed", on ? "true" : "false");
      try { window.localStorage.setItem("jsscummvm.info", on ? "1" : "0"); } catch (err) { /* not kept */ }
      if (e.detail) infoSwitch.blur();
      queueFit();
    });
  }

  // --- the room's things at the window's edges ----------------------------
  // The desk runs off both sides of the window, but what stands on it and
  // hangs on the wall should not be cut in half: like the speakers, each
  // fades out once any part of it would be past an edge (.is-out, in
  // index.html). They are sized from the monitor, which CSS sizes from the
  // window, so they are measured again whenever the window changes.
  var roomThings = document.querySelectorAll(".room > :not(.room-wall):not(.room-desktop), .room-mid > *, .room-front > *"),
      fitQueued = false;

  function fitRoom() {
    var width = root.clientWidth;
    fitQueued = false;
    if (!root.classList.contains("has-room")) { shelfAway(); return; }
    arrangeShelves();
    centreShelf();
    roomThings.forEach(function(el) {
      // the lamp is an empty box with its arms hanging out of it, so take
      // in everything inside each one
      var left = Infinity, right = -Infinity;
      [el].concat(Array.prototype.slice.call(el.querySelectorAll("*"))).forEach(function(part) {
        var r = part.getBoundingClientRect();
        if (!r.width && !r.height) return;
        left = Math.min(left, r.left);
        right = Math.max(right, r.right);
      });
      el.classList.toggle("is-out", left < 0 || right > width);
    });
    shelfAway();
  }

  // The shelf cannot be seen -- Info is on, or it would be cut by the
  // window's edge -- and the Games switch shows instead (the carousel)
  function shelfAway() {
    var away = !root.classList.contains("has-room");
    document.querySelectorAll(".room-shelf").forEach(function(shelf) {
      if (shelf.classList.contains("is-out") && shelf.getBoundingClientRect().width) away = true;
    });
    root.classList.toggle("shelf-away", away);
  }

  // More than this many pixels of boxes, and they go on two shelves
  var ONE_SHELF_PX = 465;

  // The boxes, in the feed's order, on one shelf -- or, if they are too
  // wide together, on two, the books making way for the second: split
  // where the two come out nearest the same width
  function arrangeShelves() {
    var shelves = document.querySelectorAll(".room-shelf"), top = shelves[0], lower = shelves[1],
        boxes, widths, total = 0, best = Infinity, split = 0, sum = 0, i, two;
    if (!top || !lower) return;
    boxes = Array.prototype.slice.call(document.querySelectorAll(".room-shelf > button"));
    boxes.sort(function(a, b) { return a.dataset.order - b.dataset.order; });
    boxes.forEach(function(box) { top.appendChild(box); });
    widths = boxes.map(function(box) { return box.getBoundingClientRect().width; });
    widths.forEach(function(w) { total += w; });
    two = total > ONE_SHELF_PX && boxes.length > 1;
    root.classList.toggle("two-shelves", two);
    if (!two) return;
    for (i = 1; i < boxes.length; i++) {
      sum += widths[i - 1];
      if (Math.abs(total - 2 * sum) < best) { best = Math.abs(total - 2 * sum); split = i; }
    }
    boxes.slice(split).forEach(function(box) { lower.appendChild(box); });
  }

  // Each shelf stands halfway between the window's left edge and the
  // monitor's: its middle there, however many boxes are on it
  function centreShelf() {
    var monitor = document.querySelector("#crt .monitor"), m;
    if (!monitor) return;
    m = monitor.getBoundingClientRect();
    if (!m.width) return;
    document.querySelectorAll(".room-shelf").forEach(function(shelf) {
      var parent = shelf.offsetParent, w = shelf.getBoundingClientRect().width;
      if (!parent || !w) return;
      shelf.style.left = Math.round(m.left / 2 - w / 2 - parent.getBoundingClientRect().left) + "px";
    });
  }

  function queueFit() {
    if (fitQueued) return;
    fitQueued = true;
    window.requestAnimationFrame(fitRoom);
  }

  window.addEventListener("resize", queueFit);
  fitRoom();

  // --- the scan lines -----------------------------------------------------
  // A CRT's beam draws each of the picture's 200 rows as a soft line,
  // brightest in its middle and fading towards the dark gap before the
  // next. Hard-edged bands a third of a row tall, at 2.7 or 4.8 screen
  // pixels a row, fall between pixels: rounded, some come out one pixel and
  // some two. So, as CRT shaders do, the gap's darkness is a smooth curve,
  // and each of the screen's real pixels gets that curve averaged over the
  // part of a row it covers: every row then darkens the screen by the same
  // amount whatever its pixels, and the lines look even. With fewer than
  // about three pixels a row there is no room to draw a line at all, only
  // a pattern that beats against the rows, so they fade out there.
  var scanlines = document.querySelector(".scanlines");
  if (scanlines && window.ResizeObserver) {
    var SCAN_ROWS = 200, SCAN_DARK = 0.34, lineCanvas = document.createElement("canvas"), lineHeight = 0;
    lineCanvas.width = 1;
    scanlines.appendChild(lineCanvas);

    // how dark the beam leaves a point u (0 to 1) of the way down a row:
    // nothing in the middle, all of SCAN_DARK at the edges between rows
    var gapDarkness = function(u) {
      var c = (1 + Math.cos(2 * Math.PI * u)) / 2;
      return c * c;
    };

    var drawScanlines = function(height) {
      var ctx, img, perRow = height / SCAN_ROWS, strength, y, k, sum, a, SUB = 16;
      if (!(height > 0) || height == lineHeight) return;
      lineHeight = height;
      lineCanvas.height = height;
      ctx = lineCanvas.getContext("2d");
      if (!ctx) return;
      // full from three pixels a row, none at one and a half
      strength = SCAN_DARK * Math.max(0, Math.min(1, (perRow - 1.5) / 1.5));
      img = ctx.createImageData(1, height);
      for (y = 0; y < height; y++) {
        for (sum = 0, k = 0; k < SUB; k++) sum += gapDarkness((y + (k + 0.5) / SUB) / perRow);
        a = Math.round(255 * strength * sum / SUB);
        img.data[y * 4 + 3] = a;
      }
      ctx.putImageData(img, 0, 0);
      scanlines.classList.add("is-drawn");
    };

    var lineObserver = new ResizeObserver(function(entries) {
      var e = entries[entries.length - 1], box = e.devicePixelContentBoxSize, height;
      if (box && box[0]) height = box[0].blockSize;
      else height = Math.round(e.contentRect.height * (window.devicePixelRatio || 1));
      drawScanlines(height);
    });
    // Safari has no device-pixel box: there, CSS pixels times the ratio
    try { lineObserver.observe(scanlines, { box: "device-pixel-content-box" }); }
    catch (err) { lineObserver.observe(scanlines); }
  }

  // --- the shelf ----------------------------------------------------------
  // A box on the shelf for each game in the feed, showing the spine picture
  // the feed gives it (made as wide as that picture is for its height), or
  // just its name if it has none. Clicking one loads that game, after
  // asking first; not the game already in the machine.
  // how many characters of a name fit down a box at the full size
  var NAME_FITS = 25;
  function stockShelf(games) {
    var shelf = document.querySelector(".room-shelf");
    if (!shelf) return;
    document.querySelectorAll(".room-shelf").forEach(function(el) { el.textContent = ""; });
    games.forEach(function(game, order) {
      var box = document.createElement("button"),
          spine = game.item && game.item.spine,
          name = document.createElement("b");
      box.type = "button";
      box.title = game.title;
      box.setAttribute("aria-label", game.title);
      box.dataset.game = game.id;
      box.dataset.order = order;
      if (!game.supported) box.classList.add("unsupported");
      box.addEventListener("click", function() { askToLoad(game); });
      // a click leaves the focus where it was (the DOS prompt, say), for the
      // box to give back when it closes
      box.addEventListener("mousedown", function(e) { e.preventDefault(); });
      // the name shows until the spine picture has come (index.html),
      // smaller the longer it is, so the whole of it fits down the box
      name.textContent = game.title;
      if (game.title.length > NAME_FITS)
        name.style.fontSize = (0.32 * NAME_FITS / game.title.length).toFixed(3) + "em";
      box.appendChild(name);
      shelf.appendChild(box);
      takeDown(box, game);
      function plain() {
        box.classList.add("no-spine");
        box.classList.remove("has-spine");
        box.style.backgroundImage = "";
        queueFit();
      }
      if (typeof spine != "string" || !/^https?:\/\//i.test(spine)) { plain(); return; }
      var img = new Image();
      img.onload = function() {
        if (!img.naturalWidth || !img.naturalHeight) { plain(); return; }
        box.style.setProperty("--aspect", (img.naturalWidth / img.naturalHeight).toFixed(4));
        box.style.backgroundImage = "url(\"" + spine.replace(/["\\\n]/g, encodeURIComponent) + "\")";
        box.classList.add("has-spine");
        queueFit();
      };
      img.onerror = plain;
      img.src = spine;
    });
    markCurrentGame();
    queueFit();
    carouselGames = games;
    carouselBuilt = false;
    if (gamesSwitch) gamesSwitch.hidden = !games.length;
  }

  // --- a box taken off the shelf ------------------------------------------
  // Pointed at for a moment (with a mouse: a touch screen has no pointing),
  // a box comes off the shelf towards us and turns to show its front cover:
  // a box with depth, the spine down both its sides, as deep as the spine
  // is wide.
  // Pointed away from, it goes back; clicked, it loads as its spine does.
  var turnStage = null, turnOpen = null, HOVER_MS = 650,
      // a box on its way back, and what waits for it to be on the shelf
      turnReturning = null, afterReturn = null;
  function whenShelved(fn) {
    if (turnReturning) afterReturn = fn;
    else fn();
  }
  var canHover = window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  function cssUrl(u) { return "url(\"" + String(u).replace(/["\\\n]/g, encodeURIComponent) + "\")"; }
  function takeDown(box, game) {
    var cover = game.item && game.item.thumbnail, timer = 0, img = null;
    if (!canHover || typeof cover != "string" || !/^https?:\/\//i.test(cover)) return;
    box.addEventListener("mouseenter", function() {
      if (turnOpen && turnOpen.box === box) { turnOpen.stay(); return; }
      if (!img) { img = new Image(); img.src = cover; }
      clearTimeout(timer);
      timer = setTimeout(function() {
        // none comes out while another is going back
        whenShelved(function() {
          if (!box.matches(":hover") || box.classList.contains("no-spine")) return;
          if (img.complete && img.naturalWidth) turn(box, game, img);
          else img.onload = function() { if (box.matches(":hover")) whenShelved(function() { turn(box, game, img); }); };
        });
      }, HOVER_MS);
    });
    box.addEventListener("mouseleave", function() {
      clearTimeout(timer);
      if (turnOpen && turnOpen.box === box) turnOpen.leave();
    });
  }
  function turn(box, game, img) {
    if (turnOpen) turnOpen.close(true);
    if (!document.documentElement.classList.contains("has-room")) return;
    if (!turnStage) {
      turnStage = document.createElement("div");
      turnStage.className = "box3d-stage";
      turnStage.setAttribute("aria-hidden", "true");
      document.body.appendChild(turnStage);
    }
    var r = box.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight,
        cs = getComputedStyle(box),
        H = Math.min(vh * 0.62, 460), W = H * img.naturalWidth / img.naturalHeight,
        D = H * (r.width / r.height),
        s = r.height / H,
        // from where the spine stands, out and down a little, kept on screen
        x0 = r.left + r.width / 2, y0 = r.top + r.height / 2,
        x1 = Math.max(W / 2 + 24, Math.min(vw - W / 2 - 24, x0 + W * 0.35)),
        y1 = Math.max(H / 2 + 16, Math.min(vh - H / 2 - 16, y0 + H * 0.35)),
        el = document.createElement("div"), face;
    el.className = "box3d" + (box.classList.contains("unsupported") ? " unsupported" : "");
    el.style.width = W + "px";
    el.style.height = H + "px";
    el.style.setProperty("--d", D + "px");
    el.style.setProperty("--w-half", W / 2 + "px");
    el.style.setProperty("--h-half", H / 2 + "px");
    el.style.setProperty("--spine-bg", cs.getPropertyValue("--spine-bg") || "#3a3f5a");
    [["front", cssUrl(img.src)], ["back", ""], ["spine", box.style.backgroundImage],
     ["side", box.style.backgroundImage], ["top", ""], ["bottom", ""]].forEach(function(f) {
      face = document.createElement("i");
      face.className = "box3d-" + f[0];
      if (f[1]) face.style.backgroundImage = f[1];
      el.appendChild(face);
    });
    function at(x, y, scale, z, ry, rx) {
      return "translate3d(" + (x - W / 2) + "px," + (y - H / 2) + "px,0) scale3d(" + scale + "," + scale + "," + scale +
             ") translateZ(" + z + "px) rotateY(" + ry + "deg) rotateX(" + rx + "deg)";
    }
    // on the shelf: spine to us, its face where the spine picture is
    // first drawn straight out of the shelf towards us, spine still to us,
    // then turned round to its cover as it is brought up close
    var onShelf = at(x0, y0, s, -W / 2, 90, 0),
        pulledOut = at(x0, y0 + r.height * 0.06, s * 1.35, -W / 2 + W * 0.6, 90, 0),
        inHand = at(x1, y1, 1, -D / 2, 22, 4),
        frames = [{transform: onShelf, offset: 0, easing: "cubic-bezier(.3, 0, .2, 1)"},
                  {transform: pulledOut, offset: .4, easing: "cubic-bezier(.4, 0, .2, 1)"},
                  {transform: inHand, offset: 1}],
        anim = null;
    el.style.transform = onShelf;
    // seen from straight in front of where it is held
    turnStage.style.perspectiveOrigin = x1 + "px " + y1 + "px";
    turnStage.appendChild(el);
    box.classList.add("is-taken");
    if (el.animate) anim = el.animate(frames, {duration: 1100, fill: "forwards"});
    else el.style.transform = inHand;

    var leaveTimer = 0, closed = false, over = true, held = false;
    var state = {
      box: box,
      // held while the box asking to load its game is up: it stays out
      // whatever the pointer does, until the box is answered
      isHeld: function() { return held; },
      hold: function() { held = true; clearTimeout(leaveTimer); },
      release: function() {
        held = false;
        if (!el.matches(":hover")) state.leave();
      },
      stay: function() { over = true; clearTimeout(leaveTimer); },
      leave: function() {
        over = false;
        if (held) return;
        clearTimeout(leaveTimer);
        leaveTimer = setTimeout(function() { if (!over) state.close(); }, 200);
      },
      close: function(now) {
        if (closed) return;
        closed = true;
        clearTimeout(leaveTimer);
        if (turnOpen === state) turnOpen = null;
        function gone() {
          el.remove();
          box.classList.remove("is-taken");
          if (turnReturning !== state) return;
          turnReturning = null;
          var next = afterReturn;
          afterReturn = null;
          if (next) next();
        }
        if (now || !anim) { gone(); return; }
        turnReturning = state;
        el.style.pointerEvents = "none";
        // back the way it came, from wherever it has got to
        anim.onfinish = gone;
        anim.reverse();
      }
    };
    el.addEventListener("mouseenter", state.stay);
    el.addEventListener("mouseleave", state.leave);
    el.addEventListener("click", function() {
      state.hold();
      box.click();
      // not a game to load (the one in the machine): no box came up
      if (!(shelfDialog && shelfDialog.open)) state.release();
    });
    turnOpen = state;
  }

  // The game in the machine (dos-shell.js says, as it starts one and as the
  // machine goes off): its box is not one to load.
  ScummVM.currentGame = null;
  ScummVM.setCurrentGame = function(id) {
    ScummVM.currentGame = id || null;
    markCurrentGame();
  };
  function markCurrentGame() {
    document.querySelectorAll(".room-shelf > button").forEach(function(box) {
      var current = box.dataset.game === ScummVM.currentGame;
      box.classList.toggle("is-current", current);
      box.setAttribute("aria-disabled", current ? "true" : "false");
    });
  }

  // Ask, then load: the address is given the game (?game=, as a link to it
  // would be) and the page loads again, so the new game starts as cleanly as
  // any other. While the box is up the game, and its sound, wait.
  var shelfDialog = document.getElementById("shelf-dialog"), heldGame = null;

  function askToLoad(game) {
    var e = ScummVM.engine, text = document.getElementById("shelf-dialog-text"),
        load = document.getElementById("shelf-load"), title = game.title;
    if (!shelfDialog || game.id === ScummVM.currentGame || shelfDialog.open) return;
    shelfDialog.dataset.game = game.id;
    if (!game.supported) {
      text.textContent = title + " does not run in JS ScummVM yet.";
      load.hidden = true;
      document.getElementById("shelf-cancel").textContent = "OK";
    } else {
      text.textContent = "Load " + title + "?" + (ScummVM.currentGame
        ? " The game that is running now will be closed, and anything not saved will be lost."
        : "");
      load.hidden = false;
      document.getElementById("shelf-cancel").textContent = "Cancel";
    }
    if (e && !e._menuOpen) {
      heldGame = e;
      e._menuOpen = true;
      if (e.pauseSound) e.pauseSound(true);
    }
    shelfDialog.returnValue = "";
    shelfDialog.showModal();
    (load.hidden ? document.getElementById("shelf-cancel") : load).focus();
  }

  if (shelfDialog) shelfDialog.addEventListener("close", function() {
    var url, load = shelfDialog.returnValue === "load";
    if (heldGame && !load) {
      heldGame._menuOpen = false;
      if (heldGame.pauseSound) heldGame.pauseSound(false);
      heldGame = null;
    }
    // a box taken off the shelf to ask goes back on it first
    if (turnOpen && turnOpen.isHeld()) {
      afterReturn = null;
      turnOpen.close();
    }
    if (!load) return;
    url = new URL(window.location.href);
    url.searchParams.set("game", shelfDialog.dataset.game);
    whenShelved(function() { window.location.assign(url.href); });
  });

  document.addEventListener("DOMContentLoaded", function() {
    if (ScummVM.feedLoaded) ScummVM.feedLoaded.then(stockShelf);
  });

  // --- the games as a carousel ----------------------------------------------
  // Where the shelf cannot be seen, the Games switch brings the boxes out in
  // a row instead, as boxes taken off it are (turn): the one in front shows
  // its cover, the others turned to it either side, further back the
  // further along they are. Swiped, scrolled, or with the arrow keys and
  // buttons, the row moves along; a box at the side tapped comes to the
  // front, and the one in front tapped (or Load) asks to load its game, as
  // the shelf does. The game, and its sound, wait while it is open.
  var carousel = document.getElementById("carousel"), gamesSwitch = document.getElementById("games-switch"),
      carouselGames = [], carouselBoxes = [], carouselBuilt = false, carouselAt = 0, carouselHeld = null;

  function buildCarousel() {
    var track = carousel.querySelector(".carousel-track");
    track.textContent = "";
    carouselBoxes = carouselGames.map(function(game, i) {
      var shelfBox = document.querySelector('.room-shelf > [data-game="' + String(game.id).replace(/["\\]/g, "\\$&") + '"]'),
          cs = shelfBox ? getComputedStyle(shelfBox) : null,
          spine = shelfBox && shelfBox.classList.contains("has-spine") ? shelfBox.style.backgroundImage : "",
          cover = game.item && game.item.thumbnail,
          el = document.createElement("div"),
          b = {el: el, game: game, coverAspect: 0.8, spineAspect: (cs && parseFloat(cs.getPropertyValue("--aspect"))) || 0.17};
      el.className = "box3d" + (game.supported ? "" : " unsupported");
      el.dataset.index = i;
      el.style.setProperty("--spine-bg", (cs && cs.getPropertyValue("--spine-bg").trim()) || "#3a3f5a");
      if (cs && cs.getPropertyValue("--spine-ink").trim()) el.style.setProperty("--spine-ink", cs.getPropertyValue("--spine-ink").trim());
      ["floor", "front", "back", "spine", "side", "top", "bottom"].forEach(function(f) {
        var face = document.createElement("i"), name;
        face.className = "box3d-" + f;
        if ((f == "spine" || f == "side") && spine) face.style.backgroundImage = spine;
        if (f == "front") {
          name = document.createElement("b");
          name.textContent = game.title;
          face.appendChild(name);
          b.front = face;
        }
        el.appendChild(face);
      });
      if (typeof cover == "string" && /^https?:\/\//i.test(cover)) {
        var img = new Image();
        img.onload = function() {
          if (!img.naturalWidth || !img.naturalHeight) return;
          b.coverAspect = img.naturalWidth / img.naturalHeight;
          b.front.style.backgroundImage = cssUrl(cover);
          el.classList.add("has-cover");
          layoutCarousel();
        };
        img.src = cover;
      }
      track.appendChild(el);
      return b;
    });
    carouselBuilt = true;
  }

  // Each box where it stands for the row's place (a fraction while it is
  // dragged): t boxes from the front, turned to it, and pushed back. The
  // one in front is held as a box taken off the shelf is (turn), turned a
  // little to show its spine and its depth, and a little from above.
  function layoutCarousel() {
    if (!carousel || !carousel.open) return;
    var stage = carousel.querySelector(".carousel-stage"), sw = stage.clientWidth, sh = stage.clientHeight,
        H = Math.max(120, Math.min(sh * 0.8, 460, sw * 0.7 / 0.8)), unit = H * 0.8,
        front = Math.round(carouselAt), game = carouselGames[front], name, note = "";
    carouselBoxes.forEach(function(b, i) {
      var W = H * b.coverAspect, D = H * b.spineAspect, t = i - carouselAt, a = Math.abs(t),
          sg = t < 0 ? -1 : 1, near = Math.min(a, 1), far = Math.max(a - 1, 0),
          x = sg * (near * unit * 1.08 + far * unit * 0.56),
          z = -(near * unit * 0.5 + far * unit * 0.28) - D / 2,
          ry = (1 - near) * 22 - sg * near * 40, rx = (1 - near) * 4 + near * 2, el = b.el;
      el.style.width = W + "px";
      el.style.height = H + "px";
      el.style.setProperty("--d", D + "px");
      el.style.setProperty("--w-half", W / 2 + "px");
      el.style.setProperty("--h-half", H / 2 + "px");
      el.style.transform = "translate3d(" + (x - W / 2) + "px," + (-H / 2) + "px," + z + "px) rotateX(" + -rx + "deg) rotateY(" + ry + "deg)";
      el.style.opacity = a > 4.6 ? "0" : "1";
      el.style.pointerEvents = a > 4.6 ? "none" : "";
      el.classList.toggle("is-front", i === front);
    });
    if (!game) return;
    name = carousel.querySelector(".carousel-name");
    name.textContent = game.title;
    if (game.id === ScummVM.currentGame) note = "Playing now";
    else if (!game.supported) note = "Does not run here yet";
    if (note) {
      var small = document.createElement("small");
      small.textContent = note;
      name.appendChild(small);
    }
    carousel.querySelector(".carousel-load").disabled = game.id === ScummVM.currentGame;
    carousel.querySelector(".carousel-prev").disabled = front <= 0;
    carousel.querySelector(".carousel-next").disabled = front >= carouselGames.length - 1;
  }

  function carouselGoTo(i) {
    carouselAt = Math.max(0, Math.min(carouselGames.length - 1, i));
    layoutCarousel();
  }
  function carouselLoad() {
    var game = carouselGames[Math.round(carouselAt)];
    if (game) askToLoad(game);
  }

  function openCarousel() {
    var e = ScummVM.engine, i;
    if (!carousel || carousel.open || !carouselGames.length) return;
    if (!carouselBuilt) buildCarousel();
    i = carouselGames.findIndex(function(g) { return g.id === ScummVM.currentGame; });
    carouselAt = i >= 0 ? i : Math.round(carouselAt);
    if (e && !e._menuOpen) {
      carouselHeld = e;
      e._menuOpen = true;
      if (e.pauseSound) e.pauseSound(true);
    }
    carousel.classList.add("is-dragging");
    carousel.showModal();
    layoutCarousel();
    // placed at once, then moving as it is moved
    window.requestAnimationFrame(function() { carousel.classList.remove("is-dragging"); });
    carousel.querySelector(".carousel-load").focus();
  }

  if (carousel && gamesSwitch) {
    gamesSwitch.addEventListener("click", function(e) {
      if (e.detail) gamesSwitch.blur();
      openCarousel();
    });
    carousel.addEventListener("close", function() {
      if (carouselHeld) {
        carouselHeld._menuOpen = false;
        if (carouselHeld.pauseSound) carouselHeld.pauseSound(false);
        carouselHeld = null;
      }
    });
    carousel.querySelector(".carousel-close").addEventListener("click", function() { carousel.close(); });
    carousel.querySelector(".carousel-prev").addEventListener("click", function() { carouselGoTo(Math.round(carouselAt) - 1); });
    carousel.querySelector(".carousel-next").addEventListener("click", function() { carouselGoTo(Math.round(carouselAt) + 1); });
    carousel.querySelector(".carousel-load").addEventListener("click", carouselLoad);
    carousel.addEventListener("keydown", function(e) {
      if (e.key == "ArrowLeft" || e.key == "ArrowRight") {
        e.preventDefault();
        carouselGoTo(Math.round(carouselAt) + (e.key == "ArrowLeft" ? -1 : 1));
      } else if (e.key == "Home" || e.key == "End") {
        e.preventDefault();
        carouselGoTo(e.key == "Home" ? 0 : carouselGames.length - 1);
      }
    });

    // dragged along: the row follows the finger, and settles on the
    // nearest box when let go; a tap (no drag) on a box picks it
    var stage = carousel.querySelector(".carousel-stage"), drag = null;
    stage.addEventListener("pointerdown", function(e) {
      if (e.button !== 0 || drag) return;
      drag = {id: e.pointerId, x: e.clientX, at: carouselAt, moved: false,
              box: e.target.closest && e.target.closest(".box3d")};
      try { stage.setPointerCapture(e.pointerId); } catch (err) { /* fine */ }
    });
    stage.addEventListener("pointermove", function(e) {
      var dx, step;
      if (!drag || e.pointerId !== drag.id) return;
      dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) < 8) return;
      drag.moved = true;
      carousel.classList.add("is-dragging");
      step = Math.max(60, stage.clientHeight * 0.3);
      carouselAt = Math.max(-0.4, Math.min(carouselGames.length - 0.6, drag.at - dx / step));
      layoutCarousel();
    });
    function endDrag(e) {
      var d = drag, i;
      if (!d || e.pointerId !== d.id) return;
      drag = null;
      carousel.classList.remove("is-dragging");
      if (d.moved) { carouselGoTo(Math.round(carouselAt)); return; }
      if (e.type != "pointerup" || !d.box) return;
      i = +d.box.dataset.index;
      if (i === Math.round(carouselAt)) carouselLoad();
      else carouselGoTo(i);
    }
    stage.addEventListener("pointerup", endDrag);
    stage.addEventListener("pointercancel", endDrag);
    // a trackpad's sideways swipe, or a mouse wheel: a box at a time
    var wheelSum = 0, wheelTimer = 0;
    stage.addEventListener("wheel", function(e) {
      var d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      e.preventDefault();
      wheelSum += d;
      clearTimeout(wheelTimer);
      wheelTimer = setTimeout(function() { wheelSum = 0; }, 200);
      if (Math.abs(wheelSum) >= 60) {
        carouselGoTo(Math.round(carouselAt) + (wheelSum > 0 ? 1 : -1));
        wheelSum = 0;
      }
    }, {passive: false});
    window.addEventListener("resize", layoutCarousel);
  }

  // --- keys on a touch screen ---------------------------------------------
  // Phones and tablets have no Esc or F5, so buttons stand in for the keys
  // the game needs (index.html shows them while a game runs). Each does
  // what that key does: F5 opens and closes the save menu, Esc also closes
  // it, and the rest go to the game. They call the menu and the game
  // directly rather than faking a key event, which mobile Safari need not
  // deliver as a real one.
  // The Keyboard key raises the phone's keyboard, typing into an input of
  // its own: each character goes to the game as that key, Backspace as
  // Backspace; Enter goes too, and puts the keyboard away. (It keeps one
  // space in the input, so Backspace has something to take.)
  var gameKeys = document.getElementById("game-keys"),
      keyboardKey = document.querySelector('.vkey[data-action="keyboard"]');
  if (gameKeys && keyboardKey) {
    gameKeys.addEventListener("input", function(e) {
      var typed, i;
      if (e.inputType && /^delete/.test(e.inputType)) ScummVM.pressKey("Backspace", "Backspace");
      else {
        typed = e.data != null ? e.data : gameKeys.value.slice(1);
        for (i = 0; i < typed.length; i++) ScummVM.pressKey(typed.charAt(i), "");
      }
      gameKeys.value = " ";
    });
    gameKeys.addEventListener("keydown", function(e) {
      if (e.key !== "Enter") return;
      e.preventDefault();
      ScummVM.pressKey("Enter", "Enter");
      gameKeys.blur();
    });
    gameKeys.addEventListener("focus", function() { keyboardKey.setAttribute("aria-pressed", "true"); });
    gameKeys.addEventListener("blur", function() { keyboardKey.setAttribute("aria-pressed", "false"); });
  }

  document.querySelectorAll(".vkey").forEach(function(el) {
    el.addEventListener("click", function(e) {
      var key = el.getAttribute("data-key"), eng = ScummVM.engine,
          menuOpen = !!(eng && eng._menuOpen);
      // the keyboard: focused in the tap itself, or iOS will not raise it
      if (el.getAttribute("data-action") == "keyboard") {
        if (document.activeElement === gameKeys) gameKeys.blur();
        else { gameKeys.value = " "; gameKeys.focus(); }
        return;
      }
      if (el.getAttribute("data-action") == "fullscreen") {
        ScummVM.toggleFullscreen();
        return;
      }
      if (key == "F5") {
        if (menuOpen) ScummVM.closeSaveMenu();
        else if (ScummVM.openSaveMenu) ScummVM.openSaveMenu();
      } else if (key == "Escape" && menuOpen) {
        ScummVM.closeSaveMenu();
      } else {
        ScummVM.pressKey(key, el.getAttribute("data-code"));
      }
      // give the keyboard, if there is one, back to the game
      if (e.detail) el.blur();
    });
  });

  // --- full screen ----------------------------------------------------------
  // The screen alone, as large as fits (index.html's :fullscreen rules), from
  // the button by the power switch or Alt+Enter, as in DOSBox. On a touch
  // screen the game keys go with it. Where the browser has no full screen
  // for a page (an iPhone's Safari), the screen fills the browser's window
  // instead (index.html's is-page-fs).
  var fsTarget = document.querySelector(".screen-container"),
      fsButton = document.getElementById("fullscreen-switch"),
      vkeys = document.querySelector(".vkeys"),
      vkeysHome = vkeys && vkeys.parentNode, vkeysNext = vkeys && vkeys.nextSibling,
      viewport = document.querySelector('meta[name="viewport"]'),
      viewportContent = viewport && viewport.getAttribute("content"),
      pageFs = false;
  function fullscreenElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }
  function canFullscreen() {
    return !!(fsTarget && (fsTarget.requestFullscreen || fsTarget.webkitRequestFullscreen) &&
              (document.fullscreenEnabled || document.webkitFullscreenEnabled));
  }
  // the window's full screen: the page reaches under the notch and the home
  // bar (viewport-fit=cover), and the screen keeps clear of them itself
  function setPageFullscreen(on) {
    pageFs = on;
    root.classList.toggle("is-page-fs", on);
    fsTarget.classList.toggle("is-page-fs", on);
    if (viewport) viewport.setAttribute("content", on ? viewportContent + ", viewport-fit=cover" : viewportContent);
    if (on) window.scrollTo(0, 0);
    fullscreenChanged();
  }
  ScummVM.toggleFullscreen = function() {
    var p;
    if (!fsTarget) return;
    if (pageFs) { setPageFullscreen(false); return; }
    if (!canFullscreen()) { setPageFullscreen(true); return; }
    if (fullscreenElement()) p = (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else {
      // asked for with full screen, so Esc is the game's from the start
      lockEscape(true);
      p = (fsTarget.requestFullscreen || fsTarget.webkitRequestFullscreen).call(fsTarget);
    }
    if (p && p.catch) p.catch(function() {});
  };
  // In full screen, Esc goes to the game (skip the scene) where the browser
  // lets a page have it (Chrome, Edge): holding it down leaves full screen.
  // Elsewhere Esc leaves full screen, and Backspace skips (pressKey). Only
  // on an https page: over plain http the browser has no keyboard lock.
  function lockEscape(on) {
    var kb = navigator.keyboard;
    if (!kb || !kb.lock) return;
    try {
      if (on) { var p = kb.lock(["Escape"]); if (p && p.catch) p.catch(function() {}); }
      else kb.unlock();
    } catch (e) { /* not allowed here */ }
  }
  function fullscreenChanged() {
    var on = pageFs || fullscreenElement() === fsTarget;
    if (!pageFs) lockEscape(on);
    root.classList.toggle("is-fullscreen", on);
    fsTarget.classList.toggle("is-fs", on);
    if (fsButton) fsButton.setAttribute("aria-pressed", on ? "true" : "false");
    if (vkeys) {
      if (on) fsTarget.appendChild(vkeys);
      else if (vkeys.parentNode !== vkeysHome) vkeysHome.insertBefore(vkeys, vkeysNext);
    }
  }
  if (fsButton && fsTarget) {
    fsButton.hidden = false;
    fsButton.addEventListener("click", function() { ScummVM.toggleFullscreen(); });
  }
  document.addEventListener("fullscreenchange", fullscreenChanged);
  document.addEventListener("webkitfullscreenchange", fullscreenChanged);
  window.document.addEventListener("keydown", function(e) {
    if (e.altKey && e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      ScummVM.toggleFullscreen();
    }
  });

  // --- as an app --------------------------------------------------------------
  // sw.js keeps the page's own files, so it installs as an app (with
  // manifest.webmanifest) and opens without a connection. Only where a
  // browser allows one: over https, or on this computer.
  if ("serviceWorker" in navigator && window.isSecureContext) {
    window.addEventListener("load", function() {
      navigator.serviceWorker.register("sw.js").catch(function() { /* not here */ });
    });
  }

}());
