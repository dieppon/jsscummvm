/*
 * The opcodes of SCUMM v8 (The Curse of Monkey Island), ported from
 * ScummVM's engines/scumm/script_v8.cpp. v8 is the v7 engine (itself v6's)
 * with a new opcode table: most opcodes are v6's, run unchanged, and the
 * o8 ones below are those v8 renumbered or changed.
 *
 * The biggest difference is that a "word" in a v8 script is 4 bytes, not
 * 2: fetchScriptWord reads a dword, and so every o6 opcode that reads a
 * word (pushWord, jump, the variable numbers...) reads 32 bits with no
 * change of its own, the engine being the same object. Variables are
 * numbered afresh too: bit variables have 0x80000000 set, a script's
 * locals 0x40000000 (v6: 0x8000 and 0x4000). Int arrays hold 32-bit
 * values.
 *
 * Also here, as v8 methods (applyVersion chain "6", "7", "8"): those
 * script-side engine functions v8 does its own way -- fetchScriptWord,
 * readVar/writeVar, decodeParseString, printString's blast text slot,
 * readArrayFromIndexFile and int arrays of 32 bits, desaturatePalette.
 *
 * Left out, as in v6: ScummVM's enhancements (kEnhAudioChanges...), its
 * GUI and options (ConfMan), and the debugger.
 */
(function() {
  "use strict";

  var s = ScummVM.engines.SCUMM,
      o6 = s._opcodeCommandsV6;

  var kStringArray = 4, kIntArray = 5;
  var MF_TURN = 4, MF_FROZEN = 0x80;
  // TextStyleFlags (string_v7.js)
  var kStyleAlignCenter = 0x01, kStyleWordWrap = 0x04;

  // scumm_v8.h SubOpType
  var SO_INT_ARRAY = 10, SO_STRING_ARRAY = 11, SO_UNDIM_ARRAY = 12,
      SO_ASSIGN_STRING = 20, SO_ASSIGN_INT_LIST = 21, SO_ASSIGN_2DIM_LIST = 22,
      SO_WAIT_FOR_ACTOR = 30, SO_WAIT_FOR_MESSAGE = 31, SO_WAIT_FOR_CAMERA = 32,
      SO_WAIT_FOR_SENTENCE = 33, SO_WAIT_FOR_ANIMATION = 34, SO_WAIT_FOR_TURN = 35,
      SO_RESTART = 40, SO_QUIT = 41,
      SO_CAMERA_PAUSE = 50, SO_CAMERA_RESUME = 51,
      SO_HEAP_LOAD_CHARSET = 60, SO_HEAP_LOAD_COSTUME = 61, SO_HEAP_LOAD_OBJECT = 62,
      SO_HEAP_LOAD_ROOM = 63, SO_HEAP_LOAD_SCRIPT = 64, SO_HEAP_LOAD_SOUND = 65,
      SO_HEAP_LOCK_COSTUME = 66, SO_HEAP_LOCK_ROOM = 67, SO_HEAP_LOCK_SCRIPT = 68,
      SO_HEAP_LOCK_SOUND = 69, SO_HEAP_UNLOCK_COSTUME = 70, SO_HEAP_UNLOCK_ROOM = 71,
      SO_HEAP_UNLOCK_SCRIPT = 72, SO_HEAP_UNLOCK_SOUND = 73, SO_HEAP_NUKE_COSTUME = 74,
      SO_HEAP_NUKE_ROOM = 75, SO_HEAP_NUKE_SCRIPT = 76, SO_HEAP_NUKE_SOUND = 77,
      SO_ROOM_PALETTE = 82, SO_ROOM_FADE = 87, SO_ROOM_RGB_INTENSITY = 88,
      SO_ROOM_TRANSFORM = 89, SO_ROOM_NEW_PALETTE = 92, SO_ROOM_SAVE_GAME = 93,
      SO_ROOM_LOAD_GAME = 94, SO_ROOM_SATURATION = 95,
      SO_COSTUME = 100, SO_STEP_DIST = 101, SO_ANIMATION_DEFAULT = 103,
      SO_INIT_ANIMATION = 104, SO_TALK_ANIMATION = 105, SO_WALK_ANIMATION = 106,
      SO_STAND_ANIMATION = 107, SO_ANIMATION_SPEED = 108, SO_DEFAULT = 109,
      SO_ELEVATION = 110, SO_PALETTE = 111, SO_TALK_COLOR = 112, SO_ACTOR_NAME = 113,
      SO_ACTOR_WIDTH = 114, SO_SCALE = 115, SO_NEVER_ZCLIP = 116, SO_ALWAYS_ZCLIP = 117,
      SO_IGNORE_BOXES = 118, SO_FOLLOW_BOXES = 119, SO_SHADOW = 120, SO_TEXT_OFFSET = 121,
      SO_ACTOR_INIT = 122, SO_ACTOR_VARIABLE = 123, SO_ACTOR_IGNORE_TURNS_ON = 124,
      SO_ACTOR_IGNORE_TURNS_OFF = 125, SO_NEW = 126, SO_ACTOR_DEPTH = 127,
      SO_ACTOR_STOP = 128, SO_ACTOR_FACE = 129, SO_ACTOR_TURN = 130,
      SO_ACTOR_WALK_SCRIPT = 131, SO_ACTOR_TALK_SCRIPT = 132, SO_ACTOR_WALK_PAUSE = 133,
      SO_ACTOR_WALK_RESUME = 134, SO_ACTOR_VOLUME = 135, SO_ACTOR_FREQUENCY = 136,
      SO_ACTOR_PAN = 137,
      SO_VERB_INIT = 150, SO_VERB_NEW = 151, SO_VERB_DELETE = 152, SO_VERB_NAME = 153,
      SO_VERB_AT = 154, SO_VERB_ON = 155, SO_VERB_OFF = 156, SO_VERB_COLOR = 157,
      SO_VERB_HICOLOR = 158, SO_VERB_DIMCOLOR = 160, SO_VERB_DIM = 161, SO_VERB_KEY = 162,
      SO_VERB_IMAGE = 163, SO_VERB_NAME_STR = 164, SO_VERB_CENTER = 165,
      SO_VERB_CHARSET = 166, SO_VERB_LINE_SPACING = 167,
      SO_SAVE_VERBS = 180, SO_RESTORE_VERBS = 181, SO_DELETE_VERBS = 182,
      SO_BASEOP = 200, SO_END = 201, SO_AT = 202, SO_COLOR = 203, SO_CENTER = 204,
      SO_PRINT_CHARSET = 205, SO_LEFT = 206, SO_OVERHEAD = 207, SO_MUMBLE = 208,
      SO_PRINT_STRING = 209, SO_PRINT_WRAP = 210,
      SO_CURSOR_ON = 220, SO_CURSOR_OFF = 221, SO_CURSOR_SOFT_ON = 222,
      SO_CURSOR_SOFT_OFF = 223, SO_USERPUT_ON = 224, SO_USERPUT_OFF = 225,
      SO_USERPUT_SOFT_ON = 226, SO_USERPUT_SOFT_OFF = 227, SO_CURSOR_IMAGE = 228,
      SO_CURSOR_HOTSPOT = 229, SO_CURSOR_TRANSPARENT = 230, SO_CHARSET_SET = 231,
      SO_CHARSET_COLOR = 232, SO_CURSOR_PUT = 233;

  function bool(v) { return v ? 1 : 0; }

  // C's int division
  function idiv(a, b) { return Math.trunc(a / b); }

  // actor.cpp derefActor, as script_v6.js has it: a bad number is logged
  // and gives null
  function derefActor(id, who) {
    var a = s.getActor(id);
    if (!a && id == 0 && s._actors[0]) a = s._actors[0];
    if (!a) log("Invalid actor " + id + " in " + who);
    return a;
  }

  // a list popped with getStackList, padded with zeroes to n entries --
  // ScummVM's args[] are zeroed to their size first
  function stackArgs(maxnum, n) {
    var list = s.getStackList(maxnum), args = list.slice(), i;
    for (i = list.length; i < n; i++) args[i] = 0;
    args.num = list.length;
    return args;
  }

  // object.cpp getObjectRoom: v7 and v8 keep each object's room in the index
  function getObjectRoom(obj) {
    return s._objectRoomTable[obj] || 0;
  }

  // script_v6.cpp popRoomAndObj, v7 and later: the object alone, its room
  // from the index
  function popRoomAndObj() {
    var obj = s.pop();
    return {room: getObjectRoom(obj), obj: obj};
  }

  // ScummVM's save/load happens at the end of the frame
  // (scummLoop_handleSaveLoad), which this port does not have yet
  // scumm.cpp scummLoop_handleSaveLoad: what the scripts asked for is done
  // once the frame is over. The game's own save screen saves the game as
  // it was when the screen opened (a "temporary" save, kept here in
  // memory), and writes that to a slot when a name is given; loading puts a
  // slot back, or the temporary save when the screen is left.
  function handleSaveLoad() {
    window.setTimeout(function() {
      var flag = s._saveLoadFlag, slot = s._saveLoadSlot, temp = s._saveTemporaryState, ok;
      s._saveLoadFlag = 0;
      if (!flag) return;
      // v8: 0 before either, 1 once a game is loaded -- the main menu's
      // script saves, then looks: 1 means it is back from a load
      s.scummVar("game_loaded", 0);
      if (flag == 1) {
        if (temp) s._heapSave = s.saveState();
        else s.saveToSlot(slot, "Saved game");
      } else if (flag == 2) {
        ok = temp ? (s._heapSave ? s.loadState(s._heapSave) : false) : s.loadFromSlot(slot);
        // a loaded game is told so: v8's scripts look for 1
        if (ok) s.scummVar("game_loaded", 1);
        else debug(1, "o8: nothing to load from " + (temp ? "the temporary save" : "slot " + slot));
      }
    }, 0);
  }

  // palette.cpp HSL2RGBHelper
  function hsl2rgbHelper(n1, n2, hue) {
    if (hue > 360) hue = hue - 360;
    else if (hue < 0) hue = hue + 360;
    if (hue < 60) return n1 + idiv((n2 - n1) * hue, 60);
    if (hue < 180) return n2;
    if (hue < 240) return n1 + idiv((n2 - n1) * (240 - hue), 60);
    return n1;
  }

  // gfx_gui.cpp setBannerColors: the colours of the original GUI's banners
  function setBannerColors(bannerId, r, g, b) {
    if (bannerId < 0 || bannerId > 49) {
      debug(1, "setBannerColors(): invalid slot " + bannerId + " out of range (min 0, max 49)");
      return;
    }
    s._bannerColors = s._bannerColors || [];
    s._bannerColors[bannerId] = (r & 0xFF) | ((b & 0xFF) << 16) | ((g & 0xFF) << 8);
  }

  /* --- v8's own versions of engine functions ------------------------------ */

  s.defineVersion("8", {
    // In v8 the word size is 4 bytes, not 2 as in v6/v7
    fetchScriptWord: function() {
      return this.fetchScriptDWord();
    },
    fetchScriptWordSigned: function() {
      return this.fetchScriptDWordSigned() | 0;
    },

    // script_v8.cpp readVar: bit variables at 0x80000000, locals at
    // 0x40000000. (ScummVM's _enableCOMISong, an option for the song at the
    // start of Part 3, is left out.)
    readVar: function(v) {
      var t = this;
      if (!(v & 0xF0000000)) return t._scummVars[v];
      if (v & 0x80000000) {
        v &= 0x7FFFFFFF;
        return (t._bitVars[v >> 3] & (1 << (v & 7))) ? 1 : 0;
      }
      if (v & 0x40000000) {
        v &= 0xFFFFFFF;
        return t._vm.localvar[t._currentScript][v];
      }
      error("Illegal varbits (r)");
      return -1;
    },

    writeVar: function(v, value) {
      var t = this, speed;
      if (!(v & 0xF0000000)) {
        // as common/script.js: the boot script's text speed gives way to the
        // player's (ScummVM's talkspeed override)
        if (v == t._vars.charinc && t._currentRoom == 0 && (speed = t.savedTextSpeed()) !== null)
          value = 9 - speed;
        t._scummVars[v] = value;
        return;
      }
      if (v & 0x80000000) {
        v &= 0x7FFFFFFF;
        if (value) t._bitVars[v >> 3] |= (1 << (v & 7));
        else t._bitVars[v >> 3] &= ~(1 << (v & 7));
        return;
      }
      if (v & 0x40000000) {
        v &= 0xFFFFFFF;
        t._vm.localvar[t._currentScript][v] = value;
        return;
      }
      error("Illegal varbits (w)");
    },

    // script_v8.cpp decodeParseString: v8's sub-op numbers, and slot 4 for
    // blast texts
    decodeParseString: function(m, n) {
      var t = this, b = t.fetchScriptByte(), str = t._string[m], len;
      switch (b) {
        case SO_BASEOP:
          str.loadDefault();
          if (n) t._actorToPrintStrFor = t.pop();
          break;
        case SO_END:
          str.saveDefault();
          break;
        case SO_AT:
          str.y = t.pop();
          str.x = t.pop();
          str.overhead = false;
          break;
        case SO_COLOR:
          str.color = t.pop();
          break;
        case SO_CENTER:
          str.center = true;
          str.overhead = false;
          break;
        case SO_PRINT_CHARSET:
          str.charset = t.pop();
          break;
        case SO_LEFT:
          // (v8's "left" turns wrapping off, not centring)
          str.wrapping = false;
          str.overhead = false;
          break;
        case SO_OVERHEAD:
          str.overhead = true;
          str.no_talk_anim = false;
          break;
        case SO_MUMBLE:
          str.no_talk_anim = true;
          break;
        case SO_PRINT_STRING:
          len = t.resStrLen(t._scriptPointer);
          t.printString(m, t.readMessage(t._scriptPointer, len));
          t._scriptPointer.seek(len + 1);
          break;
        case SO_PRINT_WRAP:
          str.wrapping = true;
          str.overhead = false;
          break;
        default:
          error("decodeParseString: default case 0x" + b.toString(16));
      }
    },

    // string_v7.cpp ScummEngine_v8::printString: slot 4 is blastText's, a
    // string queued for this frame (enqueueText, v7/string_v7.js)
    printString: function(m, msg) {
      var t = this, st, flags;
      if (m == 4) {
        st = t._string[m];
        flags = st.wrapping ? kStyleWordWrap : 0;
        if (st.center) flags |= kStyleAlignCenter;
        t.enqueueText(msg, st.x, st.y, st.color, st.charset, flags);
      } else {
        t._baseMethods.printString.call(t, m, msg);
      }
    },

    // script_v8.cpp readArrayFromIndexFile: the AARY block's entries are
    // 32-bit, and there are no bit arrays
    readArrayFromIndexFile: function(file) {
      var t = this, num, a, b;
      while ((num = file.readUI32()) != 0) {
        a = file.readUI32();
        b = file.readUI32();
        if (b != 0) t.defineArray(num, kIntArray, b, a);
        else t.defineArray(num, kIntArray, a, b);
      }
    },

    // script_v6.cpp defineArray, v8: int arrays are 32-bit, and a bit
    // variable (0x80000000) cannot hold an array
    defineArray: function(array, type, dim2, dim1) {
      var t = this, id, size, a;
      if (type != kStringArray) type = kIntArray;
      t.nukeArray(array);
      id = t.findFreeArrayId();
      if (array & 0x80000000) error("Can't define bit variable as array pointer");
      t.writeVar(array, id);
      size = (dim2 + 1) * (dim1 + 1);
      a = {type: type, dim1: dim1 + 1, dim2: dim2 + 1,
           data: type == kIntArray ? new Int32Array(size) : new Uint8Array(size)};
      t._arrays[id] = a;
      return a;
    },

    // v6's loadState gives int arrays back as 16-bit; v8's are 32-bit
    loadState: function(state) {
      var t = this, id, a;
      if (!t._versionMethods["6"].loadState.call(t, state)) return false;
      for (id in (state.arrays || {})) {
        a = state.arrays[id];
        if (a.type == kIntArray && t._arrays[id]) t._arrays[id].data = Int32Array.from(a.data);
      }
      return true;
    },

    // palette.cpp ScummEngine_v8::desaturatePalette: the room's colours
    // (_darkenPalette, here roomPaletteEntry as darkenPalette uses) scaled
    // in hue, saturation and lightness. CMI's walk from the beach to the
    // swamp.
    desaturatePalette: function(hueScale, satScale, lightScale, startColor, endColor) {
      var t = this, pal, j, c, R, G, B, min, max, diff, sum, H, S, L, m1, m2;
      if (startColor > endColor) return;
      pal = t.roomPalette();
      for (j = startColor; j <= endColor && j < 256; j++) {
        c = t.roomPaletteEntry(j, pal);
        R = c[0]; G = c[1]; B = c[2];
        // RGB to HLS (Foley and VanDam)
        min = Math.min(R, G, B);
        max = Math.max(R, G, B);
        diff = max - min;
        sum = max + min;
        if (diff != 0) {
          if (sum <= 255) S = idiv(255 * diff, sum);
          else S = idiv(255 * diff, 255 * 2 - sum);
          if (R == max) H = idiv(60 * (G - B), diff);
          else if (G == max) H = 120 + idiv(60 * (B - R), diff);
          else H = 240 + idiv(60 * (R - G), diff);
          if (H < 0) H = H + 360;
          // scale the result
          H = idiv(H * hueScale, 255);
          S = idiv(S * satScale, 255);
          L = idiv(sum * lightScale, 255);
          // HLS to RGB (Foley and VanDam)
          if (L <= 255) m2 = idiv(L * (255 + S), 255 * 2);
          else m2 = idiv(L * (255 - S), 255 * 2) + S;
          m1 = L - m2;
          R = hsl2rgbHelper(m1, m2, H + 120);
          G = hsl2rgbHelper(m1, m2, H);
          B = hsl2rgbHelper(m1, m2, H - 120);
        } else {
          // maximal colour = minimal colour: a grey
          R = G = B = idiv(R * lightScale, 255);
        }
        t._currentPalette[j] = [R & 0xFF, G & 0xFF, B & 0xFF];
      }
      t.setDirtyColors(startColor, endColor);
    }
  });

  /* --- the opcodes --------------------------------------------------------- */

  var o8 = s._opcodeCommandsV8 = {
    mod: function() {
      var a = s.pop();
      if (a == 0) { error("o8_mod: division by zero"); s.pop(); s.push(0); return; }
      s.push(s.pop() % a);
    },

    // waiting goes back over the opcode (and its jump offset) and breaks,
    // so it is tried again next frame
    wait: function() {
      var subOp = s.fetchScriptByte(), offs = -2, a, actnum;
      switch (subOp) {
        case SO_WAIT_FOR_ACTOR:
          offs = s.fetchScriptWordSigned();
          actnum = s.pop();
          a = derefActor(actnum, "o8_wait:SO_WAIT_FOR_ACTOR");
          if (a && a.isInCurrentRoom() && a.moving) break;
          return;
        case SO_WAIT_FOR_MESSAGE:
          if (s.scummVar("have_msg")) break;
          return;
        case SO_WAIT_FOR_CAMERA:
          // v7's camera has a y as well: both must be there
          if (s._camera.dest.x != s._camera.cur.x || s._camera.dest.y != s._camera.cur.y) break;
          return;
        case SO_WAIT_FOR_SENTENCE:
          if (s._sentenceNum) {
            if (s._sentence[s._sentenceNum - 1].freezeCount && !s.isScriptInUse(s.scummVar("sentence_script")))
              return;
            break;
          }
          if (!s.isScriptInUse(s.scummVar("sentence_script"))) return;
          break;
        case SO_WAIT_FOR_ANIMATION:
          offs = s.fetchScriptWordSigned();
          actnum = s.pop();
          a = derefActor(actnum, "o8_wait:SO_WAIT_FOR_ANIMATION");
          if (a && a.isInCurrentRoom() && a.needRedraw) break;
          return;
        case SO_WAIT_FOR_TURN:
          offs = s.fetchScriptWordSigned();
          actnum = s.pop();
          a = derefActor(actnum, "o8_wait:SO_WAIT_FOR_TURN");
          if (a && a.isInCurrentRoom() && (a.moving & MF_TURN)) break;
          return;
        default:
          error("o8_wait: default case 0x" + subOp.toString(16));
          return;
      }
      s._scriptPointer.seek(offs);
      o6.breakHere();
    },

    // v8 reads the array's variable before the sub-op's operands, v6 after
    dimArray: function() {
      var subOp = s.fetchScriptByte(), array = s.fetchScriptWord();
      switch (subOp) {
        case SO_INT_ARRAY:
          s.defineArray(array, kIntArray, 0, s.pop());
          break;
        case SO_STRING_ARRAY:
          s.defineArray(array, kStringArray, 0, s.pop());
          break;
        case SO_UNDIM_ARRAY:
          s.nukeArray(array);
          break;
        default:
          error("o8_dimArray: default case 0x" + subOp.toString(16));
      }
    },
    dim2dimArray: function() {
      var subOp = s.fetchScriptByte(), array = s.fetchScriptWord(), a, b;
      switch (subOp) {
        case SO_INT_ARRAY:
          b = s.pop();
          a = s.pop();
          s.defineArray(array, kIntArray, a, b);
          break;
        case SO_STRING_ARRAY:
          b = s.pop();
          a = s.pop();
          s.defineArray(array, kStringArray, a, b);
          break;
        case SO_UNDIM_ARRAY:
          s.nukeArray(array);
          break;
        default:
          error("o8_dim2dimArray: default case 0x" + subOp.toString(16));
      }
    },

    arrayOps: function() {
      var subOp = s.fetchScriptByte(), array = s.fetchScriptWord(), b, c, d, len, list, data, r, i;
      switch (subOp) {
        case SO_ASSIGN_STRING:
          b = s.pop();
          len = s.resStrLen(s._scriptPointer);
          data = s.defineArray(array, kStringArray, 0, len + 1).data;
          // copyScriptString: the string with its terminator, then a 0
          r = s._scriptPointer.newRelativeStream(0);
          for (i = 0; i < len + 1; i++) {
            c = r.readUI8();
            if (b + i < data.length) data[b + i] = c;
          }
          if (b + len + 1 < data.length) data[b + len + 1] = 0;
          s._scriptPointer.seek(len + 1);
          break;
        case SO_ASSIGN_INT_LIST:
          // (v8 takes a list here; v6 a count and the values)
          b = s.pop();
          list = s.getStackList(128);
          len = list.length;
          d = s.readVar(array);
          if (d == 0) s.defineArray(array, kIntArray, 0, b + len);
          while (--len >= 0) s.writeArray(array, 0, b + len, list[len]);
          break;
        case SO_ASSIGN_2DIM_LIST:
          b = s.pop();
          list = s.getStackList(128);
          len = list.length;
          d = s.readVar(array);
          if (d == 0) error("Must DIM a two dimensional array before assigning");
          c = s.pop();
          while (--len >= 0) s.writeArray(array, c, b + len, list[len]);
          break;
        default:
          error("o8_arrayOps: default case 0x" + subOp.toString(16) + " (array " + array + ")");
      }
    },

    // The original v8 interpreter uses string slot 2 for blastText and 4
    // for printDebug; slot 2 being printDebug's from v6 on, ScummVM swaps
    // them and uses 4 here (see printString above)
    blastText: function() {
      s.decodeParseString(4, 0);
    },

    cursorCommand: function() {
      var subOp = s.fetchScriptByte(), a, idx, ro, x, y;
      // ScummVM calls verbMouseOver(0) after each cursor change; verbs.js
      // redraws the verbs every frame
      switch (subOp) {
        case SO_CURSOR_ON: s._cursorState = 1; break;
        case SO_CURSOR_OFF: s._cursorState = 0; break;
        case SO_CURSOR_SOFT_ON: s._cursorState++; break;
        case SO_CURSOR_SOFT_OFF: s._cursorState--; break;
        case SO_USERPUT_ON: s._userPut = 1; break;
        case SO_USERPUT_OFF: s._userPut = 0; break;
        case SO_USERPUT_SOFT_ON: s._userPut++; break;
        case SO_USERPUT_SOFT_OFF: s._userPut--; break;
        case SO_CURSOR_IMAGE:
          idx = s.pop();
          ro = popRoomAndObj();
          s.setCursorFromImg(ro.obj, ro.room, idx);
          break;
        case SO_CURSOR_HOTSPOT:
          a = s.pop();
          s.setCursorHotspot(s.pop(), a);
          break;
        case SO_CURSOR_TRANSPARENT:
          s.setCursorTransparency(s.pop());
          break;
        case SO_CHARSET_SET:
          s._string[0]._default.charset = s.pop();
          break;
        case SO_CHARSET_COLOR:
          // this opcode does nothing (ScummVM: confirmed with disasm)
          s.getStackList(4);
          break;
        case SO_CURSOR_PUT:
          y = s.pop();
          x = s.pop();
          // the browser's pointer cannot be moved; the engine's idea of it
          // can (as smush.js warpMouse)
          s._mouse.x = x;
          s._mouse.y = y;
          break;
        default:
          error("o8_cursorCommand: default case 0x" + subOp.toString(16));
      }
      s.scummVar("cursorstate", s._cursorState);
      s.scummVar("userput", s._userPut);
    },

    resourceRoutines: function() {
      var subOp = s.fetchScriptByte(), resid = s.pop();
      switch (subOp) {
        case SO_HEAP_LOAD_CHARSET:
          break;   // dummy case
        case SO_HEAP_LOAD_COSTUME: s.ensureResourceLoaded("costume", resid); break;
        case SO_HEAP_LOAD_OBJECT: s.loadFlObject(resid, getObjectRoom(resid)); break;
        case SO_HEAP_LOAD_ROOM: s.ensureResourceLoaded("room", resid); break;
        case SO_HEAP_LOAD_SCRIPT: s.ensureResourceLoaded("script", resid); break;
        case SO_HEAP_LOAD_SOUND: s.ensureResourceLoaded("sound", resid); break;
        // locking, unlocking and nuking only manage memory, which the
        // browser does for us (as in script_v6.js)
        case SO_HEAP_LOCK_COSTUME: case SO_HEAP_LOCK_ROOM:
        case SO_HEAP_LOCK_SCRIPT: case SO_HEAP_LOCK_SOUND:
        case SO_HEAP_UNLOCK_COSTUME: case SO_HEAP_UNLOCK_ROOM:
        case SO_HEAP_UNLOCK_SCRIPT: case SO_HEAP_UNLOCK_SOUND:
        case SO_HEAP_NUKE_COSTUME: case SO_HEAP_NUKE_ROOM:
        case SO_HEAP_NUKE_SCRIPT: case SO_HEAP_NUKE_SOUND:
          break;
        default:
          error("o8_resourceRoutines: default case 0x" + subOp.toString(16));
      }
    },

    roomOps: function() {
      var subOp = s.fetchScriptByte(), a, b, c, d, e;
      switch (subOp) {
        case SO_ROOM_PALETTE:
          d = s.pop(); c = s.pop(); b = s.pop(); a = s.pop();
          s.setPalColor(d, a, b, c);
          break;
        case SO_ROOM_FADE:
          a = s.pop();
          if (a) {
            s._switchRoomEffect = a & 0xFF;
            s._switchRoomEffect2 = (a >> 8) & 0xFF;
          } else {
            s.fadeIn(s._newEffect);
          }
          break;
        case SO_ROOM_RGB_INTENSITY:
          e = s.pop(); d = s.pop(); c = s.pop(); b = s.pop(); a = s.pop();
          s.darkenPalette(a, b, c, d, e);
          break;
        case SO_ROOM_TRANSFORM:
          d = s.pop(); c = s.pop(); b = s.pop(); a = s.pop();
          s.palManipulateInit(a, b, c, d);
          break;
        case SO_ROOM_NEW_PALETTE:
          s.setCurrentPalette(s.pop());
          break;
        case SO_ROOM_SAVE_GAME:
          s._saveSound = 0;
          s._saveTemporaryState = true;
          s._saveLoadSlot = 1;
          s._saveLoadFlag = 1;
          handleSaveLoad();
          break;
        case SO_ROOM_LOAD_GAME:
          s._saveSound = s.pop();
          if (!s._saveLoadFlag) {
            s._saveTemporaryState = true;
            s._saveLoadSlot = 1;
            s._saveLoadFlag = 2;
          }
          handleSaveLoad();
          break;
        case SO_ROOM_SATURATION:
          e = s.pop(); d = s.pop(); c = s.pop(); b = s.pop(); a = s.pop();
          s.desaturatePalette(a, b, c, d, e);
          break;
        default:
          error("o8_roomOps: default case 0x" + subOp.toString(16));
      }
    },

    actorOps: function() {
      var subOp = s.fetchScriptByte(), a, i, j;
      if (subOp == SO_ACTOR_INIT) {
        s._curActor = s.pop();
        return;
      }
      // derefActorSafe: ScummVM returns here, operands and all, for an
      // actor that does not exist
      a = s.getActor(s._curActor) || (s._curActor == 0 ? s._actors[0] : null);
      if (!a) {
        log("o8_actorOps: invalid actor " + s._curActor);
        return;
      }
      switch (subOp) {
        case SO_COSTUME: a.setActorCostume(s.pop()); break;
        case SO_STEP_DIST:
          j = s.pop(); i = s.pop();
          a.setActorWalkSpeed(i, j);
          break;
        case SO_ANIMATION_DEFAULT:
          a.initFrame = 1;
          a.walkFrame = 2;
          a.standFrame = 3;
          a.talkStartFrame = 4;
          a.talkStopFrame = 5;
          break;
        case SO_INIT_ANIMATION: a.initFrame = s.pop(); break;
        case SO_TALK_ANIMATION:
          a.talkStopFrame = s.pop();
          a.talkStartFrame = s.pop();
          break;
        case SO_WALK_ANIMATION: a.walkFrame = s.pop(); break;
        case SO_STAND_ANIMATION: a.standFrame = s.pop(); break;
        case SO_ANIMATION_SPEED: a.setAnimSpeed(s.pop()); break;
        case SO_DEFAULT: a.initActor(0); break;
        case SO_ELEVATION: a.setElevation(s.pop()); break;
        case SO_PALETTE:
          j = s.pop(); i = s.pop();
          if (i < 0 || i > 31) { error("o8_actorOps: palette slot " + i + " out of range"); break; }
          a.setPalette(i, j);
          break;
        case SO_TALK_COLOR: a.talkColor = s.pop(); break;
        case SO_ACTOR_NAME:
          // the name follows in the script
          s.loadPtrToResource("actor_name", a.number, null);
          break;
        case SO_ACTOR_WIDTH: a.width = s.pop(); break;
        case SO_SCALE:
          i = s.pop();
          a.setScale(i, i);
          break;
        case SO_NEVER_ZCLIP: a.forceClip = 0; break;
        case SO_ALWAYS_ZCLIP:
          a.forceClip = s.pop();
          // v8 uses 255 where earlier versions used 100
          if (a.forceClip == 255) a.forceClip = 100;
          break;
        case SO_IGNORE_BOXES:
        case SO_FOLLOW_BOXES:
          a.ignoreBoxes = subOp == SO_IGNORE_BOXES;
          a.forceClip = 100;
          if (a.isInCurrentRoom()) a.putActor();
          break;
        case SO_SHADOW: a.shadow_mode = s.pop(); break;
        case SO_TEXT_OFFSET:
          a.talkPosY = s.pop();
          a.talkPosX = s.pop();
          break;
        case SO_ACTOR_VARIABLE:
          i = s.pop();
          a.setAnimVar(s.pop(), i);
          break;
        case SO_ACTOR_IGNORE_TURNS_ON: a.ignoreTurns = true; break;
        case SO_ACTOR_IGNORE_TURNS_OFF: a.ignoreTurns = false; break;
        case SO_NEW: a.initActor(2); break;
        case SO_ACTOR_DEPTH: a.layer = s.pop(); break;
        case SO_ACTOR_STOP:
          a.stopActorMoving();
          a.startAnimActor(a.standFrame);
          break;
        case SO_ACTOR_FACE:
          a.moving &= ~MF_TURN;
          j = s.pop();
          a.turnToDirection(j);
          a.setDirection(j);
          break;
        case SO_ACTOR_TURN: a.turnToDirection(s.pop()); break;
        case SO_ACTOR_WALK_SCRIPT: a.walkScript = s.pop(); break;
        case SO_ACTOR_TALK_SCRIPT: a.talkScript = s.pop(); break;
        case SO_ACTOR_WALK_PAUSE: a.moving |= MF_FROZEN; break;
        case SO_ACTOR_WALK_RESUME: a.moving &= ~MF_FROZEN; break;
        case SO_ACTOR_VOLUME: a.talkVolume = s.pop(); break;
        case SO_ACTOR_FREQUENCY: a.talkFrequency = s.pop(); break;
        case SO_ACTOR_PAN: a.talkPan = s.pop(); break;
        default:
          error("o8_actorOps: default case 0x" + subOp.toString(16));
      }
    },

    // camera.cpp: a frozen camera stays put (v8 only)
    cameraOps: function() {
      var subOp = s.fetchScriptByte();
      switch (subOp) {
        case SO_CAMERA_PAUSE: s._cameraIsFrozen = true; break;
        case SO_CAMERA_RESUME: s._cameraIsFrozen = false; break;
        default:
          error("o8_cameraOps: default case 0x" + subOp.toString(16));
      }
    },

    verbOps: function() {
      var subOp = s.fetchScriptByte(), slot, vs, a, b;
      if (subOp == SO_VERB_INIT) {
        s._curVerb = s.pop();
        s._curVerbSlot = s.getVerbSlot(s._curVerb, 0);
        if (s._curVerbSlot < 0 || s._curVerbSlot >= s._nums['verbs'])
          error("new verb slot " + s._curVerbSlot + " out of range");
        return;
      }
      if (!(s._curVerbSlot >= 0 && s._curVerbSlot < s._nums['verbs'])) {
        error("o8_verbOps: verb slot " + s._curVerbSlot + " out of range");
        return;
      }
      vs = s._verbs[s._curVerbSlot];
      switch (subOp) {
        case SO_VERB_NEW:
          if (s._curVerbSlot == 0) {
            for (slot = 1; slot < s._nums['verbs']; slot++)
              if (s._verbs[slot].verbid == 0) break;
            if (slot >= s._nums['verbs']) { error("Too many verbs"); return; }
            s._curVerbSlot = slot;
          }
          vs = s._verbs[s._curVerbSlot];
          vs.verbid = s._curVerb;
          vs.color = 2;
          vs.hicolor = 0;
          vs.dimcolor = 8;
          vs.type = kTextVerbType;
          vs.charset_nr = s._string[0]._default.charset;
          vs.curmode = 0;
          vs.saveid = 0;
          vs.key = 0;
          vs.center = false;
          vs.imgindex = 0;
          vs.text = "";
          break;
        case SO_VERB_DELETE:
          s.killVerb(s._curVerbSlot);
          break;
        case SO_VERB_NAME:
          s.loadPtrToResource("verb", s._curVerbSlot, null);
          vs.text = s.getVerbText(s._curVerbSlot);
          vs.type = kTextVerbType;
          vs.imgindex = 0;
          break;
        case SO_VERB_AT:
          vs.curRect.top = s.pop();
          // ScummVM sets only origLeft: v7's drawVerb places the text from
          // it and works out curRect each time it draws. verbs.js reads
          // curRect.left, so it is set too, as v6 does.
          vs.curRect.left = vs.origLeft = s.pop();
          break;
        case SO_VERB_ON: vs.curmode = 1; break;
        case SO_VERB_OFF: vs.curmode = 0; break;
        case SO_VERB_COLOR: vs.color = s.pop(); break;
        case SO_VERB_HICOLOR: vs.hicolor = s.pop(); break;
        case SO_VERB_DIMCOLOR: vs.dimcolor = s.pop(); break;
        case SO_VERB_DIM: vs.curmode = 2; break;
        case SO_VERB_KEY: vs.key = s.pop(); break;
        case SO_VERB_IMAGE:
          b = s.pop();
          a = s.pop();
          if (s._curVerbSlot && a != vs.imgindex) {
            s.setVerbObject(b, a, s._curVerbSlot);
            vs.type = kImageVerbType;
            vs.imgindex = a;
          }
          break;
        case SO_VERB_NAME_STR:
          // the name from a string array, by its id
          a = s.pop();
          s._res.nukeResource("verb", s._curVerbSlot);
          s._res.createStringResource("verb", s._curVerbSlot, a == 0 ? "" : s.getStringFromArray(a));
          vs.text = s.getVerbText(s._curVerbSlot);
          vs.type = kTextVerbType;
          vs.imgindex = 0;
          break;
        case SO_VERB_CENTER: vs.center = true; break;
        case SO_VERB_CHARSET: vs.charset_nr = s.pop(); break;
        case SO_VERB_LINE_SPACING:
          // the gap to a verb's second line, when v7's drawVerb splits one
          // too wide for the screen (ScummVM's default 10)
          s._verbLineSpacing = s.pop();
          break;
        default:
          error("o8_verbops: default case 0x" + subOp.toString(16));
      }
    },

    systemOps: function() {
      var subOp = s.fetchScriptByte();
      switch (subOp) {
        case SO_RESTART:
          if (s.restart) s.restart();
          else log("o8_systemOps: restart not supported");
          break;
        case SO_QUIT:
          s._quitFromScriptCmd = true;
          log("o8_systemOps: the game quits");
          s._shouldQuit = true;
          break;
        default:
          error("o8_systemOps: invalid case 0x" + subOp.toString(16));
      }
    },

    // a SMUSH movie, named in the script (v7 gives its name in
    // VAR_VIDEONAME, kernel function 6). ScummVM plays it at 12 frames a
    // second before going on; here it plays while the game holds (smush.js),
    // and the script goes on after it next frame.
    startVideo: function() {
      var len = s.resStrLen(s._scriptPointer), name = s.readMessage(s._scriptPointer, len);
      s._scriptPointer.seek(len + 1);
      s._smushCaller = s._vm.slot[s._currentScript] && s._vm.slot[s._currentScript].number;
      s.playSmush(name);
      if (s._smushActive) o6.breakHere();
    },

    // the "kludge" opcodes: the engine's own functions, by number
    kernelSetFunctions: function() {
      var args = stackArgs(30, 30), len = args.num, a, objidx;
      switch (args[0]) {
        case 11:   // lockObject
        case 12:   // unlockObject
          // only memory management, which the browser does
          objidx = s.getObjectIndex(args[1]);
          if (objidx == -1) error("o8_kernelSetFunctions: " + args[0] + ": no object " + args[1]);
          break;
        case 13:   // remapCostume
          a = derefActor(args[1], "o8_kernelSetFunctions:remapCostume");
          s.remapActorPalette(a, args[2], args[3], args[4], -1);
          break;
        case 14:   // remapCostumeInsert
          a = derefActor(args[1], "o8_kernelSetFunctions:remapCostumeInsert");
          s.remapActorPalette(a, args[2], args[3], args[4], args[5]);
          break;
        case 15:   // setVideoFrameRate
          // not used any more (was the SMUSH frame rate)
          break;
        case 20:   // setBoxScaleSlot
          if (s.setBoxScaleSlot) s.setBoxScaleSlot(args[1], args[2]);
          else debug(1, "o8_kernelSetFunctions: setBoxScaleSlot(" + args[1] + ", " + args[2] + ") not supported");
          break;
        case 21:   // setScaleSlot
          s.setScaleSlot(args[1], args[2], args[3], args[4], args[5], args[6], args[7]);
          break;
        case 22:   // setBannerColors
          debug(5, "o8_kernelSetFunctions: setBannerColors(" + args.slice(1, 5).join(", ") + ")");
          setBannerColors(args[1], args[2], args[3], args[4]);
          break;
        case 23:   // setActorChoreLimbFrame
          a = derefActor(args[1], "o8_kernelSetFunctions:setActorChoreLimbFrame");
          if (!a) break;
          a.startAnimActor(args[2]);
          if (a.animateLimb) a.animateLimb(args[3], args[4]);
          // not yet: Actor::animateLimb
          else debug(1, "o8_kernelSetFunctions: animateLimb(" + args[3] + ", " + args[4] + ") not supported");
          break;
        case 24:   // clearTextQueue
          s.removeBlastTexts();
          break;
        case 25:   // saveGameReadName: the name of save slot args[1] into
                   // string array args[2], if the slot holds a game
          (function() {
            var info = s.slotInfo(args[1]), name, data, i;
            if (!info) return;
            name = String(info.name || "");
            // ScummVM makes string resource args[2] afresh: an array by its id
            data = new Uint8Array(name.length + 2);
            s._arrays[args[2]] = {type: kStringArray, dim1: name.length + 2, dim2: 1, data: data};
            for (i = 0; i < name.length; i++) data[i] = name.charCodeAt(i) & 0xFF;
            data[name.length] = 0;
          })();
          break;
        case 26:   // saveGameWrite: the game as it was when the save screen
                   // opened, to slot args[1] under the name in args[2]
          s.saveToSlot(args[1], s.getStringFromArray(args[2]) || "Saved game", s._heapSave || null);
          break;
        case 27:   // saveGameRead
          s._saveLoadSlot = args[1];
          s._saveLoadFlag = 2;
          s._saveTemporaryState = false;
          handleSaveLoad();
          break;
        case 28:   // stampShotEnqueue
          // not yet: the save screen's thumbnails (stampShotEnqueue)
          debug(1, "o8_kernelSetFunctions: stampShotEnqueue(" + args.slice(1, 7).join(", ") + ") not supported");
          break;
        case 29:   // setKeyScript
          // ScummEngine_v8::setKeyScriptVars: the key that runs a script,
          // for processKeyboard
          s._keyScriptKey = args[1];
          s._keyScriptNo = args[2];
          break;
        case 30:   // killAllScriptsButMe
          s.killAllScriptsExceptCurrent();
          break;
        case 31:   // stopAllVideo
          debug(0, "o8_kernelSetFunctions: stopAllVideo()");
          break;
        case 32:   // writeRegistryValue
          // not yet: ScummVM keeps these (volumes, text, object names, the
          // save page) in its settings when its original GUI is on
          debug(1, "o8_kernelSetFunctions: writeRegistryValue(" + s.getStringFromArray(args[1]) + ", " + args[2] + ") not supported");
          break;
        case 33:   // paletteSetIntensity
          debug(0, "o8_kernelSetFunctions: paletteSetIntensity(" + args[1] + ", " + args[2] + ")");
          break;
        case 34:   // queryQuit
          // ScummVM without its original GUI (and no confirm_exit): quit.
          // not yet: the original GUI's quit prompt (a Ctrl-C keypress)
          s._quitFromScriptCmd = true;
          log("o8_kernelSetFunctions: queryQuit, the game quits");
          s._shouldQuit = true;
          break;
        case 108:  // buildPaletteShadow
          s.setShadowPaletteSlot(args[1], args[2], args[3], args[4], args[5], args[6]);
          break;
        case 109:  // setPaletteShadow
          s.setShadowPaletteSlot(0, args[1], args[2], args[3], args[4], args[5]);
          break;
        case 118:  // blastShadowObject
          s.enqueueObject(args[1], args[2], args[3], args[4], args[5], args[6], args[7], args[8], 3);
          break;
        case 119:  // superBlastObject
          s.enqueueObject(args[1], args[2], args[3], args[4], args[5], args[6], args[7], args[8], 0);
          break;
        default:
          error("o8_kernelSetFunctions: default case 0x" + args[0].toString(16) + " (len = " + len + ")");
      }
    },

    kernelGetFunctions: function() {
      var args = stackArgs(30, 30), len = args.num, d = s._imuseDigital, x, y, i, eo, a, str;
      switch (args[0]) {
        case 0x73:   // getWalkBoxAt
          s.push(s.getSpecialBox(args[1], args[2]));
          break;
        case 0x74:   // isPointInBox
        case 0xD7:   // getBox
          s.push(bool(s.checkXYInBoxBounds(args[3], args[1], args[2])));
          break;
        case 0xD3:   // getKeyState
          // whether a key is held down, as script_v6.js has it
          s.push(s._keyDownMap && s._keyDownMap[args[1]] ? 1 : 0);
          break;
        case 0xCE:   // getRGBSlot
          s.push(s.remapPaletteColor(args[1], args[2], args[3], -1));
          break;
        case 0xD8:   // findBlastObject
          x = args[1] + (s._camera.cur.x & 7);
          y = args[2] + (s._screenTop | 0);
          for (i = (s._blastObjectQueue || []).length - 1; i >= 0; i--) {
            eo = s._blastObjectQueue[i];
            if (x >= eo.left && x < eo.right && y >= eo.top && y < eo.bottom &&
                !s.getClass(eo.number, kObjectClassUntouchable)) {
              s.push(eo.number);
              return;
            }
          }
          s.push(0);
          break;
        case 0xD9:   // actorHit: used, for example, for the ship-to-ship combat
          a = derefActor(args[1], "actorHit");
          if (a && a.actorHitTest) s.push(bool(a.actorHitTest(args[2], args[3] + (s._screenTop | 0))));
          else {
            // not yet: Actor::actorHitTest (AKOS drawn in hit-test mode)
            debug(1, "o8_kernelGetFunctions: actorHit(" + args[1] + ", " + args[2] + ", " + args[3] + ") not supported");
            s.push(0);
          }
          break;
        case 0xDA:   // lipSyncWidth
          s.push(d ? d.getCurVoiceLipSyncWidth() : 0);
          break;
        case 0xDB:   // lipSyncHeight
          s.push(d ? d.getCurVoiceLipSyncHeight() : 0);
          break;
        case 0xDC:   // actorTalkAnimation
          a = derefActor(args[1], "actorTalkAnimation");
          s.push(a ? a.talkStartFrame : 0);
          break;
        case 0xDD:   // getGroupSfxVol
          s.push(d ? d.diMUSEGetSFXGroupVol() : 0);
          break;
        case 0xDE:   // getGroupVoiceVol
          s.push(d ? d.diMUSEGetVoiceGroupVol() : 0);
          break;
        case 0xDF:   // getGroupMusicVol
          s.push(d ? d.diMUSEGetMusicGroupVol() : 0);
          break;
        case 0xE0:   // readRegistryValue
          // ScummVM reads its settings; this port has none of these, so it
          // answers as ScummVM does with none set: the volumes at their
          // default (192) halved, -1 ("use the game's default") for the rest
          str = s.getStringFromArray(args[1]);
          if (str == "SFX Volume" || str == "Voice Volume" || str == "Music Volume") s.push(96);
          else s.push(-1);
          debug(1, "o8_kernelGetFunctions: readRegistryValue(" + str + ")");
          break;
        case 0xE1:   // imGetMusicPosition
          s.push(d ? d.getCurMusicPosInMs() : 0);
          break;
        case 0xE2:   // musicLipSyncWidth
          s.push(d ? d.getCurMusicLipSyncWidth(args[1]) : 0);
          break;
        case 0xE3:   // musicLipSyncHeight
          s.push(d ? d.getCurMusicLipSyncHeight(args[1]) : 0);
          break;
        default:
          error("o8_kernelGetFunctions: default case 0x" + args[0].toString(16) + " (len = " + len + ")");
          s.push(0);
      }
    },

    getActorChore: function() {
      var a = derefActor(s.pop(), "o8_getActorChore");
      s.push(a ? a.frame | 0 : 0);
    },

    getActorZPlane: function() {
      var a = derefActor(s.pop(), "o8_getActorZPlane"), z;
      if (!a) { s.push(0); return; }
      z = a.forceClip;
      if (z == 100) {
        z = s.getMaskFromBox(a.walkbox);
        if (z > s._gdi.numZBuffer - 1) z = s._gdi.numZBuffer - 1;
      }
      s.push(z);
    },

    getObjectImageX: function() { pushObjectField("x_pos", "o8_getObjectImageX"); },
    getObjectImageY: function() { pushObjectField("y_pos", "o8_getObjectImageY"); },
    getObjectImageWidth: function() { pushObjectField("width", "o8_getObjectImageWidth"); },
    getObjectImageHeight: function() { pushObjectField("height", "o8_getObjectImageHeight"); },

    // the width of the string that follows in the script, in the given
    // charset
    getStringWidth: function() {
      var charset = s.pop(), len = s.resStrLen(s._scriptPointer),
          msg = s.readMessage(s._scriptPointer, len), oldID, cs, buf = [], i, width = 0;
      // skip to the next instruction
      s._scriptPointer.seek(len + 1);
      msg = s.convertMessageToString(msg);
      for (i = 0; i < msg.length; i++) buf.push(msg.charCodeAt(i) & 0xFF);
      buf.push(0);
      // the charset just for this
      oldID = s._charset ? s._charset.curId : null;
      cs = s.getCharsetRenderer(charset);
      if (cs) {
        // CharsetRenderer::getStringWidth, with v7's glyph widths (as
        // string_v7.js measures them)
        width = s.textWidth({getCharWidth: function(c) {
          var g = cs.glyphInfo(c);
          return g ? g.w : 0;
        }}, buf, 0);
        if (oldID !== null && oldID !== undefined) cs.setCurID(oldID);
      }
      s.push(width);
    },

    drawObject: function() {
      var state = s.pop(), y = s.pop(), x = s.pop(), obj = s.pop();
      s.setObjectState(obj, state, x, y);
    },

    /* o6 opcodes that behave differently for v8 in ScummVM ------------------ */

    // the print opcodes run decodeParseString, which v8 replaces with its
    // own (script_v6.js calls its own copy directly)
    printLine: function() {
      s._actorToPrintStrFor = 0xFF;
      s.decodeParseString(0, 0);
    },
    printText: function() { s.decodeParseString(1, 0); },
    printDebug: function() { s.decodeParseString(2, 0); },
    printSystem: function() { s.decodeParseString(3, 0); },
    printActor: function() { s.decodeParseString(0, 1); },
    printEgo: function() {
      s.push(s.scummVar("ego"));
      s.decodeParseString(0, 1);
    },

    // o6_saveRestoreVerbs with v8's sub-op numbers (scumm_v8.h 180-182).
    // ScummVM remaps v8's with "(subOp - 141) + 0xB4", which does not come
    // out at v6's 141-143; v8's own numbers are used here instead.
    saveRestoreVerbs: function() {
      var c = s.pop(), b = s.pop(), a = s.pop(), subOp = s.fetchScriptByte(), slot, slot2;
      // script_v6.cpp: v8's scripts number these 141-143
      subOp = (subOp - 141) + 0xB4;
      switch (subOp) {
        case SO_SAVE_VERBS:
          for (; a <= b; a++) {
            slot = s.getVerbSlot(a, 0);
            if (slot && s._verbs[slot].saveid == 0) s._verbs[slot].saveid = c;
          }
          break;
        case SO_RESTORE_VERBS:
          for (; a <= b; a++) {
            slot = s.getVerbSlot(a, c);
            if (slot) {
              slot2 = s.getVerbSlot(a, 0);
              if (slot2) s.killVerb(slot2);
              slot = s.getVerbSlot(a, c);
              s._verbs[slot].saveid = 0;
            }
          }
          break;
        case SO_DELETE_VERBS:
          for (; a <= b; a++) {
            slot = s.getVerbSlot(a, c);
            if (slot) s.killVerb(slot);
          }
          break;
        default:
          error("o6_saveRestoreVerbs: default case " + subOp);
      }
    },

    // o6_getDateTime: v8 sets the seconds too
    getDateTime: function() {
      o6.getDateTime();
      s.scummVar("timedate_second", new Date().getSeconds());
    },

    // o6_createBoxMatrix: The Dig and CMI put their actors again after
    // (scumm.cpp putActors)
    createBoxMatrix: function() {
      var i, a;
      o6.createBoxMatrix();
      for (i = 1; i < s._actors.length; i++) {
        a = s._actors[i];
        if (a && a.isInCurrentRoom()) a.putActor();
      }
    },

    // o6_soundKludge, with ScummVM's fix for bug #2438: script 11-2016
    // waits for a sound in a loop with no break, which would hang a single-
    // threaded player; a soundKludge followed by a jump there breaks first
    soundKludge: function() {
      o6.soundKludge();
      if (s._game == "comi" && s._roomResource == 11 && s.currentScriptSlotIs(2016) &&
          s._scriptPointer.newRelativeStream(0).readUI8() == 0x66) {
        debug(3, "Working around script bug in room-11-2016");
        o6.breakHere();
      }
    }
  };

  // o8_getObjectImageX and the rest: a field of the room object
  function pushObjectField(field, who) {
    var obj = s.pop(), i = s.getObjectIndex(obj);
    if (i < 1) {
      error(who + ": no object " + obj);
      s.push(0);
      return;
    }
    s.push(s._objs[i][field]);
  }

  // script_v8.cpp ScummEngine_v8::setupOpcodes
  s._opcodeTables = s._opcodeTables || {};
  s._opcodeTables[8] = {
    /* 00 */
    0x01: o6.pushWord,
    0x02: o6.pushWordVar,
    0x03: o6.wordArrayRead,
    /* 04 */
    0x04: o6.wordArrayIndexedRead,
    0x05: o6.dup,
    0x06: o6.pop,
    0x07: o6.not,
    /* 08 */
    0x08: o6.eq,
    0x09: o6.neq,
    0x0a: o6.gt,
    0x0b: o6.lt,
    /* 0C */
    0x0c: o6.le,
    0x0d: o6.ge,
    0x0e: o6.add,
    0x0f: o6.sub,
    /* 10 */
    0x10: o6.mul,
    0x11: o6.div,
    0x12: o6.land,
    0x13: o6.lor,
    /* 14 */
    0x14: o6.band,
    0x15: o6.bor,
    0x16: o8.mod,
    /* 64 */
    0x64: o6["if"],
    0x65: o6.ifNot,
    0x66: o6.jump,
    0x67: o6.breakHere,
    /* 68 */
    0x68: o6.delayFrames,
    0x69: o8.wait,
    0x6a: o6.delay,
    0x6b: o6.delaySeconds,
    /* 6C */
    0x6c: o6.delayMinutes,
    0x6d: o6.writeWordVar,
    0x6e: o6.wordVarInc,
    0x6f: o6.wordVarDec,
    /* 70 */
    0x70: o8.dimArray,
    0x71: o6.wordArrayWrite,
    0x72: o6.wordArrayInc,
    0x73: o6.wordArrayDec,
    /* 74 */
    0x74: o8.dim2dimArray,
    0x75: o6.wordArrayIndexedWrite,
    0x76: o8.arrayOps,
    /* 78 */
    0x79: o6.startScript,
    0x7a: o6.startScriptQuick,
    0x7b: o6.stopObjectCode,
    /* 7C */
    0x7c: o6.stopScript,
    0x7d: o6.jumpToScript,
    0x7e: o6.dummy,              // O_RETURN boils down to a NOP
    0x7f: o6.startObject,
    /* 80 */
    0x80: o6.stopObjectScript,
    0x81: o6.cutscene,
    0x82: o6.endCutscene,
    0x83: o6.freezeUnfreeze,
    /* 84 */
    0x84: o6.beginOverride,
    0x85: o6.endOverride,
    0x86: o6.stopSentence,
    /* 88 */
    0x89: o6.setClass,
    0x8a: o6.setState,
    0x8b: o6.setOwner,
    /* 8C */
    0x8c: o6.panCameraTo,
    0x8d: o6.actorFollowCamera,
    0x8e: o6.setCameraAt,
    0x8f: o8.printActor,         // o6_printActor, v8's decodeParseString
    /* 90 */
    0x90: o8.printEgo,           // o6_printEgo, likewise
    0x91: o6.talkActor,
    0x92: o6.talkEgo,
    0x93: o8.printLine,          // o6_printLine, likewise
    /* 94 */
    0x94: o8.printText,          // o6_printText, likewise
    0x95: o8.printDebug,         // o6_printDebug, likewise
    0x96: o8.printSystem,        // o6_printSystem, likewise
    0x97: o8.blastText,
    /* 98 */
    0x98: o8.drawObject,
    /* 9C */
    0x9c: o8.cursorCommand,
    0x9d: o6.loadRoom,
    0x9e: o6.loadRoomWithEgo,
    0x9f: o6.walkActorToObj,
    /* A0 */
    0xa0: o6.walkActorTo,
    0xa1: o6.putActorAtXY,
    0xa2: o6.putActorAtObject,
    0xa3: o6.faceActor,
    /* A4 */
    0xa4: o6.animateActor,
    0xa5: o6.doSentence,
    0xa6: o6.pickupObject,
    0xa7: o6.setBoxFlags,
    /* A8 */
    0xa8: o8.createBoxMatrix,    // o6_createBoxMatrix, with CMI's putActors
    0xaa: o8.resourceRoutines,
    0xab: o8.roomOps,
    /* AC */
    0xac: o8.actorOps,
    0xad: o8.cameraOps,
    0xae: o8.verbOps,
    0xaf: o6.startSound,
    /* B0 */
    0xb0: o6.startMusic,
    0xb1: o6.stopSound,
    0xb2: o8.soundKludge,        // o6_soundKludge, with CMI's bug #2438 fix
    0xb3: o8.systemOps,
    /* B4 */
    0xb4: o8.saveRestoreVerbs,   // o6_saveRestoreVerbs, v8's sub-ops
    0xb5: o6.setObjectName,
    0xb6: o8.getDateTime,        // o6_getDateTime, with the seconds
    0xb7: o6.drawBox,
    /* B8 */
    0xb9: o8.startVideo,
    0xba: o8.kernelSetFunctions,
    /* C8 */
    0xc8: o6.startScriptQuick2,
    0xc9: o6.startObjectQuick,
    0xca: o6.pickOneOf,
    0xcb: o6.pickOneOfDefault,
    /* CC */
    0xcd: o6.isAnyOf,
    0xce: o6.getRandomNumber,
    0xcf: o6.getRandomNumberRange,
    /* D0 */
    0xd0: o6.ifClassOfIs,
    0xd1: o6.getState,
    0xd2: o6.getOwner,
    0xd3: o6.isScriptRunning,
    /* D4 */
    0xd5: o6.isSoundRunning,
    0xd6: o6.abs,
    /* D8 */
    0xd8: o8.kernelGetFunctions,
    0xd9: o6.isActorInBox,
    0xda: o6.getVerbEntrypoint,
    0xdb: o6.getActorFromXY,
    /* DC */
    0xdc: o6.findObject,
    0xdd: o6.getVerbFromXY,
    0xdf: o6.findInventory,
    /* E0 */
    0xe0: o6.getInventoryCount,
    0xe1: o6.getAnimateVariable,
    0xe2: o6.getActorRoom,
    0xe3: o6.getActorWalkBox,
    /* E4 */
    0xe4: o6.getActorMoving,
    0xe5: o6.getActorCostume,
    0xe6: o6.getActorScaleX,
    0xe7: o6.getActorLayer,
    /* E8 */
    0xe8: o6.getActorElevation,
    0xe9: o6.getActorWidth,
    0xea: o6.getObjectNewDir,
    0xeb: o6.getObjectX,
    /* EC */
    0xec: o6.getObjectY,
    0xed: o8.getActorChore,
    0xee: o6.distObjectObject,
    0xef: o6.distPtPt,
    /* F0 */
    0xf0: o8.getObjectImageX,
    0xf1: o8.getObjectImageY,
    0xf2: o8.getObjectImageWidth,
    0xf3: o8.getObjectImageHeight,
    /* F4 */
    0xf6: o8.getStringWidth,
    0xf7: o8.getActorZPlane
  };

  // every entry must be a function: a name missing from script_v6.js would
  // otherwise only show when a script runs it
  (function() {
    var k;
    for (k in s._opcodeTables[8])
      if (typeof s._opcodeTables[8][k] != "function")
        error("script_v8: opcode 0x" + (+k).toString(16) + " has no function");
  })();

  // input.cpp ScummEngine_v8::processKeyboard: the key the game set with
  // kernel function 29 (F1) runs its main menu, the original save, load and
  // options screen -- not during a movie. (F5 stays the port's own menu.)
  s.defineVersion("8", {
    processKeyboard: function(key) {
      var t = this;
      if (key.code == "F1" && t._keyScriptNo && t._keyScriptKey == 315) {
        if (!t._smushActive) t.runScript(t._keyScriptNo, 0, 0, 0);
        return;
      }
      // Enter and Tab reach the scripts as keys -- the save screen takes a
      // name and Enter -- not as the clicks the older games make of them
      if (key.ascii == 13 || key.ascii == 9) {
        t._mouseAndKeyboardStat = key.ascii;
        return;
      }
      t._baseMethods.processKeyboard.call(t, key);
    }
  });
}());
