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

  // ScummEngine_v7::isSmushActive
  s.isSmushActive = function() { return !!this._smushActive; };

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
