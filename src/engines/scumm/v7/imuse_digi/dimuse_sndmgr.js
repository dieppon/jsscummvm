/*
 * iMUSE Digital sound manager (ScummVM engines/scumm/imuse_digi/
 * dimuse_sndmgr.h and dimuse_sndmgr.cpp): a table of MAX_IMUSE_SOUNDS
 * SoundDesc slots (s.dimuseNewSoundDesc) holding the sounds iMUSE has open.
 *
 * IMUSE_RESOURCE sounds (Full Throttle, the Dig demo) point at the SCUMM
 * sound resource: resPtr is vm.getSoundResourceData(soundId), a Uint8Array
 * starting at the resource's 8-byte block header, and resSize is
 * vm.getSoundResourceSize(soundId) - 8, as in the C++.
 *
 * IMUSE_BUNDLE sounds (Dig and CoMI .bun files: BundleMgr, BundleDirCache)
 * are not ported yet: opening one logs and fails.
 */
(function() {
  "use strict";

  var s = ScummVM.engines.SCUMM, D = s.DiMUSE;

  function ImuseDigiSndMgr(scumm) {
    this._sounds = [];
    for (var l = 0; l < D.MAX_IMUSE_SOUNDS; l++) {
      this._sounds.push(s.dimuseNewSoundDesc());
    }
    this._vm = scumm;
    this._disk = 0;
    // BundleDirCache and BundleCodecs::initializeImcTables(): bundles not ported yet
    this._cacheBundleDir = null;
  }

  var P = ImuseDigiSndMgr.prototype;

  // memset(soundDesc, 0, sizeof(SoundDesc)), keeping the object (slots are
  // compared by identity)
  function clearSoundDesc(soundDesc) {
    var blank = s.dimuseNewSoundDesc();
    for (var k in blank) soundDesc[k] = blank[k];
  }

  P.allocSlot = function() {
    for (var l = 0; l < D.MAX_IMUSE_SOUNDS; l++) {
      if (!this._sounds[l].inUse) {
        this._sounds[l].inUse = true;
        this._sounds[l].scheduledForDealloc = false;
        return this._sounds[l];
      }
    }

    return null;
  };

  // openMusicBundle(SoundDesc *sound, int &disk): out.disk
  P.openMusicBundle = function(sound, out) {
    log("iMUSE Digital: bundles not supported yet");
    return false;
  };

  // openVoiceBundle(SoundDesc *sound, int &disk): out.disk
  P.openVoiceBundle = function(sound, out) {
    log("iMUSE Digital: bundles not supported yet");
    return false;
  };

  P.openSound = function(soundId, soundName, soundType, volGroupId, disk) {
    if (soundId < 0 || !soundType) {
      log("iMUSE Digital: ImuseDigiSndMgr::openSound() bad arguments (sound " + soundId + ", type " + soundType + ")");
      return null;
    }

    var sound = this.allocSlot();
    if (!sound) {
      log("iMUSE Digital: ImuseDigiSndMgr::openSound() can't alloc free sound slot");
      return null;
    }

    var result = false;
    var ptr = null;
    var out;

    soundName = soundName || "";

    switch (soundType) {
    case D.IMUSE_RESOURCE:
      // assert(soundName[0] == 0);	// Paranoia check

      ptr = this._vm.getSoundResourceData(soundId);
      if (ptr == null) {
        this.closeSound(sound);
        return null;
      }
      sound.resPtr = ptr;
      sound.resSize = this._vm.getSoundResourceSize(soundId) - 8;
      break;
    case D.IMUSE_BUNDLE:
      out = {disk: disk};
      if (volGroupId == D.IMUSE_VOLGRP_VOICE)
        result = this.openVoiceBundle(sound, out);
      else if (volGroupId == D.IMUSE_VOLGRP_MUSIC)
        result = this.openMusicBundle(sound, out);
      else
        log("iMUSE Digital: ImuseDigiSndMgr::openSound() Don't know how load sound: " + soundId);
      if (!result) {
        this.closeSound(sound);
        return null;
      }

      // Reading the first 0x2000 bytes of soundName from the bundle goes here
      // (sound->bundle->readFile()), once bundles are ported

      sound.resPtr = null;
      break;
    default:
      log("iMUSE Digital: ImuseDigiSndMgr::openSound() Unknown soundType " + soundType + " (trying to load sound " + soundId + ")");
      this.closeSound(sound);
      return null;
    }

    sound.name = soundName.substring(0, 14);
    sound.soundId = (soundId << 16) >> 16; // int16

    return sound;
  };

  P.closeSound = function(soundDesc) {
    // Check if there's an actual sound to close...
    if (!this.checkForProperHandle(soundDesc))
      return;

    // (the resource unlock that follows here in the C++ is not needed)

    // delete soundDesc->bundle; (bundles not ported yet)

    clearSoundDesc(soundDesc);
  };

  P.findSoundById = function(soundId) {
    var soundDesc = null;
    for (var i = 0; i < D.MAX_IMUSE_SOUNDS; i++) {
      if (this._sounds[i].soundId == soundId) {
        soundDesc = this._sounds[i];
        break;
      }
    }
    return soundDesc;
  };

  P.getSounds = function() {
    return this._sounds;
  };

  P.scheduleSoundForDeallocation = function(soundId) {
    var soundDesc = null;
    for (var i = 0; i < D.MAX_IMUSE_SOUNDS; i++) {
      if (this._sounds[i].soundId == soundId) {
        soundDesc = this._sounds[i];
      }
    }

    // Check if there's an actual sound to deallocate...
    if (!this.checkForProperHandle(soundDesc))
      return;

    soundDesc.scheduledForDealloc = true;
  };

  P.closeSoundById = function(soundId) {
    var soundDesc = null;
    for (var i = 0; i < D.MAX_IMUSE_SOUNDS; i++) {
      if (this._sounds[i].soundId == soundId) {
        soundDesc = this._sounds[i];
      }
    }

    if (soundDesc) {
      // (resource unlock and delete soundDesc->bundle not needed / not ported)
      clearSoundDesc(soundDesc);
    }
  };

  P.checkForProperHandle = function(soundDesc) {
    if (!soundDesc)
      return false;
    for (var l = 0; l < D.MAX_IMUSE_SOUNDS; l++) {
      if (soundDesc === this._sounds[l])
        return true;
    }
    return false;
  };

  s.ImuseDigiSndMgr = ImuseDigiSndMgr;
})();
