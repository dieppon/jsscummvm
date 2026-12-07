/*
 * What iMUSE Digital asks of the SCUMM engine, and where the engine starts
 * it: its 50 Hz timer, the sound resources as ScummVM's readSoundResource
 * leaves them in memory, and its creation with the rest of the sound
 * (ScummEngine_v7::setupMusic in ScummVM).
 */
(function() {
  "use strict";

  var s = ScummVM.engines.SCUMM;

  // TimerManager::installTimerProc: the callback every usec microseconds
  s.dimuseInstallTimer = function(engine, usec) {
    s.dimuseRemoveTimer(engine);
    engine._dimuseTimer = window.setInterval(function() {
      try { engine.callback(); }
      catch (e) { log("iMUSE Digital: " + e.message + (e.stack ? "\n" + e.stack : "")); }
    }, usec / 1000);
  };
  s.dimuseRemoveTimer = function(engine) {
    if (engine._dimuseTimer) window.clearInterval(engine._dimuseTimer);
    engine._dimuseTimer = 0;
  };

  /*
   * sound.cpp readSoundResource keeps a v7 sound in one of two shapes:
   * 'iMUS' and 'MIDI' with their own block header, and the rest ('Crea'
   * VOC files, Full Throttle's) without the SOUN header around them, in a
   * buffer as long as the SOUN block. Our resources are the SOUN blocks as
   * they are in the file; this gives iMUSE ScummVM's view of them.
   */
  function soundResource(t, id) {
    var res, raw, cache, tag, size, data, i, total;
    if (!(id > 0)) return null;
    try { res = t.getResourceAddress("sound", id); } catch (e) { res = null; }
    if (!res) return null;
    cache = t._dimuseResCache || (t._dimuseResCache = {});
    if (cache[id] && cache[id].res === res) return cache[id];

    raw = new Uint8Array(res.length);
    for (i = 0; i < res.length; i++) raw[i] = res.buffer.charCodeAt((res.offset || 0) + i) & 0xFF;
    tag = String.fromCharCode(raw[8], raw[9], raw[10], raw[11]);
    if (tag == "iMUS" || tag == "MIDI") {
      total = ((raw[12] << 24) | (raw[13] << 16) | (raw[14] << 8) | raw[15]) >>> 0;
      data = raw.subarray(8, Math.min(raw.length, 8 + total + 8));
      size = total + 8;
    } else {
      size = ((raw[4] << 24) | (raw[5] << 16) | (raw[6] << 8) | raw[7]) >>> 0;
      data = new Uint8Array(size);
      data.set(raw.subarray(8, Math.min(raw.length, size)));
    }
    cache[id] = {res: res, data: data, size: size};
    return cache[id];
  }

  // ScummVM's getResourceAddress(rtSound, id) / getResourceSize(rtSound, id)
  s.getSoundResourceData = function(id) { var r = soundResource(this, id); return r ? r.data : null; };
  s.getSoundResourceSize = function(id) { var r = soundResource(this, id); return r ? r.size : 0; };

  // ScummFile for the bundles (The Dig's digmusic.bun, digvoice.bun), which
  // feed.js has read whole before the game starts
  s.openBundleFile = function(name) {
    var src = ScummVM.source, bytes = src && src.bundles && src.bundles[String(name).toLowerCase()];
    // The Curse of Monkey Island's are read when first wanted (feed.js)
    if (!bytes && src && src.loadBundle) src.loadBundle(name);
    return bytes && s.DiMUSEByteFile ? new s.DiMUSEByteFile(bytes) : null;
  };

  // A bundle read after the game asked for it (The Curse of Monkey Island,
  // feed.js loadBundle): the music the scripts chose meanwhile could not
  // start, so its state and sequence are put again, now with the music there
  s.bundleArrived = function(name) {
    var t = this, im = this._imuseDigital, T = s.DiMUSETables, state, seq;
    if (!im || !/^mus/i.test(name) || this._game != "comi") return;
    // not while a movie plays: putting the state again would stop the
    // movie's own music; once it is over
    if (this._smushActive) {
      window.setTimeout(function() { t.bundleArrived(name); }, 500);
      return;
    }
    // CoMI keeps the tables' rows, not the states' numbers
    state = im._curMusicState; seq = im._curMusicSeq;
    im._curMusicState = -1;
    im._curMusicSeq = -1;
    if (seq > 0) im.scriptSetSequence(T._comiSeqMusicTable[seq].soundId);
    else im._curMusicSeq = 0;
    im.scriptSetState(T._comiStateMusicTable[state > 0 ? state : 0].soundId);
  };

  // sound.cpp Sound::extractSyncsFromDiMUSEMarker: The Dig's speech marks
  // its mouth sync times as numbers 8 characters apart
  s._sound = s._sound || {};
  s._sound.extractSyncsFromDiMUSEMarker = function(marker) {
    var e = ScummVM.engine, times = [], i;
    marker = String(marker || "");
    for (i = 0; i * 8 < marker.length && marker.charCodeAt(i * 8); i++)
      times.push((parseInt(marker.substr(i * 8), 10) || 0) & 0xFFFF);
    times.push(0xFFFF);
    if (e) e._mouthSyncTimes = times;
  };

  // ScummEngine_v7::isSmushActive
  s.isSmushActive = function() { return !!this._smushActive; };

  /*
   * Saved games, as ScummVM's saveLoadEarly does them: iMUSE Digital whole
   * (diMUSESaveLoad) -- the sounds that were open, the fades and triggers
   * under way, and every track with where it had got to -- so the music
   * and the room's sounds carry on from the same place, mid-fade and all.
   */
  var FULL_STATE = 2;
  if (s.IMuseDigital) {
    s.IMuseDigital.prototype.saveState = function() {
      var ser = {saving: true, data: {format: FULL_STATE}}, T = s.DiMUSETables, D = s.DiMUSE;
      // The Curse of Monkey Island: the music's state and sequence and the
      // sound effects playing, started afresh on loading (the simpler
      // restore below) -- put back whole, its streams would not feed the
      // speech that comes after
      if (this._vm._game == "comi") {
        return {
          attributes: Array.prototype.slice.call(this._attributes),
          radio: this._radioChatterSFX, nextSeq: this._nextSeqToPlay,
          state: this._curMusicState > 0 ? T._comiStateMusicTable[this._curMusicState].soundId : 0,
          seq: this._curMusicSeq > 0 ? T._comiSeqMusicTable[this._curMusicSeq].soundId : 0,
          cue: this._curMusicCue,
          sfx: (this._tracks || []).filter(function(t) {
            return t && t.soundId && t.soundId < 1000;
          }).map(function(t) {
            return {soundId: t.soundId, priority: t.priority, group: t.group, vol: t.vol, pan: t.pan};
          })
        };
      }
      this.diMUSESaveLoad(ser);
      return ser.data;
    };
    // dimuse_engine.cpp saveLoadEarly, loading
    s.IMuseDigital.prototype.loadState = function(st) {
      var D = s.DiMUSE, i;
      this.diMUSEStopAllSounds();
      if (this._filesHandler.closeSoundImmediatelyById) this._filesHandler.closeSoundImmediatelyById(D.kTalkSoundID);
      if (!st) return;
      if (st.format == FULL_STATE) {
        this.diMUSESaveLoad({saving: false, data: st});
        // a line that was being spoken when the game was saved cannot be
        // picked up again (its voice file is not open): it goes, and its
        // text ends on its own time
        this.diMUSEStopSound(D.kTalkSoundID);
        return;
      }
      // a save from before: like ScummVM's loader for its older saves, the
      // music's state, sequence and cue start again, and the sound effects
      // that were playing start from the top with their volume and pan
      for (i = 0; i < this._attributes.length; i++) this._attributes[i] = (st.attributes && st.attributes[i]) | 0;
      this._radioChatterSFX = !!st.radio;
      this._nextSeqToPlay = st.nextSeq | 0;
      this._curMusicState = 0;
      this._curMusicSeq = 0;
      this._curMusicCue = 0;
      // the sequence first: the state's music only plays when none runs
      this.scriptSetSequence(st.seq | 0);
      this.scriptSetState(st.state | 0);
      if (st.cue) this.scriptSetCuePoint(st.cue);
      (st.sfx || []).forEach(function(f) {
        this.diMUSEStartSound(f.soundId, f.priority);
        this.diMUSESetParam(f.soundId, D.DIMUSE_P_GROUP, f.group);
        this.diMUSESetParam(f.soundId, D.DIMUSE_P_VOLUME, f.vol);
        this.diMUSESetParam(f.soundId, D.DIMUSE_P_PAN, f.pan);
      }, this);
    };
  }

  // what the engine falls back on if iMUSE Digital cannot start: silence
  var noop = function() { return 0; };
  s.dimuseSilent = {
    startSfx: noop, stopSound: noop, stopAllSounds: noop, isSoundRunning: noop,
    setVolume: noop, setPan: noop, setPriority: noop, parseScriptCmds: noop,
    flushTracks: noop, refreshScripts: noop, pause: noop, destroy: noop,
    isFTSoundEngine: noop, queryNextSoundFile: noop, fillStreamsWhileMusicCritical: noop
  };

  // scumm.cpp ScummEngine_v7::setupMusic: iMUSE Digital at 22050 Hz, with
  // FT's audio names from the index's ANAM block
  s.initDigitalSound = function() {
    var t = this;
    t.shutdownDigitalSound();
    if (!s.IMuseDigital) { t._imuseDigital = s.dimuseSilent; return; }
    // the page's AudioContext, which iMUSE's output goes to
    if (s.getAudioContext) s.getAudioContext();
    try {
      t._imuseDigital = new s.IMuseDigital(t, 22050, new s.DimuseMixer(), false);
      if (t._audioNames && t._audioNames.length)
        t._imuseDigital.setAudioNames(t._audioNames.length, t._audioNames);
    } catch (e) {
      log("iMUSE Digital: " + e.message + (e.stack ? "\n" + e.stack : ""));
      t._imuseDigital = s.dimuseSilent;
    }
  };
  s.shutdownDigitalSound = function() {
    var t = this;
    if (!t._imuseDigital || t._imuseDigital === s.dimuseSilent) { t._imuseDigital = null; return; }
    try { t._imuseDigital.destroy(); } catch (e) { /* already gone */ }
    s.dimuseRemoveTimer(t._imuseDigital);
    t._imuseDigital = null;
    t._dimuseResCache = null;
  };
})();
