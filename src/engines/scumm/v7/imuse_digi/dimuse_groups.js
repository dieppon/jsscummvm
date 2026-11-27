/*
 * iMUSE Digital groups handler (ScummVM engines/scumm/imuse_digi/
 * dimuse_groups.h and dimuse_groups.cpp): the volume of each sound group
 * (SFX, speech, music, ...), group 0 being the master volume.
 */
(function() {
  "use strict";

  var s = ScummVM.engines.SCUMM, D = s.DiMUSE;

  function IMuseDigiGroupsHandler(engine) {
    this._engine = engine;
    this._effVols = new Int32Array(D.DIMUSE_MAX_GROUPS);
    this._vols = new Int32Array(D.DIMUSE_MAX_GROUPS);
  }

  var P = IMuseDigiGroupsHandler.prototype;

  P.init = function() {
    for (var i = 0; i < D.DIMUSE_MAX_GROUPS; i++) {
      this._effVols[i] = 127;
      this._vols[i] = 127;
    }
    return 0;
  };

  P.setGroupVol = function(id, volume) {
    var l;

    if (id >= D.DIMUSE_MAX_GROUPS) {
      return -5;
    }

    if (volume == -1) {
      return this._vols[id];
    }

    if (volume > 127)
      return -5;

    if (id) {
      this._vols[id] = volume;
      this._effVols[id] = Math.trunc((this._vols[0] * (volume + 1)) / 128);
    } else {
      this._effVols[0] = volume;
      this._vols[0] = volume;

      for (l = 1; l < D.DIMUSE_MAX_GROUPS; l++) {
        this._effVols[l] = Math.trunc((volume * (this._vols[l] + 1)) / 128);
      }
    }

    this._engine.diMUSEUpdateGroupVolumes();
    return this._vols[id];
  };

  P.getGroupVol = function(id) {
    if (id >= D.DIMUSE_MAX_GROUPS) {
      return -5;
    }

    return this._effVols[id];
  };

  s.IMuseDigiGroupsHandler = IMuseDigiGroupsHandler;
})();
