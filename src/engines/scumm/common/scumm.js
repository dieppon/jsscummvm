var PARAM_1 = 0x80, PARAM_2 = 0x40, PARAM_3 = 0x20;

// mouse button state, from input.cpp / scumm.h
var MBS_LEFT_CLICK = 0x8000, MBS_RIGHT_CLICK = 0x4000, MBS_MAX_KEY = 0x0200,
    MBS_MOUSE_MASK = MBS_LEFT_CLICK | MBS_RIGHT_CLICK,
    MS_DOWN = 1, MS_CLICKED = 2;

// object.h: where an object is, and what owns one in the room
var OF_OWNER_ROOM = 0x0F, kObjectClassUntouchable = 32,
    WIO_NOT_FOUND = -1, WIO_INVENTORY = 0, WIO_ROOM = 1, WIO_FLOBJECT = 3;

// verbs.h: verb kinds, and the area a click happened in, passed to the
// verb script
var kTextVerbType = 0, kImageVerbType = 1,
    kVerbClickArea = 1, kSceneClickArea = 2, kInventoryClickArea = 3,
    kKeyClickArea = 4, kSentenceClickArea = 5;

// script.h: how many sentences can be queued
var NUM_SENTENCE = 6;

(function(){
  var _system = ScummVM.system, Point = _system.Point;

  ScummVM.engines.SCUMM = {
    _screenWidth: 320,
    _screenHeight: 200,
    _engineStartTime: 0,
    _files: [],
    _file: null,
    _filenames: {},
    _fileOffset: 0,
    _game: "",
    _roomoffs: {},
    _roomno: {},
    _roomResource: 0,
    _lastLoadedRoom: -1,
    _nums: {},
    _objs: [],
    _inventory: [],
    _newNames: [],
    _egoPositioned: false,
    _objectRoomTable: [],
    _objectOwnerTable: [],
    _objectStateTable: [],
    _classData: [],
    _bootParam: 0,
    _scummVars: [],
    _scummStackPos: 0,
    _bitVars: [],
    _vm: null,
    _vmstack: [],
    _currentScript: 0xFF,
    _currentRoom: 0,
    _numObjectsInRoom: 0,
    _scriptPointer: null,
    _scriptOrgPointer: null,
    _lastCodePointer: null,
    _res: null,
    _vars: {},
    _verbs: [],
    _opcodes: {},
    _scriptFile: null,
    _dumpScripts: false,
    _completeScreenRedraw: true,
    _shouldQuit: false,
    _timer: 0,
    _virtscreens: [],
    _resultVarNumber: 0,
    _string: [],
    _textLayer: [],
    _actorToPrintStrFor: 0,
    _roomPalette: [],
    _currentPalette: [],
    _palDirtyMin: 0,
    _palDirtyMax: 0,
    _haveMsg: 0,
    _haveActorSpeechMsg: false,
    _digiSndMode: 0,
    _talkDelay: 0,
    _useTalkAnims: false,
    _defaultTalkDelay: 0,
    _curPalIndex: 0,
    _resourceHeaderSize: 8,
    _resourceLastSearchSize: 0,
    _resourceLastSearchBuf: null,
    _gdi: null,
    _gfx: {ENCD: 0, EXCD:0, EPAL:0, CLUT:0, PALS:0},
    _drawObjectQue: [],
    _blastObjectQueue: [],
    _debugMode: 0,
    _debug: false,
    _screenStartStrip: 0,
    _screenEndStrip: 0,
    _localScriptOffsets: [],
    _skipDrawObject: false,
    _texts: [],
    _charsetData: [],
    _charsetColorMap: [],
    _charset: null,
    _curCharset: 1,
    _actors: [],
    _sortedActors: [],
    _keyQueue: [],
    _paused: false,
    // input.cpp: _mouse is in screen coords, _virtualMouse is offset by the
    // main virtual screen's scroll and topline. msDown/msClicked mirror
    // ScummVM's left/right button state machine.
    _mouse: {x: 0, y: 0},
    _virtualMouse: {x: 0, y: 0},
    _leftBtnPressed: 0,
    _rightBtnPressed: 0,
    _mouseAndKeyboardStat: 0,
    _userPut: 0,
    // sentence queue (script.cpp). doSentence pushes, checkAndRunSentenceScript
    // pops one per frame and hands it to VAR_SENTENCE_SCRIPT.
    _sentence: [],
    _sentenceNum: 0,
    _cursorState: 0,
    _cursorAnimate: 1,
    _cursorAnimateIndex: 0,
    _currentCursor: 0,
    _camera: {cur: Point(0,0), dest: Point(0,0), accel: Point(0,0), last: Point(0,0), follows: 0, mode: "normal", movingToActor:false, leftTrigger: 10, rightTrigger: 30},
    // game: its ScummVM id; version: its SCUMM version, which picks the
    // opcodes its scripts run (script_v5.js and so on)
    init: function(game, version) {
      this._game = game;
      this._version = version || 5;
      // scumm.cpp: v8 is 640x480, every game before it 320x200
      this._screenWidth = this._version >= 8 ? 640 : 320;
      this._screenHeight = this._version >= 8 ? 480 : 200;
      this.applyVersion(this._version);
      // scumm.cpp: "owned by the room" is 0xFF from v7 on, 0x0F before
      OF_OWNER_ROOM = this._version >= 7 ? 0xFF : 0x0F;
      // v7 runs v6's opcodes: ScummVM keeps its differences inside them;
      // v8 has its own table (script_v8.js)
      this._opcodes = this._opcodeTables[this._version] || (this._version == 7 && this._opcodeTables[6]);
      if(!this._opcodes) error("SCUMM v" + this._version + " games are not supported yet");
      // ScummVM: Fate of Atlantis is booted with -7873, which takes it past
      // its copy protection (the floppy version's stone disk)
      this._bootParam = game == "atlantis" ? -7873 : 0;
      // ScummVM: Sam & Max booted with -1 skips loading its sounds first
      if (game == "samnmax") this._bootParam = -1;
      this.initGraphics();
    },
    setFile: function(file_no, filename, data, encByte) {
      var stream = new ScummVM.Stream(data, filename);
      stream.encByte = encByte === undefined ? 0x69 : encByte;
      this._files[file_no] = stream;
      this._filenames[filename] = file_no;
    },
    // A version's file registers its methods here (applyVersion)
    defineVersion: function(name, methods) {
      var all = this._versionMethods || (this._versionMethods = {}), k;
      all[name] = all[name] || {};
      for (k in methods) all[name][k] = methods[k];
    },
    // Like ScummVM's engine classes, an older SCUMM version is the v5 engine
    // with some of its methods replaced: ScummEngine_v4 over v5, v3 over v4,
    // v3old over v3, v2 over v3old. Each version's file adds its methods with
    // defineVersion; this puts in the ones for `version`, after putting back
    // the v5 ones a previous game may have replaced.
    applyVersion: function(version) {
      var t = this, chain = {2: ["4", "3", "3old", "2"], 3: ["4", "3"], 4: ["4"], 6: ["6"], 7: ["6", "7"], 8: ["6", "7", "8"]}[version] || [],
          base = t._baseMethods || (t._baseMethods = {}), k, i, over;
      for (k in base) t[k] = base[k];
      for (i = 0; i < chain.length; i++) {
        over = (t._versionMethods || {})[chain[i]] || {};
        for (k in over) {
          if (!(k in base)) base[k] = t[k];
          t[k] = over[k];
        }
      }
      t._files = [];
      t._filenames = {};
      // a renderer for the previous game's font goes with it
      t._charset = null;
    },
    go: function() {
      var t = this;
      _system.loadGameFiles(this._game, [0, 1], function() {
          t.launch();
      });
    },
    launch: function() {
      var t = this;
      if(t._files.length > 1) {
        var diff = 0, delta = 0;

        t._file = t.indexFile();
        t._engineStartTime = _system.getMillis() / 1000;
        t._res = new t.ResourceManager(t);

        t.setupScumm();
        t.readIndexFile();
        t.resetScumm();
        t.resetScummVars();
        t.runBootscript();

        // scumm.cpp's main loop: wait VAR_TIMER_NEXT jiffies (1/60 s), run
        // a frame, repeat. The script sets the pace -- this used to run a
        // fixed 12 frames a second whatever it asked for, so delays, walking
        // and talk timing were all off unless it happened to ask for 5.
        // Waits are measured from when the last one was due, not from now,
        // so a slow frame does not make the game drift (_lastWaitTime).
        t._lastWaitTime = _system.getMillis();
        var tick = function() {
          var delta = t.scummVar("timer_next"), target;
          if(!(delta >= 1)) delta = 1;
          // Monkey Island 2's code wheel goes by unseen, as fast as it runs
          if(t.inCopyProtection()) t._lastWaitTime = _system.getMillis() - delta * 1000 / 60;
          target = t._lastWaitTime + delta * 1000 / 60;
          t._timer = window.setTimeout(function() {
            var now = _system.getMillis();
            if(t._shouldQuit) return;
            // fell far behind (a background tab): start counting afresh
            t._lastWaitTime = now > target + 100 ? now : target;
            try {
              t.loop(delta);
            } finally {
              if(!t._shouldQuit) tick();
            }
          }, Math.max(0, target - _system.getMillis()));
        };
        tick();
      }
    },
    waitForTimer: function(ticks, callback) {
      window.setTimeout(callback, ticks);
    },
    loop: function(delta) {
      var t = ScummVM.engines.SCUMM;

      // A room transition is playing, the save menu is open, or a CD track
      // is being fetched (sound.js loadCDTrack): the game waits
      // or a SMUSH movie is playing (v7/smush.js)
      if(t._effectBusy || t._menuOpen || t._cdHold || t._smushActive) return;

      // Paused: only watch for the key that ends it
      if(t._paused) {
        t.processInput();
        return;
      }

      // scumm.cpp: v7 empties its queue of strings at the start of a frame
      if(t.removeBlastTexts) t.removeBlastTexts();

      t.scummVar("timer", delta);
      t.scummVar("timer_total", t.scummVar("timer_total") + delta);

      t.scummVar("tmr_1", t.scummVar("tmr_1") + delta);
      t.scummVar("tmr_2", t.scummVar("tmr_2") + delta);
      t.scummVar("tmr_3", t.scummVar("tmr_3") + delta);

      // VAR_MUSIC_TIMER is the CD timer: frames since the current CD track
      // started, whether or not there is audio for it
      t.updateMusicTimer(delta);

      if(delta > 15)
        delta = 15;

      t.decreaseScriptDelay(delta);

      // Speech runs on game time; displayDialog moves on to the next part of
      // the message, or ends it, once this reaches 0
      t._talkDelay -= delta;
      if(t._talkDelay < 0) t._talkDelay = 0;

      // scumm.cpp: v7 reads the input at the end of the frame, after
      // drawing, so a click reaches the scripts a frame later than in v6
      if(t._version < 7) this.processInput();
      t.updateScummVars();
      if(t._completeScreenRedraw) {
        // Draw Verbs
        t._completeScreenRedraw = false;
        t._fullRedraw = true;
      }

      t.runAllScripts();
      if(t._version < 7) t.checkExecVerbs();
      t.checkAndRunSentenceScript();

      if(t.shouldQuit()) {
        window.clearTimeout(t._timer);
        return;
      }

      // v1/v2: the engine's own interface follows the pointer and the
      // inventory (handleMouseOver, script_v2.js)
      if(t.handleMouseOver) {
        t.handleMouseOver(t._lastEgo !== undefined && t._lastEgo != t.scummVar("ego"));
        t._lastEgo = t.scummVar("ego");
      }

      if(t._currentRoom == 0) {
        t.displayDialog();
        t.drawDirtyScreenParts();
      } else {
        t.walkActors();
        t.moveCamera();
        t.updateObjectStates();
        t.displayDialog();
        if(t._bgNeedsRedraw || t._fullRedraw)
          t.redrawBGAreas();
        t.processDrawQueue();

        t.resetActorBgs();
        t.processActors();

        t._fullRedraw = false;

        if(t.scummVar("main_script")) {
          t.runScript(t.scummVar("main_script"), 0, 0, 0);
        }

        // scummLoop_handleEffects: colour cycling, palette fades, and the
        // room transition a scene change asked for
        t.handleEffects();
        t._shakePos = t.shakeOffset();

        t.updatePalette();
        t.drawDirtyScreenParts();

        // scumm.cpp: v5 plays costume sounds after drawing
        t.playActorSounds();
      }

      // scummLoop_handleSound: the sounds the scripts started this frame
      t.processSound();
      // ScummEngine_v7::scummLoop_handleSound
      if (t._imuseDigital) {
        t._imuseDigital.flushTracks();
        t._imuseDigital.refreshScripts();
      }
      // the movies' speech and other channels follow the voice mode
      if (t._version >= 7 && t.smushPlayer) {
        t.smushPlayer().setChanFlag(0, t.scummVar("voice_mode") != 0);
        t.smushPlayer().setChanFlag(2, t.scummVar("voice_mode") != 2);
      }

      // scumm.cpp sets this at the very end of the frame; everything that
      // asks "did the camera move?" during the frame compares against it
      t._camera.last.x = t._camera.cur.x;
      t._camera.last.y = t._camera.cur.y;

      if(t._version >= 7) {
        t.processInput();
        t.checkExecVerbs();
      }
    },
    updateScummVars: function() {
      var t = this;
      t.scummVar("have_msg", t._haveMsg);
      t.scummVar("virt_mouse_x", t._virtualMouse.x);
      t.scummVar("virt_mouse_y", t._virtualMouse.y);
      t.scummVar("mouse_x", t._mouse.x);
      t.scummVar("mouse_y", t._mouse.y);
      t.scummVar("camera_pos_x", t._camera.cur.x);
    },
    shouldQuit: function() {
      var t = ScummVM.engines.SCUMM;
      if(t._shouldQuit) return true;
      return false;
    },
    // Monkey Island 2's copy protection (room 108, the code wheel's
    // "Recipe for worms"): any answer passes, as readVar gives the right one
    // for the one typed (script.js, ScummVM's own way past it), so the
    // player never sees it: while it is up (var 490 holds the answer once
    // it has gone in) the game runs flat out and is not shown, a key goes
    // to the screen's first part (script 132) that waits for one, and once
    // the recipe takes keys (its input script, 131) 19 and 84 and Enter go
    // in, a key every few frames and never the same twice running (it drops
    // a repeat), again if one went astray. The difficulty choice after it
    // is the player's.
    inCopyProtection: function() {
      return this._game == "monkey2" && this._currentRoom == 108 && !this._scummVars[490];
    },
    answerCopyProtection: function() {
      var t = this, cp = t._copyAnswer, key;
      if (!t.inCopyProtection()) { t._copyAnswer = null; return; }
      if (!cp) cp = t._copyAnswer = {wait: 0, i: 0};
      if (t._keyQueue.length || cp.wait-- > 0) return;
      // before the recipe, the screen waits for a key (its script 132)
      if (t.scummVar("verb_script") == 132) {
        t._keyQueue.push({code: "Digit1", ascii: 49});
        cp.wait = 30;
        return;
      }
      if (t.scummVar("verb_script") != 131) return;
      key = ["1", "9", "8", "4", "Enter", "", "Backspace", "Backspace", "Backspace", "Backspace"][cp.i];
      cp.i = (cp.i + 1) % 10;
      cp.wait = key ? 4 : 30;
      if (key == "Enter") t._keyQueue.push({code: "Enter", ascii: 13});
      else if (key == "Backspace") t._keyQueue.push({code: "Backspace", ascii: 8});
      else if (key) t._keyQueue.push({code: "Digit" + key, ascii: key.charCodeAt(0)});
    },
    processInput: function() {
      var t = this, vs, key;
      t.answerCopyProtection();
      key = t._keyQueue.shift() || null;

      // clip the pointer, then derive the virtual (room-space) position
      if(t._mouse.x < 0) t._mouse.x = 0;
      if(t._mouse.x > t._screenWidth - 1) t._mouse.x = t._screenWidth - 1;
      if(t._mouse.y < 0) t._mouse.y = 0;
      if(t._mouse.y > t._screenHeight - 1) t._mouse.y = t._screenHeight - 1;

      vs = t._virtscreens[0];
      t._virtualMouse.x = t._mouse.x + (vs ? vs.xstart : 0);
      t._virtualMouse.y = t._mouse.y - (vs ? vs.topline : 0);
      // v7's rooms can be taller than the screen
      if(t._version >= 7) t._virtualMouse.y += t._screenTop;
      if(vs && (t._virtualMouse.y < 0 || t._virtualMouse.y >= vs.h))
        t._virtualMouse.y = -1;

      // input.cpp: button state for this frame. Both buttons at once is the
      // cutscene exit key, as in the original.
      t._mouseAndKeyboardStat = 0;
      if((t._leftBtnPressed & MS_CLICKED) && (t._rightBtnPressed & MS_CLICKED))
        key = {code: "Escape", ascii: 27};
      else if(t._leftBtnPressed & MS_CLICKED) t._mouseAndKeyboardStat = MBS_LEFT_CLICK;
      else if(t._rightBtnPressed & MS_CLICKED) t._mouseAndKeyboardStat = MBS_RIGHT_CLICK;
      // v6 on: whether each button is held down; v7 also whether it was
      // clicked this frame (Full Throttle's verb coin opens on a hold)
      if(t._version >= 6) {
        t.scummVar("leftbtn_hold", (t._leftBtnPressed & MS_DOWN) ? 1 : 0);
        t.scummVar("rightbtn_hold", (t._rightBtnPressed & MS_DOWN) ? 1 : 0);
        if(t._version >= 7) {
          t.scummVar("leftbtn_down", (t._leftBtnPressed & MS_CLICKED) ? 1 : 0);
          t.scummVar("rightbtn_down", (t._rightBtnPressed & MS_CLICKED) ? 1 : 0);
        }
      }
      t._leftBtnPressed  &= ~MS_CLICKED;
      t._rightBtnPressed &= ~MS_CLICKED;

      if(key) t.processKeyboard(key);

      // input.cpp ScummEngine_v7::processInput: Esc ended a movie (v7/
      // smush.js), so the cutscene it is in ends too
      if(t._version >= 7 && t._skipVideo && !t._smushActive) {
        t.abortCutscene();
        t._mouseAndKeyboardStat = 27;
        t._skipVideo = false;
      }
    },
    // input.cpp processKeyboard, without ScummVM's own menus
    processKeyboard: function(key) {
      var t = this, f;
      if(key.code == "Space" && t.scummVar("pause_key") != 0) {
        t._paused = !t._paused;
      } else if(key.ascii == 46 && t.scummVar("talkstop_key") != 0) {   // '.'
        t._talkDelay = 0;
        // a voiced line stops with its subtitle
        if(t._digiSndMode & 2) t.stopTalk();
      } else if(key.ascii == 43 || key.ascii == 45) {   // '+' and '-': text speed
        t.setTextSpeed(9 - t.scummVar("charinc") + (key.ascii == 43 ? 1 : -1));
      } else if(key.code == "Escape" && t.scummVar("cutsceneexit_key") != 0) {
        t.abortCutscene();
        t._mouseAndKeyboardStat = t.scummVar("cutsceneexit_key");
      } else {
        f = /^F([1-9])$/.exec(key.code);
        if(f) t._mouseAndKeyboardStat = 315 + (+f[1] - 1);
        else if(key.ctrl && /^Key[A-Z]$/.test(key.code))
          t._mouseAndKeyboardStat = key.code.charCodeAt(3) & 0x1F;
        else
          t._mouseAndKeyboardStat = key.ascii;
        // Enter and Tab click, while the cursor is on
        if(t._mouseAndKeyboardStat == 13 && t._cursorState > 0)
          t._mouseAndKeyboardStat = MBS_LEFT_CLICK;
        else if(t._mouseAndKeyboardStat == 9 && t._cursorState > 0)
          t._mouseAndKeyboardStat = MBS_RIGHT_CLICK;
      }
    },
    setupScumm: function() {
      var t = this, res = t._res;

      res.allocResTypeData("buffer", 0, 10, "buffer", 0);
      t.setupScummVars();
      t._vm = new t.VirtualMachineState();
    },
    resetScumm: function() {
      var t = this, i;
      t.initStrings();
      t.initSound();
      t.initEffects();
      // scumm.cpp resetScumm: v7 has the whole screen for the room; before
      // it, the room sits under a line of text with the verbs below
      if(t._version >= 7) t.initScreens(0, t._screenHeight);
      else t.initScreens(16, 144);
      t._currentRoom = 0;
      for(i = 0; i < 256; i++)
        t._roomPalette[i] = i;
      t.resetPalette();
      t.initCharset(1);
      t.initVerbs();
      // t._cursor.animate = 1;
      for(i = 0; i < t._nums['actors']; i++)
        t._actors[i] =  new t.Actor(i);
      t._vm.numNestedScripts = 0;
      // verbs
      // camera triggers
      // camera._follows = 0;
      t._virtscreens[0].xstart = 0;
      t._currentScript = 0xFF;
      t._currentRoom = 0;
      t._numObjectsInRoom = 0;
      t._actorToPrintStrFor = 0;
      t._fullRedraw = true;

      t.clearDrawObjectQueue();
    }
  };
}());
