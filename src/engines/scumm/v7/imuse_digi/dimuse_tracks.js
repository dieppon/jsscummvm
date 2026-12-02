/*
 * iMUSE Digital tracks (ScummVM engines/scumm/imuse_digi/dimuse_tracks.cpp):
 * the pool of tracks sounds play on, their parameters, and the audio
 * callback that has every track's dispatch mixed into the output stream.
 *
 * Tracks are linked through .prev/.next; the list helpers from
 * dimuse_utils take a holder whose .list is the head (the C++
 * IMuseDigiTrack **listPtr).
 */
(function() {
  "use strict";

  var s = ScummVM.engines.SCUMM, D = s.DiMUSE;
  var P = s.IMuseDigital.prototype;

  P.tracksInit = function() {
    var l;

    this._trackCount = this._lowLatencyMode ? D.DIMUSE_MAX_TRACKS : 6;
    this._tracksPauseTimer = 0;
    this._trackList = null;

    if (!this.waveOutSettings)
      this.waveOutSettings = s.dimuseNewWaveOutParams();
    if (!this._tracks) {
      this._tracks = [];
      for (l = 0; l < D.DIMUSE_MAX_TRACKS; l++)
        this._tracks[l] = s.dimuseNewTrack();
    }

    if (this.waveOutInit(this.waveOutSettings))
      return -1;

    if (this._internalMixer.init(this.waveOutSettings.bytesPerSample,
        this.waveOutSettings.numChannels,
        this.waveOutSettings.mixBuf,
        this.waveOutSettings.mixBufSize,
        this.waveOutSettings.sizeSampleKB,
        this._trackCount) ||
        this.dispatchInit() ||
        this.streamerInit()) {
      return -1;
    }

    for (l = 0; l < this._trackCount; l++) {
      var t = this._tracks[l];
      t.index = l;
      t.prev = null;
      t.next = null;
      t.dispatchPtr = this.dispatchGetDispatchByTrackId(l);
      t.dispatchPtr.trackPtr = t;
      t.soundId = 0;
      t.group = 0;
      t.marker = 0;
      t.priority = 0;
      t.vol = 0;
      t.effVol = 0;
      t.pan = 0;
      t.detune = 0;
      t.transpose = 0;
      t.pitchShift = 0;
      t.mailbox = 0;
      t.jumpHook = 0;
      t.syncSize_0 = 0;
      t.syncSize_1 = 0;
      t.syncSize_2 = 0;
      t.syncSize_3 = 0;
      t.syncPtr_0 = null;
      t.syncPtr_1 = null;
      t.syncPtr_2 = null;
      t.syncPtr_3 = null;
    }

    return 0;
  };

  P.tracksPause = function() {
    this._tracksPauseTimer = 1;
  };

  P.tracksResume = function() {
    this._tracksPauseTimer = 0;
  };

  P.tracksSaveLoad = function(ser) {
    var l, track, h;

    this.dispatchSaveLoad(ser);

    // (COMI's sync data would go here too)
    s.dimuseSyncList(ser, "tracks", this._tracks, ["soundId", "marker", "group", "priority", "vol",
                                                   "effVol", "pan", "detune", "transpose", "pitchShift",
                                                   "mailbox", "jumpHook"]);

    if (ser.saving)
      return;

    this._trackList = null;
    for (l = 0; l < this._trackCount; l++) {
      track = this._tracks[l];
      // speech is not brought back (see the files handler)
      if (track.soundId == D.kTalkSoundID) track.soundId = 0;
      track.prev = null;
      track.next = null;
      track.dispatchPtr = this.dispatchGetDispatchByTrackId(l);
      track.dispatchPtr.trackPtr = track;
      if (track.soundId) {
        h = {list: this._trackList};
        this.addTrackToList(h, track);
        this._trackList = h.list;
      } else {
        track.dispatchPtr.streamPtr = null;
      }
    }

    this.dispatchRestoreStreamZones();
  };

  P.tracksSetGroupVol = function() {
    var curTrack = this._trackList;
    while (curTrack) {
      curTrack.effVol = Math.trunc(((curTrack.vol + 1) * this._groupsHandler.getGroupVol(curTrack.group)) / 128);
      curTrack = curTrack.next;
    }
  };

  P.tracksCallback = function() {
    var out, track, next;

    if (this._tracksPauseTimer) {
      if (++this._tracksPauseTimer < 3)
        return;
      this._tracksPauseTimer = 3;
    }

    // This piece of code is responsible for adaptive buffer overrun correction:
    // it checks whether a buffer underrun has occurred within our output stream
    // and then it increments the buffer count.
    //
    // This is not part of the original implementation, but it's used to yield
    // smooth audio hopefully on every device.
    if (this._internalMixer._stream.endOfData() && this._checkForUnderrun) {
      this.adaptBufferCount();

      // Allow the routine to cooldown: i.e. wait until the engine manages to
      // refill the stream with the most recent maximum number of queueable buffers.
      this._underrunCooldown = this._maxQueuedStreams;
      this._checkForUnderrun = false;
    }

    // If we leave the number of queued streams unbounded, we fill the queue with streams faster than
    // we can play them: this leads to a very noticeable audio latency and desync with the graphics.
    if (this._internalMixer._stream.numQueuedStreams() < this._maxQueuedStreams) {
      if (!this._isEarlyDiMUSE)
        this.dispatchPredictFirstStream();

      // waveOutWrite(&_outputAudioBuffer, _outputFeedSize, _outputSampleRate)
      out = {audioData: this._outputAudioBuffer, feedSize: this._outputFeedSize, sampleRate: this._outputSampleRate};
      this.waveOutWrite(out);
      this._outputAudioBuffer = out.audioData;
      this._outputFeedSize = out.feedSize;
      this._outputSampleRate = out.sampleRate;

      if (this._outputFeedSize != 0) {
        // Let's see if we should check for buffer underruns...
        if (!this._checkForUnderrun) {
          if (this._underrunCooldown == 0) {
            this._checkForUnderrun = true;
          } else {
            this._underrunCooldown--;
          }
        }

        this._internalMixer.clearMixerBuffer();
        if (this._isEarlyDiMUSE && this._splayer && this._splayer.isAudioCallbackEnabled()) {
          this._splayer.processDispatches(this._outputFeedSize);
        }

        if (!this._tracksPauseTimer) {
          track = this._trackList;

          while (track) {
            next = track.next;
            if (this._isEarlyDiMUSE) {
              this.dispatchProcessDispatches(track, this._outputFeedSize);
            } else {
              this.dispatchProcessDispatchesRate(track, this._outputFeedSize, this._outputSampleRate);
            }
            track = next;
          }
        }

        this._internalMixer.loop(this._outputFeedSize, {destBuffer: this._outputAudioBuffer});

        // The Dig tries to write a second time
        if (!this._isEarlyDiMUSE && this._vm._game == "dig") {
          out = {audioData: this._outputAudioBuffer, feedSize: this._outputFeedSize, sampleRate: this._outputSampleRate};
          this.waveOutWrite(out);
          this._outputAudioBuffer = out.audioData;
          this._outputFeedSize = out.feedSize;
          this._outputSampleRate = out.sampleRate;
        }
      }
    }
  };

  // Low latency mode is never enabled in this port (lowLatencyMode is
  // always false); this follows the C++ all the same.
  P.tracksLowLatencyCallback = function() {
    var track, next, idx, runSMUSHAudio, canQueueBufs, canQueueFtSmush, out, llOut;

    if (this._tracksPauseTimer) {
      if (++this._tracksPauseTimer < 3)
        return;
      this._tracksPauseTimer = 3;
    }

    if (!this._outputLowLatencyAudioBuffers)
      this._outputLowLatencyAudioBuffers = [];

    if (!this._isEarlyDiMUSE)
      this.dispatchPredictFirstStream();

    track = this._trackList;

    // This flag ensures that, even when no track is available,
    // FT SMUSH audio can still be played. At least, and AT MOST once :-)
    runSMUSHAudio = this._isEarlyDiMUSE;

    while (track || runSMUSHAudio) {
      next = track ? track.next : null;
      idx = track ? track.index : -1;

      // We use a separate queue cardinality handling, since SMUSH audio and iMUSE audio can overlap...
      canQueueBufs = this._internalMixer.getStream(idx).numQueuedStreams() < (this._maxQueuedStreams + 1);
      canQueueFtSmush = this._internalMixer.getStream(-1) != null;

      if (canQueueFtSmush) {
        canQueueFtSmush = canQueueFtSmush && this._internalMixer.getStream(-1).numQueuedStreams() < (this._maxQueuedStreams + 1);
      }

      if (canQueueBufs) {
        if (track) {
          llOut = {audioData: this._outputLowLatencyAudioBuffers[idx], feedSize: this._outputFeedSize, sampleRate: this._outputSampleRate};
          this.waveOutLowLatencyWrite(idx, llOut);
          this._outputLowLatencyAudioBuffers[idx] = llOut.audioData;
          this._outputFeedSize = llOut.feedSize;
          this._outputSampleRate = llOut.sampleRate;
        }

        // Notice how SMUSH audio for Full Throttle uses the original single-stream mode:
        // this is necessary both for code cleanliness and for correct audio sync.
        if (runSMUSHAudio && canQueueFtSmush) {
          out = {audioData: this._outputAudioBuffer, feedSize: this._outputFeedSize, sampleRate: this._outputSampleRate};
          this.waveOutWrite(out);
          this._outputAudioBuffer = out.audioData;
          this._outputFeedSize = out.feedSize;
          this._outputSampleRate = out.sampleRate;
        }

        if (this._outputFeedSize != 0) {
          // FT SMUSH dispatch processing...
          if (runSMUSHAudio && canQueueFtSmush && this._isEarlyDiMUSE && this._splayer && this._splayer.isAudioCallbackEnabled()) {
            this._internalMixer.setCurrentMixerBuffer(this._outputAudioBuffer);
            this._internalMixer.clearMixerBuffer();

            this._splayer.processDispatches(this._outputFeedSize);
            this._internalMixer.loop(this._outputFeedSize, {destBuffer: this._outputAudioBuffer});
          }

          // Ordinary audio tracks handling...
          if (track) {
            this._internalMixer.setCurrentMixerBuffer(this._outputLowLatencyAudioBuffers[idx]);
            this._internalMixer.clearMixerBuffer();

            if (!this._tracksPauseTimer) {
              if (this._isEarlyDiMUSE) {
                this.dispatchProcessDispatches(track, this._outputFeedSize);
              } else {
                this.dispatchProcessDispatchesRate(track, this._outputFeedSize, this._outputSampleRate);
              }
            }

            this._internalMixer.loop(this._outputFeedSize, {destBuffer: this._outputLowLatencyAudioBuffers[idx]});

            // The Dig tries to write a second time
            if (!this._isEarlyDiMUSE && this._vm._game == "dig") {
              llOut = {audioData: this._outputLowLatencyAudioBuffers[idx], feedSize: this._outputFeedSize, sampleRate: this._outputSampleRate};
              this.waveOutLowLatencyWrite(idx, llOut);
              this._outputLowLatencyAudioBuffers[idx] = llOut.audioData;
              this._outputFeedSize = llOut.feedSize;
              this._outputSampleRate = llOut.sampleRate;
            }

            // If, after processing the track dispatch, the sound is set to zero
            // it means that it has reached the end: let's notify its stream...
            if (track.soundId == 0) {
              this._internalMixer.endStream(idx);
            }
          }
        }
      }

      if (track)
        track = next;

      runSMUSHAudio = false;
    }
  };

  P.tracksStartSound = function(soundId, tryPriority, group) {
    var priority = this.clampNumber(tryPriority, 0, 127);

    var allocatedTrack = this.tracksReserveTrack(priority);

    if (!allocatedTrack) {
      return -6;
    }

    allocatedTrack.soundId = soundId;
    allocatedTrack.marker = 0;
    allocatedTrack.group = 0;
    allocatedTrack.priority = priority;
    allocatedTrack.vol = 127;
    allocatedTrack.effVol = this._groupsHandler.getGroupVol(0);
    allocatedTrack.pan = 64;
    allocatedTrack.detune = 0;
    allocatedTrack.transpose = 0;
    allocatedTrack.pitchShift = 256;
    allocatedTrack.mailbox = 0;
    allocatedTrack.jumpHook = 0;
    allocatedTrack.syncSize_0 = 0;
    allocatedTrack.syncPtr_0 = null;
    allocatedTrack.syncSize_1 = 0;
    allocatedTrack.syncPtr_1 = null;
    allocatedTrack.syncSize_2 = 0;
    allocatedTrack.syncPtr_2 = null;
    allocatedTrack.syncSize_3 = 0;
    allocatedTrack.syncPtr_3 = null;

    if (this.dispatchAllocateSound(allocatedTrack, group)) {
      allocatedTrack.soundId = 0;
      return -1;
    }

    var h = {list: this._trackList};
    this.addTrackToList(h, allocatedTrack);
    this._trackList = h.list;

    return 0;
  };

  P.tracksStopSound = function(soundId) {
    if (!this._trackList)
      return -1;

    var nextTrack = this._trackList;
    var curTrack;

    while (nextTrack) {
      curTrack = nextTrack;
      nextTrack = curTrack.next;
      if (curTrack.soundId == soundId) {
        this.tracksClear(curTrack);
      }
    }

    return 0;
  };

  P.tracksStopAllSounds = function() {
    var nextTrack = this._trackList;
    var curTrack;

    while (nextTrack) {
      curTrack = nextTrack;
      nextTrack = curTrack.next;
      this.tracksClear(curTrack);
    }

    this._filesHandler.closeAllSounds();

    return 0;
  };

  P.tracksGetNextSound = function(soundId) {
    var foundSoundId = 0;
    var track = this._trackList;
    while (track) {
      if (track.soundId > soundId) {
        if (!foundSoundId || track.soundId < foundSoundId) {
          foundSoundId = track.soundId;
        }
      }
      track = track.next;
    }

    return foundSoundId;
  };

  // tracksQueryStream(soundId, int32 &bufSize, int32 &criticalSize, int32 &freeSpace, int &paused):
  // out.bufSize, out.criticalSize, out.freeSpace, out.paused
  P.tracksQueryStream = function(soundId, out) {
    if (!this._trackList) {
      return this.isFTSoundEngine() ? 0 : -1;
    }

    var track = this._trackList;
    if (this.isFTSoundEngine()) {
      var chosenTrack = null;

      do {
        if (track.soundId > soundId && (!chosenTrack || track.soundId < chosenTrack.soundId)) {
          if (track.dispatchPtr.streamPtr)
            chosenTrack = track;
        }
        track = track.next;
      } while (track);

      if (!chosenTrack)
        return 0;
      this.streamerQueryStream(chosenTrack.dispatchPtr.streamPtr, out);
      return chosenTrack.soundId;
    } else {
      do {
        if (track.soundId) {
          if (soundId == track.soundId && track.dispatchPtr.streamPtr) {
            this.streamerQueryStream(track.dispatchPtr.streamPtr, out);
            return 0;
          }
        }
        track = track.next;
      } while (track);

      return -1;
    }
  };

  P.tracksFeedStream = function(soundId, srcBuf, sizeToFeed, paused) {
    if (!this._trackList)
      return -1;

    var track = this._trackList;
    do {
      if (track.soundId != 0) {
        if (track.soundId == soundId && track.dispatchPtr.streamPtr) {
          this.streamerFeedStream(track.dispatchPtr.streamPtr, srcBuf, sizeToFeed, paused);
          return 0;
        }
      }
      track = track.next;
    } while (track);

    return -1;
  };

  P.tracksClear = function(trackPtr) {
    if (this._vm._game == "comi") {
      if (trackPtr.syncPtr_0) {
        trackPtr.syncSize_0 = 0;
        trackPtr.syncPtr_0 = null;
      }

      if (trackPtr.syncPtr_1) {
        trackPtr.syncSize_1 = 0;
        trackPtr.syncPtr_1 = null;
      }

      if (trackPtr.syncPtr_2) {
        trackPtr.syncSize_2 = 0;
        trackPtr.syncPtr_2 = null;
      }

      if (trackPtr.syncPtr_3) {
        trackPtr.syncSize_3 = 0;
        trackPtr.syncPtr_3 = null;
      }
    }

    var h = {list: this._trackList};
    this.removeTrackFromList(h, trackPtr);
    this._trackList = h.list;
    this.dispatchRelease(trackPtr);
    this._fadesHandler.clearFadeStatus(trackPtr.soundId, -1);
    this._triggersHandler.clearTrigger(trackPtr.soundId, this._emptyMarker, -1);

    // Unlock the sound, if it's loaded as a resource
    // (this engine's resources have no locks; unlock only if one exists)
    if (trackPtr.soundId < 1000 && trackPtr.soundId) {
      if (this._vm._res && typeof this._vm._res.unlock == "function")
        this._vm._res.unlock("sound", trackPtr.soundId);
    }

    if (this._lowLatencyMode)
      this.waveOutEmptyBuffer(trackPtr.index);

    trackPtr.soundId = 0;
  };

  P.tracksSetParam = function(soundId, opcode, value) {
    if (!this._trackList)
      return -4;

    var track = this._trackList;
    while (track) {
      if (track.soundId == soundId) {
        switch (opcode) {
        case D.DIMUSE_P_GROUP:
          if (value >= 16)
            return -5;
          track.group = value;
          track.effVol = Math.trunc(((track.vol + 1) * this._groupsHandler.getGroupVol(value)) / 128);
          return 0;
        case D.DIMUSE_P_PRIORITY:
          if (value > 127)
            return -5;
          track.priority = value;
          return 0;
        case D.DIMUSE_P_VOLUME:
          if (value > 127)
            return -5;
          track.vol = value;
          track.effVol = Math.trunc(((value + 1) * this._groupsHandler.getGroupVol(track.group)) / 128);
          return 0;
        case D.DIMUSE_P_PAN:
          if (value > 127)
            return -5;
          track.pan = value;
          return 0;
        case D.DIMUSE_P_DETUNE:
          if (value < -9216 || value > 9216)
            return -5;
          track.detune = value;
          track.pitchShift = value + track.transpose * 256;
          return 0;
        case D.DIMUSE_P_TRANSPOSE:
          if (this._vm._game == "dig" || this._vm._game == "ft") {
            if (value < -12 || value > 12)
              return -5;

            if (value == 0) {
              track.transpose = 0;
            } else {
              track.transpose = this.clampTuning(track.detune + value, -12, 12);
            }

            track.pitchShift = track.detune + (track.transpose * 256);
          } else if (this._vm._game == "comi") {
            if (value < 0 || value > 4095)
              return -5;

            track.pitchShift = value;
          }

          return 0;
        case D.DIMUSE_P_MAILBOX:
          track.mailbox = value;
          return 0;
        default:
          return -5;
        }
      }
      track = track.next;
    }

    return -4;
  };

  P.tracksGetParam = function(soundId, opcode) {
    if (!this._trackList) {
      if (opcode != D.DIMUSE_P_SND_TRACK_NUM)
        return -4;
      else
        return 0;
    }

    var track = this._trackList, d;
    var l = 0;
    do {
      if (track)
        l++;
      if (track.soundId == soundId) {
        switch (opcode) {
        case D.DIMUSE_P_BOGUS_ID:
          return -1;
        case D.DIMUSE_P_SND_TRACK_NUM:
          return l;
        case D.DIMUSE_P_TRIGS_SNDS:
          return -1;
        case D.DIMUSE_P_MARKER:
          return track.marker;
        case D.DIMUSE_P_GROUP:
          return track.group;
        case D.DIMUSE_P_PRIORITY:
          return track.priority;
        case D.DIMUSE_P_VOLUME:
          return track.vol;
        case D.DIMUSE_P_PAN:
          return track.pan;
        case D.DIMUSE_P_DETUNE:
          return track.detune;
        case D.DIMUSE_P_TRANSPOSE:
          return track.transpose;
        case D.DIMUSE_P_MAILBOX:
          return track.mailbox;
        case D.DIMUSE_P_SND_HAS_STREAM:
          return track.dispatchPtr.streamPtr ? 1 : 0;
        case D.DIMUSE_P_STREAM_BUFID:
          return track.dispatchPtr.streamBufID;
        case D.DIMUSE_P_SND_POS_IN_MS: // getCurSoundPositionInMs
          d = track.dispatchPtr;
          if (d.wordSize == 0)
            return 0;
          if (d.sampleRate == 0)
            return 0;
          if (d.channelCount == 0)
            return 0;
          return Math.trunc((d.currentOffset * 5) / Math.trunc((Math.trunc(d.wordSize / 8) * d.sampleRate * d.channelCount) / 200));
        default:
          return -5;
        }
      }

      track = track.next;
    } while (track);

    return 0;
  };

  // tracksLipSync(soundId, syncId, msPos, int32 &width, int32 &height): out.width, out.height
  P.tracksLipSync = function(soundId, syncId, msPos, out) {
    var w, h;

    var syncPtr = null;
    var syncSize = 0;

    var curTrack;
    var val;

    w = 0;
    h = 0;
    curTrack = this._trackList;

    if (msPos >= 0) {
      // Check for an invalid timestamp:
      // this has to be a suitable 2-bytes word...
      if (((msPos >> 4) & 0xFFFF0000) != 0) {
        return -5;
      } else {
        if (this._trackList) {
          do {
            if (curTrack.soundId == soundId)
              break;
            curTrack = curTrack.next;
          } while (curTrack);
        }

        if (curTrack) {
          if (syncId >= 0 && syncId < 4) {
            if (syncId == 0) {
              syncPtr = curTrack.syncPtr_0;
              syncSize = curTrack.syncSize_0;
            } else if (syncId == 1) {
              syncPtr = curTrack.syncPtr_1;
              syncSize = curTrack.syncSize_1;
            } else if (syncId == 2) {
              syncPtr = curTrack.syncPtr_2;
              syncSize = curTrack.syncSize_2;
            } else if (syncId == 3) {
              syncPtr = curTrack.syncPtr_3;
              syncSize = curTrack.syncSize_3;
            }

            if (syncSize && syncPtr) {
              // SYNC data is packed in a number of 4-bytes entries, in the following order:
              // - Width and height values, packed as one byte each, next to each other;
              // - The time position of said values, packed as an unsigned word (2-bytes).

              // Given an input timestamp (in ms), we're going to get its representation as 60Hz
              // increments by dividing it by 16, then we're going to search the SYNC data from
              // the beginning to find the first entry with a timestamp being equal or greater
              // our 60Hz timestamp.
              var inputTs = (msPos >> 4) & 0xFFFF;
              var numOfEntries = (syncSize >> 2);
              var curEntryTs = 0;
              var idx;
              for (idx = 0; idx < numOfEntries; idx++) {
                curEntryTs = s.READ_LE_UINT16(syncPtr, (idx * 2 + 1) * 2);
                if (curEntryTs >= inputTs) {
                  break;
                }
              }

              // If no relevant entry is found, or if the found entry timestamp is strictly greater
              // than ours, then we get the previous entry. If no entry was found, this will get the
              // last entry in our data block.
              if (idx == numOfEntries || curEntryTs > inputTs) {
                idx--;
              }

              // Finally, extract width and height values and remove
              // their signs by performing AND operations with 0x7F...
              val = s.READ_LE_INT16(syncPtr, idx * 2 * 2);
              w = (val >> 8) & 0x7F;
              h = val & 0x7F;
            }
          }
        } else {
          return -4;
        }
      }
    }

    out.width = w;
    out.height = h;

    return 0;
  };

  P.tracksSetHook = function(soundId, hookId) {
    if (this._isEarlyDiMUSE)
      return -2;

    if (hookId > 128)
      return -5;
    if (!this._trackList)
      return -4;

    var track = this._trackList;
    while (track.soundId != soundId) {
      track = track.next;
      if (!track)
        return -4;
    }

    track.jumpHook = hookId;

    return 0;
  };

  P.tracksGetHook = function(soundId) {
    if (this._isEarlyDiMUSE)
      return -2;

    if (!this._trackList)
      return -4;

    var track = this._trackList;
    while (track.soundId != soundId) {
      track = track.next;
      if (!track)
        return -4;
    }

    return track.jumpHook;
  };

  P.tracksReserveTrack = function(priority) {
    var curTrack;
    var reservedTrack = null;
    var minPriorityFound;

    // Pick the track from the pool of free tracks
    for (var i = 0; i < this._trackCount; i++) {
      reservedTrack = this._tracks[i];
      if (!reservedTrack.soundId) {
        return reservedTrack;
      }
    }

    // If no free track is found, steal the lower priority one
    curTrack = this._trackList;
    for (minPriorityFound = 127; curTrack; curTrack = curTrack.next) {
      if (curTrack.priority <= minPriorityFound) {
        minPriorityFound = curTrack.priority;
        reservedTrack = curTrack;
      }
    }

    if (reservedTrack && priority >= minPriorityFound) {
      this.tracksClear(reservedTrack);
    }

    return reservedTrack;
  };

  P.tracksDeinit = function() {
    this.tracksStopAllSounds();
  };
})();
