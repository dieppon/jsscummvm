/*
 * iMUSE Digital wave module (ScummVM engines/scumm/imuse_digi/
 * dimuse_wave.cpp): mainly a wrapper for the tracks functions.
 */
(function() {
  "use strict";

  var s = ScummVM.engines.SCUMM;
  var P = s.IMuseDigital.prototype;

  P.waveInit = function() {
    if (this.tracksInit())
      return -1;
    return 0;
  };

  P.waveTerminate = function() {
    return 0;
  };

  P.wavePause = function() {
    this.tracksPause();
    return 0;
  };

  P.waveResume = function() {
    this.tracksResume();
    return 0;
  };

  P.waveSaveLoad = function(ser) {
    // save/load not ported yet
  };

  P.waveUpdateGroupVolumes = function() {
    this.tracksSetGroupVol();
  };

  P.waveStartSound = function(soundId, priority) {
    return this.tracksStartSound(soundId, priority, 0);
  };

  P.waveStopSound = function(soundId) {
    return this.tracksStopSound(soundId);
  };

  P.waveStopAllSounds = function() {
    return this.tracksStopAllSounds();
  };

  P.waveGetNextSound = function(soundId) {
    return this.tracksGetNextSound(soundId);
  };

  P.waveSetParam = function(soundId, opcode, value) {
    return this.tracksSetParam(soundId, opcode, value);
  };

  P.waveGetParam = function(soundId, opcode) {
    return this.tracksGetParam(soundId, opcode);
  };

  P.waveSetHook = function(soundId, hookId) {
    return this.tracksSetHook(soundId, hookId);
  };

  P.waveGetHook = function(soundId) {
    return this.tracksGetHook(soundId);
  };

  P.waveStartStream = function(soundId, priority, bufferId) {
    if (soundId == 0)
      return -1;

    return this.tracksStartSound(soundId, priority, bufferId);
  };

  // waveSwitchStream(int oldSoundId, int newSoundId, int fadeLengthMs, int fadeSyncFlag2, int fadeSyncFlag1)
  P.waveSwitchStream = function(oldSoundId, newSoundId, fadeLengthMs, fadeSyncFlag2, fadeSyncFlag1) {
    return this.dispatchSwitchStream(oldSoundId, newSoundId, fadeLengthMs, fadeSyncFlag2, fadeSyncFlag1);
  };

  // waveSwitchStream(int oldSoundId, int newSoundId, uint8 *crossfadeBuffer, int crossfadeBufferSize, int vocLoopFlag)
  P.waveSwitchStreamCrossfade = function(oldSoundId, newSoundId, crossfadeBuffer, crossfadeBufferSize, vocLoopFlag) {
    return this.dispatchSwitchStreamCrossfade(oldSoundId, newSoundId, crossfadeBuffer, crossfadeBufferSize, vocLoopFlag);
  };

  P.waveProcessStreams = function() {
    return this.streamerProcessStreams();
  };

  // waveQueryStream(soundId, int32 &bufSize, int32 &criticalSize, int32 &freeSpace, int &paused):
  // out.bufSize, out.criticalSize, out.freeSpace, out.paused
  P.waveQueryStream = function(soundId, out) {
    return this.tracksQueryStream(soundId, out);
  };

  P.waveFeedStream = function(soundId, srcBuf, sizeToFeed, paused) {
    return this.tracksFeedStream(soundId, srcBuf, sizeToFeed, paused);
  };

  // waveLipSync(soundId, syncId, msPos, int32 &width, int32 &height): out.width, out.height
  P.waveLipSync = function(soundId, syncId, msPos, out) {
    return this.tracksLipSync(soundId, syncId, msPos, out);
  };
})();
