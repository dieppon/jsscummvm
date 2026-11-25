/*
 * What Full Throttle's INSANE (the bike scenes, insane/*.js) asks of the
 * engine, as ScummEngine_v7 gives it in ScummVM: its keys, random numbers,
 * actors drawn into the movie's frame, the files it reads up front, and
 * kernel function 6's scene. iMUSE Digital is not here yet, so its sound
 * effects are a silent stand-in.
 */
(function() {
  "use strict";

  var s = ScummVM.engines.SCUMM;

  // metaengine.cpp's default keys for INSANE's actions
  var ACTION_KEYS = {
    kScummActionInsaneDownLeft: ["Numpad1", "End"],
    kScummActionInsaneDown: ["ArrowDown", "Numpad2"],
    kScummActionInsaneDownRight: ["Numpad3", "PageDown"],
    kScummActionInsaneLeft: ["ArrowLeft", "Numpad4"],
    kScummActionInsaneRight: ["ArrowRight", "Numpad6"],
    kScummActionInsaneUpLeft: ["Numpad7", "Insert"],
    kScummActionInsaneUp: ["ArrowUp", "Numpad8"],
    kScummActionInsaneUpRight: ["Numpad9", "PageUp"],
    kScummActionInsaneAttack: ["Enter", "NumpadEnter"],
    kScummActionInsaneSwitch: ["Tab"],
    kScummActionInsaneCheat: ["Shift+KeyV"]
  };

  var held = {};
  window.addEventListener("keydown", function(e) {
    held[e.code] = true;
    if (e.shiftKey) held["Shift+" + e.code] = true;
    // the arrows and the rest would scroll the page during a fight
    var eng = ScummVM.engine;
    if (eng && eng._insane && eng._insane._insaneIsRunning && /^(Arrow|Page|Home|End|Tab|Numpad)/.test(e.code))
      e.preventDefault();
  }, true);
  window.addEventListener("keyup", function(e) {
    held[e.code] = false;
    held["Shift+" + e.code] = false;
  }, true);
  window.addEventListener("blur", function() { held = {}; });

  s.getActionState = function(action) {
    var keys = ACTION_KEYS[action] || [], i;
    for (i = 0; i < keys.length; i++) if (held[keys[i]]) return true;
    return false;
  };

  // common/random.cpp: 0..max, and min..max
  s._rnd = {
    getRandomNumber: function(max) { return Math.floor(Math.random() * (max + 1)); },
    getRandomNumberRng: function(min, max) { return min + Math.floor(Math.random() * (max - min + 1)); }
  };

  s.derefActor = function(id, who) {
    var a = this.getActor(id);
    if (!a) log("Invalid actor " + id + " in " + who);
    return a;
  };

  // iMUSE Digital, not here yet: no sound effects, none running
  s._imuseDigital = {
    startSfx: function() {},
    stopSound: function() {},
    isSoundRunning: function() { return 0; },
    setPan: function() {},
    setPriority: function() {}
  };
  s._sound = {stopAllSounds: function() { var e = ScummVM.engine; if (e && e.stopAllSounds) e.stopAllSounds(); }};
  s._insaneKeymap = {setEnabled: function() {}};
  s.setInsaneKeymapEnabled = function() {};
  // resource.cpp setResourceCounter: the cache's ageing, nothing here
  s.setResourceCounter = function() {};
  // subtitles are on (as resetScummVars's voice_mode 1)
  s.getSubtitlesEnabled = function() { return true; };

  s.loadNut = function(name) {
    var d = this.readSmushFile(name);
    return d ? new s.NutFont(d) : null;
  };

  // In ScummVM the movie is drawn into the room's screen, so the actors
  // INSANE puts there are drawn over it by processActors. Here the movie
  // has its own buffer: it goes into the screen, the actors over it, and
  // back.
  var CHARS = [];
  for (var c = 0; c < 256; c++) CHARS[c] = String.fromCharCode(c);
  s.smushProcessActors = function(dst) {
    var t = this, vs = t._virtscreens[0], buf, base, x, y, w, h, row, o;
    if (!vs || !vs.pixels) return;
    buf = vs.pixels.buffer;
    base = vs.xstart || 0;
    w = Math.min(320, vs.w);
    h = Math.min(200, vs.h);
    for (y = 0; y < h; y++) {
      row = y * vs.pitch + base;
      o = y * 320;
      for (x = 0; x < w; x++) buf[row + x] = CHARS[dst[o + x]];
    }
    t.processActors();
    for (y = 0; y < h; y++) {
      row = y * vs.pitch + base;
      o = y * 320;
      for (x = 0; x < w; x++) dst[o + x] = buf[row + x].charCodeAt(0);
    }
  };

  // the files Insane's constructor and scenes read synchronously
  var INSANE_FILES = ["roadrash.rip", "roadrsh2.rip", "roadrsh3.rip", "goglpalt.rip",
                      "tovista1.flu", "tovista2.flu", "toranch.flu", "minedriv.flu", "minefite.flu",
                      "bensgogg.nut", "bencut.nut", "icons.nut", "icons2.nut", "mineroad.trs"];

  // script_v6.cpp o6_kernelSetFunctions 6 with args[1] set: FT's scene,
  // its number in array 233 (insane.cpp runScene)
  s.playInsaneScene = function() {
    var t = this, player = t.smushPlayer(), speed = t._smushFrameRate;
    if (!(speed > 0)) speed = 10;
    t.smushStarted();
    Promise.all(INSANE_FILES.map(function(f) { return t.fetchSmushFile(f); }).concat([t.loadSmushFonts()]))
      .then(function(got) {
        var trs = t.readSmushFile("mineroad.trs");
        if (!t._insane) t._insane = new s.Insane(t);
        t._insane._player = player;
        player.fonts = got[got.length - 1];
        player.strings = trs ? s.parseSmushStrings(trs) : null;
        t._insane.setSmushParams(speed);
        t._insane.runScene(233, function() { t.smushEnded(); });
      }).catch(function(err) {
        log("INSANE: " + err.message + (err.stack ? "\n" + err.stack : ""));
        t.smushEnded();
      });
  };
})();
