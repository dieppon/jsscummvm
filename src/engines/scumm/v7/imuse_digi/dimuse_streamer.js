/*
 * iMUSE Digital streamer (ScummVM engines/scumm/imuse_digi/dimuse_streamer.cpp):
 * the ring buffers streamed sounds (music and speech bundles, FT's VOC
 * streams) are loaded into, a chunk at a time, ahead of the dispatch reading
 * them. A stream's buf is the Uint8Array of its sound buffer; it is bufSize
 * long, with the last maxRead (+4) bytes past bufFreeSize used to unwrap reads
 * that straddle the end of the ring.
 */
(function() {
  "use strict";

  var s = ScummVM.engines.SCUMM, D = s.DiMUSE, P = s.IMuseDigital.prototype;

  // stdio.h seek modes, as the files handler takes them
  var SEEK_SET = 0, SEEK_END = 2;

  P.streamerInit = function() {
    for (var l = 0; l < D.DIMUSE_MAX_STREAMS; l++) {
      this._streams[l].soundId = 0;
    }
    this._lastStreamLoaded = null;
    return 0;
  };

  P.streamerAllocateSound = function(soundId, bufId, maxRead) {
    var l, bufInfoPtr = this._filesHandler.getBufInfo(bufId);
    if (!bufInfoPtr) {
      // couldn't get buffer info
      return null;
    }

    if (Math.trunc(bufInfoPtr.bufSize / 4) <= maxRead) {
      // maxRead too big for buffer
      return null;
    }

    for (l = 0; l < D.DIMUSE_MAX_STREAMS; l++) {
      if (this._streams[l].soundId && this._streams[l].bufId == bufId) {
        // stream bufId already in use
        return null;
      }
    }

    for (l = 0; l < D.DIMUSE_MAX_STREAMS; l++) {
      if (!this._streams[l].soundId) {
        this._streams[l].endOffset = this._filesHandler.seek(soundId, 0, SEEK_END, bufId);
        this._streams[l].curOffset = 0;
        this._streams[l].soundId = soundId;
        this._streams[l].bufId = bufId;
        this._streams[l].buf = bufInfoPtr.buffer;
        this._streams[l].bufFreeSize = bufInfoPtr.bufSize - maxRead - (this._isEarlyDiMUSE ? 0 : 4);
        this._streams[l].loadSize = bufInfoPtr.loadSize;
        this._streams[l].criticalSize = bufInfoPtr.criticalSize;
        this._streams[l].maxRead = maxRead;
        this._streams[l].loadIndex = 0;
        this._streams[l].readIndex = 0;
        this._streams[l].paused = 0;
        this._streams[l].vocLoopFlag = 0;
        this._streams[l].vocLoopTriggerOffset = 0;
        return this._streams[l];
      }
    }
    // no spare streams
    return null;
  };

  P.streamerClearSoundInStream = function(streamPtr) {
    streamPtr.soundId = 0;
    if (this._lastStreamLoaded === streamPtr) {
      this._lastStreamLoaded = null;
    }
    return 0;
  };

  P.streamerProcessStreams = function() {
    if (!this._isEarlyDiMUSE)
      this.dispatchPredictFirstStream();

    var stream1 = null;
    var stream2 = null;

    for (var l = 0; l < D.DIMUSE_MAX_STREAMS; l++) {
      if ((this._streams[l].soundId) && (!this._streams[l].paused)) {
        if (stream2) {
          if (!stream1) {
            stream1 = this._streams[l];
          }
          // else: three streams in use
        } else {
          stream2 = this._streams[l];
        }
      }
    }

    if (!stream1) {
      if (stream2)
        this.streamerFetchData(stream2);
      return 0;
    }

    if (!stream2) {
      if (stream1)
        this.streamerFetchData(stream1);
      return 0;
    }

    // Check if we've reached or surpassed criticalSize
    var critical1 = (this.streamerGetFreeBufferAmount(stream1) >= stream1.criticalSize);
    var critical2 = (this.streamerGetFreeBufferAmount(stream2) >= stream2.criticalSize);

    if (!critical1) {
      if (!critical2) {
        if (stream1 === this._lastStreamLoaded) {
          this.streamerFetchData(stream1);
          this.streamerFetchData(stream2);
          return 0;
        } else {
          this.streamerFetchData(stream2);
          this.streamerFetchData(stream1);
          return 0;
        }
      } else {
        this.streamerFetchData(stream1);
        return 0;
      }
    }

    if (!critical2) {
      this.streamerFetchData(stream2);
      return 0;
    } else {
      if (stream1 === this._lastStreamLoaded) {
        this.streamerFetchData(stream1);
      } else {
        this.streamerFetchData(stream2);
      }
      return 0;
    }
  };

  // Returns a view of buf at the read index (C++ uint8 *), or null
  P.streamerGetStreamBuffer = function(streamPtr, size) {
    if (size > this.streamerGetFreeBufferAmount(streamPtr) || streamPtr.maxRead < size)
      return null;

    if (size > streamPtr.bufFreeSize - streamPtr.readIndex) {
      // memcpy(&buf[bufFreeSize], buf, n)
      streamPtr.buf.copyWithin(streamPtr.bufFreeSize, 0,
        size - streamPtr.bufFreeSize + streamPtr.readIndex + (this._isEarlyDiMUSE ? 0 : 4));
    }

    var readIndex_tmp = streamPtr.readIndex;
    var ptr = streamPtr.buf.subarray(readIndex_tmp);
    streamPtr.readIndex = readIndex_tmp + size;
    if (streamPtr.bufFreeSize <= readIndex_tmp + size)
      streamPtr.readIndex = readIndex_tmp + size - streamPtr.bufFreeSize;

    return ptr;
  };

  // Returns a view of buf at offset bytes past the read index (C++ uint8 *), or null
  P.streamerGetStreamBufferAtOffset = function(streamPtr, offset, size) {
    if (offset + size > this.streamerGetFreeBufferAmount(streamPtr) || streamPtr.maxRead < size)
      return null;

    var offsetReadIndex = offset + streamPtr.readIndex;
    if (offsetReadIndex >= streamPtr.bufFreeSize) {
      offsetReadIndex -= streamPtr.bufFreeSize;
    }

    if (size > streamPtr.bufFreeSize - offsetReadIndex) {
      // memcpy(&buf[bufFreeSize], buf, n)
      streamPtr.buf.copyWithin(streamPtr.bufFreeSize, 0, size + offsetReadIndex - streamPtr.bufFreeSize);
    }

    return streamPtr.buf.subarray(offsetReadIndex);
  };

  P.streamerSetReadIndex = function(streamPtr, offset) {
    this._streamerBailFlag = 1;
    if (offset > this.streamerGetFreeBufferAmount(streamPtr))
      return -1;

    streamPtr.readIndex += offset;
    if (streamPtr.readIndex >= streamPtr.bufFreeSize) {
      streamPtr.readIndex -= streamPtr.bufFreeSize;
    }
    return 0;
  };

  P.streamerSetLoadIndex = function(streamPtr, offset) {
    this._streamerBailFlag = 1;
    if (offset > this.streamerGetFreeBufferAmount(streamPtr))
      return -1;

    streamPtr.loadIndex = streamPtr.readIndex + offset;
    if (streamPtr.loadIndex >= streamPtr.bufFreeSize) {
      streamPtr.loadIndex -= streamPtr.bufFreeSize;
    }
    return 0;
  };

  P.streamerGetFreeBufferAmount = function(streamPtr) {
    var freeBufferSize = streamPtr.loadIndex - streamPtr.readIndex;
    if (freeBufferSize < 0)
      freeBufferSize += streamPtr.bufFreeSize;
    return freeBufferSize;
  };

  P.streamerSetSoundToStreamFromOffset = function(streamPtr, soundId, offset) {
    this._streamerBailFlag = 1;
    streamPtr.soundId = soundId;
    streamPtr.curOffset = offset;
    streamPtr.endOffset = this._isEarlyDiMUSE ? this._filesHandler.seek(streamPtr.soundId, 0, SEEK_END, streamPtr.bufId) : 0;
    streamPtr.paused = 0;
    if (this._lastStreamLoaded === streamPtr) {
      this._lastStreamLoaded = null;
    }
    return 0;
  };

  // C++ streamerQueryStream(streamPtr, int32 &bufSize, int32 &criticalSize, int32 &freeSpace, int &paused):
  // the results go to out.bufSize, out.criticalSize, out.freeSpace, out.paused
  P.streamerQueryStream = function(streamPtr, out) {
    if (!this.isFTSoundEngine())
      this.dispatchPredictFirstStream();

    out.bufSize = streamPtr.bufFreeSize;
    out.criticalSize = (this.isFTSoundEngine() && streamPtr.paused) ? 0 : streamPtr.criticalSize;
    out.freeSpace = this.streamerGetFreeBufferAmount(streamPtr);
    out.paused = streamPtr.paused;
  };

  P.streamerFeedStream = function(streamPtr, srcBuf, sizeToFeed, paused) {
    var size = streamPtr.readIndex - streamPtr.loadIndex;
    var newTentativeSize, val;
    if (size <= 0)
      size += streamPtr.bufFreeSize;
    if (sizeToFeed > (size - 4)) {
      // Don't worry, judging from the intro of The Dig, this is totally expected
      // to happen, and when it does, the output matches the EXE behavior
      this._streamerBailFlag = 1;

      newTentativeSize = sizeToFeed - (size - 4) - (sizeToFeed - (size - 4)) % 12 + 12;
      size = streamPtr.loadIndex - streamPtr.readIndex;
      if (size < 0)
        size += streamPtr.bufFreeSize;
      if (size >= newTentativeSize) {
        streamPtr.readIndex = newTentativeSize + streamPtr.readIndex;
        if (streamPtr.bufFreeSize <= streamPtr.readIndex)
          streamPtr.readIndex -= streamPtr.bufFreeSize;
      }
    }

    if (sizeToFeed > 0) {
      do {
        size = streamPtr.bufFreeSize - streamPtr.loadIndex;
        if (size >= sizeToFeed) {
          size = sizeToFeed;
        }
        sizeToFeed -= size;
        // memcpy(&buf[loadIndex], srcBuf, size)
        streamPtr.buf.set(srcBuf.subarray(0, size), streamPtr.loadIndex);
        srcBuf = srcBuf.subarray(size);

        val = size + streamPtr.loadIndex;
        streamPtr.curOffset += size;
        streamPtr.loadIndex += size;
        if (val >= streamPtr.bufFreeSize) {
          streamPtr.loadIndex = val - streamPtr.bufFreeSize;
        }
      } while (sizeToFeed > 0);
    }

    streamPtr.paused = paused;
    return 0;
  };

  P.streamerFetchData = function(streamPtr) {
    if (!this._isEarlyDiMUSE && streamPtr.endOffset == 0) {
      streamPtr.endOffset = this._filesHandler.seek(streamPtr.soundId, 0, SEEK_END, streamPtr.bufId);
    }

    var size = streamPtr.readIndex - streamPtr.loadIndex;
    if (size <= 0)
      size += streamPtr.bufFreeSize;

    var loadSize = streamPtr.loadSize;
    var remainingSize = streamPtr.endOffset - streamPtr.curOffset;

    if (loadSize >= size - (this._isEarlyDiMUSE ? 1 : 4)) {
      loadSize = size - (this._isEarlyDiMUSE ? 1 : 4);
    }

    if (loadSize >= remainingSize) {
      loadSize = remainingSize;
    }

    if (remainingSize <= 0) {
      streamPtr.paused = 1;

      if (!this._isEarlyDiMUSE) {
        // Pad the buffer
        streamPtr.buf[streamPtr.loadIndex] = 127;
        streamPtr.loadIndex++;
        streamPtr.buf[streamPtr.loadIndex] = 127;
        streamPtr.loadIndex++;
        streamPtr.buf[streamPtr.loadIndex] = 127;
        streamPtr.loadIndex++;
        streamPtr.buf[streamPtr.loadIndex] = 127;
        streamPtr.loadIndex++;
      }
    }

    var actualAmount;
    var requestedAmount;
    var newLoadIndex;

    while (true) {
      if (!this._isEarlyDiMUSE && loadSize <= 0)
        return 0;

      requestedAmount = streamPtr.bufFreeSize - streamPtr.loadIndex;
      if (requestedAmount >= loadSize) {
        requestedAmount = loadSize;
      }

      if (this._filesHandler.seek(streamPtr.soundId, streamPtr.curOffset, SEEK_SET, streamPtr.bufId) != streamPtr.curOffset) {
        // invalid seek in streamer, pausing stream...
        streamPtr.paused = 1;
        return 0;
      }

      this._streamerBailFlag = 0;

      actualAmount = this._filesHandler.read(streamPtr.soundId, streamPtr.buf.subarray(streamPtr.loadIndex), requestedAmount, streamPtr.bufId);

      // FT has no bailFlag
      if (!this._isEarlyDiMUSE && this._streamerBailFlag)
        return 0;

      loadSize -= actualAmount;
      streamPtr.curOffset += actualAmount;
      this._lastStreamLoaded = streamPtr;

      newLoadIndex = actualAmount + streamPtr.loadIndex;
      streamPtr.loadIndex = newLoadIndex;
      if (newLoadIndex >= streamPtr.bufFreeSize) {
        streamPtr.loadIndex = newLoadIndex - streamPtr.bufFreeSize;
      }

      if (this._isEarlyDiMUSE && streamPtr.vocLoopFlag) {
        if (streamPtr.vocLoopTriggerOffset <= streamPtr.curOffset) {
          this.dispatchVOCLoopCallback(streamPtr.soundId);
          streamPtr.vocLoopFlag = 0;
        }
      }

      if (actualAmount != requestedAmount)
        break;

      // FT checks for negative or zero loadSize here
      if (this._isEarlyDiMUSE && loadSize <= 0)
        return 0;
    }

    // unable to load the correct amount of data
    this._lastStreamLoaded = null;
    return 0;
  };

  P.streamerSetLoopFlag = function(streamPtr, offset) {
    streamPtr.vocLoopFlag = 1;
    streamPtr.vocLoopTriggerOffset = offset;
  };

  P.streamerRemoveLoopFlag = function(streamPtr) {
    streamPtr.vocLoopFlag = 0;
  };
})();
