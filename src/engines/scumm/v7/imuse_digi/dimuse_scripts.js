/*
 * iMUSE Digital (ScummVM engines/scumm/imuse_digi/dimuse_scripts.cpp): the
 * script module, which turns the game scripts' music states, sequences and
 * cue points into songs started, switched and faded, through the tables of
 * dimuse_tables.js (Full Throttle, The Dig and its demo, The Curse of Monkey
 * Island and its demo).
 */
(function() {
  "use strict";

  var s = ScummVM.engines.SCUMM, D = s.DiMUSE;
  var P = s.IMuseDigital.prototype;
  var T = s.DiMUSETables;

  var DIG_STATE_OFFSET = 11;
  var DIG_SEQ_OFFSET = (DIG_STATE_OFFSET + 65);
  var COMI_STATE_OFFSET = 3;

  P.scriptParse = function(cmd, a, b) {
    if (this._scriptInitializedFlag || !cmd) {
      switch (cmd) {
      case D.DIMUSE_C_SCRIPT_INIT:
        if (this._scriptInitializedFlag) {
          // script module already initialized
          return -1;
        } else {
          this._scriptInitializedFlag = 1;
          return this.scriptInit();
        }
      case D.DIMUSE_C_SCRIPT_TERMINATE:
        this._scriptInitializedFlag = 0;
        return this.scriptTerminate();
      case D.DIMUSE_C_SCRIPT_SAVE:
      case D.DIMUSE_C_SCRIPT_RESTORE:
        break;
      case D.DIMUSE_C_SCRIPT_REFRESH:
        this.scriptRefresh();
        return 0;
      case D.DIMUSE_C_SCRIPT_SET_STATE:
        this.scriptSetState(a);
        return 0;
      case D.DIMUSE_C_SCRIPT_SET_SEQUENCE:
        this.scriptSetSequence(a);
        return 0;
      case D.DIMUSE_C_SCRIPT_CUE_POINT:
        this.scriptSetCuePoint(a);
        return 0;
      case D.DIMUSE_C_SCRIPT_SET_ATTRIBUTE:
        return this.scriptSetAttribute(a, b);
      default:
        // unrecognized opcode
        return -1;
      }
    } else {
      // script module not initialized
      return -1;
    }

    return -1;
  };

  P.scriptInit = function() {
    this._curMusicState = 0;
    this._curMusicSeq = 0;
    this._nextSeqToPlay = 0;
    this._curMusicCue = 0;
    this._attributes.fill(0);
    return 0;
  };

  P.scriptTerminate = function() {
    this.diMUSETerminate();

    this._curMusicState = 0;
    this._curMusicSeq = 0;
    this._nextSeqToPlay = 0;
    this._curMusicCue = 0;
    this._attributes.fill(0);
    return 0;
  };

  P.scriptRefresh = function() {
    var soundId;
    var nextSound;

    if (this._stopSequenceFlag) {
      this.scriptSetSequence(0);
      this._stopSequenceFlag = 0;
    }

    soundId = 0;

    while (1) {
      nextSound = this.diMUSEGetNextSound(soundId);
      soundId = nextSound;

      if (!nextSound)
        break;

      if (this.diMUSEGetParam(nextSound, D.DIMUSE_P_SND_HAS_STREAM) && this.diMUSEGetParam(soundId, D.DIMUSE_P_STREAM_BUFID) == D.DIMUSE_BUFFER_MUSIC) {
        if (soundId)
          return;
        break;
      }
    }

    if (this._curMusicSeq)
      this.scriptSetSequence(0);

    this.flushTracks();
  };

  P.scriptSetState = function(soundId) {
    if (this._vm._game == "dig" && !this._isEarlyDiMUSE) {
      this.setDigMusicState(soundId);
    } else if (this._vm._game == "comi") {
      this.setComiMusicState(soundId);
    } else {
      this.setFtMusicState(soundId);
    }
  };

  P.scriptSetSequence = function(soundId) {
    if (this._vm._game == "dig" && !this._isEarlyDiMUSE) {
      this.setDigMusicSequence(soundId);
    } else if (this._vm._game == "comi") {
      this.setComiMusicSequence(soundId);
    } else {
      this.setFtMusicSequence(soundId);
    }
  };

  P.scriptSetCuePoint = function(cueId) {
    if (!this._isEarlyDiMUSE)
      return;

    if (cueId > 3)
      return;

    if (this._curMusicSeq && this._curMusicCue != cueId) {
      if (cueId == 0)
        this.playFtMusic(null, 0, 0);
      else {
        var seq = ((this._curMusicSeq - 1) * 4) + cueId;
        this.playFtMusic(T._ftSeqMusicTable[seq].audioName, T._ftSeqMusicTable[seq].transitionType, T._ftSeqMusicTable[seq].volume);
      }
    }

    this._curMusicCue = cueId;
  };

  P.scriptSetAttribute = function(attrIndex, attrVal) {
    // FT appears to set a single attribute to 1 at start-up and
    // never use it again, so we currently ignore that behavior
    if (this._vm._game == "dig") {
      this._attributes[attrIndex] = attrVal;
    }
    return 0;
  };

  // marker: the trigger's text (a string)
  P.scriptTriggerCallback = function(marker) {
    if (typeof marker != "string") marker = marker ? s.dimuseCString(marker) : "";
    if (marker.charAt(0) != '_') {
      // got marker != '_end', callback ignored
      return -1;
    }
    this._stopSequenceFlag = 1;
    return 0;
  };

  P.setFtMusicState = function(stateId) {
    if (stateId > 48)
      return;

    if (this._curMusicState == stateId)
      return;

    if (this._curMusicSeq == 0) {
      if (stateId == 0) {
        this.playFtMusic(null, 0, 0);
      } else {
        this.playFtMusic(T._ftStateMusicTable[stateId].audioName, T._ftStateMusicTable[stateId].transitionType, T._ftStateMusicTable[stateId].volume);
      }
    }

    this._curMusicState = stateId;
  };

  P.setFtMusicSequence = function(seqId) {
    if (seqId > 52)
      return;

    if (this._curMusicSeq != seqId) {
      if (seqId == 0) {
        if (this._curMusicState == 0) {
          this.playFtMusic(null, 0, 0);
        } else {
          this.playFtMusic(T._ftStateMusicTable[this._curMusicState].audioName, T._ftStateMusicTable[this._curMusicState].transitionType, T._ftStateMusicTable[this._curMusicState].volume);
        }
      } else {
        var seq = (seqId - 1) * 4;
        this.playFtMusic(T._ftSeqMusicTable[seq].audioName, T._ftSeqMusicTable[seq].transitionType, T._ftSeqMusicTable[seq].volume);
      }
    }

    this._curMusicSeq = seqId;
    this._curMusicCue = 0;
  };

  P.setDigMusicState = function(stateId) {
    var l, num = -1;
    var map = T._digStateMusicMap, table = T._digStateMusicTable;

    for (l = 0; table[l].soundId != -1; l++) {
      if ((table[l].soundId == stateId)) {
        num = l;
        break;
      }
    }

    if (num == -1) {
      for (l = 0; map[l].roomId != -1; l++) {
        if ((map[l].roomId == stateId)) {
          break;
        }
      }
      num = l;

      var offset = this._attributes[map[num].offset];
      if (offset == 0) {
        if (this._attributes[map[num].attribPos] != 0) {
          num = map[num].stateIndex3;
        } else {
          num = map[num].stateIndex1;
        }
      } else {
        var stateIndex2 = map[num].stateIndex2;
        if (stateIndex2 == 0) {
          num = map[num].stateIndex1 + offset;
        } else {
          num = stateIndex2;
        }
      }
    }

    if (this._curMusicState == num)
      return;

    if (this._curMusicSeq == 0) {
      if (num == 0)
        this.playDigMusic(null, table[0], num, false);
      else
        this.playDigMusic(table[num].name, table[num], num, false);
    }

    this._curMusicState = num;
  };

  P.setDigMusicSequence = function(seqId) {
    var l, num = -1;
    var seqTable = T._digSeqMusicTable, stateTable = T._digStateMusicTable;

    if (seqId == 0)
      seqId = 2000;

    for (l = 0; seqTable[l].soundId != -1; l++) {
      if ((seqTable[l].soundId == seqId)) {
        num = l;
        break;
      }
    }

    if (num == -1)
      return;

    if (this._curMusicSeq == num)
      return;

    if (num != 0) {
      if (this._curMusicSeq && ((seqTable[this._curMusicSeq].transitionType == 4)
        || (seqTable[this._curMusicSeq].transitionType == 6))) {
        this._nextSeqToPlay = num;
        return;
      } else {
        this.playDigMusic(seqTable[num].name, seqTable[num], 0, true);
        this._nextSeqToPlay = 0;
        this._attributes[DIG_SEQ_OFFSET + num] = 1;
      }
    } else {
      if (this._nextSeqToPlay != 0) {
        this.playDigMusic(seqTable[this._nextSeqToPlay].name, seqTable[this._nextSeqToPlay], 0, true);
        this._attributes[DIG_SEQ_OFFSET + this._nextSeqToPlay] = 1;
        num = this._nextSeqToPlay;
        this._nextSeqToPlay = 0;
      } else {
        if (this._curMusicState != 0) {
          this.playDigMusic(stateTable[this._curMusicState].name, stateTable[this._curMusicState], this._curMusicState, true);
        } else {
          this.playDigMusic(null, stateTable[0], this._curMusicState, true);
        }

        num = 0;
      }
    }

    this._curMusicSeq = num;
  };

  P.setComiMusicState = function(stateId) {
    var l, num = -1;
    var demo = !!this._vm._demo;
    var table = T._comiStateMusicTable, demoTable = T._comiDemoStateMusicTable;

    if (stateId == 0)
      stateId = 1000;

    if (demo && stateId == 1000)
      stateId = 0;

    if (!demo) {
      for (l = 0; table[l].soundId != -1; l++) {
        if ((table[l].soundId == stateId)) {
          num = l;
          break;
        }
      }
    }

    if (num == -1 && !demo)
      return;

    if (!demo && this._curMusicState == num) {
      return;
    } else if (demo && this._curMusicState == stateId) {
      return;
    }

    if (this._curMusicSeq == 0) {
      if (demo) {
        if (this._curMusicSeq == 0) {
          if (stateId == 0)
            this.playComiDemoMusic(null, demoTable[0], stateId, false);
          else
            this.playComiDemoMusic(demoTable[stateId].name, demoTable[stateId], stateId, false);
        }
      } else {
        if (num == 0)
          this.playComiMusic(null, table[0], num, false);
        else
          this.playComiMusic(table[num].name, table[num], num, false);
      }
    }

    if (!demo) {
      this._curMusicState = num;
    } else {
      this._curMusicState = stateId;
    }
  };

  P.setComiMusicSequence = function(seqId) {
    var l, num = -1;
    var seqTable = T._comiSeqMusicTable, stateTable = T._comiStateMusicTable;

    if (seqId == 0)
      seqId = 2000;

    for (l = 0; seqTable[l].soundId != -1; l++) {
      if ((seqTable[l].soundId == seqId)) {
        num = l;
        break;
      }
    }

    if (num == -1)
      return;

    if (this._curMusicSeq == num)
      return;

    if (num != 0) {
      if (this._curMusicSeq && ((seqTable[this._curMusicSeq].transitionType == 4)
        || (seqTable[this._curMusicSeq].transitionType == 6))) {
        this._nextSeqToPlay = num;
        return;
      } else {
        this.playComiMusic(seqTable[num].name, seqTable[num], 0, true);
        this._nextSeqToPlay = 0;
      }
    } else {
      if (this._nextSeqToPlay != 0) {
        this.playComiMusic(seqTable[this._nextSeqToPlay].name, seqTable[this._nextSeqToPlay], 0, true);
        num = this._nextSeqToPlay;
        this._nextSeqToPlay = 0;
      } else {
        if (this._curMusicState != 0) {
          this.playComiMusic(stateTable[this._curMusicState].name, stateTable[this._curMusicState], this._curMusicState, true);
        } else {
          this.playComiMusic(null, stateTable[0], this._curMusicState, true);
        }
        num = 0;
      }
    }

    this._curMusicSeq = num;
  };

  P.playFtMusic = function(songName, transitionType, volume) {
    var oldSoundId = 0;
    var soundId, i, j;

    if (!this._spooledMusicEnabled)
      return;

    // Check for any music piece which is played as a SFX (without an associated stream)
    // and fade it out
    for (i = this.diMUSEGetNextSound(0); i; i = this.diMUSEGetNextSound(i)) {
      if (this.diMUSEGetParam(i, D.DIMUSE_P_GROUP) == D.DIMUSE_GROUP_MUSICEFF && !this.diMUSEGetParam(i, D.DIMUSE_P_SND_HAS_STREAM))
        this.diMUSEFadeParam(i, D.DIMUSE_P_VOLUME, 0, 200);
    }

    // Now grab the current standard music soundId: it will either be crossfaded by SwitchStream,
    // or faded out
    for (j = this.diMUSEGetNextSound(0); j; j = this.diMUSEGetNextSound(j)) {
      if (this.diMUSEGetParam(j, D.DIMUSE_P_GROUP) == D.DIMUSE_GROUP_MUSICEFF && this.diMUSEGetParam(j, D.DIMUSE_P_SND_HAS_STREAM))
        oldSoundId = j;
    }

    if (songName != null) {
      switch (transitionType) {
      case 0:
        // NULL transition, ignored
        return;
      case 1:
        soundId = this.getSoundIdByName(songName);

        if (this._filesHandler.openSound(soundId))
          return;

        if (!soundId) {
          // failed to retrieve soundId for sound
          break;
        }

        this.diMUSEStartSound(soundId, 126);

        this._filesHandler.closeSound(soundId);
        this.diMUSESetParam(soundId, D.DIMUSE_P_GROUP, D.DIMUSE_GROUP_MUSICEFF);
        this.diMUSESetParam(soundId, D.DIMUSE_P_VOLUME, volume);
        break;
      case 2:
      case 3:
        soundId = this.getSoundIdByName(songName);
        if (soundId)
          if (this._filesHandler.openSound(soundId))
            return;

        if (soundId) {
          if (oldSoundId) {
            if (oldSoundId != soundId || transitionType == 2) {
              this.diMUSESwitchStreamCrossfade(oldSoundId, soundId, this._ftCrossfadeBuffer, this._ftCrossfadeBuffer.length, 0);
            }

            // WORKAROUND for bug in the original: at the beginning of the game, going in
            // and out of the bar a couple of times breaks and temporarily stops the music
            // Here, we override the fade out, just like the remastered does
            if (oldSoundId == soundId && soundId == 622 && this.enhancementAudioChanges()) {
              this.diMUSEFadeParam(soundId, D.DIMUSE_P_VOLUME, volume, 200);
            }
          } else if (this.diMUSEStartStream(soundId, 126, D.DIMUSE_BUFFER_MUSIC)) {
            // failed to start the stream
          }

          this._filesHandler.closeSound(soundId);
          this.diMUSESetParam(soundId, D.DIMUSE_P_GROUP, D.DIMUSE_GROUP_MUSICEFF);
          this.diMUSESetParam(soundId, D.DIMUSE_P_VOLUME, volume);
        } else {
          // failed to retrieve soundId for sound
        }
        break;
      case 4:
        if (oldSoundId)
          this.diMUSEFadeParam(oldSoundId, D.DIMUSE_P_VOLUME, 0, 200);
        return;
      default:
        // bogus transition type, ignored
        return;
      }
    } else {
      if (oldSoundId)
        this.diMUSEFadeParam(oldSoundId, D.DIMUSE_P_VOLUME, 0, 200);
    }
  };

  // _vm->enhancementEnabled(kEnhAudioChanges): on unless the engine says otherwise
  // (ScummVM's default enhancement level includes it)
  P.enhancementAudioChanges = function() {
    var vm = this._vm;
    return typeof vm.enhancementEnabled == "function" ? !!vm.enhancementEnabled("kEnhAudioChanges") : true;
  };

  P.playDigMusic = function(songName, table, attribPos, sequence) {
    var hookId = 0;

    if (songName != null) {
      if ((this._attributes[DIG_SEQ_OFFSET + 38]) && (!this._attributes[DIG_SEQ_OFFSET + 41])) {
        if ((attribPos == 43) || (attribPos == 44))
          hookId = 3;
      }

      if ((this._attributes[DIG_SEQ_OFFSET + 46] != 0) && (this._attributes[DIG_SEQ_OFFSET + 48] == 0)) {
        if ((attribPos == 38) || (attribPos == 39))
          hookId = 3;
      }

      if ((this._attributes[DIG_SEQ_OFFSET + 53] != 0)) {
        if ((attribPos == 50) || (attribPos == 51))
          hookId = 3;
      }

      if ((attribPos != 0) && (hookId == 0)) {
        if (table.attribPos != 0)
          attribPos = table.attribPos;
        hookId = this._attributes[DIG_STATE_OFFSET + attribPos];
        if (table.hookId != 0) {
          if ((hookId != 0) && (table.hookId > 1)) {
            this._attributes[DIG_STATE_OFFSET + attribPos] = 2;
          } else {
            this._attributes[DIG_STATE_OFFSET + attribPos] = hookId + 1;
            if (table.hookId < hookId + 1)
              this._attributes[DIG_STATE_OFFSET + attribPos] = 1;
          }
        }
      }
    }

    var nextSoundId = 0;
    while (1) {
      nextSoundId = this.diMUSEGetNextSound(nextSoundId);
      if (!nextSoundId)
        break;

      // If a sound is found (and its stream is active), fade it out if it's a music track
      if (this.diMUSEGetParam(nextSoundId, D.DIMUSE_P_GROUP) == D.DIMUSE_GROUP_MUSICEFF && !this.diMUSEGetParam(nextSoundId, D.DIMUSE_P_SND_HAS_STREAM))
        this.diMUSEFadeParam(nextSoundId, D.DIMUSE_P_VOLUME, 0, 120);
    }

    var oldSoundId = 0;
    nextSoundId = 0;
    while (1) {
      nextSoundId = this.diMUSEGetNextSound(nextSoundId);
      if (!nextSoundId)
        break;

      if (this.diMUSEGetParam(nextSoundId, D.DIMUSE_P_SND_HAS_STREAM) && (this.diMUSEGetParam(nextSoundId, D.DIMUSE_P_STREAM_BUFID) == D.DIMUSE_BUFFER_MUSIC)) {
        oldSoundId = nextSoundId;
        break;
      }
    }

    if (songName == null) {
      if (oldSoundId)
        this.diMUSEFadeParam(oldSoundId, D.DIMUSE_P_VOLUME, 0, 120);
      return;
    }

    switch (table.transitionType) {
    case 0:
      // NULL transition, ignored
      break;
    case 1:
      if (this._filesHandler.openSound(table.soundId))
        return;

      if (table.soundId) {
        this.diMUSEStartSound(table.soundId, 126);
        this.diMUSESetParam(table.soundId, D.DIMUSE_P_VOLUME, 1);
        this.diMUSEFadeParam(table.soundId, D.DIMUSE_P_VOLUME, 127, 120);
        this._filesHandler.closeSound(table.soundId);
        this.diMUSESetParam(table.soundId, D.DIMUSE_P_GROUP, D.DIMUSE_GROUP_MUSICEFF);
      } else {
        // transition 1, empty soundId, ignored
      }

      break;
    case 2:
    case 3:
    case 4:
      if (this._filesHandler.openSound(table.soundId))
        return;

      if (!table.filename || table.soundId == 0) {
        if (oldSoundId)
          this.diMUSEFadeParam(oldSoundId, D.DIMUSE_P_VOLUME, 0, 60);
        return;
      }

      if (table.transitionType == 4) {
        this._stopSequenceFlag = 0;
        this.diMUSESetTrigger(table.soundId, s.MKTAG('_', 'e', 'n', 'd'), D.DIMUSE_C_SCRIPT_CALLBACK);
      }

      if (oldSoundId) {
        if (table.transitionType == 2) {
          this.diMUSESwitchStream(oldSoundId, table.soundId, 1800, 0, 0);
          this.diMUSESetParam(table.soundId, D.DIMUSE_P_VOLUME, 127);
          this.diMUSESetParam(table.soundId, D.DIMUSE_P_GROUP, D.DIMUSE_GROUP_MUSICEFF);
          this.diMUSESetHook(table.soundId, hookId);
          this.diMUSEProcessStreams();
          this.diMUSESetParam(table.soundId, D.DIMUSE_P_GROUP, D.DIMUSE_GROUP_MUSICEFF); // Repeated intentionally
          return;
        }

        if (oldSoundId != table.soundId) {
          if ((!sequence) && (table.attribPos != 0) &&
            (table.attribPos == T._digStateMusicTable[this._curMusicState].attribPos)) {
            this.diMUSESwitchStream(oldSoundId, table.soundId, 1800, 0, 1);
            this.diMUSESetParam(table.soundId, D.DIMUSE_P_VOLUME, 127);
            this.diMUSESetParam(table.soundId, D.DIMUSE_P_GROUP, D.DIMUSE_GROUP_MUSICEFF);
            this.diMUSEProcessStreams();
          } else {
            this.diMUSESwitchStream(oldSoundId, table.soundId, 1800, 0, 0);
            this.diMUSESetParam(table.soundId, D.DIMUSE_P_VOLUME, 127);
            this.diMUSESetParam(table.soundId, D.DIMUSE_P_GROUP, D.DIMUSE_GROUP_MUSICEFF);
            this.diMUSESetHook(table.soundId, hookId);
            this.diMUSEProcessStreams();
            this._filesHandler.closeSound(table.soundId);
            this.diMUSESetParam(table.soundId, D.DIMUSE_P_GROUP, D.DIMUSE_GROUP_MUSICEFF); // Repeated intentionally
          }
        }
      } else {
        this.diMUSEStartStream(table.soundId, 126, D.DIMUSE_BUFFER_MUSIC);
        this.diMUSESetParam(table.soundId, D.DIMUSE_P_VOLUME, 127);
        this.diMUSESetParam(table.soundId, D.DIMUSE_P_GROUP, D.DIMUSE_GROUP_MUSICEFF);
        this.diMUSESetHook(table.soundId, hookId);
      }
      this._filesHandler.closeSound(table.soundId);
      this.diMUSESetParam(table.soundId, D.DIMUSE_P_GROUP, D.DIMUSE_GROUP_MUSICEFF); // Repeated intentionally
      break;
    case 5:
      // no-op transition type (5), ignored
      break;
    case 6:
      this._stopSequenceFlag = 0;
      this.diMUSESetTrigger(D.DIMUSE_SMUSH_SOUNDID + D.DIMUSE_BUFFER_MUSIC, s.MKTAG('_', 'e', 'n', 'd'), D.DIMUSE_C_SCRIPT_CALLBACK);
      break;
    case 7:
      if (oldSoundId)
        this.diMUSEFadeParam(oldSoundId, D.DIMUSE_P_VOLUME, 0, 60);
      break;
    default:
      // bogus transition type, ignored
      break;
    }
  };

  P.playComiDemoMusic = function(songName, table, attribPos, sequence) {
    // This is a stripped down version of playDigMusic
    var hookId = 0;

    if (songName != null) {
      if (attribPos != 0) {
        if (table.attribPos != 0)
          attribPos = table.attribPos;
      }
    }

    var nextSoundId = 0;
    while (1) {
      nextSoundId = this.diMUSEGetNextSound(nextSoundId);
      if (!nextSoundId)
        break;

      // If a sound is found (and its stream is active), fade it out if it's a music track
      if (this.diMUSEGetParam(nextSoundId, D.DIMUSE_P_GROUP) == D.DIMUSE_GROUP_MUSICEFF && !this.diMUSEGetParam(nextSoundId, D.DIMUSE_P_SND_HAS_STREAM))
        this.diMUSEFadeParam(nextSoundId, D.DIMUSE_P_VOLUME, 0, 120);
    }

    var oldSoundId = 0;
    nextSoundId = 0;
    while (1) {
      nextSoundId = this.diMUSEGetNextSound(nextSoundId);
      if (!nextSoundId)
        break;

      if (this.diMUSEGetParam(nextSoundId, D.DIMUSE_P_SND_HAS_STREAM) && (this.diMUSEGetParam(nextSoundId, D.DIMUSE_P_STREAM_BUFID) == D.DIMUSE_BUFFER_MUSIC)) {
        oldSoundId = nextSoundId;
        break;
      }
    }

    if (songName == null) {
      if (oldSoundId)
        this.diMUSEFadeParam(oldSoundId, D.DIMUSE_P_VOLUME, 0, 120);
      return;
    }

    switch (table.transitionType) {
    case 3:
      if (this._filesHandler.openSound(table.soundId))
        return;

      if (!table.filename || table.soundId == 0) {
        if (oldSoundId)
          this.diMUSEFadeParam(oldSoundId, D.DIMUSE_P_VOLUME, 0, 60);
        return;
      }

      if (oldSoundId) {
        if (oldSoundId != table.soundId) {
          if ((!sequence) && (table.attribPos != 0) &&
            (table.attribPos == T._comiDemoStateMusicTable[this._curMusicState].attribPos)) {
            this.diMUSESwitchStream(oldSoundId, table.soundId, 1800, 0, 1);
            this.diMUSESetParam(table.soundId, D.DIMUSE_P_VOLUME, 127);
            this.diMUSESetParam(table.soundId, D.DIMUSE_P_GROUP, D.DIMUSE_GROUP_MUSICEFF);
            this.diMUSEProcessStreams();
          } else {
            this.diMUSESwitchStream(oldSoundId, table.soundId, 1800, 0, 0);
            this.diMUSESetParam(table.soundId, D.DIMUSE_P_VOLUME, 127);
            this.diMUSESetParam(table.soundId, D.DIMUSE_P_GROUP, D.DIMUSE_GROUP_MUSICEFF);
            this.diMUSESetHook(table.soundId, hookId);
            this.diMUSEProcessStreams();
            this._filesHandler.closeSound(table.soundId);
            this.diMUSESetParam(table.soundId, D.DIMUSE_P_GROUP, D.DIMUSE_GROUP_MUSICEFF); // Repeated intentionally
          }
        }
      } else {
        this.diMUSEStartStream(table.soundId, 126, D.DIMUSE_BUFFER_MUSIC);
        this.diMUSESetParam(table.soundId, D.DIMUSE_P_VOLUME, 127);
        this.diMUSESetParam(table.soundId, D.DIMUSE_P_GROUP, D.DIMUSE_GROUP_MUSICEFF);
        this.diMUSESetHook(table.soundId, hookId);
      }
      this._filesHandler.closeSound(table.soundId);
      this.diMUSESetParam(table.soundId, D.DIMUSE_P_GROUP, D.DIMUSE_GROUP_MUSICEFF); // Repeated intentionally
      break;
    default:
      // bogus or unused transition type, ignored
      break;
    }
  };

  P.playComiMusic = function(songName, table, attribPos, sequence) {
    var hookId = 0;
    var fadeDelay = 0;

    // This flag is not set in the original,
    // but since we're not using DirectSound and this is pretty much timing related
    // please see IMuseDigital::waveOutWrite() for more context...
    this._waveOutXorTrigger = 1;

    if ((songName != null) && (attribPos != 0)) {
      if (table.attribPos != 0)
        attribPos = table.attribPos;
      hookId = this._attributes[COMI_STATE_OFFSET + attribPos];

      if (table.hookId != 0) {
        if ((hookId != 0) && (table.hookId > 1)) {
          this._attributes[COMI_STATE_OFFSET + attribPos] = 2;
        } else {
          this._attributes[COMI_STATE_OFFSET + attribPos] = hookId + 1;
          if (table.hookId < hookId + 1)
            this._attributes[COMI_STATE_OFFSET + attribPos] = 1;
        }
      }
    }

    var nextSoundId = 0;
    while (1) {
      nextSoundId = this.diMUSEGetNextSound(nextSoundId);
      if (!nextSoundId)
        break;

      // If a sound is found (and its stream is active), fade it out if it's a music track
      if (this.diMUSEGetParam(nextSoundId, D.DIMUSE_P_GROUP) == D.DIMUSE_GROUP_MUSICEFF && !this.diMUSEGetParam(nextSoundId, D.DIMUSE_P_SND_HAS_STREAM))
        this.diMUSEFadeParam(nextSoundId, D.DIMUSE_P_VOLUME, 0, 120);
    }

    var oldSoundId = 0;
    nextSoundId = 0;
    while (1) {
      nextSoundId = this.diMUSEGetNextSound(nextSoundId);
      if (!nextSoundId)
        break;

      if (this.diMUSEGetParam(nextSoundId, D.DIMUSE_P_SND_HAS_STREAM) && (this.diMUSEGetParam(nextSoundId, D.DIMUSE_P_STREAM_BUFID) == D.DIMUSE_BUFFER_MUSIC)) {
        oldSoundId = nextSoundId;
        break;
      }
    }

    if (songName == null) {
      if (oldSoundId)
        this.diMUSEFadeParam(oldSoundId, D.DIMUSE_P_VOLUME, 0, 120);
      return;
    }

    switch (table.transitionType) {
    case 0:
      // NULL transition, ignored
      break;
    case 1:
      if (this._filesHandler.openSound(table.soundId))
        return;

      if (table.soundId) {
        this.diMUSEStartSound(table.soundId, 126);
        this.diMUSESetParam(table.soundId, D.DIMUSE_P_VOLUME, 1);
        this.diMUSEFadeParam(table.soundId, D.DIMUSE_P_VOLUME, 127, 120);
        this._filesHandler.closeSound(table.soundId);
        this.diMUSESetParam(table.soundId, D.DIMUSE_P_GROUP, D.DIMUSE_GROUP_MUSICEFF);
      } else {
        // transition 1, empty soundId, ignored
      }
      break;
    case 2:
    case 3:
    case 4:
    case 12:
      if (this._filesHandler.openSound(table.soundId))
        return;

      if (!table.filename || table.soundId == 0) {
        if (oldSoundId)
          this.diMUSEFadeParam(oldSoundId, D.DIMUSE_P_VOLUME, 0, 60);
        break;
      }

      if (table.transitionType == 4) {
        this._stopSequenceFlag = 0;
        this.diMUSESetTrigger(table.soundId, s.MKTAG('_', 'e', 'n', 'd'), D.DIMUSE_C_SCRIPT_CALLBACK);
      }

      if (oldSoundId) {
        fadeDelay = table.fadeOutDelay;
        if (!fadeDelay)
          fadeDelay = 1000;
        else
          fadeDelay = Math.trunc((fadeDelay * 100) / 6); // Set dimuse_table fade out time to millisecond scale

        if (table.transitionType == 2) {
          this.diMUSESwitchStream(oldSoundId, table.soundId, fadeDelay, 0, 0);
          this.diMUSESetParam(table.soundId, D.DIMUSE_P_VOLUME, 127);
          this.diMUSESetParam(table.soundId, D.DIMUSE_P_GROUP, D.DIMUSE_GROUP_MUSICEFF);
          this.diMUSESetHook(table.soundId, table.hookId);
          this.diMUSEProcessStreams();
        } else if (oldSoundId != table.soundId) {
          if ((!sequence) && (table.attribPos != 0) &&
            (table.attribPos == T._comiStateMusicTable[this._curMusicState].attribPos)) {

            // Starting new sound with same attribute as old sound

            this.diMUSESwitchStream(oldSoundId, table.soundId, fadeDelay, 0, 1);
            this.diMUSESetParam(table.soundId, D.DIMUSE_P_VOLUME, 127);
            this.diMUSESetParam(table.soundId, D.DIMUSE_P_GROUP, D.DIMUSE_GROUP_MUSICEFF);
            this.diMUSEProcessStreams();
          } else {
            switch (table.transitionType) {
            case 12:
              this.diMUSESetHook(oldSoundId, table.hookId);
              this.diMUSESetTrigger(oldSoundId, s.MKTAG('e', 'x', 'i', 't'), D.DIMUSE_C_SWITCH_STREAM, oldSoundId, table.soundId, fadeDelay, 1, 0);
              this.diMUSESetTrigger(oldSoundId, s.MKTAG('e', 'x', 'i', 't'), D.DIMUSE_C_SET_PARAM, table.soundId, D.DIMUSE_P_VOLUME, 127);
              this.diMUSESetTrigger(oldSoundId, s.MKTAG('e', 'x', 'i', 't'), D.DIMUSE_C_SET_PARAM, table.soundId, D.DIMUSE_P_GROUP, D.DIMUSE_GROUP_MUSICEFF);
              this.diMUSESetTrigger(oldSoundId, s.MKTAG('e', 'x', 'i', 't'), D.DIMUSE_C_SET_HOOK, table.soundId, hookId);
              this.diMUSEProcessStreams();
              break;
            default:
              this.diMUSESwitchStream(oldSoundId, table.soundId, fadeDelay, 0, 0);
              this.diMUSESetParam(table.soundId, D.DIMUSE_P_VOLUME, 127);
              this.diMUSESetParam(table.soundId, D.DIMUSE_P_GROUP, D.DIMUSE_GROUP_MUSICEFF);
              this.diMUSESetHook(table.soundId, hookId);
              this.diMUSEProcessStreams();
              break;
            }
          }
        }
      } else {
        this.diMUSEStartStream(table.soundId, 126, D.DIMUSE_BUFFER_MUSIC);
        this.diMUSESetParam(table.soundId, D.DIMUSE_P_VOLUME, 127);
        this.diMUSESetParam(table.soundId, D.DIMUSE_P_GROUP, D.DIMUSE_GROUP_MUSICEFF);
        this.diMUSESetHook(table.soundId, hookId);
      }
      this._filesHandler.closeSound(table.soundId);
      this.diMUSESetParam(table.soundId, D.DIMUSE_P_GROUP, D.DIMUSE_GROUP_MUSICEFF);
      break;
    case 5:
      // no-op transition type (5), ignored
      break;
    case 6:
      this._stopSequenceFlag = 0;
      this.diMUSESetTrigger(D.DIMUSE_SMUSH_SOUNDID + D.DIMUSE_BUFFER_MUSIC, s.MKTAG('_', 'e', 'n', 'd'), D.DIMUSE_C_SCRIPT_CALLBACK);
      break;
    case 7:
      if (oldSoundId)
        this.diMUSEFadeParam(oldSoundId, D.DIMUSE_P_VOLUME, 0, 60);
      break;
    case 8:
      if (oldSoundId)
        this.diMUSESetHook(oldSoundId, table.hookId);
      break;
    case 9:
      if (oldSoundId)
        this.diMUSESetHook(oldSoundId, table.hookId);
      this._stopSequenceFlag = 0;
      this.diMUSESetTrigger(oldSoundId, s.MKTAG('_', 'e', 'n', 'd'), D.DIMUSE_C_SCRIPT_CALLBACK);
      break;
    default:
      // bogus transition type, ignored
      break;
    }
  };
})();
