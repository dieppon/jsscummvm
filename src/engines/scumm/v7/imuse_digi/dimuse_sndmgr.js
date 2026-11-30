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
 * IMUSE_BUNDLE sounds (Dig and CoMI .bun files) each get a BundleMgr
 * (dimuse_bndmgr.js) on the bundle named for the game, opened through
 * vm.openBundleFile(name); the disk number and the bundle-loaded flags are
 * the game variables "currentdisk", "music_bundle_loaded" and
 * "voice_bundle_loaded" (vm.scummVar).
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
    // (guarded so Full Throttle still runs if dimuse_bndmgr.js and
    // dimuse_codecs.js are not loaded)
    this._cacheBundleDir = s.BundleDirCache ? new s.BundleDirCache(scumm) : null;
    if (s.DiMUSECodecs) s.DiMUSECodecs.initializeImcTables();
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

  // _vm->VAR(...) by the variable's name
  function VAR(vm, name, value) {
    return vm.scummVar ? vm.scummVar(name, value) | 0 : 0;
  }

  // openMusicBundle(SoundDesc *sound, int &disk): out.disk
  P.openMusicBundle = function(sound, out) {
    var result = false;
    var compressed = {isCompressed: false};

    sound.bundle = new s.BundleMgr(this._vm, this._cacheBundleDir);
    if (this._vm._game == "comi") {
      if (this._vm._demo) {
        result = sound.bundle.open("music.bun", compressed);
      } else {
        if (out.disk == -1)
          out.disk = VAR(this._vm, "currentdisk");
        var musicfile = "musdisk" + out.disk + ".bun";

        result = sound.bundle.open(musicfile, compressed);

        // FIXME: Shouldn't we only set _disk if result == true?
        this._disk = VAR(this._vm, "currentdisk") & 0xFF;
      }
    } else if (this._vm._game == "dig")
      result = sound.bundle.open("digmusic.bun", compressed);
    else
      log("iMUSE Digital: ImuseDigiSndMgr::openMusicBundle() Don't know which bundle file to load");

    VAR(this._vm, "music_bundle_loaded", result ? 1 : 0);

    return result;
  };

  // openVoiceBundle(SoundDesc *sound, int &disk): out.disk
  P.openVoiceBundle = function(sound, out) {
    var result = false;
    var compressed = {isCompressed: false};

    sound.bundle = new s.BundleMgr(this._vm, this._cacheBundleDir);
    if (this._vm._game == "comi") {
      if (this._vm._demo) {
        result = sound.bundle.open("voice.bun", compressed);
      } else {
        if (out.disk == -1)
          out.disk = VAR(this._vm, "currentdisk");
        var voxfile = "voxdisk" + out.disk + ".bun";

        result = sound.bundle.open(voxfile, compressed);

        // FIXME: Shouldn't we only set _disk if result == true?
        this._disk = VAR(this._vm, "currentdisk") & 0xFF;
      }
    } else if (this._vm._game == "dig")
      result = sound.bundle.open("digvoice.bun", compressed);
    else
      log("iMUSE Digital: ImuseDigiSndMgr::openVoiceBundle() Don't know which bundle file to load");

    VAR(this._vm, "voice_bundle_loaded", result ? 1 : 0);

    return result;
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

    var headerOutside = (this._vm._game == "comi") && !this._vm._demo;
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

      if (soundName.length) {
        out = {compFinal: null};
        if (sound.bundle.readFile(soundName, 0x2000, out, headerOutside) == 0 || out.compFinal == null) {
          this.closeSound(sound);
          return null;
        }
      }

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

    // delete soundDesc->bundle;
    if (soundDesc.bundle) soundDesc.bundle.close();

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
      // (the resource unlock is not needed)

      // delete soundDesc->bundle;
      if (soundDesc.bundle) soundDesc.bundle.close();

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
