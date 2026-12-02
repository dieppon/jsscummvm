/*
 * iMUSE Digital fades handler (ScummVM engines/scumm/imuse_digi/
 * dimuse_fades.h and dimuse_fades.cpp): moves a sound parameter (volume,
 * pan, ...) towards a value over a number of ticks.
 */
(function() {
  "use strict";

  var s = ScummVM.engines.SCUMM, D = s.DiMUSE;

  function IMuseDigiFadesHandler(engine) {
    this._engine = engine;
    this._fades = [];
    for (var l = 0; l < D.DIMUSE_MAX_FADES; l++) this._fades.push(s.dimuseNewFade());
    this._fadesOn = 0;
  }

  var P = IMuseDigiFadesHandler.prototype;

  P.init = function() {
    this.clearAllFades();
    return 0;
  };

  P.fadeParam = function(soundId, opcode, destinationValue, fadeLength) {
    if (!soundId || fadeLength < 0)
      return -5;

    if (opcode != D.DIMUSE_P_PRIORITY && opcode != D.DIMUSE_P_VOLUME && opcode != D.DIMUSE_P_PAN && opcode != D.DIMUSE_P_DETUNE && opcode != D.DIMUSE_P_UNKNOWN && opcode != 17)
      return -5;

    this.clearFadeStatus(soundId, opcode);

    if (!fadeLength) {
      if (opcode != D.DIMUSE_P_VOLUME || destinationValue) {
        this._engine.diMUSESetParam(soundId, opcode, destinationValue);
      } else {
        this._engine.diMUSEStopSound(soundId);
      }

      return 0;
    }

    for (var l = 0; l < D.DIMUSE_MAX_FADES; l++) {
      var fade = this._fades[l];
      if (!fade.status) {
        fade.sound = soundId;
        fade.param = opcode;
        fade.currentVal = this._engine.diMUSEGetParam(soundId, opcode);
        fade.length = fadeLength;
        fade.counter = fadeLength;
        fade.slope = Math.trunc((destinationValue - fade.currentVal) / fadeLength);
        fade.modOvfloCounter = 0;
        fade.status = 1;
        this._fadesOn = 1;

        if ((destinationValue - fade.currentVal) < 0) {
          fade.nudge = -1;
          fade.slopeMod = (-(destinationValue - fade.currentVal) % fadeLength);
        } else {
          fade.nudge = 1;
          fade.slopeMod = (destinationValue - fade.currentVal) % fadeLength;
        }

        return 0;
      }
    }

    return -6;
  };

  P.clearFadeStatus = function(soundId, opcode) {
    for (var l = 0; l < D.DIMUSE_MAX_FADES; l++) {
      if (this._fades[l].status
        && this._fades[l].sound == soundId
        && (this._fades[l].param == opcode || opcode == -1)) {
        this._fades[l].status = 0;
      }
    }
  };

  P.loop = function() {
    if (!this._fadesOn)
      return;

    this._fadesOn = 0;

    for (var l = 0; l < D.DIMUSE_MAX_FADES; l++) {
      var fade = this._fades[l];
      if (fade.status) {
        this._fadesOn = 1;
        if (--fade.counter == 0) {
          fade.status = 0;
        }

        var currentVolume = fade.currentVal + fade.slope;
        var currentSlopeMod = fade.modOvfloCounter + fade.slopeMod;
        fade.modOvfloCounter += fade.slopeMod;

        if (fade.length <= currentSlopeMod) {
          fade.modOvfloCounter = currentSlopeMod - fade.length;
          currentVolume += fade.nudge;
        }

        if (fade.currentVal != currentVolume) {
          fade.currentVal = currentVolume;

          if (!(fade.counter % 6)) {
            if ((fade.param != D.DIMUSE_P_VOLUME) || currentVolume) {
              this._engine.diMUSESetParam(fade.sound, fade.param, currentVolume);
            } else {
              this._engine.diMUSEStopSound(fade.sound);
            }
          }
        }
      }
    }
  };

  P.deinit = function() {
    this.clearAllFades();
  };

  P.saveLoad = function(ser) {
    s.dimuseSyncList(ser, "fades", this._fades, ["status", "sound", "param", "currentVal", "counter",
                                                 "length", "slope", "slopeMod", "modOvfloCounter", "nudge"]);
    if (!ser.saving)
      this._fadesOn = 1;
  };

  P.clearAllFades = function() {
    for (var l = 0; l < D.DIMUSE_MAX_FADES; l++) {
      this._fades[l].status = 0;
      this._fades[l].sound = 0;
      this._fades[l].param = 0;
      this._fades[l].currentVal = 0;
      this._fades[l].counter = 0;
      this._fades[l].length = 0;
      this._fades[l].slope = 0;
      this._fades[l].slopeMod = 0;
      this._fades[l].modOvfloCounter = 0;
      this._fades[l].nudge = 0;
    }

    this._fadesOn = 0;
  };

  s.IMuseDigiFadesHandler = IMuseDigiFadesHandler;
})();
