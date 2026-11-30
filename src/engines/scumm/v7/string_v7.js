/*
 * SCUMM v7 text -- Full Throttle, The Dig -- ported from ScummVM's
 * string_v7.cpp (TextRenderer_v7, the blast text queue, the subtitle queue
 * and ScummEngine_v7::displayDialog), actor.cpp (ScummEngine_v7::actorTalk)
 * and charset.cpp (CharsetRendererV7).
 *
 * v7 does not print text a character at a time as the older games do. The
 * scripts queue strings (enqueueText, kernel functions 16 and 17) every
 * frame; speech is turned into such strings too (the subtitle queue); the
 * queue is drawn with the frame and emptied at the start of the next. Here
 * the drawn strings become glyphs on the text layer (string.js), marked
 * `blast`, which go once the frame is shown.
 *
 * Only the "old system" is here -- Full Throttle's, and The Dig demo's --
 * with old-style wrapping (English): no '^' codes, '@' is padding.
 */
(function() {
  "use strict";

  var s = ScummVM.engines.SCUMM;

  var kStyleAlignCenter = 0x01, kStyleAlignRight = 0x02, kStyleWordWrap = 0x04;

  /* --- CharsetRendererV7 metrics ---------------------------------------- */

  // charset.cpp CharsetRendererV7::getCharWidth: the glyph's width alone,
  // without the classic renderer's x offset ("kerning")
  function charWidth(cs, c) {
    var g = cs.glyphInfo(c);
    return g ? g.w : 0;
  }

  /* --- TextRenderer_v7 (old style) ---------------------------------------- */

  // the bytes of str from `start`, `len` of them at most (str an array of
  // byte values, 0 at the end)
  function getStringWidth(cs, str, start, len) {
    var width = 0, i = start, end = start + len, c;
    while (i < end && str[i]) {
      c = str[i];
      if (c == 0x40) { i++; continue; }      // '@'
      if (c == 13) break;                     // '\r'
      if (c == 0xFF) {
        i++;
        c = str[i] || 0;
        if (c == 0 || c == 3 || c == 9 || c == 1 || c == 2) return width;
      } else {
        width += charWidth(cs, c);
      }
      i++;
    }
    return width;
  }

  function getStringHeight(cs, str, start, len) {
    var total = 0, lineHeight = 0, i = start, end = start + len, c;
    while (i < end && str[i]) {
      c = str[i];
      if (c == 10) {
        total += (lineHeight ? lineHeight : cs.fontHeight) + 1;
        lineHeight = 0;
      } else if (c != 13) {
        lineHeight = Math.max(lineHeight, cs.fontHeight);
      }
      i++;
    }
    return total + (lineHeight ? lineHeight : cs.fontHeight);
  }

  // drawSubstring: glyphs on to the text layer, the pen moving by each
  // one's width; a glyph past the clip rectangle's right is left out
  function drawSubstring(t, cs, str, start, len, clip, x, y, col) {
    var i, c, w, g;
    for (i = start; i < start + len && str[i]; i++) {
      c = str[i];
      if (c == 10) continue;
      w = charWidth(cs, c);
      g = cs.glyphInfo(c);
      if (g && x >= clip.left - w && x < clip.right && y < clip.bottom)
        t._textLayer.push({x: x, y: y, c: c, color: col, cs: cs.curId, main: true, mask: false, blast: true});
      x += w;
    }
  }

  function trunc(v) { return v < 0 ? Math.ceil(v) : Math.floor(v); }

  function drawString(t, cs, str, clip, x, y, col, flags) {
    var total = 0, lineStart = 0, pos, len, height, width, xpos;
    while (str[total]) total++;
    for (pos = 0; pos <= total; ++pos) {
      if (str[pos] && str[pos] != 10) continue;
      len = pos - lineStart;
      height = getStringHeight(cs, str, lineStart, len);
      if (y < clip.bottom) {
        width = getStringWidth(cs, str, lineStart, len);
        xpos = x;
        if (flags & kStyleAlignCenter) xpos = x - trunc(width / 2);
        else if (flags & kStyleAlignRight) xpos = x - width;
        drawSubstring(t, cs, str, lineStart, len, clip, xpos, y, col);
        y += height;
      }
      lineStart = pos + 1;
    }
  }

  // drawStringWrap: break into lines no wider than the clip rectangle, at
  // spaces (old style: a 0 counts as one too)
  function drawStringWrap(t, cs, str, clip, x, y, col, flags) {
    var len = 0, subW = [], subLen = [], subStart = [0], n = 0, height = 0, lastHeight = 0,
        maxWidth = 0, curWidth = 0, curPos = -1, textStart, separatorWidth, nextSep,
        wordWidth, newWidth, i, clipHeight, xpos, l, clipWidth = clip.right - clip.left;
    function isSpace(c) { return c == 32 || !c; }
    function isBreak(c) { return c == 32 || c == 10 || !c; }
    while (str[len]) len++;

    while (curPos < len) {
      textStart = curPos + 1;
      while (str[textStart] && isSpace(str[textStart])) ++textStart;
      separatorWidth = curPos > 0 ? getStringWidth(cs, str, curPos, textStart - curPos) : 0;
      nextSep = textStart;
      while (!isBreak(str[nextSep])) {
        if (++nextSep == len) break;
      }
      wordWidth = getStringWidth(cs, str, textStart, nextSep - textStart);
      newWidth = curWidth + separatorWidth + wordWidth;
      if (curWidth && newWidth > clipWidth) {
        subW[n] = curWidth;
        subLen[n] = curPos - subStart[n];
        n++;
        newWidth = wordWidth;
        subStart[n] = textStart;
      }
      curWidth = newWidth;
      curPos = nextSep;
      if (!isSpace(str[curPos])) {
        subW[n] = curWidth;
        subLen[n] = curPos - subStart[n];
        n++;
        subStart[n] = curPos + 1;
        curWidth = 0;
      }
    }
    if (curWidth) {
      subW[n] = curWidth;
      subLen[n] = curPos - subStart[n];
      n++;
    }

    for (i = 0; i < n; ++i) {
      maxWidth = Math.max(maxWidth, subW[i]);
      lastHeight = subLen[i] > 0 ? getStringHeight(cs, str, subStart[i], subLen[i]) : 0;
      height += lastHeight;
    }
    clipHeight = height + trunc(lastHeight / 2);
    if (y > clip.bottom - clipHeight) y = clip.bottom - clipHeight;
    if (y < clip.top) y = clip.top;

    for (i = 0; i < n; i++) {
      xpos = x;
      if (flags & kStyleAlignCenter) xpos = x - trunc(subW[i] / 2);
      else if (flags & kStyleAlignRight) xpos = x - subW[i];
      // old style: kept on the screen
      xpos = Math.min(Math.max(xpos, clip.left), t._screenWidth - subW[i]);
      l = subLen[i] > 0 ? subLen[i] : 0;
      drawSubstring(t, cs, str, subStart[i], l, clip, xpos, y, col);
      y += getStringHeight(cs, str, subStart[i], l);
    }
  }

  function bytesOf(text) {
    var out = [], i;
    for (i = 0; i < text.length; i++) out.push(text.charCodeAt(i) & 0xFF);
    out.push(0);
    return out;
  }

  /* --- the engine's side ------------------------------------------------- */

  s.defineVersion("7", {
    // scumm.cpp scummLoop_updateScummVars, v7: the camera's y as well. The
    // camera does not move up and down here yet, so it is the middle of a
    // screen-high room; the scripts take it off room positions to place
    // text and the verb coin on the screen.
    updateScummVars: function() {
      this._baseMethods.updateScummVars.call(this);
      this.scummVar("camera_pos_y", this._camera.cur.y || this._screenHeight / 2);
    },

    // string.cpp ScummEngine_v7::translateText: a line may start with its
    // speech tag, "/TAG/", which is not shown
    convertMessageToString: function(msg) {
      var i;
      this._lastStringTag = "";
      if (msg && msg.charCodeAt(0) == 0x2F) {
        for (i = 1; i < 14 && i < msg.length && msg.charCodeAt(i) != 0x2F; i++) {}
        this._lastStringTag = msg.substring(1, i).toUpperCase();
        msg = msg.substring(i + 1);
      }
      return this._baseMethods.convertMessageToString.call(this, msg);
    },

    // string_v7.cpp enqueueText: drawn with this frame, gone with the next
    enqueueText: function(text, x, y, color, charset, flags) {
      var t = this, conv = t.convertMessageToString(text);
      if (!conv || conv == " ") return;
      t._blastTextQueue = t._blastTextQueue || [];
      if (t._blastTextQueue.length >= 50) return;
      t._blastTextQueue.push({text: bytesOf(conv), x: x, y: y, color: color, charset: charset, flags: flags});
    },

    // string_v7.cpp drawBlastTexts: the queued strings as glyphs
    drawBlastTexts: function() {
      var t = this, q = t._blastTextQueue || [], i, bt, cs, rect, maxWidth, x, y, str0 = t._string[0];
      for (i = 0; i < q.length; i++) {
        bt = q[i];
        cs = t.getCharsetRenderer(bt.charset);
        if (!cs) continue;
        if (bt.flags & kStyleWordWrap) {
          rect = {left: 0, top: 0, right: t._screenWidth, bottom: t._screenHeight};
          x = Math.min(Math.max(bt.x, 80), 240);
          y = Math.min(Math.max(bt.y, 1), 160);
          maxWidth = (str0.right || t._screenWidth - 1) - x - 1;
          if (bt.flags & kStyleAlignCenter) {
            if (maxWidth > x) maxWidth = x;
            rect.left = Math.max(0, x - maxWidth);
            rect.right = Math.min(t._screenWidth, x + maxWidth);
          }
          drawStringWrap(t, cs, bt.text, rect, x, y, bt.color, bt.flags);
        } else {
          rect = {left: 0, top: 0, right: t._screenWidth, bottom: t._screenHeight};
          drawString(t, cs, bt.text, rect, bt.x, bt.y, bt.color, bt.flags);
        }
      }
    },

    // the glyphs go once they have been shown (gfx.js drawDirtyScreenParts)
    clearBlastTextGlyphs: function() {
      var t = this, keep = [], i;
      for (i = 0; i < t._textLayer.length; i++)
        if (!t._textLayer[i].blast) keep.push(t._textLayer[i]);
      t._textLayer = keep;
    },

    // string_v7.cpp removeBlastTexts, at the start of the frame
    removeBlastTexts: function() {
      this._blastTextQueue = [];
    },

    // processSubtitleQueue, old system: every line, at its place, left aligned
    processSubtitleQueue: function() {
      var t = this, q = t._subtitleQueue || [], i, st;
      for (i = 0; i < q.length; i++) {
        st = q[i];
        if (st.center || t.scummVar("voice_mode"))
          t.enqueueText(st.text, st.x, st.y, st.color, st.charset, 0);
      }
    },

    addSubtitleToQueue: function(text, x, y, color, charset, center) {
      var t = this;
      if (!text || text == " ") return;
      t._subtitleQueue = t._subtitleQueue || [];
      if (t._subtitleQueue.length >= 60) return;
      t._subtitleQueue.push({text: text, x: x, y: y, color: color, charset: charset, center: center});
    },

    clearSubtitleQueue: function() {
      this._subtitleQueue = [];
    },

    stopTalk: function() {
      this._baseMethods.stopTalk.call(this);
      this.clearSubtitleQueue();
    },

    // string.cpp ScummEngine_v7::playSpeech: The Dig's (and CoMI's) lines
    // name their speech with their tag, which iMUSE Digital finds in the
    // voice bundle; the talking then lasts as long as that sound plays
    playSpeech: function(tag) {
      var t = this, d = t._imuseDigital, D = ScummVM.engines.SCUMM.DiMUSE;
      if (t._game == "dig" && t.scummVar("voice_mode") == 2) return;
      if ((t._game != "dig" && t._game != "comi") || !tag || !d || !d.startVoice) return;
      if (t._game == "comi" && !t._demo) tag += ".IMX";
      t.stopTalkSound();
      d.stopSound(D.kTalkSoundID);
      d.startVoice(D.kTalkSoundID, tag, t._actorToPrintStrFor);
      // queued: startTalkSound takes it up on the next processSfxQueues
      t.talkSound(0, 0, 2);
    },

    // actor.cpp ScummEngine_v7::actorTalk, the old system
    actorTalk: function(msg) {
      var t = this, a, conv = t.convertMessageToString(msg), i;
      t._charsetBuffer = [];
      for (i = 0; i < conv.length; i++) t._charsetBuffer.push(conv.charCodeAt(i) & 0xFF);
      t._charsetBuffer.push(0);

      // the line's speech, if it has any
      t.playSpeech(t._lastStringTag);

      if (!t._keepText) t.stopTalk();
      if (t._actorToPrintStrFor == 0xFF) {
        t.setTalkingActor(0xFF);
        t._charsetColor = t._string[0].color;
      } else {
        a = t.getActor(t._actorToPrintStrFor);
        if (a) {
          t.setTalkingActor(a.number);
          if (!t._string[0].no_talk_anim) {
            a.runActorTalkScript(a.talkStartFrame);
            t._useTalkAnims = true;
          }
          t._charsetColor = a.talkColor;
        }
      }
      t._charsetBufPos = 0;
      t._talkDelay = 0;
      t._haveMsg = 1;
      t.scummVar("have_msg", 0xFF);
      t._haveActorSpeechMsg = true;
      t.displayDialog();
    },

    // string_v7.cpp ScummEngine_v7::displayDialog, the old system: the
    // message is cut into lines that go on the subtitle queue, drawn each
    // frame until the talking stops
    displayDialog: function() {
      var t = this, a = null, str = t._string[0], saved, sc, cs, metrics, c, st, line = "",
          lineX = 0, lineY = 0, maxwidth, tmpNextLeft, camY;

      t.processSubtitleQueue();
      if (!t._haveMsg) return;

      if (t.getTalkingActor() != 0xFF) a = t.getActor(t.getTalkingActor());

      saved = {x: str.x, y: str.y};
      if (a && str.overhead) {
        // the camera's centre: v7's camera has a y, this port's not yet
        camY = t._camera.cur.y || t._screenHeight / 2;
        str.x = a.getPos().x + t._screenWidth / 2 - t._camera.cur.x;
        sc = trunc(a.scalex * a.talkPosX / 255);
        str.x += trunc((a.talkPosX - sc) / 2) + sc;
        str.y = a.getPos().y - a.elevation + t._screenHeight / 2 - camY;
        sc = trunc(a.scaley * a.talkPosY / 255);
        str.y += trunc((a.talkPosY - sc) / 2) + sc;
        if (str.y > t._screenHeight - 40) str.y = t._screenHeight - 40;
        if (str.y < 1) str.y = 1;
        if (str.x < 80) str.x = 80;
        if (str.x > t._screenWidth - 80) str.x = t._screenWidth - 80;
      }

      cs = t.getCharsetRenderer(a && a.charset ? a.charset : str.charset);
      if (!cs) { str.x = saved.x; str.y = saved.y; return; }
      // v7's widths, for the classic line breaking and centring
      metrics = {getCharWidth: function(ch) { return charWidth(cs, ch); }};

      if (t._talkDelay) { str.x = saved.x; str.y = saved.y; return; }

      if (t._haveMsg != 1) {
        if (!(t._digiSndMode & 2)) t.stopTalk();
        str.x = saved.x; str.y = saved.y;
        return;
      }

      if (a && !str.no_talk_anim) {
        a.runActorTalkScript(a.talkStartFrame);
        t._useTalkAnims = true;
      }

      tmpNextLeft = str.x;
      if (!t._keepText) {
        t.clearSubtitleQueue();
        t._nextLeft = str.x;
        t._nextTop = str.y;
      } else {
        tmpNextLeft = t._nextLeft;
      }

      t._talkDelay = t.scummVar("default_talk_delay");
      maxwidth = (str.right || t._screenWidth - 1) - tmpNextLeft - 1;
      if (str.center) {
        if (maxwidth > t._nextLeft) maxwidth = t._nextLeft;
        maxwidth *= 2;
      }
      t.addLinebreaks(metrics, t._charsetBuffer, t._charsetBufPos, maxwidth);
      if (str.center) {
        t._nextLeft -= trunc(t.textWidth(metrics, t._charsetBuffer, t._charsetBufPos) / 2);
        if (t._nextLeft <= 0) t._nextLeft = 0;
      }

      st = {color: t._charsetColor};
      for (;;) {
        c = t.handleNextCharsetCode(a, st);
        // v7: a wait code leaves the message going (1), not finished
        if (st.stop) {
          if (t._haveMsg == 0xFF) t._haveMsg = 1;
          break;
        }
        if (c == 0) {
          t._haveMsg = 2;
          t._keepText = false;
          break;
        }
        if (c == 13) {
          if (line) {
            t.addSubtitleToQueue(line, lineX, lineY, t._charsetColor, cs.curId, t._haveActorSpeechMsg);
            line = "";
          }
          // newLine
          t._nextLeft = str.x;
          if (str.center) {
            t._nextLeft -= trunc(t.textWidth(metrics, t._charsetBuffer, t._charsetBufPos) / 2);
            if (t._nextLeft < 0) t._nextLeft = 0;
          }
          t._nextTop += cs.fontHeight;
          continue;
        }
        if (!line) {
          lineX = t._nextLeft;
          lineY = t._nextTop;
        }
        line += String.fromCharCode(c);
        t._talkDelay += t.scummVar("charinc");
      }
      if (line)
        t.addSubtitleToQueue(line, lineX, lineY, t._charsetColor, cs.curId, t._haveActorSpeechMsg);

      str.x = saved.x;
      str.y = saved.y;
    }
  });
})();
