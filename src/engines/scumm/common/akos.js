/*
 * AKOS costumes -- v7 on (Full Throttle, The Dig) -- ported from ScummVM's
 * akos.cpp and akos.h. An AKOS resource holds blocks in place of a classic
 * costume's tables:
 *   AKHD  header: flags, chore count, the cels' codec
 *   AKCH  for each chore (direction + frame * 4, or * 8), what each limb does
 *   AKSQ  the limbs' sequences: cels to draw and commands, a small bytecode
 *   AKFO  jump table for AKC_JumpToOffsetInVar
 *   AKOF  for each cel, its pixels' offset in AKCD and its header's in AKCI
 *   AKCI  cel headers (as CostumeInfo: width, height, rel x/y, move x/y)
 *   AKCD  cel pixels
 *   AKPL  the costume's palette (16, 32, 64 or 256 colours)
 * Codec 1 is the classic costumes' run-length format, drawn by
 * CostumeRenderer.mainRoutine (costume.js) with v7's bigger scale table;
 * codec 5 is BOMP; codec 16 ScummVM calls "major/minor".
 *
 * The loader and renderer replace the classic ones for v7
 * (s.costumeLoader / s.costumeRenderer, by defineVersion).
 */
(function() {
  "use strict";

  var s = ScummVM.engines.SCUMM, _system = ScummVM.system;

  /* --- akos.h ------------------------------------------------------------ */

  var AKOS_BYLE_RLE_CODEC = 1, AKOS_CDAT_RLE_CODEC = 5, AKOS_RUN_MAJMIN_CODEC = 16;

  var AKC_ExtendBit = 0x80, AKC_ExtendWordBit = 0x8000, AKC_CelMask = 0x0FFF, CM = 0xC000;
  var AKC_EmptyCel = CM | 0x01,
      AKC_SetVar = CM | 0x10,
      AKC_StartSound = CM | 0x15,
      AKC_IfSoundInVarRunningGoTo = CM | 0x16,
      AKC_IfNotSoundInVarRunningGoTo = CM | 0x17,
      AKC_IfSoundRunningGoTo = CM | 0x18,
      AKC_IfNotSoundRunningGoTo = CM | 0x19,
      AKC_DrawMany = CM | 0x20,
      AKC_CondDrawMany = CM | 0x21,
      AKC_CondRelativeOffsetDrawMany = CM | 0x22,
      AKC_RelativeOffsetDrawMany = CM | 0x25,
      AKC_GoToState = CM | 0x30,
      AKC_IfVarGoTo = CM | 0x31,
      AKC_AddVar = CM | 0x40,
      AKC_SoftSound = CM | 0x42,
      AKC_SoftVarSound = CM | 0x44,
      AKC_SetUserCondition = CM | 0x45,
      AKC_SetVarToUserCondition = CM | 0x46,
      AKC_SetTalkCondition = CM | 0x47,
      AKC_SetVarToTalkCondition = CM | 0x48,
      AKC_StartScript = CM | 0x50,
      AKC_IncVar = CM | 0x60,
      AKC_StartSound_SpecialCase = CM | 0x61,
      AKC_IfVarEQJump = CM | 0x70,
      AKC_IfVarNEJump = CM | 0x71,
      AKC_IfVarLTJump = CM | 0x72,
      AKC_IfVarLEJump = CM | 0x73,
      AKC_IfVarGTJump = CM | 0x74,
      AKC_IfVarGEJump = CM | 0x75,
      AKC_StartAnim = CM | 0x80,
      AKC_StartVarAnim = CM | 0x81,
      AKC_SetVarRandom = CM | 0x82,
      AKC_SetActorZClipping = CM | 0x83,
      AKC_StartActorAnim = CM | 0x84,
      AKC_SetActorVar = CM | 0x85,
      AKC_HideActor = CM | 0x86,
      AKC_SetDrawOffs = CM | 0x87,
      AKC_JumpToOffsetInVar = CM | 0x88,
      AKC_SoundStuff = CM | 0x89,
      AKC_Flip = CM | 0x8A,
      AKC_StartActionOn = CM | 0x8B,
      AKC_StartScriptVar = CM | 0x8C,
      AKC_StartSoundVar = CM | 0x8D,
      AKC_DisplayAuxFrame = CM | 0x8E,
      AKC_IfVarEQDo = CM | 0x90,
      AKC_IfVarNEDo = CM | 0x91,
      AKC_IfVarLTDo = CM | 0x92,
      AKC_IfVarLEDo = CM | 0x93,
      AKC_IfVarGTDo = CM | 0x94,
      AKC_IfVarGEDo = CM | 0x95,
      AKC_EndOfIfDo = CM | 0x9F,
      AKC_StartActorTalkie = CM | 0xA0,
      AKC_IfTalkingGoTo = CM | 0xA1,
      AKC_IfNotTalkingGoTo = CM | 0xA2,
      AKC_StartTalkieInVar = CM | 0xA3,
      AKC_IfAnyTalkingGoTo = CM | 0xA4,
      AKC_IfNotAnyTalkingGoTo = CM | 0xA5,
      AKC_EndSeq = CM | 0xFF;

  var AKQC_PutActorInTheVoid = 1, AKQC_StartSound = 3, AKQC_StartAnimation = 4,
      AKQC_SetZClipping = 5, AKQC_SetXYOffset = 6, AKQC_SetSoundVolume = 7,
      AKQC_SetSoundPan = 8, AKQC_SetSoundPriority = 9;

  var AKAT_Empty = 0, AKAT_LoopLayer = 2, AKAT_RunLayer = 3, AKAT_AlwaysRun = 6,
      AKAT_UserConstant = 7, AKAT_DeltaAnim = 8;

  // akos.cpp bigCostumeScaleTable: three runs of the bytes 0-255 with their
  // bits reversed, the first two ending 0xFE rather than 0xFF
  var bigCostumeScaleTable = (function() {
    var table = [], i, v, r, b;
    for (i = 0; i < 768; i++) {
      v = i & 0xFF;
      for (r = 0, b = 0; b < 8; b++) if (v & (1 << b)) r |= 0x80 >> b;
      table[i] = r;
    }
    table[255] = table[511] = 0xFE;
    return table;
  })();

  function akosCompare(a, b, cmd) {
    switch (cmd) {
      case AKC_IfVarEQJump: case AKC_IfVarEQDo: return a == b;
      case AKC_IfVarNEJump: case AKC_IfVarNEDo: return a != b;
      case AKC_IfVarLTJump: case AKC_IfVarLTDo: return a < b;
      case AKC_IfVarLEJump: case AKC_IfVarLEDo: return a <= b;
      case AKC_IfVarGTJump: case AKC_IfVarGTDo: return a > b;
      case AKC_IfVarGEJump: case AKC_IfVarGEDo: return a >= b;
    }
    return false;
  }

  // util.cpp toSimpleDir(1, dir): one of 8 directions
  function toSimpleDir8(dir) {
    var directions = [22, 72, 107, 157, 202, 252, 287, 337], i;
    for (i = 0; i < 7; i++)
      if (dir >= directions[i] && dir <= directions[i + 1]) return i + 1;
    return 0;
  }

  /* --- reading a block's bytes at offsets ------------------------------- */

  // A block's data as {st, base}: bytes at base + o of the stream's buffer
  function block(akos, tag) {
    var st = s.findResourceData(_system.MKID_BE(tag), akos.newRelativeStream());
    return st ? {st: st, base: st.offset, size: s.getResourceDataSize(st)} : null;
  }
  function B(v, o) { return v.st.readByteAt(v.base + o); }
  function UW(v, o) { return B(v, o) | (B(v, o + 1) << 8); }
  function W(v, o) { var x = UW(v, o); return x >= 0x8000 ? x - 0x10000 : x; }
  function UL(v, o) { return (UW(v, o) | (UW(v, o + 2) << 16)) >>> 0; }
  function BEW(v, o) { return (B(v, o) << 8) | B(v, o + 1); }
  // an AKSQ code: a byte, or with its top bit set a big-endian word
  function code(v, o) { var c = B(v, o); return (c & AKC_ExtendBit) ? BEW(v, o) : c; }

  /* --- the loader ---------------------------------------------------------- */

  s.AkosCostumeLoader = function() {
    var t = this;
    t.akos = null;
    t.id = 0;

    t.loadCostume = function(id) {
      t.id = id;
      t.akos = s.getResourceAddress("costume", id);
    };

    t.hasManyDirections = function() {
      var akhd = block(t.akos, "AKHD");
      return akhd && (UW(akhd, 2) & 2) != 0;
    };

    // AkosCostumeLoader::costumeDecodeData: set each limb going on the
    // chore's sequence
    t.costumeDecodeData = function(a, frame, useMask) {
      var anim, akhd, akch, offs, r, i, mask, c, start, len, cost = a.cost;
      if (a.costume == 0) return;
      t.loadCostume(a.costume);
      if (!t.akos) return;

      if (s._version >= 7 && t.hasManyDirections())
        anim = toSimpleDir8(a.facing) + frame * 8;
      else
        anim = _system.newDirToOldDir(a.facing) + frame * 4;

      akhd = block(t.akos, "AKHD");
      if (!akhd || anim >= UW(akhd, 4)) return;
      akch = block(t.akos, "AKCH");
      if (!akch) return;
      offs = UW(akch, anim * 2);
      if (offs == 0) return;
      r = offs;

      i = 0;
      mask = UW(akch, r); r += 2;
      do {
        if (mask & AKC_ExtendWordBit) {
          c = B(akch, r++);
          if (useMask & AKC_ExtendWordBit) {
            switch (c) {
              case 1:
                cost.animType[i] = AKAT_Empty;
                cost.frame[i] = frame;
                cost.end[i] = cost.start[i] = cost.curpos[i] = 0;
                break;
              case 4:
                cost.stopped |= 1 << i;
                break;
              case 5:
                cost.stopped &= ~(1 << i);
                break;
              default:
                start = UW(akch, r); len = UW(akch, r + 2); r += 4;
                cost.animType[i] = c;
                cost.frame[i] = frame;
                cost.end[i] = start + len;
                cost.start[i] = start;
                cost.curpos[i] = start;
            }
          } else if (c != 1 && c != 4 && c != 5) {
            r += 4;
          }
        }
        i++;
        mask = (mask << 1) & 0xFFFF;
        useMask = (useMask << 1) & 0xFFFF;
      } while (mask);
    };

    // ScummEngine_v6::akos_increaseAnims: step every limb's sequence
    t.increaseAnims = function(a) {
      var aksq, akfo, i, result = false;
      if (!t.akos) return false;
      aksq = block(t.akos, "AKSQ");
      akfo = block(t.akos, "AKFO");
      if (!aksq) return false;
      for (i = 0; i < 16; i++) {
        if (a.cost.animType[i] != AKAT_Empty)
          result = increaseAnim(a, i, aksq, akfo, akfo ? akfo.size / 2 : 0) || result;
      }
      return result;
    };
  };

  // ScummEngine_v6::akos_increaseAnim
  function increaseAnim(a, limb, aksq, akfo, numakfo) {
    var cost = a.cost, animType = cost.animType[limb], endState = cost.end[limb],
        startState = cost.curpos[limb], curState = startState, skipNextState = false,
        needRedraw = false, c, counter, guard = 0, i, j;
    function GB(o) { return B(aksq, curState + o); }
    function GW(o) { return W(aksq, curState + o); }
    function GUW(o) { return UW(aksq, curState + o); }

    for (;;) {
      if (++guard > 10000) { error("akos_increaseAnim: endless sequence in costume " + a.costume); break; }
      c = code(aksq, curState);

      switch (animType) {
        case AKAT_AlwaysRun:
        case AKAT_DeltaAnim:
          switch (c) {
            case AKC_IfVarGoTo: case AKC_AddVar: case AKC_SetVar:
            case AKC_IfVarGEDo: case AKC_IfVarGTDo: case AKC_IfVarLEDo: case AKC_IfVarLTDo:
            case AKC_IfVarNEDo: case AKC_IfVarEQDo:
            case AKC_IfSoundInVarRunningGoTo: case AKC_IfNotSoundInVarRunningGoTo:
            case AKC_IfSoundRunningGoTo: case AKC_IfNotSoundRunningGoTo:
              curState += 5; break;
            case AKC_JumpToOffsetInVar: case AKC_SetActorZClipping: case AKC_StartScriptVar:
            case AKC_StartSoundVar: case AKC_StartScript: case AKC_StartAnim: case AKC_StartVarAnim:
            case AKC_StartSound: case AKC_SoftSound: case AKC_SoftVarSound: case AKC_StartTalkieInVar:
              curState += 3; break;
            case AKC_SoundStuff:
              curState += 8; break;
            case AKC_StartActionOn: case AKC_SetActorVar: case AKC_SetDrawOffs:
              curState += 6; break;
            case AKC_EndOfIfDo: case AKC_HideActor: case AKC_IncVar:
            case AKC_StartSound_SpecialCase: case AKC_EmptyCel: case AKC_EndSeq:
              curState += 2; break;
            case AKC_IfVarGEJump: case AKC_IfVarGTJump: case AKC_IfVarLEJump:
            case AKC_IfVarLTJump: case AKC_IfVarNEJump: case AKC_IfVarEQJump: case AKC_SetVarRandom:
              curState += 7; break;
            case AKC_Flip: case AKC_GoToState: case AKC_StartActorAnim: case AKC_StartActorTalkie:
            case AKC_IfTalkingGoTo: case AKC_IfNotTalkingGoTo:
              curState += 4; break;
            case AKC_RelativeOffsetDrawMany:
              curState += 4;
              // falls through
            case AKC_DrawMany:
              curState += 3;
              counter = B(aksq, curState - 1);
              while (--counter >= 0) {
                curState += 4;
                curState += (B(aksq, curState) & AKC_ExtendBit) ? 2 : 1;
              }
              break;
            case AKC_CondDrawMany: case AKC_CondRelativeOffsetDrawMany:
            case AKC_SetUserCondition: case AKC_SetVarToUserCondition:
            case AKC_SetTalkCondition: case AKC_SetVarToTalkCondition:
              needRedraw = true;
              curState += B(aksq, curState + 2);
              break;
            case AKC_DisplayAuxFrame:
              curState += 4; break;
            default:
              curState += (c & AKC_ExtendWordBit) ? 2 : 1;
          }
          break;
        case AKAT_LoopLayer:
          curState += (c & AKC_ExtendWordBit) ? 2 : 1;
          if (curState > endState) curState = cost.start[limb];
          break;
        case AKAT_RunLayer:
          if (curState != endState) curState += (c & AKC_ExtendWordBit) ? 2 : 1;
          break;
        case AKAT_UserConstant:
          break;
      }

      c = code(aksq, curState);
      if (skipNextState && c != AKC_EndOfIfDo) continue;

      var stop = true;
      switch (c) {
        case AKC_StartActorAnim:
          queCommand(AKQC_StartAnimation, a.getAnimVar(GB(2)), a.getAnimVar(GB(3)), 0);
          stop = false; break;
        case AKC_SetVarRandom:
          a.setAnimVar(GB(6), GW(2) + Math.floor(Math.random() * (GW(4) - GW(2) + 1)));
          stop = false; break;
        case AKC_IfVarGEJump: case AKC_IfVarGTJump: case AKC_IfVarLEJump:
        case AKC_IfVarLTJump: case AKC_IfVarNEJump: case AKC_IfVarEQJump:
          if (akosCompare(a.getAnimVar(GB(4)), GW(5), c)) { curState = GUW(2); break; }
          stop = false; break;
        case AKC_IncVar:
          a.setAnimVar(0, a.getAnimVar(0) + 1);
          stop = false; break;
        case AKC_SetVar:
          a.setAnimVar(GB(4), GW(2));
          stop = false; break;
        case AKC_AddVar:
          a.setAnimVar(GB(4), a.getAnimVar(GB(4)) + GW(2));
          stop = false; break;
        case AKC_Flip:
          a.flip = GW(2) != 0;
          stop = false; break;
        // the actor's sounds (actorOps SO_SOUND), started, set or softened
        // through the queue, which hands them to iMUSE Digital
        case AKC_StartSound:
          i = GB(2) - 1;
          if (i >= 0 && i < 24) queCommand(AKQC_StartSound, a.number, (a.sounds || [])[i] || 0, 0);
          stop = false; break;
        case AKC_StartSound_SpecialCase:
          queCommand(AKQC_StartSound, a.number, (a.sounds || [])[0] || 0, 0);
          stop = false; break;
        case AKC_StartSoundVar:
          // (HE 71 and later only)
          stop = false; break;
        case AKC_SoundStuff:
          i = GB(2) - 1;
          if (i >= 0 && i < 8) {
            j = GB(4);
            if (j < 1 || j > 3) error("akos_increaseAnim:8 invalid code " + j);
            else queCommand(j + 6, a.number, (a.sounds || [])[i] || 0, GB(6));
          }
          stop = false; break;
        case AKC_SoftSound:
          queCommand(AKQC_SetSoundPriority, a.number, (a.sounds || [])[GB(2)] || 0, 0);
          stop = false; break;
        case AKC_SoftVarSound:
          queCommand(AKQC_SetSoundPriority, a.number, (a.sounds || [])[a.getAnimVar(GB(2))] || 0, 0);
          stop = false; break;
        case AKC_StartAnim:
          queCommand(AKQC_StartAnimation, a.number, GB(2), 0);
          stop = false; break;
        case AKC_StartVarAnim:
          queCommand(AKQC_StartAnimation, a.number, a.getAnimVar(GB(2)), 0);
          stop = false; break;
        case AKC_SetActorVar:
          var other = s.getActor ? s.getActor(a.getAnimVar(GB(2))) : null;
          if (other && other.setAnimVar) other.setAnimVar(GB(3), GW(4));
          stop = false; break;
        case AKC_HideActor:
          queCommand(AKQC_PutActorInTheVoid, a.number, 0, 0);
          stop = false; break;
        case AKC_SetActorZClipping:
          queCommand(AKQC_SetZClipping, a.number, GB(2), 0);
          stop = false; break;
        case AKC_SetDrawOffs:
          queCommand(AKQC_SetXYOffset, a.number, GW(2), GW(4));
          stop = false; break;
        case AKC_JumpToOffsetInVar:
          counter = a.getAnimVar(GB(2)) - 1;
          if (!akfo || counter < 0 || counter > numakfo - 1) {
            error("akos_increaseAnim: invalid jump value " + counter);
            break;
          }
          curState = UW(akfo, counter * 2);
          break;
        case AKC_IfVarGoTo:
          if (!a.getAnimVar(GB(4))) { stop = false; break; }
          a.setAnimVar(GB(4), 0);
          curState = GUW(2);
          break;
        case AKC_EndOfIfDo:
          skipNextState = false;
          stop = false; break;
        case AKC_GoToState:
          curState = GUW(2);
          break;
        case AKC_EmptyCel: case AKC_EndSeq: case AKC_DrawMany:
        case AKC_DisplayAuxFrame: case AKC_RelativeOffsetDrawMany:
          break;
        case AKC_CondDrawMany: case AKC_CondRelativeOffsetDrawMany:
          needRedraw = true;
          break;
        case AKC_StartActionOn: case AKC_StartScript: case AKC_StartScriptVar:
          stop = false; break;
        case AKC_IfVarEQDo: case AKC_IfVarNEDo: case AKC_IfVarLTDo:
        case AKC_IfVarLEDo: case AKC_IfVarGTDo: case AKC_IfVarGEDo:
          if (!akosCompare(a.getAnimVar(GB(4)), GW(2), c)) skipNextState = true;
          stop = false; break;
        case AKC_IfSoundInVarRunningGoTo: case AKC_IfSoundRunningGoTo:
          // no sound runs yet: never taken
          stop = false; break;
        case AKC_IfNotSoundInVarRunningGoTo: case AKC_IfNotSoundRunningGoTo:
          curState = GUW(2);
          break;
        case AKC_IfAnyTalkingGoTo:
          if (s.scummVar("talk_actor") != 0) { curState = GUW(2); break; }
          stop = false; break;
        case AKC_IfNotAnyTalkingGoTo:
          if (s.scummVar("talk_actor") == 0) { curState = GUW(2); break; }
          stop = false; break;
        default:
          if ((c & CM) == CM) error("Undefined uSweat token " + c.toString(16));
      }
      if (stop) break;
    }

    cost.curpos[limb] = curState;
    return needRedraw || curState != startState;
  }

  /* --- the command queue (akos_queCommand / akos_processQueue) ---------- */

  var queue = [];
  function queCommand(cmd, actor, param1, param2) {
    if (queue.length >= 32) { error("akos_queCommand: queue full"); return; }
    queue.push({cmd: cmd, actor: actor, param1: param1, param2: param2});
  }

  // actor.cpp Actor::remapActorPalette: the costume's colours (its RGBS
  // block) scaled by r, g, b / 256, each set to the nearest colour of the
  // room's palette (kernel functions 13 and 14: Full Throttle's actors in
  // the dark or in coloured light)
  s.remapActorPalette = function(a, rFact, gFact, bFact, threshold) {
    var akos, akpl, rgbs, i, r, g, b, c;
    if (!a || !a.isInCurrentRoom()) return;
    akos = a.costume ? s.getResourceAddress("costume", a.costume) : null;
    if (!akos) return;
    akpl = block(akos, "AKPL");
    rgbs = block(akos, "RGBS");
    if (!akpl || !rgbs) return;
    for (i = 0; i < akpl.size; i++) {
      r = B(rgbs, i * 3); g = B(rgbs, i * 3 + 1); b = B(rgbs, i * 3 + 2);
      c = B(akpl, i);
      // generic palette entries keep their colour on shadowed actors
      if (!a.shadow_mode || c >= 16)
        a.palette[i] = s.remapPaletteColor((r * rFact) >> 8, (g * gFact) >> 8, (b * bFact) >> 8, threshold);
    }
  };

  // ScummEngine_v7::akos_processQueue: last queued first
  s.akosProcessQueue = function() {
    var q, a;
    while (queue.length) {
      q = queue.pop();
      a = s.getActor ? s.getActor(q.actor) : s._actors[q.actor];
      if (!a) continue;
      switch (q.cmd) {
        case AKQC_PutActorInTheVoid:
          a.putActor(0, 0, 0);
          break;
        case AKQC_StartSound:
          if (q.param1 != 0 && s._imuseDigital) s._imuseDigital.startSfx(q.param1, 63);
          break;
        case AKQC_StartAnimation:
          a.startAnimActor(q.param1);
          break;
        case AKQC_SetZClipping:
          a.forceClip = q.param1;
          break;
        case AKQC_SetXYOffset:
          a.heOffsX = q.param1;
          a.heOffsY = q.param2;
          break;
        case AKQC_SetSoundVolume:
          if (q.param1 != 0 && s._imuseDigital) s._imuseDigital.setVolume(q.param1, q.param2);
          break;
        case AKQC_SetSoundPan:
          if (q.param1 != 0 && s._imuseDigital) s._imuseDigital.setPan(q.param1, q.param2);
          break;
        case AKQC_SetSoundPriority:
          if (q.param1 != 0 && s._imuseDigital) s._imuseDigital.setPriority(q.param1, q.param2);
          break;
        default:
          break;
      }
    }
  };

  /* --- the renderer ---------------------------------------------------- */

  // The classic renderer, its drawCostume and run-length decoder kept, with
  // AKOS's own palette, facing, costume and limbs
  s.AkosRenderer = function() {
    var t = new s.CostumeRenderer(), akhd, akof, akci, aksq, akcd, akpl, codec = 0;
    t.loader = {format: 0, numColors: 0};
    t.akosRendering = true;
    t.scaleTable = bigCostumeScaleTable;
    t.scaleTableSize = 384;
    t.scaleIndexMask = -1;
    t.useBompPalette = false;

    t.setCostume = function(costume) {
      var akos = s.getResourceAddress("costume", costume);
      akhd = block(akos, "AKHD");
      akof = block(akos, "AKOF");
      akci = block(akos, "AKCI");
      aksq = block(akos, "AKSQ");
      akcd = block(akos, "AKCD");
      akpl = block(akos, "AKPL");
      codec = akhd ? UW(akhd, 8) : 0;
    };

    // AkosRenderer::setPalette: the actor's colours where set, else the
    // costume's; a 256-colour costume's BOMP cels take the actor's palette
    // unless its first entry is 255
    t.setPalette = function(newPalette) {
      var size = akpl ? akpl.size : 0, i, c;
      t.numColors = size;
      t.useBompPalette = false;
      if (!size) return;
      for (i = 0; i < size; i++) {
        c = newPalette ? newPalette[i] : 0xFF;
        t.palette[i] = (c != 0xFF && c !== undefined) ? c : B(akpl, i);
      }
      if (size == 256) {
        c = newPalette ? newPalette[0] : 0xFF;
        if (c == 255 || c === undefined) t.palette[0] = 255;
        else t.useBompPalette = true;
      }
    };

    t.setFacing = function(a) {
      t.mirror = _system.newDirToOldDir(a.facing) != 0 || (akhd && (UW(akhd, 2) & 1) != 0);
      if (a.flip) t.mirror = !t.mirror;
    };

    function cel(c) {
      var o = (c & AKC_CelMask) * 6, cd = UL(akof, o), ci = UW(akof, o + 4);
      t.srcptr = akcd.st.newAbsoluteStream(akcd.base + cd);
      t.width = UW(akci, ci);
      t.height = UW(akci, ci + 2);
      return ci;
    }

    function paint(xMoveCur, yMoveCur) {
      switch (codec) {
        case AKOS_BYLE_RLE_CODEC: return t.mainRoutine(xMoveCur, yMoveCur);
        case AKOS_CDAT_RLE_CODEC: return paintCelCDATRLE(xMoveCur, yMoveCur);
        case AKOS_RUN_MAJMIN_CODEC: return paintCelMajMin(xMoveCur, yMoveCur);
      }
      error("akos_drawLimb: invalid codec " + codec);
      return 0;
    }

    // AkosRenderer::drawLimb
    t.drawLimb = function(a, limb) {
      var cost = a.cost, p, c, ci, xMoveCur, yMoveCur, result = 0, extra, i, lastDx = 0, lastDy = 0;
      if (!aksq || !akof) return 0;
      if (cost.animType[limb] == AKAT_Empty || (cost.stopped & (1 << limb))) return 0;

      p = cost.curpos[limb];
      c = code(aksq, p);

      if (c == AKC_CondDrawMany || c == AKC_CondRelativeOffsetDrawMany) {
        // the conditions are the HE games'; v7 draws every layer
        extra = B(aksq, p + 3);
        p += extra + 2;
        c = c == AKC_CondDrawMany ? AKC_DrawMany : AKC_RelativeOffsetDrawMany;
      }

      if (c == AKC_EmptyCel || c == AKC_EndSeq) return 0;

      if (c != AKC_DrawMany && c != AKC_RelativeOffsetDrawMany) {
        ci = cel(c);
        xMoveCur = t.xmove + W(akci, ci + 4);
        yMoveCur = t.ymove + W(akci, ci + 6);
        t.xmove += W(akci, ci + 8);
        t.ymove -= W(akci, ci + 10);
        return paint(xMoveCur, yMoveCur);
      }

      if (c == AKC_RelativeOffsetDrawMany) {
        lastDx = W(aksq, p + 2);
        lastDy = W(aksq, p + 4);
        p += 4;
      }
      extra = B(aksq, p + 2);
      p += 3;
      for (i = 0; i != extra; i++) {
        c = code(aksq, p + 4);
        cel(c);
        xMoveCur = t.xmove + W(aksq, p);
        yMoveCur = t.ymove + W(aksq, p + 2);
        if (i == extra - 1) {
          t.xmove += lastDx;
          t.ymove -= lastDy;
        }
        p += (B(aksq, p + 4) & AKC_ExtendBit) ? 6 : 5;
        result |= paint(xMoveCur, yMoveCur);
      }
      return result;
    };

    /* the out buffer, a pixel at a time (as blast.js) */
    function outGet(x, y) {
      var px = t.out.pixels;
      return px.buffer[px.offset + y * t.out.pitch + x].charCodeAt(0);
    }
    function outSet(x, y, c) {
      var px = t.out.pixels;
      px.buffer[px.offset + y * t.out.pitch + x] = String.fromCharCode(c & 0xFF);
    }
    // the z-plane bit at x, y of the out buffer (x as the out buffer counts)
    function maskRow(y) {
      return s._gdi.getMaskBuffer(Math.floor(s._virtscreens[0].xstart / 8), y, t.zbuf);
    }
    // (the mask buffer is a WritableStream: an array of one-character strings)
    function masked(row, x) {
      var v = row && row.buffer[row.offset + (x >> 3)];
      return v && (v.charCodeAt(0) & (0x80 >> (x & 7)));
    }
    function shade(c, x, y) {
      var shadow = s._shadowPalette;
      if (t.shadow_mode == 1) {
        if (c == 13 && shadow) c = shadow[outGet(x, y)];
      } else if (t.shadow_mode == 3) {
        if (c < 8 && shadow) c = shadow[(c << 8) + outGet(x, y)];
      }
      return c;
    }
    function markDrawn(left, top, right, bottom) {
      if (t.draw_top > top) t.draw_top = top;
      if (t.draw_bottom < bottom) t.draw_bottom = bottom;
      if (t.draw_left > left) t.draw_left = left;
      if (t.draw_right < right) t.draw_right = right;
    }

    // AkosRenderer::paintCelCDATRLE: a BOMP cel, unscaled, maybe mirrored
    function paintCelCDATRLE(xMoveCur, yMoveCur) {
      var x0, y0, w = t.width, h = t.height, line = new Uint8Array(w + 8), src = t.srcptr,
          pos = src.offset, y, x, i, c, sx, row, ow = t.out.w, oh = t.out.h;
      // (ScummVM has no hit test for these cels either)
      if (t.actorHitMode) return 0;
      if (!t.mirror) x0 = (t.actorX - xMoveCur - w) + 1;
      else x0 = t.actorX + xMoveCur;
      y0 = t.actorY + yMoveCur;
      if (x0 >= ow || x0 + w <= 0 || y0 >= oh || y0 + h <= 0) return 0;
      markDrawn(Math.max(0, x0), Math.max(0, y0), Math.min(ow, x0 + w), Math.min(oh, y0 + h));
      for (y = 0; y < h; y++) {
        s.bompDecodeLine(line, src, pos + 2, w);
        pos += (src.readByteAt(pos) | (src.readByteAt(pos + 1) << 8)) + 2;
        if (y0 + y < 0 || y0 + y >= oh) continue;
        row = maskRow(y0 + y);
        for (i = 0; i < w; i++) {
          x = x0 + i;
          if (x < 0 || x >= ow) continue;
          // bompDecodeLineReverse for a mirrored cel
          c = line[t.mirror ? i : w - 1 - i];
          if (c == 255 || masked(row, x)) continue;
          if (t.useBompPalette) { c = t.palette[c]; if (c == 255) continue; }
          outSet(x, y0 + y, shade(c, x, y0 + y));
        }
      }
      t.useBompPalette = false;
      return 0;
    }

    // gfx.cpp MajMinCodec and AkosRenderer::paintCelMajMin
    function paintCelMajMin(xMoveCur, yMoveCur) {
      var w = t.width, h = t.height, ow = t.out.w, oh = t.out.h, left, top, x, y, i,
          src = t.srcptr, base = src.offset, mm, line = new Uint8Array(w), row, c;
      if (t.actorHitMode) return 0;
      if (!t.mirror) left = (t.actorX - xMoveCur - w) + 1;
      else left = t.actorX + xMoveCur;
      top = t.actorY + yMoveCur;
      if (left >= ow || left + w <= 0 || top >= oh || top + h <= 0) return 0;
      markDrawn(Math.max(0, left), Math.max(0, top), Math.min(ow, left + w), Math.min(oh, top + h));

      // the bit reader: first byte the colour width, then a colour, then bits
      mm = {repeatMode: false, repeatCount: 0, shift: src.readByteAt(base),
            color: src.readByteAt(base + 1),
            bits: src.readByteAt(base + 2) | (src.readByteAt(base + 3) << 8),
            numBits: 16, at: base + 4};
      function readBits(n) {
        var v;
        if (mm.numBits <= 8) {
          mm.bits |= src.readByteAt(mm.at++) << mm.numBits;
          mm.numBits += 8;
        }
        v = mm.bits & ((1 << n) - 1);
        mm.numBits -= n;
        mm.bits >>>= n;
        return v;
      }
      function decodeLine(n) {
        var k = 0, diff;
        while (n--) {
          line[k++] = mm.color;
          if (!mm.repeatMode) {
            if (readBits(1)) {
              if (readBits(1)) {
                diff = readBits(3) - 4;
                if (diff) mm.color = (mm.color + diff) & 0xFF;
                else { mm.repeatMode = true; mm.repeatCount = readBits(8) - 1; }
              } else {
                mm.color = readBits(mm.shift);
              }
            }
          } else if (--mm.repeatCount == 0) {
            mm.repeatMode = false;
          }
        }
      }
      for (y = 0; y < h; y++) {
        decodeLine(w);
        if (top + y < 0 || top + y >= oh) continue;
        row = maskRow(top + y);
        for (i = 0; i < w; i++) {
          x = t.mirror ? left + i : left + w - 1 - i;
          if (x < 0 || x >= ow) continue;
          c = line[i];
          if (c == 255 || masked(row, x)) continue;
          outSet(x, top + y, shade(c, x, top + y));
        }
      }
      return 0;
    }

    return t;
  };

  /* --- v7 uses them ---------------------------------------------------- */

  s.defineVersion("7", {
    costumeLoader: new s.AkosCostumeLoader(),
    costumeRenderer: new s.AkosRenderer(),
    // ScummEngine_v6::processActors: then what the sequences queued
    processActors: function() {
      this._baseMethods.processActors.call(this);
      s.akosProcessQueue();
    }
  });
})();
