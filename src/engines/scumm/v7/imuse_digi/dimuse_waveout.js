/*
 * iMUSE Digital waveOut module (ScummVM engines/scumm/imuse_digi/
 * dimuse_waveout.cpp): the output buffers, and the hand-over of each mixed
 * block to the internal mixer's queuing stream.
 */
(function() {
  "use strict";

  var s = ScummVM.engines.SCUMM, D = s.DiMUSE;
  var P = s.IMuseDigital.prototype;

  // SCUMM_LITTLE_ENDIAN: the mixer writes native-endian 16-bit samples
  var SCUMM_LITTLE_ENDIAN = new Uint8Array(new Uint16Array([1]).buffer)[0] == 1;

  P.waveOutInit = function(waveOutSettingsStruct) {
    this._waveOutBytesPerSample = 2;
    this._waveOutNumChannels = this._mixer.getOutputStereo() ? 2 : 1;
    this._waveOutZeroLevel = 0;

    this._waveOutSampleRate = this._internalSampleRate;
    this._waveOutPreferredFeedSize = this._internalFeedSize;

    this._waveOutOutputBuffer = null;
    this._waveOutMixBuffer = null;
    this._waveOutLowLatencyOutputBuffer = null;

    var blockSize = this._waveOutNumChannels * this._waveOutBytesPerSample * this._waveOutPreferredFeedSize;

    if (!this._lowLatencyMode || this._isEarlyDiMUSE) {
      // Nine buffers (waveOutPreferredFeedSize * 4 bytes each), two will be used for the mixer
      this._waveOutOutputBuffer = new Uint8Array(blockSize * 9);
      this._waveOutMixBuffer = this._waveOutOutputBuffer.subarray(blockSize * 7); // 8-th buffer
    }

    // Replicate another set of buffers for the low latency mode, we will use the previous ones for cutscenes if the mode is active
    if (this._lowLatencyMode) {
      this._waveOutLowLatencyOutputBuffer = new Uint8Array(blockSize * 9);
    }

    // This information will be fed to the internal mixer during its initialization
    waveOutSettingsStruct.bytesPerSample = this._waveOutBytesPerSample * 8;
    waveOutSettingsStruct.numChannels = this._waveOutNumChannels;
    waveOutSettingsStruct.mixBufSize = (this._waveOutBytesPerSample * this._waveOutNumChannels) * this._waveOutPreferredFeedSize;
    waveOutSettingsStruct.sizeSampleKB = 0;
    waveOutSettingsStruct.mixBuf = this._waveOutMixBuffer; // Note: in low latency mode this initialization is a dummy

    // Init the buffers filling them with zero volume samples
    if (!this._lowLatencyMode || this._isEarlyDiMUSE) {
      this._waveOutOutputBuffer.fill(this._waveOutZeroLevel, 0, blockSize * 9);
    }

    if (this._lowLatencyMode) {
      this._waveOutLowLatencyOutputBuffer.fill(this._waveOutZeroLevel, 0, blockSize * 9);
    }

    this._waveOutDisableWrite = 0;
    return 0;
  };

  // waveOutWrite(uint8 **audioData, int &feedSize, int &sampleRate):
  // out.audioData, out.feedSize, out.sampleRate (the caller fills them with
  // the current values first, as the C++ references keep theirs on return)
  P.waveOutWrite = function(out) {
    var curBufferBlock;
    if (this._waveOutDisableWrite)
      return;

    out.feedSize = 0;

    // A bit of context for what follows:
    //
    // In COMI, when entering certain rooms (e.g. barber shop in Plunder Island), the game
    // sends a State music event followed immediately by a Sequence music event.
    // If the iMUSE callback happens to run between these two commands, it can cause a brief
    // audio glitch where a few milliseconds of the intermediate state music is heard
    // before being replaced by the sequence music, with the fade in between canceled.
    //
    // To prevent this, we skip the very first audio callback after any music change
    // by setting _waveOutXorTrigger to 1 in playComiMusic(). This gives the scripts
    // enough time to send any follow-up sequence events before iMUSE processes
    // the audio transition, ensuring the absence of glitches and most importantly
    // no permanent audio delay on other audio feeds.
    //
    // This is very strongly inspired by what the disassembly does:
    //
    // The original DirectSound implementation uses the XOR flag combined with play
    // cursor position checks that naturally skip audio processing cycles when the
    // play cursor gets too close to the write cursor. In addition to this, the main
    // portion of tracksCallback() is executed in loop until feedSide is finally 0.
    // This creates the exact timing conditions where rapid music events have sufficient
    // time to accumulate before iMUSE processes any audio transitions.
    if (this._vm._game == "comi" && this._waveOutXorTrigger != 0) {
      this._waveOutXorTrigger = 0;
      return;
    }

    if (!this._isEarlyDiMUSE && this._vm._game == "dig") {
      this._waveOutXorTrigger ^= 1;
      if (!this._waveOutXorTrigger)
        return;
    }

    if (this._mixer.isReady()) {
      var blockSize = this._waveOutPreferredFeedSize * this._waveOutBytesPerSample * this._waveOutNumChannels;
      curBufferBlock = this._waveOutOutputBuffer.subarray(blockSize * this._waveOutWriteIndex);

      out.audioData = curBufferBlock;

      out.sampleRate = this._waveOutSampleRate;
      out.feedSize = this._waveOutPreferredFeedSize;
      this._waveOutWriteIndex = (this._waveOutWriteIndex + 1) % 7;

      // The C++ reads _outputFeedSize here, which every caller passes as
      // feedSize and which therefore was just set: that is out.feedSize
      var size = out.feedSize * this._waveOutBytesPerSample * this._waveOutNumChannels;
      var ptr = new Uint8Array(size);
      ptr.set(curBufferBlock.subarray(0, size));

      this._internalMixer.getStream(-1).queueBuffer(ptr,
        size,
        true, // DisposeAfterUse::YES
        this.waveOutGetStreamFlags());
    }
  };

  P.waveOutDeinit = function() {
    this._waveOutDisableWrite = 1;
    return 0;
  };

  P.waveOutCallback = function() {
    if (this._lowLatencyMode) {
      this.tracksLowLatencyCallback();
    } else {
      this.tracksCallback();
    }
  };

  P.waveOutGetStreamFlags = function() {
    var flags = D.FLAG_16BITS;

    if (this._mixer.getOutputStereo()) {
      flags |= D.FLAG_STEREO;
    }

    if (SCUMM_LITTLE_ENDIAN)
      flags |= D.FLAG_LITTLE_ENDIAN;
    return flags;
  };

  // waveOutLowLatencyWrite(uint8 **audioData, int &feedSize, int &sampleRate, int idx):
  // waveOutLowLatencyWrite(idx, out) with out.audioData, out.feedSize, out.sampleRate.
  // Low latency mode is never enabled in this port.
  P.waveOutLowLatencyWrite = function(idx, out) {
    var curBufferBlock;
    if (this._waveOutDisableWrite)
      return;

    if (!this._isEarlyDiMUSE && this._vm._game == "dig") {
      this._waveOutXorTrigger ^= 1;
      if (!this._waveOutXorTrigger)
        return;
    }

    out.feedSize = 0;
    if (this._mixer.isReady()) {
      var blockSize = this._waveOutPreferredFeedSize * this._waveOutBytesPerSample * this._waveOutNumChannels;
      curBufferBlock = this._waveOutLowLatencyOutputBuffer.subarray(blockSize * idx);

      out.audioData = curBufferBlock;

      out.sampleRate = this._waveOutSampleRate;
      out.feedSize = this._waveOutPreferredFeedSize;

      // _outputFeedSize in the C++, aliased by feedSize (see waveOutWrite)
      var size = out.feedSize * this._waveOutBytesPerSample * this._waveOutNumChannels;
      var ptr = new Uint8Array(size);
      ptr.set(curBufferBlock.subarray(0, size));

      this._internalMixer.getStream(idx).queueBuffer(ptr,
        size,
        true, // DisposeAfterUse::YES
        this.waveOutGetStreamFlags());
    }
  };

  P.waveOutEmptyBuffer = function(idx) {
    // This is necessary in low latency mode to clean-up the buffers of stale/finished sounds
    var bufferSize = this._waveOutNumChannels * this._waveOutBytesPerSample * this._waveOutPreferredFeedSize;
    this._waveOutLowLatencyOutputBuffer.fill(this._waveOutZeroLevel, bufferSize * idx, bufferSize * idx + bufferSize);
  };
})();
