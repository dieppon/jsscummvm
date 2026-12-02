/*
 * iMUSE Digital files handler (ScummVM engines/scumm/imuse_digi/dimuse_files.h
 * and dimuse_files.cpp): opens and closes the sounds iMUSE plays through the
 * sound manager, reads and seeks streamed sounds, and keeps the four sound
 * buffers the streamer fills.
 *
 * FT speech: setCurrentFtSpeechFile(fileName, file, offset, size) takes
 * `file` as an object with read(n) -> Uint8Array and seek(pos) (an absolute
 * position), standing in for ScummVM's ScummFile.
 *
 * The Dig/CoMI music tables (dimuse_tables) are looked up as
 * s.DiMUSETables._digStateMusicTable, _digSeqMusicTable, _comiStateMusicTable,
 * _comiSeqMusicTable and _comiDemoStateMusicTable,
 * arrays of {soundId, filename, ...} ending with soundId -1.
 */
(function() {
  "use strict";

  var s = ScummVM.engines.SCUMM, D = s.DiMUSE;

  var SEEK_SET = 0, SEEK_END = 2;

  // dimuse_tables.js's tables
  function musicTable(name) {
    return (s.DiMUSETables && s.DiMUSETables[name]) || null;
  }

  function IMuseDigiFilesHandler(engine, vm) {
    this._engine = engine;
    this._sound = new s.ImuseDigiSndMgr(vm);
    this._vm = vm;

    this._currentSpeechFilename = "";
    this._ftSpeechFilename = "";
    this._ftSpeechSubFileOffset = 0;
    this._ftSpeechFileSize = 0;
    this._ftSpeechFileCurPos = 0;
    this._ftSpeechFile = null;

    this._soundBuffers = [];
    for (var i = 0; i < 4; i++) {
      var selectedSoundBuf = s.dimuseNewSndBuffer();
      selectedSoundBuf.buffer = null;
      selectedSoundBuf.bufSize = 0;
      selectedSoundBuf.loadSize = 0;
      selectedSoundBuf.criticalSize = 0;
      this._soundBuffers.push(selectedSoundBuf);
    }
  }

  var P = IMuseDigiFilesHandler.prototype;

  // The sounds that were open, opened again. A line of speech is not kept:
  // loading wipes its text, so its voice is not brought back either
  // (ScummVM reopens the speech file and carries on with the line).
  P.saveLoad = function(ser) {
    var sounds = this._sound.getSounds(), ids, l, cur;

    if (ser.saving) {
      ids = [];
      for (l = 0; l < D.MAX_IMUSE_SOUNDS; l++) ids.push(sounds[l].soundId);
      ser.data.files = {sounds: ids};
      return;
    }

    // close prior sounds, as we are reloading
    for (l = 0; l < D.MAX_IMUSE_SOUNDS; l++)
      this._sound.closeSound(sounds[l]);

    ids = (ser.data.files && ser.data.files.sounds) || [];
    for (l = 0; l < ids.length; l++) {
      cur = ids[l];
      if (cur && cur != D.kTalkSoundID) {
        this.openSound(cur);
        this.closeSound(cur);
      }
    }
  };

  P.getSoundAddrData = function(soundId) {
    if (this._engine.isEngineDisabled())
      return null;

    // This function is always used for SFX (tracks which do not
    // have a stream pointer), hence the use of the resource address
    if (soundId != 0) {
      var ptr = this._vm.getSoundResourceData(soundId);
      if (!ptr) {
        return null;
      }
      return ptr;
    }
    return null;
  };

  P.getSoundAddrDataSize = function(soundId, hasStream) {
    if (this._engine.isEngineDisabled())
      return 0;

    if (hasStream) {
      var snd = this._sound.findSoundById(soundId);
      if (snd) {
        if (soundId != D.kTalkSoundID) {
          return snd.resSize;
        }
      } else if (soundId == D.kTalkSoundID) {
        return this._ftSpeechFileSize;
      }
    } else {
      return this._vm.getSoundResourceSize(soundId);
    }

    return 0;
  };

  P.getNextSound = function(soundId) {
    var foundSoundId = 0;
    do {
      foundSoundId = this._engine.diMUSEGetNextSound(foundSoundId);
      if (!foundSoundId)
        return -1;
    } while (foundSoundId != soundId);
    return 2;
  };

  P.seek = function(soundId, offset, mode, bufId) {
    // This function and files_read() are used for sounds for which a stream is needed (speech
    // and music), therefore they will always refer to sounds in a bundle file for DIG and COMI
    // The seek'd position is in reference to the decompressed sound

    if (this._engine.isEngineDisabled())
      return 0;

    var fileName = this.getFilenameFromSoundId(soundId);

    var snd = this._sound.findSoundById(soundId);
    if (snd || (this._engine.isFTSoundEngine() && soundId == D.kTalkSoundID)) {
      if (soundId != 0) {
        if (this._engine.isFTSoundEngine()) {
          switch (mode) {
          case SEEK_END:
            if (soundId != D.kTalkSoundID) {
              return snd.resSize;
            } else {
              return this._ftSpeechFileSize;
            }
          case SEEK_SET:
          default:
            if (soundId != D.kTalkSoundID) {
              if (offset <= snd.resSize) {
                snd.resCurOffset = offset;
                return offset;
              }
            } else {
              if (offset <= this._ftSpeechFileSize) {
                this._ftSpeechFileCurPos = offset;
                return this._ftSpeechFileCurPos;
              }
            }
          }
        } else {
          // A soundId > 10000 is a SAN cutscene
          if ((this._vm._game == "dig" && !this._vm._demo) && (soundId > D.kTalkSoundID))
            return 0;

          if (!snd.bundle) {
            log("iMUSE Digital: sound " + soundId + " (" + fileName + ") has no bundle to seek in");
            return 0;
          }
          return snd.bundle.seekFile(offset, mode);
        }
      }
    }

    return 0;
  };

  P.read = function(soundId, buf, size, bufId) {
    // This function and files_seek() are used for sounds for which a stream is needed (speech
    // and music), therefore they will always refer to sounds in a bundle file for DIG and COMI

    if (this._engine.isEngineDisabled())
      return 0;

    if (soundId != 0) {
      var tmpBuf = null;
      var resultingSize;

      // We don't have SoundDesc objects for FT & DIG demo speech files
      if (this._engine.isFTSoundEngine() && soundId == D.kTalkSoundID) {
        this._ftSpeechFile.seek(this._ftSpeechSubFileOffset + this._ftSpeechFileCurPos);
        resultingSize = size > this._ftSpeechFileSize ? (this._ftSpeechFileSize - this._ftSpeechFileCurPos) : size;
        var data = this._ftSpeechFile.read(resultingSize);
        if (!data)
          return 0;
        buf.set(data.subarray(0, Math.min(data.length, resultingSize)));
        return Math.min(data.length, resultingSize);
      }

      var fileName = this.getFilenameFromSoundId(soundId);

      var sounds = this._sound.getSounds();
      var curSnd = null;
      for (var i = 0; i < D.MAX_IMUSE_SOUNDS; i++) {
        curSnd = sounds[i];
        if (curSnd.inUse) {
          if (curSnd.soundId == soundId) {
            if (this._engine.isFTSoundEngine()) { // FT & DIG demo
              resultingSize = size > (curSnd.resSize - curSnd.resCurOffset) ? (curSnd.resSize - curSnd.resCurOffset) : size;
              tmpBuf = curSnd.resPtr.subarray(curSnd.resCurOffset);

              buf.set(tmpBuf.subarray(0, resultingSize)); // We don't free tmpBuf: it's the resource pointer
              return resultingSize;
            } else { // DIG & COMI
              var out = {compFinal: null};
              resultingSize = curSnd.bundle ? curSnd.bundle.readFile(fileName, size, out, ((this._vm._game == "comi") && !this._vm._demo)) : 0;
              tmpBuf = out.compFinal;

              if (!tmpBuf || resultingSize <= 0)
                return 0;
              buf.set(tmpBuf.subarray(0, resultingSize));
              return resultingSize;
            }
          }
        }
      }
    }

    return 0;
  };

  P.getBufInfo = function(bufId) {
    if (bufId > 0 && bufId <= 4) {
      // Like the C++, bufId 4 is one past _soundBuffers[4]; it is never used
      return this._soundBuffers[bufId] || null;
    }

    return null;
  };

  P.openSound = function(soundId) {
    if (this._engine.isEngineDisabled())
      return 1;

    var snd = null;
    if (!this._engine.isFTSoundEngine()) {
      var fileName = this.getFilenameFromSoundId(soundId);

      var groupId = soundId == D.kTalkSoundID ? D.IMUSE_VOLGRP_VOICE : D.IMUSE_VOLGRP_MUSIC;
      snd = this._sound.findSoundById(soundId);
      if (!snd)
        snd = this._sound.openSound(soundId, fileName, D.IMUSE_BUNDLE, groupId, -1);
      if (!snd)
        snd = this._sound.openSound(soundId, fileName, D.IMUSE_BUNDLE, groupId, 1);
      if (!snd)
        snd = this._sound.openSound(soundId, fileName, D.IMUSE_BUNDLE, groupId, 2);
      if (!snd) {
        return 1;
      }
    } else {
      snd = this._sound.findSoundById(soundId);
      if (!snd)
        snd = this._sound.openSound(soundId, "", D.IMUSE_RESOURCE, -1, -1);
      if (!snd)
        snd = this._sound.openSound(soundId, "", D.IMUSE_RESOURCE, -1, 1);
      if (!snd)
        snd = this._sound.openSound(soundId, "", D.IMUSE_RESOURCE, -1, 2);
      if (!snd) {
        return 1;
      }
    }

    return 0;
  };

  P.closeSound = function(soundId) {
    if (this._engine.isEngineDisabled())
      return;

    this._sound.scheduleSoundForDeallocation(soundId);
  };

  P.closeAllSounds = function() {
    var sounds = this._sound.getSounds();
    for (var i = 0; i < D.MAX_IMUSE_SOUNDS; i++) {
      if (sounds[i].inUse) {
        this.closeSound(sounds[i].soundId);
      }
    }

    this._engine.flushTracks();
  };

  // C++ fills a char buffer; here the name is returned ("" if none, as the
  // C++ leaves the caller's empty buffer untouched)
  P.getFilenameFromSoundId = function(soundId) {
    if (this._engine.isFTSoundEngine())
      return "";

    var i = 0, table;

    if (soundId == D.kTalkSoundID) {
      return this._currentSpeechFilename;
    }

    function find(t) {
      if (!t) return "";
      while (t[i].soundId != -1) {
        if (t[i].soundId == soundId) {
          return t[i].filename;
        }
        i++;
      }
      return "";
    }

    if (this._vm._game == "comi") {
      if (this._vm._demo) {
        table = musicTable("_comiDemoStateMusicTable");
      } else {
        if (soundId < 2000) {
          table = musicTable("_comiStateMusicTable");
        } else {
          table = musicTable("_comiSeqMusicTable");
        }
      }
      return find(table);
    } else if (this._vm._game == "dig") {
      if (soundId < 2000) {
        table = musicTable("_digStateMusicTable");
      } else {
        table = musicTable("_digSeqMusicTable");
      }
      return find(table);
    }
    return "";
  };

  P.allocSoundBuffer = function(bufId, size, loadSize, criticalSize) {
    var selectedSoundBuf;

    selectedSoundBuf = this._soundBuffers[bufId];
    if (!selectedSoundBuf) {
      // C++ writes one past the array for bufId 4; keep a slot for it
      selectedSoundBuf = this._soundBuffers[bufId] = s.dimuseNewSndBuffer();
    }
    selectedSoundBuf.buffer = new Uint8Array(size);
    selectedSoundBuf.bufSize = size;
    selectedSoundBuf.loadSize = loadSize;
    selectedSoundBuf.criticalSize = criticalSize;
  };

  P.deallocSoundBuffer = function(bufId) {
    var selectedSoundBuf;

    selectedSoundBuf = this._soundBuffers[bufId];
    if (!selectedSoundBuf)
      return;
    selectedSoundBuf.buffer = null;
  };

  P.flushSounds = function() {
    if (this._engine.isEngineDisabled())
      return;

    var sounds = this._sound.getSounds();
    for (var i = 0; i < D.MAX_IMUSE_SOUNDS; i++) {
      var curSnd = sounds[i];
      if (curSnd && curSnd.inUse) {
        if (curSnd.scheduledForDealloc)
          if (!this._engine.diMUSEGetParam(curSnd.soundId, D.DIMUSE_P_SND_TRACK_NUM) && !this._engine.diMUSEGetParam(curSnd.soundId, D.DIMUSE_P_TRIGS_SNDS))
            this._sound.closeSound(curSnd);
      }
    }
  };

  P.setCurrentSpeechFilename = function(fileName) {
    this._currentSpeechFilename = String(fileName).substring(0, 59);
    if (this.openSound(D.kTalkSoundID))
      return 1;

    return 0;
  };

  P.setCurrentFtSpeechFile = function(fileName, file, offset, size) {
    this._ftSpeechFilename = String(fileName).substring(0, 159);
    this._ftSpeechFile = file;
    this._ftSpeechSubFileOffset = offset;
    this._ftSpeechFileSize = size;
  };

  P.closeSoundImmediatelyById = function(soundId) {
    if (this._engine.isEngineDisabled())
      return;

    this._sound.closeSoundById(soundId);
  };

  s.IMuseDigiFilesHandler = IMuseDigiFilesHandler;
})();
