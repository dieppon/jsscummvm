/*
 * iMUSE Digital (ScummVM engines/scumm/imuse_digi), shared pieces:
 * dimuse_defs.h's constants and structs, the byte helpers C++ gets from
 * common/endian.h, and the stand-ins for ScummVM's Audio::Mixer and
 * QueuingAudioStream, which here feed Web Audio.
 *
 * Porting conventions used by every dimuse_*.js file:
 * - a C++ pointer into bytes (uint8 *, byte *) is a Uint8Array view; p + n
 *   is p.subarray(n), p - q is p.byteOffset - q.byteOffset (both views of
 *   the same ArrayBuffer), NULL is null;
 * - a C++ reference or pointer-to-pointer parameter (int &x, uint8 **x) is
 *   dropped from the list and returned through one `out` object passed as
 *   the last argument (out.x);
 * - structs are plain objects made by the s.dimuseNew* factories below;
 *   arrays of structs are arrays of those objects.
 */
(function() {
  "use strict";

  var s = ScummVM.engines.SCUMM;

  var D = s.DiMUSE = {
    DIMUSE_MAX_GROUPS: 16,
    DIMUSE_MAX_FADES: 16,
    DIMUSE_MAX_TRIGGERS: 8,
    DIMUSE_MAX_DEFERS: 8,
    DIMUSE_MAX_TRACKS: 8,
    DIMUSE_MAX_MAP_SIZE: 2048,
    DIMUSE_MAX_DISPATCHES: 8,
    DIMUSE_MAX_STREAMZONES: 50,
    DIMUSE_MAX_FADE_VOLUME: 8323072,
    DIMUSE_MAX_STREAMS: 3,
    DIMUSE_LARGE_FADES: 1,
    DIMUSE_SMALL_FADES: 4,
    DIMUSE_LARGE_FADE_DIM: 350000,
    DIMUSE_SMALL_FADE_DIM: 44100,
    DIMUSE_BASE_SAMPLERATE: 22050,
    DIMUSE_BASE_FEEDSIZE: 512,
    DIMUSE_NUM_WAVE_BUFS: 8,
    DIMUSE_SMUSH_SOUNDID: 12345678,
    DIMUSE_BUN_CHUNK_SIZE: 0x2000,

    DIMUSE_GROUP_SFX: 1,
    DIMUSE_GROUP_SPEECH: 2,
    DIMUSE_GROUP_MUSIC: 3,
    DIMUSE_GROUP_MUSICEFF: 4,

    DIMUSE_BUFFER_SPEECH: 1,
    DIMUSE_BUFFER_MUSIC: 2,
    DIMUSE_BUFFER_SFX: 3,

    DIMUSE_TIMER_BASE_RATE_HZ: 50,
    DIMUSE_TIMER_BASE_RATE_USEC: 20000,
    DIMUSE_TIMER_GAIN_RED_RATE_USEC: 100000,
    DIMUSE_TIMER_FADES_RATE_USEC: 16667,

    DIMUSE_P_BOGUS_ID: 0x0,
    DIMUSE_P_SND_TRACK_NUM: 0x100,
    DIMUSE_P_TRIGS_SNDS: 0x200,
    DIMUSE_P_MARKER: 0x300,
    DIMUSE_P_GROUP: 0x400,
    DIMUSE_P_PRIORITY: 0x500,
    DIMUSE_P_VOLUME: 0x600,
    DIMUSE_P_PAN: 0x700,
    DIMUSE_P_DETUNE: 0x800,
    DIMUSE_P_TRANSPOSE: 0x900,
    DIMUSE_P_MAILBOX: 0xA00,
    DIMUSE_P_UNKNOWN: 0xF00,
    DIMUSE_P_SND_HAS_STREAM: 0x1800,
    DIMUSE_P_STREAM_BUFID: 0x1900,
    DIMUSE_P_SND_POS_IN_MS: 0x1A00,

    DIMUSE_C_KLUDGE_SET_STATE: 0x1000,
    DIMUSE_C_KLUDGE_SET_SEQUENCE: 0x1001,
    DIMUSE_C_KLUDGE_SET_CUE_POINT: 0x1002,
    DIMUSE_C_KLUDGE_SET_ATTRIBUTE: 0x1003,
    DIMUSE_C_KLUDGE_SET_SFX_VOLUME: 0x2000,
    DIMUSE_C_KLUDGE_SET_VOICE_VOLUME: 0x2001,
    DIMUSE_C_KLUDGE_SET_MUSIC_VOLUME: 0x2002,
    DIMUSE_C_KLUDGE_STOP_ALL_SNDS: 10,
    DIMUSE_C_KLUDGE_SET_PARAM: 12,
    DIMUSE_C_KLUDGE_FADE_PARAM: 14,
    DIMUSE_C_KLUDGE_START_STREAM: 25,
    DIMUSE_C_KLUDGE_SWITCH_STREAM: 26,

    DIMUSE_C_SCRIPT_INIT: 0,
    DIMUSE_C_SCRIPT_TERMINATE: 1,
    DIMUSE_C_SCRIPT_SAVE: 2,
    DIMUSE_C_SCRIPT_RESTORE: 3,
    DIMUSE_C_SCRIPT_REFRESH: 4,
    DIMUSE_C_SCRIPT_SET_STATE: 5,
    DIMUSE_C_SCRIPT_SET_SEQUENCE: 6,
    DIMUSE_C_SCRIPT_CUE_POINT: 7,
    DIMUSE_C_SCRIPT_SET_ATTRIBUTE: 8,

    DIMUSE_C_INIT: 0,
    DIMUSE_C_PAUSE: 3,
    DIMUSE_C_RESUME: 4,
    DIMUSE_C_SET_GRP_VOL: 7,
    DIMUSE_C_START_SND: 8,
    DIMUSE_C_STOP_SND: 9,
    DIMUSE_C_STOP_ALL_SNDS: 10,
    DIMUSE_C_GET_NEXT_SND: 11,
    DIMUSE_C_SET_PARAM: 12,
    DIMUSE_C_GET_PARAM: 13,
    DIMUSE_C_FADE_PARAM: 14,
    DIMUSE_C_SET_HOOK: 15,
    DIMUSE_C_GET_HOOK: 16,
    DIMUSE_C_SET_TRIGGER: 17,
    DIMUSE_C_CHECK_TRIGGER: 18,
    DIMUSE_C_CLEAR_TRIGGER: 19,
    DIMUSE_C_DEFER_CMD: 20,
    DIMUSE_C_GET_MARKER_SYNCS: 21,
    DIMUSE_C_START_STREAM: 25,
    DIMUSE_C_SWITCH_STREAM: 26,
    DIMUSE_C_PROCESS_STREAMS: 27,
    DIMUSE_C_FEED_STREAM: 29,

    DIMUSE_C_SCRIPT_CALLBACK: 0,

    VOC_DIGI_DATA_BLOCK: 1,
    VOC_MARKER_BLOCK: 4,
    VOC_LOOP_START_BLOCK: 6,
    VOC_LOOP_END_BLOCK: 7,

    // dimuse_sndmgr.h
    MAX_IMUSE_SOUNDS: 16,
    IMUSE_RESOURCE: 1,
    IMUSE_BUNDLE: 2,
    IMUSE_VOLGRP_VOICE: 1,
    IMUSE_VOLGRP_SFX: 2,
    IMUSE_VOLGRP_MUSIC: 3,

    // sound.h
    kTalkSoundID: 10000,

    // audio/mixer.h sound types
    kPlainSoundType: 0,
    kMusicSoundType: 1,
    kSFXSoundType: 2,
    kSpeechSoundType: 3,

    // audio/audiostream.h raw flags
    FLAG_UNSIGNED: 1,
    FLAG_16BITS: 2,
    FLAG_LITTLE_ENDIAN: 4,
    FLAG_STEREO: 8
  };

  // dimuse_defs.h structs

  s.dimuseNewTrigger = function() {
    return {sound: 0, text: "", opcode: 0, a: 0, b: 0, c: 0, d: 0, e: 0, f: 0, g: 0, h: 0, i: 0, j: 0, clearLater: 0};
  };
  s.dimuseNewDefer = function() {
    return {counter: 0, opcode: 0, a: 0, b: 0, c: 0, d: 0, e: 0, f: 0, g: 0, h: 0, i: 0, j: 0};
  };
  s.dimuseNewFade = function() {
    return {status: 0, sound: 0, param: 0, currentVal: 0, counter: 0, length: 0, slope: 0, slopeMod: 0, modOvfloCounter: 0, nudge: 0};
  };
  s.dimuseNewTrack = function() {
    return {
      index: 0, prev: null, next: null, dispatchPtr: null,
      soundId: 0, marker: 0, group: 0, priority: 0, vol: 0, effVol: 0, pan: 0,
      detune: 0, transpose: 0, pitchShift: 0, mailbox: 0, jumpHook: 0,
      syncSize_0: 0, syncPtr_0: null, syncSize_1: 0, syncPtr_1: null,
      syncSize_2: 0, syncPtr_2: null, syncSize_3: 0, syncPtr_3: null
    };
  };
  s.dimuseNewStreamZone = function() {
    return {prev: null, next: null, useFlag: 0, offset: 0, size: 0, fadeFlag: 0};
  };
  s.dimuseNewStream = function() {
    return {
      soundId: 0, curOffset: 0, endOffset: 0, bufId: 0, buf: null, bufFreeSize: 0,
      loadSize: 0, criticalSize: 0, maxRead: 0, loadIndex: 0, readIndex: 0,
      paused: 0, vocLoopFlag: 0, vocLoopTriggerOffset: 0
    };
  };
  s.dimuseNewSndBuffer = function() {
    return {buffer: null, bufSize: 0, loadSize: 0, criticalSize: 0};
  };
  s.dimuseNewDispatch = function() {
    return {
      trackPtr: null, wordSize: 0, sampleRate: 0, channelCount: 0,
      currentOffset: 0, audioRemaining: 0, map: new Int32Array(D.DIMUSE_MAX_MAP_SIZE),
      streamPtr: null, streamBufID: 0, streamZoneList: null, streamErrFlag: 0,
      fadeBuf: null, fadeOffset: 0, fadeRemaining: 0, fadeWordSize: 0,
      fadeSampleRate: 0, fadeChannelCount: 0, fadeSyncFlag: 0, fadeSyncDelta: 0,
      fadeVol: 0, fadeSlope: 0, vocLoopStartingPoint: 0
    };
  };
  s.dimuseNewWaveOutParams = function() {
    return {bytesPerSample: 0, numChannels: 0, mixBuf: null, mixBufSize: 0, sizeSampleKB: 0};
  };
  /*
   * Saved games: ScummVM's Common::Serializer, as a JSON object. `ser` is
   * {saving, data}; each part syncs its fields under its own key, saving
   * them into data or setting them back from it. A field the save does not
   * have is left as it is.
   */
  s.dimuseSync = function(ser, key, obj, fields) {
    var d, i;
    if (ser.saving) {
      d = ser.data[key] = {};
      for (i = 0; i < fields.length; i++) d[fields[i]] = obj[fields[i]];
    } else {
      d = ser.data[key] || {};
      for (i = 0; i < fields.length; i++) if (d[fields[i]] !== undefined) obj[fields[i]] = d[fields[i]];
    }
  };
  s.dimuseSyncList = function(ser, key, list, fields) {
    var out, d, i, j;
    if (ser.saving) {
      out = ser.data[key] = [];
      for (i = 0; i < list.length; i++) {
        d = {};
        for (j = 0; j < fields.length; j++) d[fields[j]] = list[i][fields[j]];
        out.push(d);
      }
    } else {
      out = ser.data[key] || [];
      for (i = 0; i < list.length && i < out.length; i++)
        for (j = 0; j < fields.length; j++) if (out[i][fields[j]] !== undefined) list[i][fields[j]] = out[i][fields[j]];
    }
  };

  // dimuse_sndmgr.h SoundDesc
  s.dimuseNewSoundDesc = function() {
    return {inUse: false, scheduledForDealloc: false, resPtr: null, resSize: 0, resCurOffset: 0, name: "", soundId: 0, bundle: null};
  };

  // common/endian.h, on a Uint8Array at an offset
  s.READ_LE_UINT16 = function(b, o) { o = o || 0; return b[o] | (b[o + 1] << 8); };
  s.READ_LE_INT16 = function(b, o) { var v = s.READ_LE_UINT16(b, o); return v & 0x8000 ? v - 0x10000 : v; };
  s.READ_BE_UINT16 = function(b, o) { o = o || 0; return (b[o] << 8) | b[o + 1]; };
  s.READ_BE_INT16 = function(b, o) { var v = s.READ_BE_UINT16(b, o); return v & 0x8000 ? v - 0x10000 : v; };
  s.READ_LE_UINT32 = function(b, o) { o = o || 0; return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; };
  s.READ_LE_INT32 = function(b, o) { return s.READ_LE_UINT32(b, o) | 0; };
  s.READ_BE_UINT32 = function(b, o) { o = o || 0; return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0; };
  s.READ_BE_INT32 = function(b, o) { return s.READ_BE_UINT32(b, o) | 0; };
  s.WRITE_LE_UINT16 = function(b, o, v) { b[o] = v & 0xFF; b[o + 1] = (v >> 8) & 0xFF; };
  s.WRITE_BE_UINT16 = function(b, o, v) { b[o] = (v >> 8) & 0xFF; b[o + 1] = v & 0xFF; };
  s.WRITE_LE_UINT32 = function(b, o, v) { b[o] = v & 0xFF; b[o + 1] = (v >> 8) & 0xFF; b[o + 2] = (v >> 16) & 0xFF; b[o + 3] = (v >>> 24) & 0xFF; };
  s.WRITE_BE_UINT32 = function(b, o, v) { b[o] = (v >>> 24) & 0xFF; b[o + 1] = (v >> 16) & 0xFF; b[o + 2] = (v >> 8) & 0xFF; b[o + 3] = v & 0xFF; };
  // MKTAG('a','b','c','d')
  s.MKTAG = function(a, b, c, d) { return ((a.charCodeAt(0) << 24) | (b.charCodeAt(0) << 16) | (c.charCodeAt(0) << 8) | d.charCodeAt(0)) >>> 0; };
  // C's strcmp/strncmp on the NUL-terminated text in a byte view
  s.dimuseCString = function(b, o, max) {
    var str = "", c;
    o = o || 0;
    for (var i = 0; (max === undefined || i < max) && o + i < b.length; i++) {
      c = b[o + i];
      if (!c) break;
      str += String.fromCharCode(c);
    }
    return str;
  };

  /*
   * Audio::QueuingAudioStream (audio/audiostream.cpp) over Web Audio: each
   * queued buffer of raw PCM becomes an AudioBuffer scheduled right after the
   * previous one. numQueuedStreams() counts those not yet finished playing,
   * which is what iMUSE's callback reads to keep the queue topped up.
   */
  function QueuingAudioStream(rate, stereo) {
    this.rate = rate;
    this.stereo = stereo;
    this.nextTime = 0;
    this.pending = [];
    this.finished = false;
    this.gain = null;
  }
  QueuingAudioStream.prototype.queueBuffer = function(data, size, disposeAfterUse, flags) {
    var ctx = ScummVM.audioOut && ScummVM.audioContext, t = this;
    if (!ctx || t.finished) return;
    var stereo = !!(flags & D.FLAG_STEREO), bits16 = !!(flags & D.FLAG_16BITS);
    var unsigned = !!(flags & D.FLAG_UNSIGNED), le = !!(flags & D.FLAG_LITTLE_ENDIAN);
    var chans = stereo ? 2 : 1, bps = bits16 ? 2 : 1, frames = (size / (bps * chans)) | 0;
    if (frames <= 0) return;
    // a context the browser has not let start yet plays nothing, and its
    // buffers would never end: the sound would never finish, and a line of
    // speech would hold the game up for ever. Until it runs, each buffer
    // takes its own length in silence, as it would on a muted machine.
    if (ctx.state != "running") {
      var now = Date.now() / 1000, tok = {stop: function() { window.clearTimeout(tok.timer); }};
      if (!(t.silentNext > now)) t.silentNext = now;
      t.silentNext += frames / t.rate;
      tok.timer = window.setTimeout(function() {
        var k = t.pending.indexOf(tok);
        if (k >= 0) t.pending.splice(k, 1);
      }, (t.silentNext - now) * 1000);
      t.pending.push(tok);
      return;
    }
    var buf = ctx.createBuffer(chans, frames, t.rate), c, i, o, v;
    for (c = 0; c < chans; c++) {
      var ch = buf.getChannelData(c);
      for (i = 0; i < frames; i++) {
        o = (i * chans + c) * bps;
        if (bits16) {
          v = le ? (data[o] | (data[o + 1] << 8)) : ((data[o] << 8) | data[o + 1]);
          if (unsigned) v -= 0x8000; else if (v & 0x8000) v -= 0x10000;
          ch[i] = v / 32768;
        } else {
          v = data[o];
          ch[i] = (unsigned ? v - 128 : (v << 24 >> 24)) / 128;
        }
      }
    }
    if (!t.gain) {
      t.gain = ctx.createGain();
      t.gain.connect(ScummVM.audioOut);
    }
    var src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(t.gain);
    // a gap (an underrun, or the first buffer) restarts the queue slightly
    // ahead of now so the buffers that follow stay back to back
    if (t.nextTime < ctx.currentTime + 0.005) t.nextTime = ctx.currentTime + 0.03;
    src.start(t.nextTime);
    t.nextTime += frames / t.rate;
    t.pending.push(src);
    src.onended = function() {
      var k = t.pending.indexOf(src);
      if (k >= 0) t.pending.splice(k, 1);
    };
  };
  QueuingAudioStream.prototype.numQueuedStreams = function() { return this.pending.length; };
  QueuingAudioStream.prototype.endOfData = function() { return this.finished && !this.pending.length; };
  QueuingAudioStream.prototype.finish = function() { this.finished = true; };
  QueuingAudioStream.prototype.getRate = function() { return this.rate; };
  QueuingAudioStream.prototype.isStereo = function() { return this.stereo; };
  QueuingAudioStream.prototype.stop = function() {
    this.pending.forEach(function(src) { try { src.stop(); } catch (e) {} });
    this.pending = [];
    this.nextTime = 0;
    this.silentNext = 0;
  };

  // Audio::makeQueuingAudioStream
  s.dimuseMakeQueuingAudioStream = function(rate, stereo) { return new QueuingAudioStream(rate, stereo); };

  /*
   * The part of Audio::Mixer iMUSE Digital uses. Volumes are ScummVM's
   * 0..255 per sound type (its default 192); playStream starts a queuing
   * stream, the handle being a plain object the stream is kept on.
   */
  function Mixer() {
    this.volumes = {};
    this.volumes[D.kMusicSoundType] = 192;
    this.volumes[D.kSFXSoundType] = 192;
    this.volumes[D.kSpeechSoundType] = 192;
    this.volumes[D.kPlainSoundType] = 192;
  }
  Mixer.prototype.isReady = function() { return !!(ScummVM.audioOut && ScummVM.audioContext); };
  Mixer.prototype.getOutputRate = function() { var c = ScummVM.audioContext; return c ? c.sampleRate : 44100; };
  Mixer.prototype.getOutputStereo = function() { return true; };
  Mixer.prototype.getOutputBufSize = function() { return 2048; };
  Mixer.prototype.getVolumeForSoundType = function(type) { return this.volumes[type]; };
  Mixer.prototype.setVolumeForSoundType = function(type, vol) { this.volumes[type] = vol; };
  // playStream(type, handle, stream, id, volume, balance, autofreeStream, permanent, reverseStereo)
  Mixer.prototype.playStream = function(type, handle, stream) { if (handle) handle.stream = stream; };
  Mixer.prototype.stopHandle = function(handle) { if (handle && handle.stream) { handle.stream.stop(); handle.stream = null; } };
  Mixer.prototype.isSoundHandleActive = function(handle) { return !!(handle && handle.stream); };
  s.DimuseMixer = Mixer;
})();
