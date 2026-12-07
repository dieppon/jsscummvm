/*
 * Sound, ported from ScummVM's engines/scumm/sound.cpp and soundcd.cpp.
 *
 * Monkey Island 1 CD keeps three kinds of sound resource:
 *
 *  - CD stubs: a 32-byte SOUN naming a CD audio track, a loop flag and a
 *    start and end time. The music lives on the disc. Ripped tracks are
 *    played, when its archive has any (trackN.{webm,ogg,mp3,flac,fla,wav}),
 *    from the game's archive (feed.js);
 *    without them the music is silent, but the CD timer still runs, since
 *    scripts time scenes against VAR_MUSIC_TIMER.
 *  - SBL: digitised Sound Blaster samples (VOC data), played through Web
 *    Audio.
 *  - ADL: short AdLib cues for iMUSE (imuse.js), played through the AdLib
 *    driver (audio/adlib.js) on an emulated OPL2 chip (audio/opl.js).
 *    ROL (MT-32) is never picked, as for an AdLib card.
 *
 * Browsers only let audio start after the user has interacted with the
 * page; the context is resumed on the first click or key press.
 */
(function(){
  var s = ScummVM.engines.SCUMM;

  // Ripped CD tracks, in order of preference. WebM is for Opus, which is
  // about half the size of a 256 kbps MP3 at the same quality and loops
  // without MP3's padding; it is skipped where the browser cannot play it
  // (Safari before 15), so an MP3 beside it is the fallback. Opus goes in
  // WebM rather than Ogg because Safari reports the wrong position in Ogg
  // Opus, and scenes are timed against the track's position.
  // (.fla is FLAC under a DOS 8.3 name, as ScummVM also takes it)
  var CD_EXTENSIONS = ["webm", "ogg", "mp3", "flac", "fla", "wav"];
  var CD_TYPES = {webm: 'audio/webm; codecs="opus"'};
  // what a track unzipped into a Blob is labelled
  var CD_MIME = {webm: "audio/webm", ogg: "audio/ogg", mp3: "audio/mpeg", flac: "audio/flac",
                 fla: "audio/flac", wav: "audio/wav"};

  function canPlay(ext) {
    var type = CD_TYPES[ext];
    if (!type) return true;
    try { return !!new Audio().canPlayType(type); } catch (e) { return false; }
  }

  // The one audio element every track plays in. An iPhone lets an element
  // play on its own only once a tap has started that element itself, so a
  // new element for each track was silent until the next tap; this one is
  // started (on a moment of silence) by the first tap, key or click on the
  // page, and from then on plays each track as the game asks for it.
  var cdPlayer = null, cdUnlocked = false, silence = null;
  function cdElement() {
    if (!cdPlayer) cdPlayer = new Audio();
    return cdPlayer;
  }
  function silentWav() {
    var n = 800, b = new Uint8Array(44 + n), v = new DataView(b.buffer), i;
    function tag(at, str) { for (var k = 0; k < 4; k++) b[at + k] = str.charCodeAt(k); }
    tag(0, "RIFF"); v.setUint32(4, 36 + n, true); tag(8, "WAVE");
    tag(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
    tag(36, "data"); v.setUint32(40, n, true);
    for (i = 44; i < b.length; i++) b[i] = 0x80;
    return URL.createObjectURL(new Blob([b], {type: "audio/wav"}));
  }
  function unlockCD() {
    var el, p, eng = ScummVM.engine;
    if (cdUnlocked) return;
    cdUnlocked = true;
    ["touchend", "click", "keydown"].forEach(function(ev) { window.removeEventListener(ev, unlockCD, true); });
    // a track waiting for this tap starts by itself (loadCDTrack's resume)
    if (eng && eng._cdAudio) return;
    el = cdElement();
    try {
      el.src = silence || (silence = silentWav());
      p = el.play();
      if (p && p.then) p.then(function() { if (el.src == silence) el.pause(); }, function() { cdUnlocked = false; listenForUnlock(); });
    } catch (e) { /* no audio here */ }
  }
  function listenForUnlock() {
    ["touchend", "click", "keydown"].forEach(function(ev) { window.addEventListener(ev, unlockCD, true); });
  }
  listenForUnlock();

  // --- muting ---------------------------------------------------------------

  // The speaker's knob (jsscumm.js) mutes the whole game -- samples, AdLib
  // and CD audio -- without stopping anything, so the game keeps time as
  // it would with the sound up; only a CD track that starts while it is off
  // is not fetched (playCDTrack). A visit starts with it off, so nothing is
  // downloaded for music nobody asked for; switched on, it stays on through
  // reloads for the rest of the session (sessionStorage).
  var MUTE_KEY = "jsscummvm.muted";
  try { ScummVM.muted = window.sessionStorage.getItem(MUTE_KEY) != "0"; } catch (e) { ScummVM.muted = true; }
  // A page just loaded, which the browser will not let play sound until it
  // is clicked: it starts with the sound off -- the knob down and the light
  // red -- and turning the knob is the click that lets it play. (Not kept:
  // the choice saved is still the player's.)
  (function() {
    var ua = navigator.userActivation, allowed = navigator.getAutoplayPolicy &&
      navigator.getAutoplayPolicy("audiocontext") == "allowed";
    if (ua && !ua.hasBeenActive && !allowed) ScummVM.muted = true;
  })();

  ScummVM.setMuted = function(muted) {
    var cd = s._cdAudio;
    ScummVM.muted = !!muted;
    if (ScummVM.audioOut) ScummVM.audioOut.gain.value = muted ? 0 : 1;
    if (cd) cd.muted = !!muted;
    // a track that was left unfetched with the speakers off: fetch it now,
    // and play it from where the game has got to
    else if (!muted && s._cdStatus && s._cdTimerRunning) s.loadCDTrack(s._cdStatus, s._cdMusicTimer / 60);
    try { window.sessionStorage.setItem(MUTE_KEY, muted ? "1" : "0"); } catch (e) { /* not kept */ }
  };

  s.initSound = function() {
    var t = this;
    // a previous run's music must not carry on under this one
    if (t._sfx) t.shutdownSound();
    t._soundQueue = [];
    t._currentCDSound = 0;
    t._cdMusicTimer = 0;
    t._cdTimerRunning = false;
    t._sfx = {};             // sound id -> playing AudioBufferSourceNode
    t._cdAudio = null;
    t._cdStatus = null;
    t._soundsWarned = {};
    t._cdHold = null;
    t._imuse = null;
    t._musicQueue = [];
    // v7: iMUSE Digital plays the music and sound effects (dimuse_scumm.js)
    if (t._version >= 7 && t.initDigitalSound) t.initDigitalSound();
  };

  // --- AdLib music: OPL2 -> AdLib driver -> iMUSE --------------------------

  // Created on the first AdLib sound. The chip is rendered from a Web Audio
  // callback, which also runs the driver's 250 Hz timer -- every 1/250 s of
  // rendered audio, as ScummVM's OPL callback does -- so the music keeps
  // time with what is heard. Until the browser lets audio run (it waits for
  // a click), a fallback clock drives the timer silently, so a script
  // waiting for a jingle to end does not wait forever.
  s.initMusic = function() {
    var t = this, ctx = audioContext(), rate, opl, driver, node, tickLen, toTick = 0, lastAudio = 0, last;
    if (t._imuse) return t._imuse;
    if (!ScummVM.OPL || !ScummVM.AdLibDriver || !ScummVM.IMuse) return null;
    rate = ctx ? ctx.sampleRate : 44100;
    opl = new ScummVM.OPL(rate);
    driver = new ScummVM.AdLibDriver(opl);
    t._imuse = new ScummVM.IMuse(t, driver);
    tickLen = rate / ScummVM.AdLibDriver.CALLBACK_FREQUENCY;

    if (ctx && ctx.createScriptProcessor) {
      node = ctx.createScriptProcessor(2048, 0, 1);
      node.onaudioprocess = function(ev) {
        var out = ev.outputBuffer.getChannelData(0), pos = 0, n;
        lastAudio = Date.now();
        while (pos < out.length) {
          if (toTick < 1) {
            driver.onTimer();
            toTick += tickLen;
          }
          n = Math.min(out.length - pos, Math.floor(toTick));
          opl.generate(out, pos, n);
          pos += n;
          toTick -= n;
        }
      };
      node.connect(ScummVM.audioOut);
      t._musicNode = node;
    }

    last = Date.now();
    t._musicClock = window.setInterval(function() {
      var now = Date.now(), ticks;
      // held by the save menu: the music waits, and does not catch up after
      if (t._soundPaused) { last = now; return; }
      if (ctx && ctx.state == "running" && now - lastAudio < 250) { last = now; return; }
      ticks = Math.floor((now - last) * ScummVM.AdLibDriver.CALLBACK_FREQUENCY / 1000);
      last += ticks * 1000 / ScummVM.AdLibDriver.CALLBACK_FREQUENCY;
      while (ticks-- > 0) driver.onTimer();
    }, 20);
    return t._imuse;
  };

  // An ADL resource (or Sam & Max's MIDI one): hand iMUSE its bytes, from
  // the tag on -- the MDhd header and the MIDI file
  s.playADL = function(id, chunk) {
    var t = this, imuse = t.initMusic(), data, i;
    if (!imuse) return false;
    data = new Uint8Array(chunk.size);
    for (i = 0; i < chunk.size; i++) data[i] = chunk.stream.readByteAt(chunk.offset + i);
    return imuse.startSound(id, data);
  };

  // iMUSE's own start command (doCommand 8, and commands a tune's marker
  // sets off) starts the tune there and then, not on the next queue flush
  s.startMusicNow = function(id) {
    var t = this, chunk = t.getSoundChunk(id);
    if (!chunk || (chunk.tag != ScummVM.system.MKID_BE("ADL ") && chunk.tag != ScummVM.system.MKID_BE("MIDI")))
      return false;
    return t.playADL(id, chunk);
  };

  // One AudioContext for the page, resumed on the first user gesture.
  // Everything the context plays goes through one gain node, the mute.
  function audioContext() {
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!ScummVM.audioContext) {
      ScummVM.audioContext = new Ctx();
      ScummVM.audioOut = ScummVM.audioContext.createGain();
      ScummVM.audioOut.gain.value = ScummVM.muted ? 0 : 1;
      ScummVM.audioOut.connect(ScummVM.audioContext.destination);
      var resume = function() {
        // (not while the save menu holds the sound: see pauseSound)
        if (ScummVM.audioContext.state == "suspended" && !ScummVM.soundSuspended)
          ScummVM.audioContext.resume();
      };
      window.addEventListener("mousedown", resume, true);
      window.addEventListener("keydown", resume, true);
      window.addEventListener("touchstart", resume, true);
      // for the speakers' light (jsscumm.js): a browser that lets the page
      // play sound without a click starts the context running, with no
      // statechange to say so
      window.dispatchEvent(new Event("jsscumm-audiocontext"));
    }
    return ScummVM.audioContext;
  }

  // the page's AudioContext, for the older versions' players (v2/)
  s.getAudioContext = audioContext;

  // sound.cpp startSound
  s.startSound = function(sound) {
    var t = this;
    t.scummVar("last_sound", sound);
    t._soundQueue.push(sound);
  };

  // sound.cpp processSoundQueues: last in, first out, as ScummVM pops it
  s.processSound = function() {
    var t = this, snd;
    // sound.cpp processSound: v5 talkies' speech first, then the queue
    t.processSfxQueues();
    while (t._soundQueue.length) {
      snd = t._soundQueue.pop();
      if (snd) t.triggerSound(snd);
    }
    while (t._musicQueue.length) {
      var cmd = t._musicQueue.shift(), imuse = t.initMusic();
      if (imuse) t.scummVar("soundresult", imuse.doCommand(cmd));
    }
  };

  // The chunk of a SOU container ScummVM's readSoundResource would keep for
  // an AdLib card: SBL first, then ADL; ROL is never picked.
  s.getSoundChunk = function(id) {
    var t = this, ptr = t.getResourceAddress("sound", id), MKID_BE = ScummVM.system.MKID_BE,
        tag, total, pos, cTag, cSize, best = null, bestPri = -1, pri, r;

    if (!ptr) return null;
    r = ptr.newRelativeStream(0);
    r.offset = 0;
    tag = r.readUI32(true);
    r.readUI32(true);
    if (tag != MKID_BE("SOUN")) return {tag: tag, stream: r.seek(0, true), offset: 0};

    cTag = r.readUI32(true);
    // Sam & Max: a General MIDI tune, all iMUSE's (readSoundResource keeps
    // the MIDI block itself)
    if (cTag == MKID_BE("MIDI"))
      return {tag: cTag, stream: r, offset: 8, size: r.readUI32(true) + 8};
    if (cTag != MKID_BE("SOU "))
      return {tag: tag, stream: r.seek(0, true), offset: 0};   // CD stub

    total = r.readUI32(true);
    pos = 8;
    while (pos < total) {
      r.seek(8 + pos, true);
      cTag = r.readUI32(true);
      cSize = r.readUI32(true) + 8;
      pri = -1;
      if (cTag == MKID_BE("SBL ")) pri = 15;
      else if (cTag == MKID_BE("ADL ")) pri = 10;
      if (pri > bestPri) { bestPri = pri; best = {tag: cTag, stream: r, offset: 8 + pos, size: cSize}; }
      pos += cSize;
    }
    return best;
  };

  // sound.cpp triggerSound
  s.triggerSound = function(id) {
    var t = this, chunk = t.getSoundChunk(id), MKID_BE = ScummVM.system.MKID_BE, type;
    if (!chunk) return;

    if (chunk.tag == MKID_BE("SBL ")) {
      t.playSBL(id, chunk);
    } else if (chunk.tag == MKID_BE("SOUN")) {
      // v5: skip 2, then the type is at 0x0D -- 2 is a CD track
      type = chunk.stream.seek(2 + 0x0D, true).readUI8();
      if (type == 2) {
        if (id == t._currentCDSound && t.pollCD()) return;
        t.playCDTrackFromSoundID(id);
      }
    } else if (chunk.tag == MKID_BE("ADL ") || chunk.tag == MKID_BE("MIDI")) {
      t.playADL(id, chunk);
    } else if (!t._soundsWarned[id]) {
      t._soundsWarned[id] = true;
      debug(2, "sound " + id + ": " + ScummVM.system.reverse_MKID(chunk.tag) + " needs a music engine");
    }
  };

  // SBL: an AUhd chunk of 3 bytes, then AUdt holding a VOC block --
  // type 1, a 24-bit size, the rate byte and the packing (0 = 8-bit PCM).
  s.playSBL = function(id, chunk) {
    var t = this, ctx = audioContext(), r = chunk.stream, base = chunk.offset + 27,
        blockType, size, sr, pack, rate, buffer, data, i, src;

    r.seek(base, true);
    blockType = r.readUI8();
    size = r.readUI8() | (r.readUI8() << 8) | (r.readUI8() << 16);
    sr = r.readUI8();
    pack = r.readUI8();
    if (blockType != 1 || pack != 0) {
      debug(2, "sound " + id + ": unsupported VOC block " + blockType + "/" + pack);
      return;
    }
    size -= 2;
    // audio/decoders/voc.cpp getSampleRateFromVOCRate
    if (sr == 0xA5 || sr == 0xA6) rate = 11025;
    else if (sr == 0xD2 || sr == 0xD3) rate = 22050;
    else rate = Math.floor(1000000 / (256 - sr));
    if (!ctx || size <= 0) return;

    buffer = ctx.createBuffer(1, size, rate);
    data = buffer.getChannelData(0);
    for (i = 0; i < size; i++) data[i] = (r.readUI8() - 128) / 128;

    t.stopSFX(id);
    src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ScummVM.audioOut);
    src.onended = function() { if (t._sfx[id] === src) delete t._sfx[id]; };
    t._sfx[id] = src;
    // Count it as running from now even if the context is still waiting for
    // a click, or scripts that wait for it would hang
    src._endsAt = Date.now() + size * 1000 / rate;
    src.start();
  };

  s.stopSFX = function(id) {
    var src = this._sfx[id];
    if (!src) return;
    delete this._sfx[id];
    try { src.stop(); } catch (e) {}
  };

  s.isSFXActive = function(id) {
    var src = this._sfx[id];
    if (!src) return false;
    if (Date.now() > src._endsAt + 50) { delete this._sfx[id]; return false; }
    return true;
  };

  // --- CD audio (soundcd.cpp) ---------------------------------------------

  s.playCDTrackFromSoundID = function(id) {
    var t = this, r = t.getResourceAddress("sound", id), track, loops, start, end;
    if (!r) return;
    r = r.newRelativeStream(0).seek(0x18, true);
    track = r.readUI8();
    loops = r.readUI8();
    start = (r.readUI8() * 60 + r.readUI8()) * 75 + r.readUI8();
    end = (r.readUI8() * 60 + r.readUI8()) * 75 + r.readUI8();
    t._currentCDSound = id;
    t.playCDTrack(track, loops == 0xFF ? -1 : loops, start, end <= start ? 0 : end - start);
  };

  s.playCDTrack = function(track, numLoops, startFrame, duration) {
    var t = this;
    t.scummVar("music_timer", 0);
    t._cdMusicTimer = 0;
    t.stopCD();
    t._cdStatus = {track: track, loops: numLoops, start: startFrame / 75,
                   end: duration ? (startFrame + duration) / 75 : 0};
    // With the speakers off the track is not fetched at all: the game goes
    // on as without CD audio, its music timer running, and switching them
    // on fetches it then (ScummVM.setMuted)
    if (ScummVM.muted) { t._cdTimerRunning = true; return; }
    // Otherwise the timer -- which scripts time scenes by -- starts when the
    // music is heard, not when it is asked for (loadCDTrack)
    t._cdTimerRunning = false;
    t.loadCDTrack(t._cdStatus, 0);
  };

  // Fetch a cue's track and play it from `into` seconds into the cue --
  // looping round to where it would be by then, or not at all if a cue
  // that does not loop would be over
  //
  // The game waits for it, as for a CD drive spinning up (scumm.js's loop
  // holds while _cdHold is set): until the browser says it is playing, so
  // the scene goes on with the music and not ahead of it -- fetching it,
  // when it has to be fetched, and then the moment the audio takes to
  // start. The music timer starts then too. If there is no music after
  // all, it cannot play yet (no click on the page so far), or it takes
  // too long, the game goes on without waiting further.
  s.loadCDTrack = function(status, into) {
    var t = this, giveUp;
    function release() {
      window.clearTimeout(giveUp);
      if (t._cdHold === status) t._cdHold = null;
      if (t._cdStatus === status) t._cdTimerRunning = true;
    }
    t._cdHold = status;
    giveUp = window.setTimeout(release, 8000);
    t.findCDTrack(status.track, function(url) {
      if (!url || t._cdStatus !== status || t._cdAudio) { release(); return; }
      // MI1's intro starts track 17 from its first frame; skip the quiet
      // lead-in rips of it carry (see leadIn)
      var intro = t._game == "monkey" && status.track == 17 && status.start == 0;
      (intro ? leadIn(url) : Promise.resolve(0)).then(function(skip) {
        status.start += skip;
        startTrack(url);
      });
    });

    function startTrack(url) {
      var audio;
      if (t._cdStatus !== status || t._cdAudio) { release(); return; }
      // the shared player, now this cue's: what it was doing is dropped
      audio = t._cdAudio = cdElement();
      audio.pause();
      audio._cue = status;
      audio.onloadedmetadata = null;
      audio.src = url;
      audio.muted = ScummVM.muted;
      audio.ontimeupdate = function() {
        if (status.end && audio.currentTime >= status.end) t.cdTrackEnded(audio, status);
      };
      audio.onended = function() { t.cdTrackEnded(audio, status); };
      // heard: the game and the timer go on from here
      audio.onplaying = release;
      if (!into) { audio.currentTime = status.start; start(); return; }
      audio.onloadedmetadata = function() {
        audio.onloadedmetadata = null;
        var len = (status.end || audio.duration) - status.start;
        if (len > 0 && into >= len) {
          if (status.loops >= 0) { if (isOurs()) { audio.pause(); t._cdAudio = null; } release(); return; }
          into %= len;
        }
        audio.currentTime = status.start + into;
        start();
      };
      // still playing this cue (the player goes on to the next one's)
      function isOurs() { return t._cdAudio === audio && audio._cue === status; }

      function start() {
        if (!isOurs()) { release(); return; }
        var p = audio.play();
        // Blocked until the user clicks or presses a key: the game goes on,
        // and the track starts then, at the point the game has reached (the
        // CD timer counts 1/60 s)
        if (p && p.catch) p.catch(function() {
          release();
          var resume = function() {
            // a click in the save menu is not the time; wait for the next
            if (t._soundPaused) return;
            window.removeEventListener("mousedown", resume, true);
            window.removeEventListener("keydown", resume, true);
            if (!isOurs() || !audio.paused) return;
            audio.currentTime = status.start + t._cdMusicTimer / 60;
            audio.play().catch(function() {});
          };
          window.addEventListener("mousedown", resume, true);
          window.addEventListener("keydown", resume, true);
        });
      }
    }
  };

  // How long a track is near-silent before its music starts, in seconds.
  // The intro's pictures are timed by the music timer from the first frame
  // of track 17, but rips of it carry a second or so of hiss before the
  // music, which put the pictures ahead of it -- ScummVM offers an "intro
  // adjustment" for this in its MI1 options; here it is measured instead.
  // Only the first part of the file is decoded, which every format here
  // decodes on its own; if it will not, nothing is skipped.
  var leadIns = {};
  function leadIn(url) {
    var Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!Ctx) return Promise.resolve(0);
    if (!leadIns[url]) {
      leadIns[url] = fetch(url).then(function(r) { return r.arrayBuffer(); }).then(function(buf) {
        return new Ctx(1, 44100, 44100).decodeAudioData(buf.slice(0, 1 << 20));
      }).then(function(audio) {
        // the first 10ms that is louder than -48dB, looking at up to 3s
        var ch = audio.getChannelData(0), win = Math.floor(audio.sampleRate / 100),
            max = Math.min(ch.length, audio.sampleRate * 3), i, j, sum;
        for (i = 0; i + win <= max; i += win) {
          for (sum = 0, j = i; j < i + win; j++) sum += ch[j] * ch[j];
          if (Math.sqrt(sum / win) > 0.004) return i / audio.sampleRate;
        }
        return 0;
      }).catch(function() { return 0; });
    }
    return leadIns[url];
  }

  // A track reached its end: loop it, or stop
  s.cdTrackEnded = function(audio, status) {
    if (this._cdAudio !== audio || audio._cue !== status) return;
    if (status.loops < 0 || --status.loops > 0) {
      audio.currentTime = status.start;
      if (audio.paused) audio.play();
    } else {
      audio.pause();
      this._cdAudio = null;
    }
  };

  // A ripped copy of the track, out of the game's archive (feed.js) in the
  // first format the browser plays: callback(url), or callback(null) if
  // there is none. The archive remembers it, so asking again -- even while
  // it is still being read -- waits for the same one.
  s.findCDTrack = function(track, callback) {
    var src = ScummVM.source, shown = false, timer;
    if (!src || src.game != this._game) { callback(null); return; }
    // a CD spins in the corner of the screen while a track is fetched --
    // if it takes long enough to notice, so not for one already kept
    timer = window.setTimeout(function() { shown = true; cdLoading(1); }, 250);
    src.trackUrl(track, CD_EXTENSIONS.filter(canPlay).map(function(ext) {
      return {ext: ext, type: CD_MIME[ext]};
    })).then(function(url) {
      window.clearTimeout(timer);
      if (shown) cdLoading(-1);
      callback(url);
    });
  };

  // how many tracks are being fetched; the CD shows while any are
  var tracksLoading = 0;
  function cdLoading(delta) {
    var crt = document.getElementById("crt");
    tracksLoading += delta;
    if (crt) crt.classList.toggle("is-loading-cd", tracksLoading > 0);
  }

  s.pollCD = function() {
    var a = this._cdAudio;
    return a && !a.paused && !a.ended ? 1 : 0;
  };

  s.stopCD = function() {
    if (this._cdAudio) {
      this._cdAudio.pause();
      this._cdAudio = null;
    }
  };

  s.stopCDSound = function(sound) {
    var t = this;
    if (sound != 0 && sound == t._currentCDSound) {
      t._currentCDSound = 0;
      t._cdStatus = null;
      t.stopCD();
      t._cdTimerRunning = false;
    }
  };

  // sound.cpp updateMusicTimer: with CD audio the timer is the CD's, which
  // counts frames from when the track was started
  s.updateMusicTimer = function(delta) {
    var t = this, a = t._cdAudio, st = t._cdStatus;
    if (t._cdTimerRunning) t._cdMusicTimer += delta;
    // timeupdate only fires every 15-250 ms; check the segment end each
    // frame too so a track does not run on into the next cue
    if (a && st && st.end && a.currentTime >= st.end) t.cdTrackEnded(a, st);
    t.scummVar("music_timer", t._cdMusicTimer);
  };

  // --- what the opcodes call ---------------------------------------------

  s.isSoundRunning = function(sound) {
    var t = this, i, st;
    if (t._imuseDigital) return t._imuseDigital.isSoundRunning(sound) != 0 ? 1 : 0;
    if (sound == t._currentCDSound) return t.pollCD();
    if (t.isSFXActive(sound)) return 1;
    // 1 playing, 2 queued to start when another tune reaches a marker
    if (t._imuse && (st = t._imuse.getSoundStatus(sound, true))) return st;
    for (i = 0; i < t._soundQueue.length; i++)
      if (t._soundQueue[i] == sound) return 1;
    return 0;
  };

  s.stopSound = function(sound) {
    var t = this, i;
    if (t._imuseDigital) t._imuseDigital.stopSound(sound);
    t.stopCDSound(sound);
    t.stopSFX(sound);
    if (t._imuse) t._imuse.stopSound(sound);
    for (i = 0; i < t._soundQueue.length; i++)
      if (t._soundQueue[i] == sound) t._soundQueue[i] = 0;
  };

  s.stopAllSounds = function() {
    var t = this, id;
    t.stopTalkSound();
    t.stopSpeechSfx();
    if (t._currentCDSound) {
      t._currentCDSound = 0;
      t._cdStatus = null;
      t.stopCD();
      t._cdTimerRunning = false;
    }
    t._soundQueue = [];
    for (id in t._sfx) t.stopSFX(id);
    if (t._imuse) t._imuse.stopAllSounds();
    if (t._imuseDigital) t._imuseDigital.stopAllSounds();
  };

  // The save menu holds the game, and this holds its sound with it, as
  // ScummVM's pauseEngine pauses the mixer: the AudioContext -- samples and
  // AdLib music -- is suspended and the CD track paused, and both carry on
  // from where they were. Only a context that was running is suspended, so
  // one still waiting for the first click is left as it is.
  s.pauseSound = function(pause) {
    var t = this, ctx = ScummVM.audioContext, cd = t._cdAudio, now = Date.now(), id;
    pause = !!pause;
    if (pause == !!t._soundPaused) return;
    t._soundPaused = pause;
    if (t._imuseDigital) t._imuseDigital.pause(pause);
    if (pause) {
      t._soundPausedAt = now;
      ScummVM.soundSuspended = !!(ctx && ctx.state == "running");
      if (ScummVM.soundSuspended) ctx.suspend();
      t._cdWasPlaying = !!(cd && !cd.paused);
      if (t._cdWasPlaying) cd.pause();
    } else {
      // samples count as playing until _endsAt: move that on by the pause
      for (id in t._sfx)
        if (t._sfx[id]._endsAt) t._sfx[id]._endsAt += now - t._soundPausedAt;
      if (ScummVM.soundSuspended && ctx) ctx.resume();
      ScummVM.soundSuspended = false;
      if (t._cdWasPlaying && cd) cd.play().catch(function() {});
      t._cdWasPlaying = false;
    }
  };

  // The machine is switched off: silence everything, and take down the
  // AdLib chip's audio callback and clock, which run outside the game loop
  s.shutdownSound = function() {
    var t = this;
    // let go of the context if the save menu was holding it
    t.pauseSound(false);
    t.stopAllSounds();
    t._musicQueue = [];
    if (t._musicNode) {
      t._musicNode.onaudioprocess = null;
      t._musicNode.disconnect();
      t._musicNode = null;
    }
    if (t._musicClock) {
      window.clearInterval(t._musicClock);
      t._musicClock = 0;
    }
    t._imuse = null;
    if (t.shutdownDigitalSound) t.shutdownDigitalSound();
  };

  // sound.cpp soundKludge: -1 flushes the queue now; anything else is an
  // iMUSE command, run with the queued sounds
  s.soundKludge = function(list) {
    var a, i;
    // v7: the whole list goes to iMUSE Digital, as 16 numbers
    if (this._imuseDigital) {
      a = [];
      for (i = 0; i < 16; i++) a[i] = list[i] || 0;
      this._imuseDigital.parseScriptCmds.apply(this._imuseDigital, a);
      return;
    }
    if (list[0] == -1) this.processSound();
    else this._musicQueue.push(list.slice());
  };
  // --- speech (sound.cpp's talkie half) ------------------------------------
  // A talkie's lines are in monster.sou, which feed.js has read whole by
  // the time the game starts (ScummVM.source.speech). A message names its
  // line by offset into the original file (0xFF 0x0A codes), and the
  // debug-message string does the same for sound effects. Compressed copies
  // (.sof FLAC, .sog Vorbis, .so3 MP3) start with a table from the original
  // offsets to theirs; each line is then a small file of its own, which the
  // browser decodes. A line starts with its mouth sync times: when the
  // speaker's mouth opens and closes, in 60ths of a second.

  var DIGI_SND_MODE_SFX = 1, DIGI_SND_MODE_TALKIE = 2;

  // the compressed copies' table, read once: org -> {offset, numTags, size}
  function speechTable(sp) {
    var b = sp.bytes, be = function(o) { return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0; },
        size, pos, table = {};
    if (sp.ext == "sou") return null;
    if (sp.table) return sp.table;
    size = be(0);
    for (pos = 4; pos + 16 <= 4 + size; pos += 16)
      table[be(pos)] = {offset: be(pos + 4) + size + 4, numTags: be(pos + 8), size: be(pos + 12)};
    sp.table = table;
    return table;
  }

  // A VOC file's sound: 8-bit unsigned PCM blocks (types 1 and 2), as
  // Audio::makeVOCStream reads them
  function decodeVOC(ctx, b, pos) {
    var samples = [], rate = 11025, type, len, n = 0, i, buf, out, k;
    if (b[pos] != 0x43) return null;               // "Creative Voice File"
    pos += b[pos + 20] | (b[pos + 21] << 8);
    while (pos < b.length) {
      type = b[pos];
      if (type == 0) break;
      len = b[pos + 1] | (b[pos + 2] << 8) | (b[pos + 3] << 16);
      pos += 4;
      if (type == 1) {
        rate = Math.round(1000000 / (256 - b[pos]));
        if (b[pos + 1] == 0) samples.push(b.subarray(pos + 2, pos + len));
      } else if (type == 2) {
        samples.push(b.subarray(pos, pos + len));
      }
      pos += len;
    }
    for (i = 0; i < samples.length; i++) n += samples[i].length;
    if (!n) return null;
    buf = ctx.createBuffer(1, n, rate);
    out = buf.getChannelData(0);
    for (i = 0, k = 0; i < samples.length; i++)
      for (var j = 0; j < samples[i].length; j++) out[k++] = (samples[i][j] - 128) / 128;
    return Promise.resolve(buf);
  }

  // An 8-bit unsigned VOC file of a decoded line, as monster.sou has them:
  // what Full Throttle's iMUSE Digital plays its speech from (a rate byte
  // over 196 reads as 22050 Hz, the rest as 11025)
  function makeVOC(buffer) {
    var data = buffer.getChannelData(0), n = data.length, voc = new Uint8Array(26 + 6 + n + 1),
        head = "Creative Voice File\x1A", i, v;
    for (i = 0; i < head.length; i++) voc[i] = head.charCodeAt(i);
    voc[20] = 26; voc[21] = 0;                       // header size
    voc[22] = 0x0A; voc[23] = 0x01;                  // version 1.10
    voc[24] = 0x29; voc[25] = 0x11;                  // ~version + 0x1234
    voc[26] = 1;                                     // sound data block
    voc[27] = (n + 2) & 0xFF; voc[28] = ((n + 2) >> 8) & 0xFF; voc[29] = ((n + 2) >> 16) & 0xFF;
    voc[30] = buffer.sampleRate > 16000 ? 211 : 165; // 256 - 1000000 / rate
    voc[31] = 0;                                     // 8-bit PCM
    for (i = 0; i < n; i++) {
      v = Math.round(data[i] * 128) + 128;
      voc[32 + i] = v < 0 ? 0 : v > 255 ? 255 : v;
    }
    voc[32 + n] = 0;                                 // terminator
    return voc;
  }

  // ScummFile, for iMUSE Digital's FT speech: seek and read over bytes
  function byteFile(bytes) {
    var pos = 0;
    return {
      seek: function(p) { pos = p; },
      read: function(n) { var r = bytes.subarray(pos, pos + n); pos += r.length; return r; },
      size: function() { return bytes.length; }
    };
  }

  // sound.cpp talkSound: queued, and started by processSfxQueues
  s.talkSound = function(offset, length, mode, channel) {
    var t = this;
    t._queuedTalk = t._queuedTalk || {};
    t._queuedTalk[mode] = {offset: offset, length: length, channel: channel || 0};
    t._queuedSoundMode = (t._queuedSoundMode || 0) | mode;
  };

  // sound.cpp startTalkSound: find the line, note its mouth sync times,
  // and play it. Speech is played only once the browser lets sound play at
  // all -- a line that could not be heard would hold its text up for ever.
  s.startTalkSound = function(offset, length, mode, channel) {
    var t = this, src = ScummVM.source, sp = src && src.game == t._game && src.speech,
        ctx = ScummVM.audioContext, b, table, e, num = 0, i, start, size, decoding, play, dimuse, Off;
    // The Dig and CoMI: playSpeech has started the line in iMUSE Digital
    // already; the talking lasts as long as that sound plays
    if (mode == DIGI_SND_MODE_TALKIE && (t._game == "dig" || t._game == "comi") && t._imuseDigital &&
        t._imuseDigital !== s.dimuseSilent) {
      var dd = t._imuseDigital;
      t._digiSndMode = (t._digiSndMode || 0) | mode;
      t._mouthSyncMode = true;
      t._talkPlay = {done: false, channel: 0, dimuse: dd, started: ctx ? ctx.currentTime : 0,
                     source: {stop: function() { dd.stopSound(s.DiMUSE.kTalkSoundID); }}};
      return;
    }
    if (!sp || !ctx || ctx.state != "running") return;
    b = sp.bytes;
    if (length > 8) num = (length - 8) >> 1;
    table = speechTable(sp);
    if (table) {
      e = table[offset];
      if (!e) { debug(2, "startTalkSound: no sound at offset " + offset); return; }
      if (2 * num != e.numTags) num = e.numTags;
      start = e.offset;
      size = e.size;
    } else {
      start = offset + 8;
    }
    if (mode == DIGI_SND_MODE_TALKIE) {
      t._mouthSyncTimes = [];
      for (i = 0; i < num; i++) t._mouthSyncTimes.push((b[start + 2 * i] << 8) | b[start + 2 * i + 1]);
      t._mouthSyncTimes.push(0xFFFF);
      t._mouthSyncMode = true;
    }
    start += num * 2;
    t._digiSndMode = (t._digiSndMode || 0) | mode;

    play = {done: false, source: null, started: 0, channel: channel || 0};
    if (mode == DIGI_SND_MODE_TALKIE) { t.stopTalkSound(true); t._talkPlay = play; }
    else {
      t._sfxPlays = t._sfxPlays || [];
      // DOTT and Sam & Max expect a new effect to cut off the one playing
      // on its channel
      if (t._game == "tentacle" || t._game == "samnmax") {
        t._sfxPlays = t._sfxPlays.filter(function(p) {
          if (p.channel != play.channel) return true;
          p.done = true;
          if (p.source) { try { p.source.stop(); } catch (e) { /* ended */ } }
          return false;
        });
      }
      t._sfxPlays.push(play);
    }

    // Full Throttle speaks through iMUSE Digital (sound.cpp startTalkSound
    // startVoice), which ducks the music under it: the line is decoded at
    // 22050 Hz and handed over as the VOC file the original has
    dimuse = mode == DIGI_SND_MODE_TALKIE && t._game == "ft" && t._imuseDigital &&
             t._imuseDigital !== s.dimuseSilent && t._imuseDigital.startVoiceFile;
    Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (table) decoding = (dimuse && Off ? new Off(1, 1, 22050) : ctx).decodeAudioData(b.slice(start, start + size).buffer);
    else decoding = decodeVOC(ctx, b, start);
    if (!decoding) { play.done = true; return; }
    decoding.then(function(buffer) {
      var node, d = t._imuseDigital;
      if (play.done) return;
      if (dimuse && d === t._imuseDigital) {
        var voc = makeVOC(buffer);
        d.startVoiceFile(sp.name || "monster.sou", byteFile(voc), 0, voc.length);
        play.dimuse = d;
        play.source = {stop: function() { d.stopSound(s.DiMUSE.kTalkSoundID); }};
        play.started = ctx.currentTime;
        return;
      }
      node = ctx.createBufferSource();
      node.buffer = buffer;
      node.connect(ScummVM.audioOut);
      node.onended = function() { play.done = true; };
      play.source = node;
      play.started = ctx.currentTime;
      node.start();
    }, function() {
      play.done = true;
    });
  };

  s.stopTalkSound = function(keepMode) {
    var t = this, p = t._talkPlay;
    if (p) {
      p.done = true;
      if (p.source) { try { p.source.stop(); } catch (e) { /* ended */ } }
      t._talkPlay = null;
    }
    if (!keepMode) t._digiSndMode = (t._digiSndMode || 0) & ~DIGI_SND_MODE_TALKIE;
  };

  s.stopSpeechSfx = function() {
    (this._sfxPlays || []).forEach(function(p) {
      p.done = true;
      if (p.source) { try { p.source.stop(); } catch (e) { /* ended */ } }
    });
    this._sfxPlays = [];
  };

  // how far into the line, in 60ths of a second (the speech timer)
  s.speechPos = function() {
    var p = this._talkPlay, ctx = ScummVM.audioContext;
    if (!p || !p.source || !ctx) return 0;
    return Math.floor((ctx.currentTime - p.started) * 60);
  };

  // sound.cpp isMouthSyncOff
  s.isMouthSyncOff = function(pos) {
    var ms = this._mouthSyncTimes || [0xFFFF], val = true, j, k = 0;
    do {
      val = !val;
      j = ms[k++];
      if (j == 0xFFFF || j === undefined) break;
    } while (pos > j);
    return val;
  };

  // sound.cpp processSfxQueues: start what was queued; move the speaker's
  // mouth with the line; and once the line is over and the text has been
  // up long enough, end the talking
  s.processSfxQueues = function() {
    var t = this, q = t._queuedTalk, act, a, finished, off;
    if (t._queuedSoundMode) {
      if (t._queuedSoundMode & DIGI_SND_MODE_SFX) t.startTalkSound(q[1].offset, q[1].length, DIGI_SND_MODE_SFX, q[1].channel);
      if (t._queuedSoundMode & DIGI_SND_MODE_TALKIE) t.startTalkSound(q[2].offset, q[2].length, DIGI_SND_MODE_TALKIE);
      t._queuedSoundMode = 0;
    }
    // a line iMUSE Digital plays ends when its track does
    if (t._talkPlay && t._talkPlay.dimuse && !t._talkPlay.done &&
        !t._talkPlay.dimuse.isSoundRunning(s.DiMUSE.kTalkSoundID))
      t._talkPlay.done = true;
    act = t.getTalkingActor();
    if ((t._digiSndMode & DIGI_SND_MODE_TALKIE) && act != 0) {
      finished = !t._talkPlay || t._talkPlay.done;
      if (act < 0x80 && !t._string[0].no_talk_anim) {
        a = t.getActor(act);
        if (a && a.isInCurrentRoom()) {
          off = t.isMouthSyncOff(t.speechPos());
          if (finished || (off && t._mouthSyncMode)) {
            a.runActorTalkScript(a.talkStopFrame);
            t._mouthSyncMode = false;
          } else if (!off && !t._mouthSyncMode) {
            a.runActorTalkScript(a.talkStartFrame);
            t._mouthSyncMode = true;
          }
        }
      }
      if (finished && t._talkDelay == 0) t.stopTalk();
    }
    if (t._digiSndMode & DIGI_SND_MODE_SFX) {
      t._sfxPlays = (t._sfxPlays || []).filter(function(p) { return !p.done; });
      if (!t._sfxPlays.length) t._digiSndMode &= ~DIGI_SND_MODE_SFX;
    }
  };
}());
