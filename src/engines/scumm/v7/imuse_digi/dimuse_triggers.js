/*
 * iMUSE Digital triggers handler (ScummVM engines/scumm/imuse_digi/
 * dimuse_triggers.h and dimuse_triggers.cpp): commands run when a sound
 * reaches a marker, and commands deferred by a number of ticks.
 *
 * Markers (C++ char *) are JS strings; a null marker is the empty marker "".
 * The text handed to cmdsHandleCmd as its uint8 *ptr is that string too.
 */
(function() {
  "use strict";

  var s = ScummVM.engines.SCUMM, D = s.DiMUSE;

  function IMuseDigiTriggersHandler(engine) {
    var l;
    this._engine = engine;
    this._trigs = [];
    for (l = 0; l < D.DIMUSE_MAX_TRIGGERS; l++) this._trigs.push(s.dimuseNewTrigger());
    this._defers = [];
    for (l = 0; l < D.DIMUSE_MAX_DEFERS; l++) this._defers.push(s.dimuseNewDefer());
    this._defersOn = 0;
    this._midProcessing = 0;
    this._textBuffer = "";
    this._emptyMarker = "";
  }

  var P = IMuseDigiTriggersHandler.prototype;

  P.init = function() {
    return this.clearAllTriggers();
  };

  P.deinit = function() {
    return this.clearAllTriggers();
  };

  P.clearAllTriggers = function() {
    var l;
    for (l = 0; l < D.DIMUSE_MAX_TRIGGERS; l++) {
      this._trigs[l].sound = 0;
      this._trigs[l].text = "";
      this._trigs[l].opcode = 0;
      this._trigs[l].a = 0;
      this._trigs[l].b = 0;
      this._trigs[l].c = 0;
      this._trigs[l].d = 0;
      this._trigs[l].e = 0;
      this._trigs[l].f = 0;
      this._trigs[l].g = 0;
      this._trigs[l].h = 0;
      this._trigs[l].i = 0;
      this._trigs[l].j = 0;
      this._trigs[l].clearLater = 0;
    }

    for (l = 0; l < D.DIMUSE_MAX_DEFERS; l++) {
      this._defers[l].counter = 0;
      this._defers[l].opcode = 0;
      this._defers[l].a = 0;
      this._defers[l].b = 0;
      this._defers[l].c = 0;
      this._defers[l].d = 0;
      this._defers[l].e = 0;
      this._defers[l].f = 0;
      this._defers[l].g = 0;
      this._defers[l].h = 0;
      this._defers[l].i = 0;
      this._defers[l].j = 0;
    }

    this._defersOn = 0;
    this._midProcessing = 0;
    return 0;
  };

  P.saveLoad = function(ser) {
    var args = ["opcode", "a", "b", "c", "d", "e", "f", "g", "h", "i", "j"];
    s.dimuseSyncList(ser, "trigs", this._trigs, ["sound", "text", "clearLater"].concat(args));
    s.dimuseSyncList(ser, "defers", this._defers, ["counter"].concat(args));
    if (!ser.saving)
      this._defersOn = 1;
  };

  P.setTrigger = function(soundId, marker, opcode, d, e, f, g, h, i, j, k, l, m, n) {
    if (soundId == 0) {
      return -5;
    }

    if (marker == null) {
      marker = this._emptyMarker;
    }

    if (marker.length >= 256) {
      return -5;
    }

    for (var index = 0; index < D.DIMUSE_MAX_TRIGGERS; index++) {
      if (this._trigs[index].sound == 0) {
        this._trigs[index].sound = soundId;
        this._trigs[index].clearLater = 0;
        this._trigs[index].opcode = opcode;
        this._trigs[index].text = marker;
        this._trigs[index].a = d;
        this._trigs[index].b = e;
        this._trigs[index].c = f;
        this._trigs[index].d = g;
        this._trigs[index].e = h;
        this._trigs[index].f = i;
        this._trigs[index].g = j;
        this._trigs[index].h = k;
        this._trigs[index].i = l;
        this._trigs[index].j = m;

        return 0;
      }
    }

    return -6;
  };

  P.checkTrigger = function(soundId, marker, opcode) {
    var r = 0;
    if (marker == null) marker = this._emptyMarker;
    for (var l = 0; l < D.DIMUSE_MAX_TRIGGERS; l++) {
      if (this._trigs[l].sound != 0) {
        if (soundId == -1 || this._trigs[l].sound == soundId) {
          if (marker === this._emptyMarker || marker === this._trigs[l].text) {
            if (opcode == -1 || this._trigs[l].opcode == opcode)
              r++;
          }
        }
      }
    }

    return r;
  };

  P.clearTrigger = function(soundId, marker, opcode) {
    if (marker == null) marker = this._emptyMarker;
    for (var l = 0; l < D.DIMUSE_MAX_TRIGGERS; l++) {
      if ((this._trigs[l].sound != 0) && (soundId == -1 || this._trigs[l].sound == soundId) &&
          (marker === this._emptyMarker || marker === this._trigs[l].text) &&
          (opcode == -1 || this._trigs[l].opcode == opcode)) {

        if (this._midProcessing) {
          this._trigs[l].clearLater = 1;
        } else {
          this._trigs[l].sound = 0;
        }
      }
    }
    return 0;
  };

  P.processTriggers = function(soundId, marker) {
    var textBuffer;
    var l, t;

    if (marker == null) marker = this._emptyMarker;
    if (marker.length >= 256) {
      return;
    }

    this._textBuffer = marker;
    this._midProcessing++;
    for (l = 0; l < D.DIMUSE_MAX_TRIGGERS; l++) {
      t = this._trigs[l];
      if (!t.sound || t.sound != soundId || (t.text.length && this._textBuffer !== t.text)) {
        continue;
      }

      // Save the string into our local buffer for later
      textBuffer = this._textBuffer;

      t.sound = 0;

      if (t.opcode == D.DIMUSE_C_SCRIPT_CALLBACK) {
        // Call the script callback (a function which sets _stoppingSequence to 1)
        this._engine.scriptTriggerCallback(this._textBuffer);
      } else {
        if (t.opcode < 30) {
          // Execute a command
          this._engine.cmdsHandleCmd(t.opcode, textBuffer,
            t.a, t.b,
            t.c, t.d,
            t.e, t.f,
            t.g, t.h,
            t.i, t.j);
        }
      }

      // Restore the global textBuffer
      this._textBuffer = textBuffer;
    }
    if (--this._midProcessing == 0) {
      for (l = 0; l < D.DIMUSE_MAX_TRIGGERS; l++) {
        if (this._trigs[l].clearLater) {
          this._trigs[l].sound = 0;
        }
      }
    }
  };

  P.deferCommand = function(count, opcode, c, d, e, f, g, h, i, j, k, l, m, n) {
    if (!count) {
      return -5;
    }

    for (var index = 0; index < D.DIMUSE_MAX_DEFERS; index++) {
      if (!this._defers[index].counter) {
        this._defers[index].counter = count;
        this._defers[index].opcode = opcode;
        this._defers[index].a = c;
        this._defers[index].b = d;
        this._defers[index].c = e;
        this._defers[index].d = f;
        this._defers[index].e = g;
        this._defers[index].f = h;
        this._defers[index].g = i;
        this._defers[index].h = j;
        this._defers[index].i = k;
        this._defers[index].j = l;
        this._defersOn = 1;
        return 0;
      }
    }
    return -6;
  };

  P.loop = function() {
    if (!this._defersOn)
      return;

    this._defersOn = 0;
    for (var l = 0; l < D.DIMUSE_MAX_DEFERS; l++) {
      if (this._defers[l].counter == 0)
        continue;

      this._defersOn = 1;
      this._defers[l].counter--;

      if (this._defers[l].counter == 1) {
        // As in ScummVM, the command run is read from _trigs[l], not _defers[l]
        if (this._defers[l].opcode == D.DIMUSE_C_SCRIPT_CALLBACK) {
          this._engine.scriptTriggerCallback(this._trigs[l].text);
        } else {
          if (this._defers[l].opcode < 30) {
            this._engine.cmdsHandleCmd(this._trigs[l].opcode, null,
              this._trigs[l].a, this._trigs[l].b,
              this._trigs[l].c, this._trigs[l].d,
              this._trigs[l].e, this._trigs[l].f,
              this._trigs[l].g, this._trigs[l].h,
              this._trigs[l].i, this._trigs[l].j);
          }
        }
      }
    }
  };

  P.countPendingSounds = function(soundId) {
    var r = 0, l, opcode;
    for (l = 0; l < D.DIMUSE_MAX_TRIGGERS; l++) {
      if (!this._trigs[l].sound)
        continue;

      opcode = this._trigs[l].opcode;
      if ((opcode == D.DIMUSE_C_START_SND && this._trigs[l].a == soundId) ||
        (opcode == D.DIMUSE_C_SWITCH_STREAM && this._trigs[l].b == soundId)) {
        r++;
      }
    }

    for (l = 0; l < D.DIMUSE_MAX_DEFERS; l++) {
      if (!this._defers[l].counter)
        continue;

      opcode = this._defers[l].opcode;
      if ((opcode == D.DIMUSE_C_START_SND && this._defers[l].a == soundId) ||
        (opcode == D.DIMUSE_C_SWITCH_STREAM && this._defers[l].b == soundId)) {
        r++;
      }
    }

    return r;
  };

  s.IMuseDigiTriggersHandler = IMuseDigiTriggersHandler;
})();
