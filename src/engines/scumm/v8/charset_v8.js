/*
 * SCUMM v8 -- The Curse of Monkey Island -- writes all its text in NUT
 * fonts, FONT0.NUT to FONT4.NUT in the RESOURCE folder, rather than in
 * charsets kept in the index. Ported from ScummVM's charset.cpp
 * (CharsetRendererNut) and nut_renderer.cpp (NutRenderer::drawCharV7, v8's
 * colours), over the NUT fonts the movie player already reads (smush.js
 * NutFont).
 *
 * The port draws text glyph by glyph on to its text layer, every frame,
 * asking the renderer only for sizes and for a glyph to paint, so the fonts
 * have to be at hand: they are read before the game starts (go).
 */
(function() {
  "use strict";

  var s = ScummVM.engines.SCUMM;
  var NUM_FONTS = 5;

  // charset.cpp CharsetRendererNut: font `id` is font<id>.nut
  function CharsetRendererNut(engine) {
    this.engine = engine;
    this.curId = -1;
    this.font = null;
    this.fontHeight = 0;
  }

  CharsetRendererNut.prototype = {
    setCurID: function(id) {
      var fonts = this.engine._nutFonts || [], f, i, h = 0;
      if (id == -1 || id == null) return !!this.font;
      f = fonts[id];
      if (!f) return false;
      this.curId = id;
      this.font = f;
      // NutRenderer: the font's height is its tallest glyph's
      if (f.maxHeight === undefined) {
        for (i = 0; i < f.chars.length; i++) if (f.chars[i] && f.chars[i].height > h) h = f.chars[i].height;
        f.maxHeight = h;
      }
      this.fontHeight = f.maxHeight;
      return true;
    },

    getCharWidth: function(chr) {
      var g = this.font && this.font.chars[chr & 0xFF];
      return g ? g.width : 0;
    },

    getStringWidth: function(codes) {
      var w = 0, i;
      for (i = 0; i < codes.length; i++) w += this.getCharWidth(codes[i]);
      return w;
    },

    glyphInfo: function(chr) {
      var g = this.font && this.font.chars[chr & 0xFF];
      return g ? {w: g.width, h: g.height, xoff: 0, yoff: 0} : null;
    },

    // nut_renderer.cpp drawCharV7, v8: a glyph's 1s in the text's colour,
    // its other values in their own, its transparent ones left alone.
    // `data` is the RGBA bytes of a dw x dh picture.
    printChar: function(data, dw, dh, chr, x, y, color) {
      var g = this.font && this.font.chars[chr & 0xFF], pal = this.engine._currentPalette,
          i, j, v, rgb, sx, sy, o;
      if (!g) return 0;
      for (j = 0; j < g.height; j++) {
        sy = y + j;
        if (sy < 0 || sy >= dh) continue;
        for (i = 0; i < g.width; i++) {
          sx = x + i;
          if (sx < 0 || sx >= dw) continue;
          v = g.src[j * g.width + i];
          if (v == g.transparency) continue;
          rgb = pal[v == 1 ? color : v];
          if (!rgb) continue;
          o = (sy * dw + sx) * 4;
          data[o] = rgb[0];
          data[o + 1] = rgb[1];
          data[o + 2] = rgb[2];
          data[o + 3] = 255;
        }
      }
      return g.width;
    },

    drawLine: function(data, dw, dh, codes, x, y, color) {
      for (var i = 0; i < codes.length; i++)
        x += this.printChar(data, dw, dh, codes[i], x, y, color);
    }
  };

  // the classic renderer's ways of splitting a message into lines and
  // wrapping them only need the widths
  CharsetRendererNut.prototype.lines = s.CharsetRenderer.prototype.lines;
  CharsetRendererNut.prototype.wrap = s.CharsetRenderer.prototype.wrap;

  s.CharsetRendererNut = CharsetRendererNut;

  s.defineVersion("8", {
    // the fonts first, then the game
    go: function() {
      var t = this, base = t._baseMethods.go, names = [], i, src = ScummVM.source;
      // the first disc's music and voices start being read now, so the
      // first lines are not spoken before they are there
      if (src && src.loadBundle) ["musdisk1.bun", "voxdisk1.bun"].forEach(function(n) { src.loadBundle(n); });
      for (i = 0; i < NUM_FONTS; i++) names.push("font" + i + ".nut");
      Promise.all(names.map(function(n) { return t.fetchSmushFile(n); })).then(function(data) {
        t._nutFonts = data.map(function(d) { return d ? new s.NutFont(d) : null; });
        // the verbs' drawing takes whatever renderer is there
        t._charset = new CharsetRendererNut(t);
        if (!t._nutFonts[0]) log("No FONT0.NUT in the archive: there will be no text");
        base.call(t);
      });
    },

    getCharsetRenderer: function(id) {
      var t = this, cs = t._charset;
      if (!(cs instanceof CharsetRendererNut)) cs = t._charset = new CharsetRendererNut(t);
      if (!cs.setCurID(id) && !cs.setCurID(t._curCharset) && !cs.setCurID(0)) return null;
      return cs;
    }
  });
})();
