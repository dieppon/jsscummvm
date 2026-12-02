/*
 * iMUSE Digital dispatch (ScummVM engines/scumm/imuse_digi/dimuse_dispatch.cpp):
 * walks each sound's map (or, for early DiMUSE, its VOC blocks), keeps the
 * stream zones a streamed sound will play next, sets up the fades for jumps
 * and stream switches, and hands the audio to the internal mixer.
 *
 * A dispatch's map is an Int32Array; a C++ uint8 * into it (mapCurEvent,
 * jumpParams, ...) is here a byte offset into that map, and -1 stands for
 * NULL. The map holds its fields little-endian, as ScummVM leaves them on x86.
 */
(function() {
  "use strict";

  var s = ScummVM.engines.SCUMM, D = s.DiMUSE, P = s.IMuseDigital.prototype;

  var TAG_MAP = s.MKTAG('M', 'A', 'P', ' ') | 0;
  var TAG_FRMT = s.MKTAG('F', 'R', 'M', 'T') | 0;
  var TAG_JUMP = s.MKTAG('J', 'U', 'M', 'P') | 0;
  var TAG_SYNC = s.MKTAG('S', 'Y', 'N', 'C') | 0;
  var TAG_REGN = s.MKTAG('R', 'E', 'G', 'N') | 0;
  var TAG_STOP = s.MKTAG('S', 'T', 'O', 'P') | 0;
  var TAG_TEXT = s.MKTAG('T', 'E', 'X', 'T') | 0;
  var TAG_IMUS = s.MKTAG('i', 'M', 'U', 'S');
  var TAG_CREA = s.MKTAG('C', 'r', 'e', 'a');

  // Byte and DataView windows on a dispatch's int32 map
  function mapBytes(map) { return new Uint8Array(map.buffer, map.byteOffset, map.byteLength); }
  function mapView(map) { return new DataView(map.buffer, map.byteOffset, map.byteLength); }
  // READ_UINT32 at a byte offset in the map (as int32); outside the map reads 0
  function mapRead(dv, off) {
    return (off >= 0 && off + 4 <= dv.byteLength) ? dv.getInt32(off, true) : 0;
  }

  // memcpy(&dest[destOff], src, n), clamped to what both views hold (C++ would
  // copy whatever lies there, or crash on a NULL source)
  function memcpyTo(dest, destOff, src, n) {
    if (!src || !dest || n <= 0) return;
    n = Math.min(n, src.length, dest.length - destOff);
    if (n > 0) dest.set(src.subarray(0, n), destOff);
  }

  // removeStreamZoneFromList(&holder->field, item): the list head is read from
  // holder[field] and written back only when the callee changed it
  function removeZone(self, holder, field, item) {
    var orig = holder[field], h = {list: orig};
    var result = self.removeStreamZoneFromList(h, item);
    if (h.list !== orig) holder[field] = h.list;
    return result;
  }

  function isDig(self) { return self._vm._game == "dig"; }
  function isComi(self) { return self._vm._game == "comi"; }

  P.dispatchInit = function() {
    var i, d, z;
    this._dispatchBuffer = new Uint8Array(D.DIMUSE_SMALL_FADES * D.DIMUSE_SMALL_FADE_DIM + D.DIMUSE_LARGE_FADE_DIM * D.DIMUSE_LARGE_FADES);

    if (this._dispatchBuffer) {
      this._dispatchLargeFadeBufs = this._dispatchBuffer;
      this._dispatchSmallFadeBufs = this._dispatchBuffer.subarray(D.DIMUSE_LARGE_FADE_DIM * D.DIMUSE_LARGE_FADES);

      if (!this._dispatchLargeFadeFlags) this._dispatchLargeFadeFlags = [];
      if (!this._dispatchSmallFadeFlags) this._dispatchSmallFadeFlags = [];

      for (i = 0; i < D.DIMUSE_LARGE_FADES; i++) {
        this._dispatchLargeFadeFlags[i] = 0;
      }

      for (i = 0; i < D.DIMUSE_SMALL_FADES; i++) {
        this._dispatchSmallFadeFlags[i] = 0;
      }

      for (i = 0; i < D.DIMUSE_MAX_STREAMZONES; i++) {
        z = this._streamZones[i];
        z.useFlag = 0;
        z.fadeFlag = 0;
        z.prev = null;
        z.next = null;
        z.size = 0;
        z.offset = 0;
      }

      for (i = 0; i < D.DIMUSE_MAX_DISPATCHES; i++) {
        d = this._dispatches[i];
        d.trackPtr = null;
        d.wordSize = 0;
        d.sampleRate = 0;
        d.channelCount = 0;
        d.currentOffset = 0;
        d.audioRemaining = 0;
        d.map.fill(0);
        d.streamPtr = null;
        d.streamBufID = 0;
        d.streamZoneList = null;
        d.streamErrFlag = 0;
        d.fadeBuf = null;
        d.fadeOffset = 0;
        d.fadeRemaining = 0;
        d.fadeWordSize = 0;
        d.fadeSampleRate = 0;
        d.fadeChannelCount = 0;
        d.fadeSyncFlag = 0;
        d.fadeSyncDelta = 0;
        d.fadeVol = 0;
        d.fadeSlope = 0;
        d.vocLoopStartingPoint = 0;
      }

    } else {
      return -1;
    }

    return 0;
  };

  P.dispatchGetDispatchByTrackId = function(trackId) {
    return this._dispatches[trackId];
  };

  var DISPATCH_FIELDS = ["wordSize", "sampleRate", "channelCount", "currentOffset", "audioRemaining",
                         "streamBufID", "streamErrFlag", "fadeOffset", "fadeRemaining", "fadeWordSize",
                         "fadeSampleRate", "fadeChannelCount", "fadeSyncFlag", "fadeSyncDelta",
                         "fadeVol", "fadeSlope", "vocLoopStartingPoint"];

  P.dispatchSaveLoad = function(ser) {
    var l, d, saved, map;

    s.dimuseSyncList(ser, "dispatches", this._dispatches, DISPATCH_FIELDS);

    if (ser.saving) {
      // each dispatch's map, and whether it had a stream: ScummVM keeps the
      // whole map; an unused one is all zeroes and is left out here
      saved = ser.data.dispatches;
      for (l = 0; l < D.DIMUSE_MAX_DISPATCHES; l++) {
        d = this._dispatches[l];
        saved[l].hasStream = d.streamPtr ? 1 : 0;
        map = d.map;
        saved[l].map = d.trackPtr && d.trackPtr.soundId ? Array.prototype.slice.call(map) : null;
      }
      return;
    }

    saved = ser.data.dispatches || [];
    for (l = 0; l < D.DIMUSE_MAX_DISPATCHES; l++) {
      d = this._dispatches[l];
      d.map.fill(0);
      if (saved[l] && saved[l].map) d.map.set(saved[l].map);
      // only a sign that there was a stream: dispatchRestoreStreamZones
      // starts it again
      d.streamPtr = saved[l] && saved[l].hasStream ? {} : null;
      d.streamZoneList = null;
    }

    for (l = 0; l < D.DIMUSE_LARGE_FADES; l++)
      this._dispatchLargeFadeFlags[l] = 0;

    for (l = 0; l < D.DIMUSE_SMALL_FADES; l++)
      this._dispatchSmallFadeFlags[l] = 0;

    for (l = 0; l < D.DIMUSE_MAX_STREAMZONES; l++)
      this._streamZones[l].useFlag = 0;
  };

  P.dispatchRestoreStreamZones = function() {
    var curDispatchPtr, curStreamZone, i;
    var sizeToFeed = this._isEarlyDiMUSE ? 0x800 : 0x4000;

    for (i = 0; i < this._trackCount; i++) {
      curDispatchPtr = this._dispatches[i];
      curDispatchPtr.fadeBuf = null;

      if (curDispatchPtr.trackPtr.soundId && curDispatchPtr.streamPtr) {
        // Try allocating the stream
        curDispatchPtr.streamPtr = this.streamerAllocateSound(curDispatchPtr.trackPtr.soundId, curDispatchPtr.streamBufID, sizeToFeed);

        if (curDispatchPtr.streamPtr) {
          this.streamerSetSoundToStreamFromOffset(curDispatchPtr.streamPtr, curDispatchPtr.trackPtr.soundId, curDispatchPtr.currentOffset);

          if (this._isEarlyDiMUSE) {
            if (curDispatchPtr.vocLoopStartingPoint)
              this.streamerSetLoopFlag(curDispatchPtr.streamPtr, curDispatchPtr.currentOffset + curDispatchPtr.audioRemaining);
          } else if (curDispatchPtr.audioRemaining) {
            // Try allocating the first streamZone of the dispatch
            curStreamZone = this.dispatchAllocateStreamZone();
            curDispatchPtr.streamZoneList = curStreamZone;

            if (curStreamZone) {
              curStreamZone.offset = curDispatchPtr.currentOffset;
              curStreamZone.size = 0;
              curStreamZone.fadeFlag = 0;
            }
          }
        }
      }
    }
    return 0;
  };

  P.dispatchAllocateSound = function(trackPtr, groupId) {
    var trackDispatch, navigateMapResult;
    var sizeToFeed = this._isEarlyDiMUSE ? 0x800 : 0x4000;

    trackDispatch = trackPtr.dispatchPtr;
    trackDispatch.currentOffset = 0;
    trackDispatch.audioRemaining = 0;
    trackDispatch.fadeBuf = null;

    if (this._isEarlyDiMUSE) {
      trackDispatch.vocLoopStartingPoint = 0;
    } else {
      trackDispatch.map.fill(0);
    }

    if (groupId) {
      trackDispatch.streamPtr = this.streamerAllocateSound(trackPtr.soundId, groupId, sizeToFeed);
      trackDispatch.streamBufID = groupId;

      if (!trackDispatch.streamPtr) {
        // unable to allocate stream for the sound
        return -1;
      }

      if (this._isEarlyDiMUSE)
        return 0;

      trackDispatch.streamZoneList = null;
      trackDispatch.streamErrFlag = 0;
    } else {
      trackDispatch.streamPtr = null;
      if (this._isEarlyDiMUSE)
        return this.dispatchSeekToNextChunk(trackDispatch);
    }

    navigateMapResult = this.dispatchNavigateMap(trackDispatch);
    if (navigateMapResult && navigateMapResult != -3) {
      // At this point, something went wrong, so let's release the dispatch
      this.dispatchRelease(trackPtr);
      return -1;
    }

    return 0;
  };

  P.dispatchRelease = function(trackPtr) {
    var dispatchToDeallocate, streamZoneList;

    dispatchToDeallocate = trackPtr.dispatchPtr;

    // Remove streamZones from list
    if (dispatchToDeallocate.streamPtr) {
      this.streamerClearSoundInStream(dispatchToDeallocate.streamPtr);

      if (this._isEarlyDiMUSE)
        return 0;

      streamZoneList = dispatchToDeallocate.streamZoneList;
      if (dispatchToDeallocate.streamZoneList) {
        do {
          streamZoneList.useFlag = 0;
          if (removeZone(this, dispatchToDeallocate, "streamZoneList", streamZoneList)) break; // C++ would spin forever
          streamZoneList = dispatchToDeallocate.streamZoneList;
        } while (dispatchToDeallocate.streamZoneList);
      }
    }

    // Mark the fade corresponding to our fadeBuf as unused
    if (dispatchToDeallocate.fadeBuf)
      this.dispatchDeallocateFade(dispatchToDeallocate, "dispatchRelease");

    return 0;
  };

  // C++ dispatchSwitchStream(int oldSoundId, int newSoundId, int fadeLength, int exitTriggerSyncFlag, int offsetFadeSyncFlag)
  P.dispatchSwitchStream = function(oldSoundId, newSoundId, fadeLength, exitTriggerSyncFlag, offsetFadeSyncFlag) {
    var effFadeLen, effFadeSize, strZnSize, getMapResult, i, out, head;
    var curDispatch = this._dispatches[0];

    effFadeLen = fadeLength;

    if (fadeLength > 2000)
      effFadeLen = 2000;

    for (i = 0; i < this._trackCount; i++) {
      curDispatch = this._dispatches[i];
      if (oldSoundId && curDispatch.trackPtr.soundId == oldSoundId && curDispatch.streamPtr) {
        break;
      }
    }

    if (i >= this._trackCount) {
      // couldn't find sound, index went past _trackCount
      return -1;
    }

    if (curDispatch.streamZoneList) {
      if (!curDispatch.wordSize) {
        // found streamZoneList but NULL wordSize
        return -1;
      }

      if (curDispatch.fadeBuf) {
        // Mark the fade corresponding to our fadeBuf as unused
        this.dispatchDeallocateFade(curDispatch, "dispatchSwitchStream");
      }

      this._dispatchFadeSize = this.dispatchGetFadeSize(curDispatch, effFadeLen);

      strZnSize = curDispatch.streamZoneList.size;
      if (strZnSize >= this._dispatchFadeSize)
        strZnSize = this._dispatchFadeSize;
      this._dispatchFadeSize = strZnSize;

      // Validate and adjust the fade dispatch size further;
      // this should correctly align the dispatch size to avoid starting a fade without
      // inverting the stereo image by mistake
      out = {dispatchSize: this._dispatchFadeSize};
      this.dispatchValidateFadeSize(curDispatch, "dispatchSwitchStream", out);
      this._dispatchFadeSize = out.dispatchSize;

      out = {fadeSize: this._dispatchFadeSize};
      curDispatch.fadeBuf = this.dispatchAllocateFade("dispatchSwitchStream", out);
      this._dispatchFadeSize = out.fadeSize;

      // If we were able to allocate a fade, set up a fade out for the old sound.
      // We'll copy data from the stream buffer to the fade buffer
      if (curDispatch.fadeBuf) {
        curDispatch.fadeOffset = 0;
        curDispatch.fadeRemaining = 0;
        curDispatch.fadeWordSize = curDispatch.wordSize;
        curDispatch.fadeSampleRate = curDispatch.sampleRate;
        curDispatch.fadeChannelCount = curDispatch.channelCount;
        curDispatch.fadeSyncFlag = exitTriggerSyncFlag | offsetFadeSyncFlag;
        curDispatch.fadeSyncDelta = 0;
        curDispatch.fadeVol = D.DIMUSE_MAX_FADE_VOLUME;
        curDispatch.fadeSlope = 0;

        while (curDispatch.fadeRemaining < this._dispatchFadeSize) {
          effFadeSize = this._dispatchFadeSize - curDispatch.fadeRemaining;
          if ((this._dispatchFadeSize - curDispatch.fadeRemaining) >= 0x4000)
            effFadeSize = 0x4000;

          memcpyTo(curDispatch.fadeBuf, curDispatch.fadeRemaining, this.streamerGetStreamBuffer(curDispatch.streamPtr, effFadeSize), effFadeSize);

          curDispatch.fadeRemaining += effFadeSize;
        }
      }
      // else: couldn't allocate fade buffer
    }

    // Clear fades and triggers for the old soundId
    this._fadesHandler.clearFadeStatus(curDispatch.trackPtr.soundId, -1);
    this._triggersHandler.clearTrigger(curDispatch.trackPtr.soundId, "", -1);

    // Setup the new soundId
    curDispatch.trackPtr.soundId = newSoundId;

    this.streamerSetReadIndex(curDispatch.streamPtr, this.streamerGetFreeBufferAmount(curDispatch.streamPtr));

    if (offsetFadeSyncFlag && curDispatch.streamZoneList) {
      // Start the soundId from an offset
      this.streamerSetSoundToStreamFromOffset(curDispatch.streamPtr, newSoundId, curDispatch.currentOffset);
      head = curDispatch.streamZoneList;
      while (head.next) {
        head.next.useFlag = 0;
        if (removeZone(this, head, "next", head.next)) break; // C++ would spin forever
      }
      curDispatch.streamZoneList.size = 0;

      return 0;
    } else {
      // Start the soundId from the beginning
      this.streamerSetSoundToStreamFromOffset(curDispatch.streamPtr, newSoundId, 0);

      while (curDispatch.streamZoneList) {
        curDispatch.streamZoneList.useFlag = 0;
        if (removeZone(this, curDispatch, "streamZoneList", curDispatch.streamZoneList)) break; // C++ would spin forever
      }

      curDispatch.currentOffset = 0;
      curDispatch.audioRemaining = 0;
      curDispatch.map.fill(0);

      getMapResult = this.dispatchNavigateMap(curDispatch);
      if (!getMapResult || getMapResult == -3) {
        return 0;
      } else {
        // problem switching stream in dispatch
        this.tracksClear(curDispatch.trackPtr);
        return -1;
      }
    }
  };

  // C++ dispatchSwitchStream(int oldSoundId, int newSoundId, uint8 *crossfadeBuffer, int crossfadeBufferSize, int vocLoopFlag)
  P.dispatchSwitchStreamCrossfade = function(oldSoundId, newSoundId, crossfadeBuffer, crossfadeBufferSize, vocLoopFlag) {
    var dispatchPtr = null, streamBuf, i;
    var effAudioRemaining, audioRemaining, offset;

    for (i = 0; i < this._trackCount; i++) {
      dispatchPtr = this._dispatches[i];
      if (oldSoundId && dispatchPtr.trackPtr.soundId == oldSoundId && dispatchPtr.streamPtr) {
        break;
      }
    }

    if (i >= this._trackCount) {
      // couldn't find sound, index went past _trackCount
      return -1;
    }

    offset = dispatchPtr.currentOffset;
    audioRemaining = dispatchPtr.audioRemaining;
    dispatchPtr.trackPtr.soundId = newSoundId;
    dispatchPtr.fadeBuf = crossfadeBuffer;
    dispatchPtr.fadeRemaining = 0;
    dispatchPtr.fadeSyncDelta = 0;
    dispatchPtr.fadeVol = D.DIMUSE_MAX_FADE_VOLUME;
    dispatchPtr.fadeSlope = 0;

    if (crossfadeBufferSize) {
      do {
        if (!this.streamerGetFreeBufferAmount(dispatchPtr.streamPtr)
          || (!dispatchPtr.audioRemaining && this.dispatchSeekToNextChunk(dispatchPtr))) {
          break;
        }

        effAudioRemaining = dispatchPtr.audioRemaining;
        if (crossfadeBufferSize - dispatchPtr.fadeRemaining < effAudioRemaining)
          effAudioRemaining = crossfadeBufferSize - dispatchPtr.fadeRemaining;

        if (effAudioRemaining >= this.streamerGetFreeBufferAmount(dispatchPtr.streamPtr))
          effAudioRemaining = this.streamerGetFreeBufferAmount(dispatchPtr.streamPtr);

        if (effAudioRemaining >= 0x800)
          effAudioRemaining = 0x800;

        streamBuf = this.streamerGetStreamBuffer(dispatchPtr.streamPtr, effAudioRemaining);
        memcpyTo(crossfadeBuffer, dispatchPtr.fadeRemaining, streamBuf, effAudioRemaining);

        dispatchPtr.fadeRemaining += effAudioRemaining;
        dispatchPtr.currentOffset += effAudioRemaining;
        dispatchPtr.audioRemaining -= effAudioRemaining;
      } while (dispatchPtr.fadeRemaining < crossfadeBufferSize);
    }

    this.streamerSetReadIndex(dispatchPtr.streamPtr, this.streamerGetFreeBufferAmount(dispatchPtr.streamPtr));
    this.streamerSetSoundToStreamFromOffset(dispatchPtr.streamPtr, newSoundId, vocLoopFlag ? offset : 0);

    if (vocLoopFlag) {
      if (dispatchPtr.vocLoopStartingPoint)
        this.streamerSetLoopFlag(dispatchPtr.streamPtr, dispatchPtr.audioRemaining + dispatchPtr.currentOffset);
    } else {
      this.streamerRemoveLoopFlag(dispatchPtr.streamPtr);
    }

    dispatchPtr.currentOffset = vocLoopFlag ? offset : 0;
    dispatchPtr.audioRemaining = vocLoopFlag ? audioRemaining : 0;

    if (!vocLoopFlag) {
      dispatchPtr.vocLoopStartingPoint = 0;
    }

    return 0;
  };

  // C++ dispatchProcessDispatches(IMuseDigiTrack *trackPtr, int feedSize, int sampleRate)
  P.dispatchProcessDispatchesRate = function(trackPtr, feedSize, sampleRate) {
    var dispatchPtr;
    var effFeedSize, effWordSize, effRemainingAudio, effRemainingFade, effSampleRate;
    var inFrameCount, mixVolume, mixStartingPoint, elapsedFadeDelta;
    var navigateMapResult, out;
    var srcBuf, soundAddrData;

    dispatchPtr = trackPtr.dispatchPtr;
    if (dispatchPtr.streamPtr && dispatchPtr.streamZoneList)
      this.dispatchPredictStream(dispatchPtr);

    // If a fade has previously been allocated
    if (dispatchPtr.fadeBuf) {
      inFrameCount = Math.trunc(8 * dispatchPtr.fadeRemaining / (dispatchPtr.fadeWordSize * dispatchPtr.fadeChannelCount));

      if (isDig(this)) {
        effSampleRate = dispatchPtr.fadeSampleRate;
      } else {
        effSampleRate = (trackPtr.pitchShift * dispatchPtr.fadeSampleRate) >> 8;
      }

      if (inFrameCount >= Math.trunc(effSampleRate * feedSize / sampleRate)) {
        inFrameCount = Math.trunc(effSampleRate * feedSize / sampleRate);
        effFeedSize = feedSize;
      } else {
        effFeedSize = Math.trunc(sampleRate * inFrameCount / effSampleRate);
      }

      if (dispatchPtr.fadeWordSize == 12 && dispatchPtr.fadeChannelCount == 1)
        inFrameCount &= ~1;

      // If the fade is still going on
      if (inFrameCount) {
        // Update the fade volume
        effRemainingFade = Math.trunc(((dispatchPtr.fadeWordSize * dispatchPtr.fadeChannelCount) * inFrameCount) / 8);
        mixVolume = this.dispatchUpdateFadeMixVolume(dispatchPtr, effRemainingFade);

        // Send it all to the mixer
        srcBuf = dispatchPtr.fadeBuf.subarray(dispatchPtr.fadeOffset);

        this._internalMixer.mix(
          srcBuf,
          inFrameCount,
          dispatchPtr.fadeWordSize,
          dispatchPtr.fadeChannelCount,
          effFeedSize,
          0,
          mixVolume,
          trackPtr.pan,
          false);

        dispatchPtr.fadeOffset += effRemainingFade;
        dispatchPtr.fadeRemaining -= effRemainingFade;

        // Deallocate fade if it ended
        if (!dispatchPtr.fadeRemaining) {
          this.dispatchDeallocateFade(dispatchPtr, "dispatchProcessDispatches");
        }
      } else {
        // Fade ends with incomplete frame (or odd 12-bit mono frame): deallocate it
        this.dispatchDeallocateFade(dispatchPtr, "dispatchProcessDispatches");
      }

      if (!dispatchPtr.fadeRemaining)
        dispatchPtr.fadeBuf = null;
    }

    // This index keeps track of the offset position until which we have
    // filled the buffer; with each update it is incremented by the effective
    // feed size.
    mixStartingPoint = 0;

    while (true) {
      // If the current region is finished playing
      // go check for any event on the map for the current offset
      if (!dispatchPtr.audioRemaining) {
        this._dispatchFadeStartedFlag = 0;
        navigateMapResult = this.dispatchNavigateMap(dispatchPtr);

        if (navigateMapResult)
          break;

        if (this._dispatchFadeStartedFlag) {
          // We reached a JUMP, therefore we have to crossfade to
          // the destination region: start a fade-out
          if (isDig(this)) {
            effSampleRate = dispatchPtr.fadeSampleRate;
          } else {
            effSampleRate = (trackPtr.pitchShift * dispatchPtr.fadeSampleRate) >> 8;
          }

          inFrameCount = Math.trunc(8 * dispatchPtr.fadeRemaining / (dispatchPtr.fadeWordSize * dispatchPtr.fadeChannelCount));
          if (inFrameCount >= Math.trunc(effSampleRate * feedSize / sampleRate)) {
            inFrameCount = Math.trunc(effSampleRate * feedSize / sampleRate);
            effFeedSize = feedSize;
          } else {
            effFeedSize = Math.trunc(sampleRate * inFrameCount / effSampleRate);
          }

          if (dispatchPtr.fadeWordSize == 12 && dispatchPtr.fadeChannelCount == 1)
            inFrameCount &= ~1;

          // Update the fade volume
          effRemainingFade = Math.trunc((inFrameCount * dispatchPtr.fadeWordSize * dispatchPtr.fadeChannelCount) / 8);
          mixVolume = this.dispatchUpdateFadeMixVolume(dispatchPtr, effRemainingFade);

          // Send it all to the mixer
          srcBuf = dispatchPtr.fadeBuf.subarray(dispatchPtr.fadeOffset);

          this._internalMixer.mix(
            srcBuf,
            inFrameCount,
            dispatchPtr.fadeWordSize,
            dispatchPtr.fadeChannelCount,
            effFeedSize,
            mixStartingPoint,
            mixVolume,
            trackPtr.pan,
            false);

          dispatchPtr.fadeOffset += effRemainingFade;
          dispatchPtr.fadeRemaining -= effRemainingFade;

          if (!dispatchPtr.fadeRemaining) {
            // Fade ended, deallocate it
            this.dispatchDeallocateFade(dispatchPtr, "dispatchProcessDispatches");
          }
        }
      }

      if (!feedSize)
        return;

      if (isDig(this)) {
        effSampleRate = dispatchPtr.sampleRate;
      } else {
        effSampleRate = (trackPtr.pitchShift * dispatchPtr.sampleRate) >> 8;
      }

      effWordSize = dispatchPtr.channelCount * dispatchPtr.wordSize;
      inFrameCount = Math.trunc(effSampleRate * feedSize / sampleRate);

      if (inFrameCount <= Math.trunc(8 * dispatchPtr.audioRemaining / effWordSize)) {
        effFeedSize = feedSize;
      } else {
        inFrameCount = Math.trunc(8 * dispatchPtr.audioRemaining / effWordSize);
        effFeedSize = Math.trunc(sampleRate * Math.trunc(8 * dispatchPtr.audioRemaining / effWordSize) / effSampleRate);
      }

      if (dispatchPtr.wordSize == 12 && dispatchPtr.channelCount == 1)
        inFrameCount &= ~1;

      if (!inFrameCount) {
        // region ends with incomplete frame (or odd 12-bit mono frame)
        this.tracksClear(trackPtr);
        return;
      }

      // Play the audio of the current region
      effRemainingAudio = Math.trunc((effWordSize * inFrameCount) / 8);

      if (dispatchPtr.streamPtr) {
        srcBuf = this.streamerGetStreamBuffer(dispatchPtr.streamPtr, effRemainingAudio);
        if (!srcBuf) {
          dispatchPtr.streamErrFlag = 1;
          if (dispatchPtr.fadeBuf && dispatchPtr.fadeSyncFlag)
            dispatchPtr.fadeSyncDelta += feedSize;

          out = {};
          this.streamerQueryStream(dispatchPtr.streamPtr, out);
          this._dispatchCurStreamBufSize = out.bufSize;
          this._dispatchCurStreamCriticalSize = out.criticalSize;
          this._dispatchCurStreamFreeSpace = out.freeSpace;
          this._dispatchCurStreamPaused = out.paused;

          if (this._dispatchCurStreamPaused) {
            // stopping starving paused stream
            this.tracksClear(trackPtr);
          }

          return;
        }
        dispatchPtr.streamZoneList.offset += effRemainingAudio;
        dispatchPtr.streamZoneList.size -= effRemainingAudio;
        dispatchPtr.streamErrFlag = 0;
      } else {
        soundAddrData = this._filesHandler.getSoundAddrData(trackPtr.soundId);
        if (!soundAddrData) {
          // Try to gracefully play nothing instead of getting stuck on an infinite loop
          dispatchPtr.currentOffset += effRemainingAudio;
          dispatchPtr.audioRemaining -= effRemainingAudio;
          return;
        }

        srcBuf = soundAddrData.subarray(dispatchPtr.currentOffset);
      }

      if (dispatchPtr.fadeBuf) {
        // If the fadeSyncFlag is active (e.g. we are crossfading
        // to another version of the same music piece), do this... thing,
        // and update the fadeSyncDelta
        if (dispatchPtr.fadeSyncFlag) {
          if (dispatchPtr.fadeSyncDelta) {
            elapsedFadeDelta = effFeedSize;
            if (effFeedSize >= dispatchPtr.fadeSyncDelta)
              elapsedFadeDelta = dispatchPtr.fadeSyncDelta;

            dispatchPtr.fadeSyncDelta -= elapsedFadeDelta;
            effFeedSize -= elapsedFadeDelta;

            if (isDig(this)) {
              effSampleRate = dispatchPtr.sampleRate;
            } else {
              effSampleRate = (trackPtr.pitchShift * dispatchPtr.sampleRate) >> 8;
            }

            inFrameCount = Math.trunc(effFeedSize * effSampleRate / sampleRate);

            if (dispatchPtr.wordSize == 12 && dispatchPtr.channelCount == 1)
              inFrameCount &= ~1;

            srcBuf = srcBuf.subarray(effRemainingAudio - Math.trunc((dispatchPtr.wordSize * inFrameCount * dispatchPtr.channelCount) / 8));
          }
        }

        // If there's still a fadeBuffer active in our dispatch
        // we balance the volume of the considered track with
        // the fade volume, effectively creating a crossfade
        if (dispatchPtr.fadeBuf) {
          // Fade-in
          mixVolume = this.dispatchUpdateFadeSlope(dispatchPtr);
        } else {
          mixVolume = trackPtr.effVol;
        }
      } else {
        mixVolume = trackPtr.effVol;
      }

      // Real-time lo-fi Radio voice effect
      if (trackPtr.mailbox)
        this._internalMixer.setRadioChatter();

      this._internalMixer.mix(
        srcBuf,
        inFrameCount,
        dispatchPtr.wordSize,
        dispatchPtr.channelCount,
        effFeedSize,
        mixStartingPoint,
        mixVolume,
        trackPtr.pan,
        false);

      this._internalMixer.clearRadioChatter();
      mixStartingPoint += effFeedSize;
      feedSize -= effFeedSize;

      dispatchPtr.currentOffset += effRemainingAudio;
      dispatchPtr.audioRemaining -= effRemainingAudio;
    }

    // Behavior of errors and STOP marker
    if (navigateMapResult == -1)
      this.tracksClear(trackPtr);

    if (dispatchPtr.fadeBuf && dispatchPtr.fadeSyncFlag)
      dispatchPtr.fadeSyncDelta += feedSize;
  };

  // C++ dispatchProcessDispatches(IMuseDigiTrack *trackPtr, int feedSize), early DiMUSE (FT)
  P.dispatchProcessDispatches = function(trackPtr, feedSize) {
    var dispatchPtr = null, streamPtr, buffer, srcBuf;
    var fadeChunkSize = 0;
    var tentativeFeedSize, inFrameCount, fadeSyncDelta, mixStartingPoint, seekResult;
    var mixVolume;

    dispatchPtr = trackPtr.dispatchPtr;
    tentativeFeedSize = (dispatchPtr.sampleRate == D.DIMUSE_BASE_SAMPLERATE) ? feedSize : Math.trunc(feedSize / 2);

    if (dispatchPtr.fadeBuf) {
      if (tentativeFeedSize >= dispatchPtr.fadeRemaining) {
        fadeChunkSize = dispatchPtr.fadeRemaining;
      } else {
        fadeChunkSize = tentativeFeedSize;
      }

      mixVolume = this.dispatchUpdateFadeMixVolume(dispatchPtr, fadeChunkSize);

      this._internalMixer.mix(
        dispatchPtr.fadeBuf,
        fadeChunkSize,
        8,
        1,
        feedSize,
        0,
        mixVolume,
        trackPtr.pan,
        (dispatchPtr.sampleRate == (D.DIMUSE_BASE_SAMPLERATE / 2))
      );

      dispatchPtr.fadeRemaining -= fadeChunkSize;
      dispatchPtr.fadeBuf = dispatchPtr.fadeBuf.subarray(fadeChunkSize);
      if (dispatchPtr.fadeRemaining == fadeChunkSize)
        dispatchPtr.fadeBuf = null;
    }

    mixStartingPoint = 0;
    while (true) {
      if (!dispatchPtr.audioRemaining) {
        seekResult = this.dispatchSeekToNextChunk(dispatchPtr);
        if (seekResult)
          break;
      }

      if (!tentativeFeedSize)
        return;

      inFrameCount = dispatchPtr.audioRemaining;
      if (tentativeFeedSize < inFrameCount)
        inFrameCount = tentativeFeedSize;

      streamPtr = dispatchPtr.streamPtr;
      if (streamPtr) {
        buffer = this.streamerGetStreamBuffer(streamPtr, inFrameCount);
        if (!buffer) {
          if (dispatchPtr.fadeBuf)
            dispatchPtr.fadeSyncDelta += fadeChunkSize;
          return;
        }
      } else {
        srcBuf = this._filesHandler.getSoundAddrData(trackPtr.soundId);
        if (!srcBuf)
          return;
        buffer = srcBuf.subarray(dispatchPtr.currentOffset);
      }

      if (dispatchPtr.fadeBuf) {
        if (dispatchPtr.fadeSyncDelta) {
          fadeSyncDelta = dispatchPtr.fadeSyncDelta;
          if (dispatchPtr.fadeSyncDelta >= inFrameCount)
            fadeSyncDelta = inFrameCount;
          inFrameCount -= fadeSyncDelta;
          dispatchPtr.fadeSyncDelta -= fadeSyncDelta;
          buffer = buffer.subarray(fadeSyncDelta);
          dispatchPtr.currentOffset += fadeSyncDelta;
          dispatchPtr.audioRemaining -= fadeSyncDelta;
        }
      }

      if (inFrameCount) {
        if (dispatchPtr.fadeBuf) {
          mixVolume = this.dispatchUpdateFadeSlope(dispatchPtr);
        } else {
          mixVolume = trackPtr.effVol;
        }

        this._internalMixer.mix(
          buffer,
          inFrameCount,
          8,
          1,
          feedSize,
          mixStartingPoint,
          mixVolume,
          trackPtr.pan,
          (dispatchPtr.sampleRate == (D.DIMUSE_BASE_SAMPLERATE / 2)));
        mixStartingPoint += inFrameCount;
        tentativeFeedSize -= inFrameCount;
        dispatchPtr.currentOffset += inFrameCount;
        dispatchPtr.audioRemaining -= inFrameCount;
      }
    }

    if (seekResult == -1)
      this.tracksClear(trackPtr);

    if (dispatchPtr.fadeBuf)
      dispatchPtr.fadeSyncDelta += fadeChunkSize;
  };

  P.dispatchPredictFirstStream = function() {
    for (var i = 0; i < this._trackCount; i++) {
      if (this._dispatches[i].trackPtr.soundId && this._dispatches[i].streamPtr && this._dispatches[i].streamZoneList)
        this.dispatchPredictStream(this._dispatches[i]);
    }
  };

  P.dispatchNavigateMap = function(dispatchPtr) {
    var mapCurEvent, blockTag, effFadeSize, elapsedFadeSize, regionOffset;
    var marker = null, dv, bytes, out, hookResult, targetSyncSize, mapEventStart, syncData, i, trackPtr;

    var getMapResult = this.dispatchGetMap(dispatchPtr);
    if (getMapResult)
      return getMapResult;

    if (dispatchPtr.audioRemaining
      || (dispatchPtr.streamPtr && dispatchPtr.streamZoneList.offset != dispatchPtr.currentOffset)) {
      // navigation error in dispatch
      return -1;
    }

    dv = mapView(dispatchPtr.map);
    bytes = mapBytes(dispatchPtr.map);

    mapCurEvent = -1; // NULL
    while (true) {
      mapCurEvent = this.dispatchGetNextMapEvent(dispatchPtr.map, dispatchPtr.currentOffset, mapCurEvent);

      if (mapCurEvent < 0) {
        // no more map events at this offset
        return -1;
      }

      blockTag = mapRead(dv, mapCurEvent);
      switch (blockTag) {
      case TAG_JUMP:
        // Handle any event found at this offset
        // Jump block (fixed size: 28 bytes)
        // - The tag 'JUMP' (4 bytes)
        // - Block size in bytes minus 8 (4 bytes)
        // - Block offset (hook position) (4 bytes)
        // - Jump destination offset (4 bytes)
        // - Hook ID (4 bytes)
        // - Fade time in ms (4 bytes)
        out = {trackHookId: dispatchPtr.trackPtr.jumpHook};
        hookResult = this.checkHookId(mapRead(dv, mapCurEvent + 16), out);
        dispatchPtr.trackPtr.jumpHook = out.trackHookId;
        if (!hookResult) {
          // This is the right hookId, let's jump
          dispatchPtr.currentOffset = mapRead(dv, mapCurEvent + 12);
          if (dispatchPtr.streamPtr) {
            if (dispatchPtr.streamZoneList.size || !dispatchPtr.streamZoneList.next) {
              // next streamZone is unallocated
              this.dispatchPrepareToJump(dispatchPtr, dispatchPtr.streamZoneList, mapCurEvent, 1);
            }

            dispatchPtr.streamZoneList.useFlag = 0;
            removeZone(this, dispatchPtr, "streamZoneList", dispatchPtr.streamZoneList);

            if (dispatchPtr.streamZoneList.fadeFlag) {
              if (dispatchPtr.fadeBuf) {
                // Mark the fade corresponding to our fadeBuf as unused
                this.dispatchDeallocateFade(dispatchPtr, "dispatchNavigateMap");
              }

              this._dispatchJumpFadeSize = dispatchPtr.streamZoneList.size;
              out = {fadeSize: this._dispatchJumpFadeSize};
              dispatchPtr.fadeBuf = this.dispatchAllocateFade("dispatchNavigateMap", out);
              this._dispatchJumpFadeSize = out.fadeSize;

              // If the fade buffer is allocated
              // set up the fade
              if (dispatchPtr.fadeBuf) {
                dispatchPtr.fadeWordSize = dispatchPtr.wordSize;
                dispatchPtr.fadeSampleRate = dispatchPtr.sampleRate;
                dispatchPtr.fadeChannelCount = dispatchPtr.channelCount;
                dispatchPtr.fadeOffset = 0;
                dispatchPtr.fadeRemaining = 0;
                dispatchPtr.fadeSyncFlag = 0;
                dispatchPtr.fadeSyncDelta = 0;
                dispatchPtr.fadeVol = D.DIMUSE_MAX_FADE_VOLUME;
                dispatchPtr.fadeSlope = 0;

                // Clone the old sound in the fade buffer for just the duration of the fade
                if (this._dispatchJumpFadeSize) {
                  do {
                    effFadeSize = this._dispatchJumpFadeSize - dispatchPtr.fadeRemaining;
                    if ((this._dispatchJumpFadeSize - dispatchPtr.fadeRemaining) >= 0x4000)
                      effFadeSize = 0x4000;

                    memcpyTo(dispatchPtr.fadeBuf, dispatchPtr.fadeRemaining,
                      this.streamerGetStreamBuffer(dispatchPtr.streamPtr, effFadeSize),
                      effFadeSize);

                    elapsedFadeSize = effFadeSize + dispatchPtr.fadeRemaining;
                    dispatchPtr.fadeRemaining = elapsedFadeSize;
                  } while (this._dispatchJumpFadeSize > elapsedFadeSize);
                }
                this._dispatchFadeStartedFlag = 1;
              }
              dispatchPtr.streamZoneList.useFlag = 0;
              removeZone(this, dispatchPtr, "streamZoneList", dispatchPtr.streamZoneList);
            }
          }
          mapCurEvent = -1; // NULL
        }

        continue;
      case TAG_SYNC:
        // SYNC block (fixed size: x bytes)
        // - The tag 'SYNC' (4 bytes)
        // - SYNC size in bytes (4 bytes)
        // - SYNC data (variable length)

        // It is possible to gather a total maximum of 4 SYNCs for a single track;
        // this is not a problem however, as speech files only have one SYNC block,
        // and the most we get is four (one for each character) in
        // A Pirate I Was Meant To Be, in Part 3 of COMI

        // Curiously we skip the first four bytes of data, ending up having the first
        // four bytes of the next block in our syncPtr; but this is exactly what happens
        // within the interpreter, so I'm not going to argue with it

        targetSyncSize = mapRead(dv, mapCurEvent + 4); // As per specifications above, we fetch the size
        mapEventStart = mapCurEvent + 4 + 4 + 4; // We skip the 'SYNC' tag, the size, and an additional 4-bytes dword

        // Allocate space for the data block and fill it, 4 bytes at a time...
        syncData = new Uint8Array(Math.max(0, targetSyncSize));
        for (i = 0; i < (targetSyncSize >> 2) * 4; i++) {
          syncData[i] = bytes[mapEventStart + i] || 0;
        }

        trackPtr = dispatchPtr.trackPtr;
        if (!trackPtr.syncPtr_0) {
          trackPtr.syncPtr_0 = syncData;
          trackPtr.syncSize_0 = targetSyncSize;

        } else if (!trackPtr.syncPtr_1) {
          trackPtr.syncPtr_1 = syncData;
          trackPtr.syncSize_1 = targetSyncSize;

        } else if (!trackPtr.syncPtr_2) {
          trackPtr.syncPtr_2 = syncData;
          trackPtr.syncSize_2 = targetSyncSize;

        } else if (!trackPtr.syncPtr_3) {
          trackPtr.syncPtr_3 = syncData;
          trackPtr.syncSize_3 = targetSyncSize;
        }

        continue;
      case TAG_FRMT:
        // Format block (fixed size: 28 bytes)
        // - The tag 'FRMT' (4 bytes)
        // - Block size in bytes minus 8 (4 bytes)
        // - Block offset (4 bytes)
        // - Empty field (4 bytes) (which is set to 1 in Grim Fandango, I suspect this is the endianness)
        // - Word size between 8, 12 and 16 (4 bytes)
        // - Sample rate (4 bytes)
        // - Number of channels (4 bytes)
        dispatchPtr.wordSize = mapRead(dv, mapCurEvent + 16);
        dispatchPtr.sampleRate = mapRead(dv, mapCurEvent + 20);
        dispatchPtr.channelCount = mapRead(dv, mapCurEvent + 24);

        continue;
      case TAG_REGN:
        // Region block (fixed size: 16 bytes)
        // - The tag 'REGN' (4 bytes)
        // - Block size in bytes minus 8 (4 bytes)
        // - Block offset (4 bytes)
        // - Region length (4 bytes)
        regionOffset = mapRead(dv, mapCurEvent + 8);
        if (regionOffset == dispatchPtr.currentOffset) {
          dispatchPtr.audioRemaining = mapRead(dv, mapCurEvent + 12);
          return 0;
        } else {
          // region offset != currentOffset
          return -1;
        }
      case TAG_STOP:
        // Stop block (fixed size: 12 bytes)
        // Contains:
        // - The tag 'STOP' (4 bytes)
        // - Block size in bytes minus 8 (4 bytes)
        // - Block offset (4 bytes)
        return -1;
      case TAG_TEXT:
        // Marker block (variable size)
        // Contains:
        // - The tag 'TEXT' (4 bytes)
        // - Block size in bytes minus 8 (4 bytes)
        // - Block offset (4 bytes)
        // - A string of characters ending with '\0' (variable length)
        marker = s.dimuseCString(bytes, mapCurEvent + 12);
        this._triggersHandler.processTriggers(dispatchPtr.trackPtr.soundId, marker);
        if (dispatchPtr.audioRemaining)
          return 0;

        continue;
      default:
        // Unrecognized map event at this offset
        break;
      }
    }
  };

  P.dispatchGetMap = function(dispatchPtr) {
    var dstMap, rawMap, copiedBuf, soundAddrData, size;

    dstMap = dispatchPtr.map;

    // If there's no map, try to fetch it
    if (dispatchPtr.map[0] != TAG_MAP) {
      if (dispatchPtr.currentOffset) {
        // found offset but no map
        return -1;
      }

      // If there's a streamPtr it means that this is a sound loaded
      // from a bundle (either music or speech)
      if (dispatchPtr.streamPtr) {
        copiedBuf = this.streamerGetStreamBufferAtOffset(dispatchPtr.streamPtr, 0, 0x10);

        if (!copiedBuf) {
          return -3;
        }

        if (s.READ_BE_UINT32(copiedBuf) == TAG_IMUS && (s.READ_BE_UINT32(copiedBuf, 8) | 0) == TAG_MAP) {
          size = s.READ_BE_INT32(copiedBuf, 12) + 24;
          if (!this.streamerGetStreamBufferAtOffset(dispatchPtr.streamPtr, 0, size)) {
            return -3;
          }
          rawMap = this.streamerGetStreamBuffer(dispatchPtr.streamPtr, size);
          if (!rawMap) {
            // stream read failed after view succeeded
            return -1;
          }

          dispatchPtr.currentOffset = size;
          if (this.dispatchConvertMap(rawMap.subarray(8), dstMap)) {
            // dispatchConvertMap() failed
            return -1;
          }

          if (dispatchPtr.map[2] != TAG_FRMT) {
            // expected 'FRMT' at start of map
            return -1;
          }

          if (dispatchPtr.map[4] != dispatchPtr.currentOffset) {
            // expected data to follow map
            return -1;
          } else {
            if (dispatchPtr.streamZoneList) {
              // expected NULL streamZoneList
              return -1;
            }

            dispatchPtr.streamZoneList = this.dispatchAllocateStreamZone();
            if (!dispatchPtr.streamZoneList) {
              // couldn't allocate zone
              return -1;
            }

            dispatchPtr.streamZoneList.offset = dispatchPtr.currentOffset;
            dispatchPtr.streamZoneList.size = this.streamerGetFreeBufferAmount(dispatchPtr.streamPtr);
            dispatchPtr.streamZoneList.fadeFlag = 0;
          }
        } else {
          // unrecognized file format in stream buffer
          return -1;
        }

      } else {
        // Otherwise, this is a SFX and we must load it using its resource pointer
        soundAddrData = this._filesHandler.getSoundAddrData(dispatchPtr.trackPtr.soundId);

        if (!soundAddrData) {
          // couldn't get sound address
          return -1;
        }

        if (s.READ_BE_UINT32(soundAddrData) == TAG_IMUS && (s.READ_BE_UINT32(soundAddrData, 8) | 0) == TAG_MAP) {
          dispatchPtr.currentOffset = s.READ_BE_INT32(soundAddrData, 12) + 24;
          if (this.dispatchConvertMap(soundAddrData.subarray(8), dstMap)) {
            // dispatchConvertMap() failure
            return -1;
          }

          if (dispatchPtr.map[2] != TAG_FRMT) {
            // expected 'FRMT' at start of map
            return -1;
          }

          if (dispatchPtr.map[4] != dispatchPtr.currentOffset) {
            // expected data to follow map
            return -1;
          }
        } else {
          // unrecognized file format in stream buffer
          return -1;
        }
      }
    }

    return 0;
  };

  // rawMap: byte view starting at the 'MAP ' block; destMap: the dispatch's Int32Array
  P.dispatchConvertMap = function(rawMap, destMap) {
    var effMapSize, mapCurPos, blockName, blockSizePtr, blockSizeMin8;
    var firstChar, otherChars, remainingFieldsNum, bytesUntilEndOfMap, endOfMapPtr, swapped;
    var b = mapBytes(destMap);

    if ((s.READ_BE_UINT32(rawMap) | 0) == TAG_MAP) {
      bytesUntilEndOfMap = s.READ_BE_INT32(rawMap, 4);
      effMapSize = bytesUntilEndOfMap + 8;
      if (((isDig(this)
        || (isComi(this) && this._vm._demo)) && effMapSize <= 0x400)
        || (isComi(this) && effMapSize <= 0x2000)) {
        memcpyTo(b, 0, rawMap, effMapSize);

        // Fill (or rather, swap32) the fields:
        // - The 4 bytes string 'MAP '
        // - Size of the map
        destMap[0] = s.READ_BE_UINT32(b, 0) | 0;
        // C++ reads READ_BE_UINT32(destMap + 4) with destMap an int32 *, so
        // bytes 16..19 (the FRMT block's offset field), not bytes 4..7; kept
        // as ScummVM does it: map[1] then bounds the map events a little past
        // the end of the map
        destMap[1] = s.READ_BE_UINT32(b, 16) | 0;

        mapCurPos = 8;
        endOfMapPtr = effMapSize;

        // Swap32 the rest of the map
        while (mapCurPos < endOfMapPtr) {
          // Swap32 the 4 characters block name
          swapped = s.READ_BE_UINT32(b, mapCurPos) | 0;
          s.WRITE_LE_UINT32(b, mapCurPos, swapped);
          blockName = swapped;

          // Advance and Swap32 the block size (minus 8) field
          blockSizePtr = mapCurPos + 4;
          blockSizeMin8 = s.READ_BE_UINT32(b, blockSizePtr);
          s.WRITE_LE_UINT32(b, blockSizePtr, blockSizeMin8);
          mapCurPos = blockSizePtr + 4;

          // Swapping32 a TEXT block is different:
          // it also contains single characters, so we skip them
          // since they're already good like this
          if (blockName == TAG_TEXT) {
            // Swap32 the block offset position
            swapped = s.READ_BE_UINT32(b, mapCurPos);
            s.WRITE_LE_UINT32(b, mapCurPos, swapped);

            // Skip the single characters
            firstChar = mapCurPos + 4;
            mapCurPos += 5;
            if (b[firstChar]) {
              do {
                otherChars = mapCurPos++;
              } while (b[otherChars]);
            }
          } else if ((blockSizeMin8 & ~3) != 0) {
            // Basically divide by 4 to retrieve the number
            // of fields to swap
            remainingFieldsNum = blockSizeMin8 >>> 2;

            // ...and swap them of course
            do {
              swapped = s.READ_BE_UINT32(b, mapCurPos);
              s.WRITE_LE_UINT32(b, mapCurPos, swapped);
              mapCurPos += 4;
              --remainingFieldsNum;
            } while (remainingFieldsNum);
          }
        }

        // Just a sanity check to see if we've parsed the whole map
        if (bytesUntilEndOfMap - mapCurPos == -8) {
          return 0;
        } else {
          // converted wrong number of bytes
          return -1;
        }
      } else {
        // map is too big
        return -1;
      }
    } else {
      // got bogus map
      return -1;
    }
  };

  // Returns the byte offset of the next map event in mapPtr (C++ returns a
  // uint8 * into the map), or -1 for NULL; mapEvent is such an offset or -1
  P.dispatchGetNextMapEvent = function(mapPtr, soundOffset, mapEvent) {
    var dv = mapView(mapPtr);
    if (mapEvent >= 0) {
      // Advance the map to the next block (READ_UINT32(mapEvent + 4) + 8 is the size of the block)
      mapEvent = mapEvent + mapRead(dv, mapEvent + 4) + 8;

      if (8 + mapPtr[1] > mapEvent) {
        if (mapRead(dv, mapEvent + 8) != soundOffset) {
          // no more events at this offset
          return -1;
        }
      } else {
        // map overrun
        return -1;
      }

    } else {
      // Init the current map position starting from the first block
      // (cells 0 and 1 are the tag 'MAP ' and the map size respectively)
      mapEvent = 8;

      // Search for the block with the same offset as ours
      while (mapRead(dv, mapEvent + 8) != soundOffset) {
        // Check if we've overrun the offset, to make sure
        // that there actually is an event at our offset
        mapEvent = mapEvent + mapRead(dv, mapEvent + 4) + 8;

        if (8 + mapPtr[1] <= mapEvent) {
          // couldn't find event at this offset
          return -1;
        }
      }
    }

    return mapEvent;
  };

  P.dispatchPredictStream = function(dispatchPtr) {
    var szTmp, lastStreamInList, curStrZn, cumulativeStreamOffset, jumpParameters, out;

    if (!dispatchPtr.streamPtr || !dispatchPtr.streamZoneList) {
      // NULL streamId or streamZoneList
      return;
    }

    szTmp = dispatchPtr.streamZoneList;

    // Get the offset which our stream is currently at
    cumulativeStreamOffset = 0;
    do {
      cumulativeStreamOffset += szTmp.size;
      lastStreamInList = szTmp;
      szTmp = szTmp.next;
    } while (szTmp);

    lastStreamInList.size += this.streamerGetFreeBufferAmount(dispatchPtr.streamPtr) - cumulativeStreamOffset;
    curStrZn = dispatchPtr.streamZoneList;

    for (this._dispatchBufferedHookId = dispatchPtr.trackPtr.jumpHook; curStrZn; curStrZn = curStrZn.next) {
      if (!curStrZn.fadeFlag) {
        out = {candidateHookId: this._dispatchBufferedHookId};
        jumpParameters = this.dispatchCheckForJump(dispatchPtr.map, curStrZn, out);
        this._dispatchBufferedHookId = out.candidateHookId;
        if (jumpParameters >= 0) {
          // If we've reached a JUMP and it's successful, allocate the streamZone of the destination
          this.dispatchPrepareToJump(dispatchPtr, curStrZn, jumpParameters, 0);
        } else {
          // If we don't have to jump, just play the next streamZone available
          this.dispatchStreamNextZone(dispatchPtr, curStrZn);
        }
      }
    }
  };

  // C++ dispatchCheckForJump(int32 *mapPtr, IMuseDigiStreamZone *strZnPtr, int &candidateHookId):
  // candidateHookId is read from and written back to out.candidateHookId;
  // returns the JUMP block's byte offset in the map, or -1 for NULL
  P.dispatchCheckForJump = function(mapPtr, strZnPtr, out) {
    var dv = mapView(mapPtr);
    var curMapPlace = 8;
    var endOfMap = 8 + mapPtr[1];
    var mapPlaceTag, jumpHookPos, jumpHookId, bytesUntilNextPlace, hookOut, hookResult;

    while (curMapPlace < endOfMap) {
      mapPlaceTag = mapRead(dv, curMapPlace);
      bytesUntilNextPlace = mapRead(dv, curMapPlace + 4) + 8;

      if (mapPlaceTag == TAG_JUMP) {
        jumpHookPos = mapRead(dv, curMapPlace + 8);
        jumpHookId = mapRead(dv, curMapPlace + 16);

        if (jumpHookPos > strZnPtr.offset && jumpHookPos <= strZnPtr.size + strZnPtr.offset) {
          hookOut = {trackHookId: out.candidateHookId};
          hookResult = this.checkHookId(jumpHookId, hookOut);
          out.candidateHookId = hookOut.trackHookId;
          if (!hookResult)
            return curMapPlace;
        }
      }
      // Advance the map to the next place
      curMapPlace = curMapPlace + bytesUntilNextPlace;
    }

    return -1;
  };

  // jumpParams: byte offset of the JUMP block in dispatchPtr.map
  P.dispatchPrepareToJump = function(dispatchPtr, strZnPtr, jumpParams, calledFromNavigateMap) {
    var hookPosition, jumpDestination, fadeTime, nextStreamZone;
    var zoneForJump = null, zoneAfterJump, streamOffset, zoneCycle, out;
    var dv = mapView(dispatchPtr.map);

    // jumpParams format (assuming jumpParams is int32*):
    // jumpParams[0]: four bytes which form the string 'JUMP'
    // jumpParams[1]: block size in bytes minus 8 (16 for a JUMP block like this one; total == 24 bytes)
    // jumpParams[2]: hook position
    // jumpParams[3]: jump destination
    // jumpParams[4]: hook ID
    // jumpParams[5]: fade time in milliseconds

    hookPosition = mapRead(dv, jumpParams + 8);
    jumpDestination = mapRead(dv, jumpParams + 12);
    fadeTime = mapRead(dv, jumpParams + 20);

    // Edge cases handling
    if (strZnPtr.size + strZnPtr.offset == hookPosition) {
      nextStreamZone = strZnPtr.next;
      if (nextStreamZone) {
        if (nextStreamZone.fadeFlag) {
          // Avoid jumping if the next stream zone is already fading
          // and its ending position is our jump destination.
          // Basically: cancel the jump if there's already a fade in progress
          if (nextStreamZone.offset == hookPosition) {
            if (nextStreamZone.next) {
              if (nextStreamZone.next.offset == jumpDestination)
                return;
            }
          }
        } else {
          // Avoid jumping if we're trying to jump to the next stream zone
          if (nextStreamZone.offset == jumpDestination)
            return;
        }
      }
    }

    // Maximum size of the dispatch for the fade (in bytes)
    this._dispatchSize = this.dispatchGetFadeSize(dispatchPtr, fadeTime);

    // If this function is being called from dispatchPredictStream,
    // avoid accepting an oversized dispatch
    if (!calledFromNavigateMap) {
      if (this._dispatchSize > strZnPtr.size + strZnPtr.offset - hookPosition)
        return;
    }

    // Cap the dispatch size, if oversized
    if (this._dispatchSize > strZnPtr.size + strZnPtr.offset - hookPosition)
      this._dispatchSize = strZnPtr.size + strZnPtr.offset - hookPosition;

    // This prevents starting a fade with an inverted stereo image
    out = {dispatchSize: this._dispatchSize};
    this.dispatchValidateFadeSize(dispatchPtr, "dispatchPrepareToJump", out);
    this._dispatchSize = out.dispatchSize;

    if (isDig(this)) {
      if (hookPosition < jumpDestination)
        this._dispatchSize = 0;
    } else {
      if (dispatchPtr.fadeRemaining)
        this._dispatchSize = 0;
    }

    // Try allocating the two streamZones needed for the jump
    if (this._dispatchSize) {
      zoneForJump = this.dispatchAllocateStreamZone();
      if (!zoneForJump) {
        // couldn't allocate streamZone
        return;
      }
    }

    zoneAfterJump = this.dispatchAllocateStreamZone();
    if (!zoneAfterJump) {
      // couldn't allocate streamZone
      return;
    }

    strZnPtr.size = hookPosition - strZnPtr.offset;
    streamOffset = hookPosition - strZnPtr.offset + this._dispatchSize;

    // Go to the interested stream zone to calculate the stream offset,
    // and schedule the sound to stream with that offset
    zoneCycle = dispatchPtr.streamZoneList;
    while (zoneCycle != strZnPtr) {
      streamOffset += zoneCycle.size;
      zoneCycle = zoneCycle.next;
    }

    this.streamerSetLoadIndex(dispatchPtr.streamPtr, streamOffset);

    while (strZnPtr.next) {
      strZnPtr.next.useFlag = 0;
      if (removeZone(this, strZnPtr, "next", strZnPtr.next)) break; // C++ would spin forever
    }

    this.streamerSetSoundToStreamFromOffset(dispatchPtr.streamPtr,
      dispatchPtr.trackPtr.soundId, jumpDestination);

    // Prepare the fading zone for the jump
    // and also a subsequent empty dummy zone
    if (this._dispatchSize) {
      strZnPtr.next = zoneForJump;
      zoneForJump.prev = strZnPtr;
      strZnPtr = zoneForJump;
      zoneForJump.next = null;
      zoneForJump.offset = hookPosition;
      zoneForJump.size = this._dispatchSize;
      zoneForJump.fadeFlag = 1;
    }

    strZnPtr.next = zoneAfterJump;
    zoneAfterJump.prev = strZnPtr;
    zoneAfterJump.next = null;
    zoneAfterJump.offset = jumpDestination;
    zoneAfterJump.size = 0;
    zoneAfterJump.fadeFlag = 0;
  };

  P.dispatchStreamNextZone = function(dispatchPtr, strZnPtr) {
    var cumulativeStreamOffset, szTmp;

    if (strZnPtr.next) {
      cumulativeStreamOffset = strZnPtr.size;
      szTmp = dispatchPtr.streamZoneList;
      while (szTmp != strZnPtr) {
        cumulativeStreamOffset += szTmp.size;
        szTmp = szTmp.next;
      }

      // Set the stream load index of the sound to the new streamZone
      this.streamerSetLoadIndex(dispatchPtr.streamPtr, cumulativeStreamOffset);

      // Remove che previous streamZone from the list, we don't need it anymore
      while (strZnPtr.next.prev) {
        strZnPtr.next.prev.useFlag = 0;
        // The item searched for lies before the list head here, so the removal
        // can fail; C++ would then spin forever
        if (removeZone(this, strZnPtr, "next", strZnPtr.next.prev)) break;
      }

      this.streamerSetSoundToStreamFromOffset(
        dispatchPtr.streamPtr,
        dispatchPtr.trackPtr.soundId,
        strZnPtr.size + strZnPtr.offset);
    }
  };

  P.dispatchAllocateStreamZone = function() {
    for (var i = 0; i < D.DIMUSE_MAX_STREAMZONES; i++) {
      if (this._streamZones[i].useFlag == 0) {
        this._streamZones[i].prev = null;
        this._streamZones[i].next = null;
        this._streamZones[i].useFlag = 1;
        this._streamZones[i].offset = 0;
        this._streamZones[i].size = 0;
        this._streamZones[i].fadeFlag = 0;

        return this._streamZones[i];
      }
    }
    // out of streamZones
    return null;
  };

  // C++ dispatchAllocateFade(int32 &fadeSize, const char *function):
  // fadeSize is read from and written back to out.fadeSize
  P.dispatchAllocateFade = function(functionName, out) {
    var allocatedFadeBuf = null, i;
    if (out.fadeSize > D.DIMUSE_LARGE_FADE_DIM) {
      // requested fade too large
      out.fadeSize = D.DIMUSE_LARGE_FADE_DIM;
    }

    if (out.fadeSize <= D.DIMUSE_SMALL_FADE_DIM) { // Small fade
      for (i = 0; i <= D.DIMUSE_SMALL_FADES; i++) {
        if (i == D.DIMUSE_SMALL_FADES) {
          // couldn't allocate small fade buffer
          allocatedFadeBuf = null;
          break;
        }

        if (!this._dispatchSmallFadeFlags[i]) {
          this._dispatchSmallFadeFlags[i] = 1;
          allocatedFadeBuf = this._dispatchSmallFadeBufs.subarray(D.DIMUSE_SMALL_FADE_DIM * i);
          break;
        }
      }
    } else { // Large fade
      for (i = 0; i <= D.DIMUSE_LARGE_FADES; i++) {
        if (i == D.DIMUSE_LARGE_FADES) {
          // couldn't allocate large fade buffer
          allocatedFadeBuf = null;
          break;
        }

        if (!this._dispatchLargeFadeFlags[i]) {
          this._dispatchLargeFadeFlags[i] = 1;
          allocatedFadeBuf = this._dispatchLargeFadeBufs.subarray(D.DIMUSE_LARGE_FADE_DIM * i);
          break;
        }
      }

      // Fallback to a small fade if large fades are unavailable
      if (!allocatedFadeBuf) {
        for (i = 0; i <= D.DIMUSE_SMALL_FADES; i++) {
          if (i == D.DIMUSE_SMALL_FADES) {
            // couldn't allocate small fade buffer
            allocatedFadeBuf = null;
            break;
          }

          if (!this._dispatchSmallFadeFlags[i]) {
            this._dispatchSmallFadeFlags[i] = 1;
            allocatedFadeBuf = this._dispatchSmallFadeBufs.subarray(D.DIMUSE_SMALL_FADE_DIM * i);
            break;
          }
        }
      }
    }

    return allocatedFadeBuf;
  };

  P.dispatchDeallocateFade = function(dispatchPtr, functionName) {
    // This function flags the fade corresponding to our fadeBuf as unused
    var fadeBuf = dispatchPtr.fadeBuf, i, j;
    if (!fadeBuf || !this._dispatchBuffer || fadeBuf.buffer !== this._dispatchBuffer.buffer)
      return; // couldn't find fade buf to de-allocate

    // First, check if our fade buffer is one of the large fade buffers
    for (i = 0; i < D.DIMUSE_LARGE_FADES; i++) {
      if (this._dispatchLargeFadeBufs.byteOffset + (D.DIMUSE_LARGE_FADE_DIM * i) == fadeBuf.byteOffset) { // Found it!
        this._dispatchLargeFadeFlags[i] = 0;
        return;
      }
    }

    // If not, check between the small fade buffers
    for (j = 0; j < D.DIMUSE_SMALL_FADES; j++) {
      if (this._dispatchSmallFadeBufs.byteOffset + (D.DIMUSE_SMALL_FADE_DIM * j) == fadeBuf.byteOffset) { // Found it!
        this._dispatchSmallFadeFlags[j] = 0;
        return;
      }
    }

    // couldn't find fade buf to de-allocate
  };

  P.dispatchGetFadeSize = function(dispatchPtr, fadeLength) {
    return Math.trunc((dispatchPtr.wordSize * dispatchPtr.channelCount * (Math.trunc(dispatchPtr.sampleRate * fadeLength / 1000) & ~1)) / 8);
  };

  // C++ dispatchValidateFadeSize(IMuseDigiDispatch *dispatchPtr, int32 &dispatchSize, const char *function):
  // dispatchSize is read from and written back to out.dispatchSize
  P.dispatchValidateFadeSize = function(dispatchPtr, functionName, out) {
    var alignmentModDividend;
    if (isDig(this) || (isComi(this) && this._vm._demo)) {
      alignmentModDividend = dispatchPtr.channelCount * (dispatchPtr.wordSize == 8 ? 1 : 3);
    } else {
      if (dispatchPtr.wordSize == 8) {
        alignmentModDividend = dispatchPtr.channelCount * 1;
      } else {
        alignmentModDividend = dispatchPtr.channelCount * ((dispatchPtr.wordSize == 12 ? 1 : 0) + 2);
      }
    }

    if (alignmentModDividend) {
      out.dispatchSize -= out.dispatchSize % alignmentModDividend;
    }
    // else: tried mod by 0 while validating fade size, ignored
  };

  P.dispatchUpdateFadeMixVolume = function(dispatchPtr, remainingFade) {
    var mixVolume = Math.trunc(((Math.trunc(dispatchPtr.fadeVol / 65536) + 1) * dispatchPtr.trackPtr.effVol) / 128);
    dispatchPtr.fadeVol += remainingFade * dispatchPtr.fadeSlope;

    if (dispatchPtr.fadeVol < 0)
      dispatchPtr.fadeVol = 0;
    if (dispatchPtr.fadeVol > D.DIMUSE_MAX_FADE_VOLUME)
      dispatchPtr.fadeVol = D.DIMUSE_MAX_FADE_VOLUME;

    return mixVolume;
  };

  P.dispatchUpdateFadeSlope = function(dispatchPtr) {
    var updatedVolume, effRemainingFade;

    updatedVolume = Math.trunc((dispatchPtr.trackPtr.effVol * (128 - Math.trunc(dispatchPtr.fadeVol / 65536))) / 128);
    if (!dispatchPtr.fadeSlope) {
      effRemainingFade = dispatchPtr.fadeRemaining;
      if (effRemainingFade <= 1)
        effRemainingFade = 2;
      dispatchPtr.fadeSlope = -Math.trunc(D.DIMUSE_MAX_FADE_VOLUME / effRemainingFade);
    }

    return updatedVolume;
  };

  P.dispatchVOCLoopCallback = function(soundId) {
    var curDispatchPtr, dataBlockTag;

    if (!soundId)
      return;

    for (var i = 0; i < this._trackCount; i++) {
      curDispatchPtr = this._dispatches[i];
      if (curDispatchPtr.trackPtr.soundId == soundId) {
        dataBlockTag = this.streamerGetStreamBufferAtOffset(curDispatchPtr.streamPtr, curDispatchPtr.audioRemaining, 1);
        if (dataBlockTag && dataBlockTag[0] == 7) { // End of loop
          this.streamerSetLoadIndex(curDispatchPtr.streamPtr, curDispatchPtr.audioRemaining + 1);
          this.streamerSetSoundToStreamFromOffset(curDispatchPtr.streamPtr, curDispatchPtr.trackPtr.soundId, curDispatchPtr.vocLoopStartingPoint);
        }
      }
    }
  };

  P.dispatchSeekToNextChunk = function(dispatchPtr) {
    var headerBuf, soundAddrData, soundAddrSize, fetchSize, headerTag;

    while (true) {
      if (dispatchPtr.streamPtr) {
        headerBuf = this.streamerGetStreamBufferAtOffset(dispatchPtr.streamPtr, 0, 0x30);
        if (headerBuf || (headerBuf = this.streamerGetStreamBufferAtOffset(dispatchPtr.streamPtr, 0, 1))) {
          memcpyTo(this._currentVOCHeader, 0, headerBuf, 0x30);
        } else {
          return -3;
        }
      } else {
        soundAddrData = this._filesHandler.getSoundAddrData(dispatchPtr.trackPtr.soundId);
        soundAddrSize = this._filesHandler.getSoundAddrDataSize(dispatchPtr.trackPtr.soundId, dispatchPtr.streamPtr != null) >>> 0;
        // uint32 arithmetic, as in C++
        fetchSize = ((soundAddrSize - dispatchPtr.currentOffset) >>> 0) >= 0x30 ? 0x30 : ((soundAddrSize - dispatchPtr.currentOffset) >>> 0);

        if (soundAddrData && soundAddrSize > 0) {
          memcpyTo(this._currentVOCHeader, 0, soundAddrData.subarray(dispatchPtr.currentOffset), fetchSize);
        } else {
          return -1;
        }
      }

      if (s.READ_BE_UINT32(this._currentVOCHeader) == TAG_CREA) {
        // We expect to find (everything in Little Endian except where noted):
        // - The string "Creative Voice File" stored in Big Endian format;
        // - 0x1A, which the interpreter doesn't check, so we don't either
        // - Total size of the header, which has to be 0x001A (0x1A00 in LE)
        // - Version tags: 0x0A (minor), 0x01 (major), this corresponds to version 1.10
        if (this._currentVOCHeader[20] == 0x1A && this._currentVOCHeader[21] == 0x0 &&
          this._currentVOCHeader[22] == 0xA && this._currentVOCHeader[23] == 0x1) {
          dispatchPtr.currentOffset += 26;
          if (dispatchPtr.streamPtr)
            this.streamerGetStreamBuffer(dispatchPtr.streamPtr, 26);
          continue;
        }
        return -1;
      } else {
        headerTag = this._currentVOCHeader;

        // All blocks specification described here are documented as
        // per the official SoundBlaster file format specification
        switch (headerTag[0]) {
        case D.VOC_DIGI_DATA_BLOCK:
          // Block format:
          // - BYTE bBlockId;             Always 1 for this block
          // - BYTE nBlockLen[3];         3-byte block length (excluding this and the previous field size)
          // - BYTE bTimeConstant;        Used to determine the sample rate
          // - BYTE bPackMethod;          Packing method, unused here
          dispatchPtr.sampleRate = headerTag[4] > 196 ? D.DIMUSE_BASE_SAMPLERATE : (D.DIMUSE_BASE_SAMPLERATE / 2);
          dispatchPtr.audioRemaining = (s.READ_LE_UINT32(headerTag) >>> 8) - 2;
          dispatchPtr.currentOffset += 6;

          if (dispatchPtr.streamPtr) {
            this.streamerGetStreamBuffer(dispatchPtr.streamPtr, 6);
            if (dispatchPtr.vocLoopStartingPoint)
              this.streamerSetLoopFlag(dispatchPtr.streamPtr, dispatchPtr.audioRemaining + dispatchPtr.currentOffset);
          }
          return 0;
        case D.VOC_MARKER_BLOCK:
          // Block format:
          // - BYTE bBlockId;             Always 4 for this block
          // - BYTE nBlockLen[3];         3-byte block length (excluding this and the previous field size)
          // - WORD wMarker;              Marker value
          //
          // These markers are theoretically used for triggers, but never actually used in-game;
          // We keep this case here, in order to correctly keep track of the offset.
          dispatchPtr.currentOffset += 6;
          continue;
        case D.VOC_LOOP_START_BLOCK:
          // Block format:
          // - BYTE bBlockId;             Always 6 for this block
          // - BYTE nBlockLen[3];         3-byte block length (excluding this and the previous field size)
          // - WORD wRepeatTimes;         Number of repeats (from 1 to 0xFFFE); 0xFFFF yields an endless loop
          dispatchPtr.vocLoopStartingPoint = dispatchPtr.currentOffset;
          dispatchPtr.currentOffset += 6;
          if (dispatchPtr.streamPtr)
            this.streamerGetStreamBuffer(dispatchPtr.streamPtr, 6);
          continue;
        case D.VOC_LOOP_END_BLOCK:
          // Block format:
          // - BYTE bBlockId;             Always 7 for this block
          // - BYTE nBlockLen[3];         3-byte block length (excluding this and the previous field size)
          //
          // Works in conjunction with the previous block to reset the stream offset to the loop beginning
          dispatchPtr.currentOffset = dispatchPtr.vocLoopStartingPoint;
          if (dispatchPtr.streamPtr)
            this.streamerGetStreamBuffer(dispatchPtr.streamPtr, 1);
          continue;
        default:
          return -1;
        }
      }
    }
  };
})();
