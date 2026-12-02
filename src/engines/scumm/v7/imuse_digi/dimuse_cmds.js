/*
 * iMUSE Digital (ScummVM engines/scumm/imuse_digi/dimuse_cmds.cpp): the
 * command dispatcher every diMUSE* entry point goes through, and the cmds*
 * functions behind it, which hand the work to the wave module, the files
 * handler and the groups, fades and triggers handlers.
 */
(function() {
  "use strict";

  var s = ScummVM.engines.SCUMM, D = s.DiMUSE;
  var P = s.IMuseDigital.prototype;

  // We have some uintptr arguments as commands 28, 29 and 30 actually require pointer arguments
  // Unfortunately this makes function calls for other command a little less pretty...
  // (ptr is a Uint8Array, or for DIMUSE_C_GET_MARKER_SYNCS the marker string a trigger hands over)
  P.cmdsHandleCmd = function(cmd, ptr, a, b, c, d, e, f, g, h, i, j, k, l, m, n) {
    if (ptr === undefined) ptr = null;
    if (a === undefined) a = -1;
    if (b === undefined) b = -1;
    if (c === undefined) c = -1;
    if (d === undefined) d = -1;
    if (e === undefined) e = -1;
    if (f === undefined) f = -1;
    if (g === undefined) g = -1;
    if (h === undefined) h = -1;
    if (i === undefined) i = -1;
    if (j === undefined) j = -1;
    if (k === undefined) k = -1;
    if (l === undefined) l = -1;
    if (m === undefined) m = -1;
    if (n === undefined) n = -1;

    // Convert the character constant (single quotes '') to string
    // (C++ leaves it unset for early DiMUSE; an empty marker here)
    var marker = "", index, ch;
    if (!this._isEarlyDiMUSE && (cmd == 17 || cmd == 18 || cmd == 19)) {
      for (index = 3; index >= 0; index--) {
        ch = (b >> (8 * index)) & 0xff;
        if (!ch) break; // the C string ends at the first NUL
        marker += String.fromCharCode(ch);
      }
    }

    switch (cmd) {
    case D.DIMUSE_C_INIT:
      return this.cmdsInit();
    case D.DIMUSE_C_PAUSE:
      return this.cmdsPause();
    case D.DIMUSE_C_RESUME:
      return this.cmdsResume();
    case D.DIMUSE_C_SET_GRP_VOL:
      return this._groupsHandler.setGroupVol(a, b);
    case D.DIMUSE_C_START_SND:
      this.cmdsStartSound(a, b);
      break;
    case D.DIMUSE_C_STOP_SND:
      this.cmdsStopSound(a);
      break;
    case D.DIMUSE_C_STOP_ALL_SNDS:
      this.cmdsStopAllSounds();
      break;
    case D.DIMUSE_C_GET_NEXT_SND:
      return this.cmdsGetNextSound(a);
    case D.DIMUSE_C_SET_PARAM:
      this.cmdsSetParam(a, b, c);
      break;
    case D.DIMUSE_C_GET_PARAM:
      return this.cmdsGetParam(a, b);
    case D.DIMUSE_C_FADE_PARAM:
      return this._fadesHandler.fadeParam(a, b, c, d);
    case D.DIMUSE_C_SET_HOOK:
      return this.cmdsSetHook(a, b);
    case D.DIMUSE_C_GET_HOOK:
      return this.cmdsGetHook(a);
    case D.DIMUSE_C_SET_TRIGGER:
      return this._triggersHandler.setTrigger(a, marker, c, d, e, f, g, h, i, j, k, l, m, n);
    case D.DIMUSE_C_CHECK_TRIGGER:
      return this._triggersHandler.checkTrigger(a, marker, c);
    case D.DIMUSE_C_CLEAR_TRIGGER:
      return this._triggersHandler.clearTrigger(a, marker, c);
    case D.DIMUSE_C_DEFER_CMD:
      return this._triggersHandler.deferCommand(a, b, c, d, e, f, g, h, i, j, k, l, m, n);
    case D.DIMUSE_C_GET_MARKER_SYNCS:
      this._vm._sound.extractSyncsFromDiMUSEMarker(typeof ptr == "string" ? ptr : (ptr ? s.dimuseCString(ptr) : ""));
      break;
    case D.DIMUSE_C_START_STREAM:
      return this.waveStartStream(a, b, c);
    case D.DIMUSE_C_SWITCH_STREAM:
      if (this._isEarlyDiMUSE)
        return this.waveSwitchStreamCrossfade(a, b, ptr, d, e);
      else
        return this.waveSwitchStream(a, b, c, d, e);
    case D.DIMUSE_C_PROCESS_STREAMS:
      return this.waveProcessStreams();
    case D.DIMUSE_C_FEED_STREAM:
      return this.waveFeedStream(a, ptr, c, d);
    default:
      // bogus/unused opcode ignored
      return -1;
    }

    return 0;
  };

  P.cmdsInit = function() {
    this._cmdsRunning60HzCount = 0;
    this._cmdsRunning10HzCount = 0;

    if (this._groupsHandler.init() || this._fadesHandler.init() ||
      this._triggersHandler.init() || this.waveInit()) {
      return -1;
    }

    this._cmdsPauseCount = 0;
    return 48;
  };

  P.cmdsDeinit = function() {
    this.waveTerminate();
    this.waveOutDeinit();
    this._triggersHandler.deinit();
    this._fadesHandler.deinit();
    this._cmdsPauseCount = 0;
    this._cmdsRunning60HzCount = 0;
    this._cmdsRunning10HzCount = 0;

    return 0;
  };

  P.cmdsTerminate = function() {
    return 0;
  };

  P.cmdsPause = function() {
    var result = 0;

    if (this._cmdsPauseCount == 0) {
      result = this.wavePause();
    }

    if (!result) {
      result = this._cmdsPauseCount + 1;
    }
    this._cmdsPauseCount++;

    return result;
  };

  P.cmdsResume = function() {
    var result = 0;

    if (this._cmdsPauseCount == 1) {
      result = this.waveResume();
    }

    if (this._cmdsPauseCount != 0) {
      this._cmdsPauseCount--;
    }

    if (!result) {
      result = this._cmdsPauseCount;
    }

    return result;
  };

  // Serialised in this order: the open files, fades, triggers, then (through
  // waveSaveLoad and tracksSaveLoad) the dispatches and tracks, and last
  // the state and sequence, attributes and Full Throttle's cue
  P.cmdsSaveLoad = function(ser) {
    var i, attrs;

    this._filesHandler.saveLoad(ser);
    this._fadesHandler.saveLoad(ser);
    this._triggersHandler.saveLoad(ser);
    this.waveSaveLoad(ser);
    s.dimuseSync(ser, "cmds", this, ["_curMusicState", "_curMusicSeq", "_nextSeqToPlay",
                                     "_radioChatterSFX", "_curMusicCue"]);

    if (ser.saving) {
      ser.data.attributes = Array.prototype.slice.call(this._attributes);
    } else {
      attrs = ser.data.attributes || [];
      for (i = 0; i < this._attributes.length; i++) this._attributes[i] = attrs[i] | 0;
    }
  };

  P.cmdsStartSound = function(soundId, priority) {
    var src = this._filesHandler.getSoundAddrData(soundId);

    if (src == null) {
      // ERROR: resource address for sound is NULL
      return -1;
    }

    // Check for the "Creative Voice File" header
    if (this._isEarlyDiMUSE && s.READ_BE_UINT32(src) == s.MKTAG('C', 'r', 'e', 'a'))
      return this.waveStartSound(soundId, priority);

    // Check for the "iMUS" header
    if (s.READ_BE_UINT32(src) == s.MKTAG('i', 'M', 'U', 'S'))
      return this.waveStartSound(soundId, priority);

    return -1;
  };

  P.cmdsStopSound = function(soundId) {
    var result = this._filesHandler.getNextSound(soundId);

    if (result != 2)
      return -1;

    return this.waveStopSound(soundId);
  };

  P.cmdsStopAllSounds = function() {
    return this._triggersHandler.clearAllTriggers() | this.waveStopAllSounds();
  };

  P.cmdsGetNextSound = function(soundId) {
    return this.waveGetNextSound(soundId);
  };

  P.cmdsSetParam = function(soundId, subCmd, value) {
    var result = this._filesHandler.getNextSound(soundId);

    if (result != 2)
      return -1;

    return this.waveSetParam(soundId, subCmd, value);
  };

  P.cmdsGetParam = function(soundId, subCmd) {
    var result = this._filesHandler.getNextSound(soundId);

    if (subCmd != 0) {
      if (subCmd == D.DIMUSE_P_TRIGS_SNDS) {
        return this._triggersHandler.countPendingSounds(soundId);
      }

      if (result == 2) {
        return this.waveGetParam(soundId, subCmd);
      }

      result = (subCmd == D.DIMUSE_P_SND_TRACK_NUM ? 1 : 0) - 1;
    }

    return result;
  };

  P.cmdsSetHook = function(soundId, hookId) {
    var result = this._filesHandler.getNextSound(soundId);

    if (result != 2)
      return -1;

    return this.waveSetHook(soundId, hookId);
  };

  P.cmdsGetHook = function(soundId) {
    var result = this._filesHandler.getNextSound(soundId);

    if (result != 2)
      return -1;

    return this.waveGetHook(soundId);
  };
})();
