(function() {
  var _system = ScummVM.system,
      s = ScummVM.engines.SCUMM;

  var screens = ["main", "text", "verb", "unknown"];
  var MKID_BE = ScummVM.system.MKID_BE;
  var IMxx_tags = [ MKID_BE('IM00'), MKID_BE('IM01'), MKID_BE('IM02'), MKID_BE('IM03'), MKID_BE('IM04'), MKID_BE('IM05'), MKID_BE('IM06'), MKID_BE('IM07'), MKID_BE('IM08'), MKID_BE('IM09'), MKID_BE('IM0A'), MKID_BE('IM0B'), MKID_BE('IM0C'), MKID_BE('IM0D'), MKID_BE('IM0E'), MKID_BE('IM0F'), MKID_BE('IM10') ];
  var zplane_tags = [  MKID_BE('ZP00'), MKID_BE('ZP01'), MKID_BE('ZP02'), MKID_BE('ZP03'), MKID_BE('ZP04') ];

    function debugBitmap(bitmap, w, h) {
      var i = 0, j = 0, out = "", bitmap = bitmap.newRelativeStream(0);
      for(i=0; i < h; i++) {
        var line = i+"  -> ";
        for(j=0; j < w; j++) {
          line += bitmap.readUI8() + " ";
        }
        out += line + "<br />";
      }
      log(out);
    }


  s.VirtScreen = function(n) {
    var t = this;
    this.number = n;
    this.name = screens[n];
    this.topline = 0;
    this.xstart = 0;
    this.backBuf = null;
    this.pixels = null;
    this.pitch = 0;

    t.getPixels = function(x, y) {
      return t.pixels.newRelativeStream(y * t.pitch + (t.xstart + x));
    };

    t.getBackPixels = function(x, y) {
      return t.backBuf.newRelativeStream(y * t.pitch + (t.xstart + x));
    };

  };

  s.Gdi = function(engine) {
    var t = this;
    t.engine = engine;
    t.paletteMod = 0;
    t.roomPalette = engine._roomPalette;
    t.numStrips = 0;
    t.transparentColor = 255;
    t.decomp_shr = 0;
    t.decomp_mask = 0;
    t.vertStripNextInc = 0;
    t.zBufferDisabled = false;
    t.objectMode = false;
    t.numZBuffer = 0;
    t.imgBufOffs = [0, 0, 0, 0, 0, 0, 0, 0];
    t.numStrips = Math.floor(engine._screenWidth / 8);
    // gfx.cpp Gdi::init: v7 scrolls a pixel at a time, drawing one strip
    // more than the screen holds, in a buffer 8 pixels wider
    if(engine._version >= 7) t.numStrips += 1;
    
    t.dbAllowMaskOr = 1 << 0;
    t.dbDrawMaskOnAll = 1 << 1;
    t.dbObjectMode = 2 << 2;

    t.drawBitmap = function(src, vs, x, y, width, height, stripnr, numstrip, flag) {
      var vm = t.engine, dst, limit, numstrip, sx, frontBuf, transpStrip, offset, k;
      var v8 = vm._version == 8, numzbuf = 0, zplane_list = [],
          // v8: the image given is the SMAP itself
          smap_ptr = v8 ? src : vm.findResource(_system.MKID_BE("SMAP"), src),
          tmsk_ptr = v8 ? null : vm.findResource(_system.MKID_BE("TMSK"), src);

      zplane_list = t.getZPlanes(src, false);
      numzbuf = zplane_list.length;

      t.vertStripNextInc = height * vs.pitch - 1;
      t.objectMode = (flag & t.dbObjectMode) == t.dbObjectMode;

      sx = x - Math.floor(vs.xstart / 8);
      if(sx < 0) {
        numstrip -= -sx;
        x += -sx;
        stripnr += -sx;
        sx = 0;
      }

      limit = Math.floor(Math.max(vm._roomWidth, vs.w) / 8) - x;
      if(limit > numstrip)
        limit = numstrip;
      if(limit > t.numStrips - sx)
        limit = t.numStrips - sx;

      for(k = 0; k < limit; ++k, ++stripnr, ++sx, ++x) {
        offset = y * vs.pitch + (x * 8);
        // adjust vs dirty
        if(vs.number == 0) {
          dst = vs.backBuf.newRelativeStream(offset);
        } else {
          dst = vs.pixels.newRelativeStream(offset);
        }
        transpStrip = t.drawStrip(dst, vs, x, y, width, height, stripnr, smap_ptr);
        // gfx.cpp: CoMI goes by the object's flag alone
        if(v8) transpStrip = true;

        if(vs.number == 0) {
          dst = vs.backBuf.newRelativeStream(offset);
          frontBuf = vs.pixels.newRelativeStream(offset);
          // gfx.cpp: with the room lights off the screen stays black
          if(vm.isLightOn())
            t.copy8Col(frontBuf, vs.pitch, dst, height, 1);
          else
            t.clear8Col(frontBuf, vs.pitch, height);
        }

        t.decodeMask(x, y, width, height, stripnr, numzbuf, zplane_list, transpStrip, flag, tmsk_ptr);

        // Debug mask
        // var dst1, dst2, mask_ptr, i, h, j, maskbits;
        // for(i = 0; i < numzbuf; i++) {
        //   dst1 = vs.pixels.newRelativeStream(offset);
        //   dst2 = null;
        //   if(vs.number == 0) {
        //     dst2 = vs.backBuf.newRelativeStream(offset);
        //   }
        //   mask_ptr = t.getMaskBuffer(x, y, i);
        //   for(h = 0; h < height - 1; h++) {
        //     maskbits = mask_ptr.readUI8();
        //     // window.console.log("mask x "+x+" y "+h+" "+maskbits.toString(2));
        //     for(j = 0; j < 8; j++) {
        //       if(maskbits & 0x80) {
        //         dst1.writeUI8(12 + i);
        //         // if(dst2) dst2.writeUI8(12);
        //       } else {
        //         dst1.seek(1);
        //         // if(dst2) dst2.seek(1);
        //       }
        //       maskbits <<= 1;
        //     }
        //     dst1.seek(vs.pitch - 8);
        //     mask_ptr.seek(t.numStrips - 1);
        //     // if(dst2) dst2.seek(vs.pitch - 8);
        //   }
        // }
      }
      // debugBitmap(vs.pixels, 320, 200);
    };

    var curStrip = 0;

    t.drawStrip = function(dst, vs, x, y, width, height, stripnr, smap_ptr) {
      var offset = -1, smapLen, headerOffset = smap_ptr.offset, smap = smap_ptr.newRelativeStream(-headerOffset);

      curStrip = stripnr;
      smap.readUI32(true);
      smapLen = smap.readUI32(true);
      if(t.engine._version == 8) {
        // v8: the strips' offsets are in BSTR > WRAP > OFFS, 24 bytes in,
        // and count from that OFFS
        if(stripnr * 4 + 8 < smapLen)
          offset = smap.seek(24 + stripnr * 4 + 8, true).readUI32();
        smap.offset = 24 + offset;
        return t.decompressBitmap(dst, vs.pitch, smap, height);
      }
      if(stripnr * 4 + 8 < smapLen)
        offset = smap.seek(stripnr * 4 + 8, true).readUI32();
      smap.offset = offset;
      return t.decompressBitmap(dst, vs.pitch, smap, height);
    };

    t.getMaskBuffer = function(x, y, z) {
      var buf = t.engine.getResourceAddress("buffer", 9), offset = x + y * t.numStrips + t.imgBufOffs[z];
      buf.seek(0, true);
      return buf.newRelativeStream(offset - 8);
    }

    t.decodeMask = function(x, y, width, height, stripnr, numzbuf, zplane_list, transpStrip, flag, tmsk_ptr) {
      var t = this, i, mask_ptr, z_plane_ptr, offs;

      if(flag & t.dbDrawMaskOnAll) {
        // Sam & Max's inventory box and speech icons: the object's one mask
        // goes into every z-plane, so it covers every actor
        if(!zplane_list[1]) return;
        offs = t.engine._version == 8 ? zplane_list[1].newRelativeStream(stripnr * 4 + 8).readUI32()
                                      : zplane_list[1].newRelativeStream(stripnr * 2 + 8).readUI16();
        for(i = 0; i < numzbuf; i++) {
          z_plane_ptr = zplane_list[1].newRelativeStream(offs);
          mask_ptr = t.getMaskBuffer(x, y, i);
          if(transpStrip && (flag & t.dbAllowMaskOr))
            t.decompressMaskImgOr(mask_ptr, z_plane_ptr, height);
          else
            t.decompressMaskImg(mask_ptr, z_plane_ptr, height);
        }
      } else {
        for(i = 1; i < numzbuf; i++) {
          var offs, zplane;

          if(!zplane_list[i])
            continue;

          // v8's offsets are 32-bit
          if(t.engine._version == 8) {
            zplane = zplane_list[i].newRelativeStream(stripnr * 4 + 8);
            offs = zplane.readUI32();
          } else {
            zplane = zplane_list[i].newRelativeStream(stripnr * 2 + 8);
            offs = zplane.readUI16();
          }

          mask_ptr = t.getMaskBuffer(x, y, i);

          if(offs) {
            z_plane_ptr = zplane_list[i].newRelativeStream(offs);
            if(tmsk_ptr) {
              var tmsk = tmsk_ptr.seek(8).readUI16();
              t.decompressTMSK(mask_ptr, tmsk, z_plane_ptr, height);
            } else if(transpStrip && (flag & t.dbAllowMaskOr)) {
              t.decompressMaskImgOr(mask_ptr, z_plane_ptr, height);
            } else {
              t.decompressMaskImg(mask_ptr, z_plane_ptr, height);
            }
          } else {
            // no mask data in this strip: clear it, one byte per row
            if(!(transpStrip && (flag & t.dbAllowMaskOr)))
              for(var h = 0; h < height; h++) {
                mask_ptr.writeUI8(0);
                mask_ptr.seek(t.numStrips - 1);
              }
          }
        }
      }
    };

    // gfx.cpp decompressMaskImgOr: as decompressMaskImg, but OR-ed into
    // what is there, for transparent strips
    t.decompressMaskImgOr = function(dst, src, height) {
      var b, c;
      function orByte(v) {
        var p = dst.offset;
        dst.writeByteAt(p, dst.readUI8() | v);
        dst.offset = p + 1;
      }
      while(height) {
        b = src.readUI8();
        if(b & 0x80) {
          b &= 0x7F;
          var c = src.readUI8();
          do {
            orByte(c);
            dst.seek(t.numStrips - 1);
            --height;
          } while(--b && height);
        } else {
          do {
            orByte(src.readUI8());
            dst.seek(t.numStrips - 1);
            --height;
          } while(--b && height);
        }
      }
    };

    t.decompressMaskImg = function(dst, src, height) {
      var b,c;
      while(height) {
        b = src.readUI8();
        if(b & 0x80) {
          b &= 0x7F;
          var c = src.readUI8();
          do {
            dst.writeUI8(c);
            dst.seek(t.numStrips - 1);
            --height;
          } while(--b && height);
        } else {
          do {
            dst.writeUI8(src.readUI8());
            dst.seek(t.numStrips - 1);
            --height;
          } while(--b && height);
        }
      }
    };

    // gfx.cpp decompressBitmap. The codes ending in "T" (34-38, 44-48,
    // 84-88, 124-128) and 149 are the same codecs with a transparent colour,
    // used by object images; they were missing, so those strips were not
    // drawn at all.
    t.decompressBitmap = function(dst, dstPitch, src, numLinesToProcess) {
      var code = src.readUI8(), transpStrip = false;
      t.paletteMod = 0;
      t.decomp_shr = code % 10;
      t.decomp_mask = 0xFF >> (8 - t.decomp_shr);

      // the v3 VGA games' own codecs (GF_OLD256), column by column
      if(t.engine._version == 3 && (code == 1 || code == 2 || code == 3 || code == 4 || code == 7)) {
        t.drawStripOld256(code, dst, dstPitch, src, numLinesToProcess);
      } else if(code == 1) {
        t.drawStripRaw(dst, dstPitch, src, numLinesToProcess, false);
      } else if(code >= 14 && code <= 18) {
        t.drawStripBasicV(dst, dstPitch, src, numLinesToProcess, false);
      } else if(code >= 24 && code <= 28) {
        t.drawStripBasicH(dst, dstPitch, src, numLinesToProcess, false);
      } else if(code >= 34 && code <= 38) {
        transpStrip = true;
        t.drawStripBasicV(dst, dstPitch, src, numLinesToProcess, true);
      } else if(code >= 44 && code <= 48) {
        transpStrip = true;
        t.drawStripBasicH(dst, dstPitch, src, numLinesToProcess, true);
      } else if((code >= 64 && code <= 68) || (code >= 104 && code <= 108)) {
        t.drawStripComplex(dst, dstPitch, src, numLinesToProcess, false);
      } else if((code >= 84 && code <= 88) || (code >= 124 && code <= 128)) {
        transpStrip = true;
        t.drawStripComplex(dst, dstPitch, src, numLinesToProcess, true);
      } else if(code == 149) {
        t.drawStripRaw(dst, dstPitch, src, numLinesToProcess, true);
      } else {
        log("unknown decompressBitmap code "+code);
      }
      return transpStrip;
    };

    // gfx.cpp drawStripRaw (GF_OLD256) and unkDecode8 to 11: these fill
    // a strip a column at a time, top to bottom, then the next column
    t.drawStripOld256 = function(code, dst, dstPitch, src, height) {
      var base = dst.offset, pal = t.roomPalette, col = 0, row = 0, done = false,
          buffer = 0, mask = 128, i, n, c, color, run, numcolors, local, inc, h;
      function put(color) {
        if(done) return;
        dst.writeByteAt(base + row * dstPitch + col, pal[color & 0xFF]);
        if(++row == height) {
          row = 0;
          if(++col == 8) done = true;
        }
      }
      // READ_BIT_256 / READ_N_BITS: bits taken lowest first
      function bit() {
        if((mask <<= 1) == 256) {
          buffer = src.readUI8();
          mask = 1;
        }
        return (buffer & mask) != 0 ? 1 : 0;
      }
      function bits(count) {
        var v = 0, b;
        for(b = 0; b < count; b++) v += bit() << b;
        return v;
      }
      switch(code) {
        case 1:
          while(!done) put(src.readUI8());
        break;
        case 2:
          while(!done) {
            run = src.readUI8() + 1;
            color = src.readUI8();
            while(run-- && !done) put(color);
          }
        break;
        case 3:
          run = 0;
          while(!done) {
            c = bits(4);
            switch(c >> 2) {
              case 0:
                color = bits(4);
                for(i = 0; i < (c & 3) + 2; i++) put(run * 16 + color);
              break;
              case 1:
                for(i = 0; i < (c & 3) + 1; i++) put(run * 16 + bits(4));
              break;
              case 2:
                run = bits(4);
              break;
            }
          }
        break;
        case 4:
          numcolors = src.readUI8();
          local = [];
          for(i = 0; i < numcolors; i++) local.push(src.readUI8());
          while(!done) {
            color = src.readUI8();
            if(color < numcolors) {
              put(local[color]);
            } else {
              n = color - numcolors + 1;
              color = src.readUI8();
              while(n-- && !done) put(color);
            }
          }
        break;
        case 7:
          inc = 1;
          color = src.readUI8();
          for(col = 0; col < 8; col++) {
            for(h = 0; h < height; h++) {
              dst.writeByteAt(base + h * dstPitch + col, pal[color & 0xFF]);
              for(i = 0; i < 3; i++) if(!bit()) break;
              if(i == 1) { inc = -inc; color = (color - inc) & 0xFF; }
              else if(i == 2) color = (color - inc) & 0xFF;
              else if(i == 3) { inc = 1; color = bits(8); }
            }
          }
        break;
      }
    };

    t.writeRoomColor = function(dst, color) {
      dst.writeUI8(this.roomPalette[(color + this.paletteMod) & 0xFF]);
    };

    // Every decoder writes a pixel and steps right by one, or just steps
    // when the pixel is transparent
    function putPixel(dst, color, transpCheck) {
      if(!transpCheck || color != t.transparentColor)
        t.writeRoomColor(dst, color);
      else
        dst.seek(1, false, true);
    }

    t.drawStripRaw = function(dst, dstPitch, src, height, transpCheck) {
      var x;
      do {
        for(x = 0; x < 8; x++)
          putPixel(dst, src.readUI8(), transpCheck);
        dst.seek(dstPitch - 8, false, true);
      } while(--height);
    };

    // gfx.cpp MajMinCodec, which drawStripComplex is built on: a run of
    // colours as deltas of -4..+3, a fresh colour, or a repeat count
    t.drawStripComplex = function(dst, dstPitch, src, height, transpCheck) {
      var color = src.readUI8(), bits = src.readUI8() | (src.readUI8() << 8), numBits = 16,
          shift = t.decomp_shr, repeatMode = false, repeatCount = 0, x, diff;

      function readBits(n) {
        if(numBits <= 8) {
          bits |= src.readUI8() << numBits;
          numBits += 8;
        }
        var v = bits & ((1 << n) - 1);
        numBits -= n;
        bits >>>= n;
        return v;
      }

      while(height--) {
        for(x = 0; x < 8; x++) {
          putPixel(dst, color, transpCheck);
          if(!repeatMode) {
            if(readBits(1)) {
              if(readBits(1)) {
                diff = readBits(3) - 4;
                if(diff) {
                  color = (color + diff) & 0xFF;
                } else {
                  repeatMode = true;
                  repeatCount = (readBits(8) - 1) & 0xFF;
                }
              } else {
                color = readBits(shift);
              }
            }
          } else if(--repeatCount == 0) {
            repeatMode = false;
          }
        }
        dst.seek(dstPitch - 8, false, true);
      }
    };

    // The bit reader the BasicH/BasicV codecs share (gfx.cpp READ_BIT,
    // FILL_BITS)
    function bitReader(src) {
      var r = {bits: src.readUI8(), cl: 8};
      r.fill = function() {
        if(r.cl <= 8) {
          r.bits |= src.readUI8() << r.cl;
          r.cl += 8;
        }
      };
      r.bit = function() {
        var b = r.bits & 1;
        r.cl--;
        r.bits >>>= 1;
        return b;
      };
      return r;
    }

    t.drawStripBasicH = function(dst, dstPitch, src, height, transpCheck) {
      var color = src.readUI8(), r = bitReader(src), inc = -1, x;
      do {
        x = 8;
        do {
          r.fill();
          putPixel(dst, color, transpCheck);
          if(!r.bit()) {
          } else if(!r.bit()) {
            r.fill();
            color = r.bits & t.decomp_mask;
            r.bits >>>= t.decomp_shr;
            r.cl -= t.decomp_shr;
            inc = -1;
          } else if(!r.bit()) {
            color = (color + inc) & 0xFF;
          } else {
            inc = -inc;
            color = (color + inc) & 0xFF;
          }
        } while(--x);
        dst.seek(dstPitch - 8, false, true);
      } while(--height);
    };

    t.drawStripBasicV = function(dst, dstPitch, src, height, transpCheck) {
      var color = src.readUI8(), r = bitReader(src), inc = -1, x = 8, h;
      do {
        h = height;
        do {
          r.fill();
          putPixel(dst, color, transpCheck);
          dst.seek(dstPitch - 1, false, true);
          if(!r.bit()) {
          } else if(!r.bit()) {
            r.fill();
            color = r.bits & t.decomp_mask;
            r.bits >>>= t.decomp_shr;
            r.cl -= t.decomp_shr;
            inc = -1;
          } else if(!r.bit()) {
            color = (color + inc) & 0xFF;
          } else {
            inc = -inc;
            color = (color + inc) & 0xFF;
          }
        } while(--h);
        dst.seek(-t.vertStripNextInc, false, true);
      } while(--x);
    };

    t.clear8Col = function(dst, dstPitch, height) {
      var i;
      do {
        for(i = 0; i < 8; i++) dst.writeUI8(0);
        if(height > 1) dst.seek(dstPitch - 8);
      } while(--height);
    };

    t.copy8Col = function(dst, dstPitch, src, height, bitDepth) {
      var i = 0;
      do {
        for(i = 0; i < 8; i++) {
          var c = src.readUI8();
          dst.writeUI8(c);
        }
        if(height > 1) {
          dst.seek(dstPitch-8);
          src.seek(dstPitch-8);
        }
      } while(--height);
    };

    t.getZPlanes = function(ptr, bmapImage) {
      var numzbuf, i, vm = t.engine, zplane_list = [], zpln, base;
      if(vm._version == 8) {
        // gfx.cpp getZPlanes, v8: after the BSTR comes a ZPLN, whose
        // WRAP > OFFS points at each plane's ZSTR > WRAP > OFFS
        zplane_list[0] = ptr;
        if(t.zBufferDisabled) return [];
        base = ptr.newRelativeStream(-ptr.offset);
        zpln = 24 + base.seek(12, true).readUI32(true);
        for(i = 1; i < t.numZBuffer; i++) {
          if(zpln + 8 + i * 4 > base.length) break;
          zplane_list[i] = base.newAbsoluteStream(zpln + base.seek(zpln + 4 + i * 4, true).readUI32() + 16);
        }
        return zplane_list;
      }
      if(bmapImage)
        zplane_list[0] = vm.findResource(MKID_BE("BMAP"), ptr);
      else
        zplane_list[0] = vm.findResource(MKID_BE("SMAP"), ptr);

      if(t.zBufferDisabled)
        return [];

      numzbuf = t.numZBuffer;
      for(i = 1; i < numzbuf; i++) {
        zplane_list[i] = vm.findResource(zplane_tags[i], ptr);
      }
      return zplane_list;
    };

    t.resetBackground = function(top, bottom, strip) {
      var vs = s._virtscreens[0], backbuff_ptr, bgbak_ptr, numLinesToProcess;

      if(top < 0) top = 0;
      if(bottom > vs.height) bottom = vs.height;
      if(top >= bottom) return;
      bgbak_ptr = vs.backBuf.newRelativeStream(top * vs.pitch + (strip + vs.xstart/8) * 8);
      backbuff_ptr = vs.pixels.newRelativeStream(top * vs.pitch + (strip + vs.xstart/8) * 8);
      numLinesToProcess = bottom - top;
      if(numLinesToProcess) {
        if(s.isLightOn())
          t.copy8Col(backbuff_ptr, vs.pitch, bgbak_ptr, numLinesToProcess, 1);
        else
          t.clear8Col(backbuff_ptr, vs.pitch, numLinesToProcess);
      }
    };
  };

  s.initGraphics = function() {
    var t = this,
        ctx = ScummVM.context, width = ScummVM.width, height = ScummVM.height, scale = ScummVM.scale;

    ctx.fillStyle = "black";
    ctx.fillRect(0,0,width,height);

    t._gdi = new t.Gdi(t);
  };

  s.initScreens = function(b, h) {
    var t = this, i, adj = 0,
        width = ScummVM.width, height = ScummVM.height;
    if(!t.getResourceAddress("buffer", 4)) {
      t.initVirtScreen(3, 80, width, 13, false);
    }

    t.initVirtScreen(0, b + adj, width, h - b, true, true);
    // t.initVirtScreen("text")
    t.initVirtScreen(2, h + adj, width, height - h - adj, false);
    t._screenB = b;
    t._screenH = h;
    // new virtual screens start out blank, text included
    t.clearTextSurface();
  };

  s.initVirtScreen = function(slot, top, width, height, twobufs, scrollable) {
    var t = this, vs, size,
            res = t._res;

    vs = t._virtscreens[slot];
    if(!vs) {
      vs = new t.VirtScreen(slot);
      t._virtscreens[slot] = vs;
    }
    // v7's rooms may be taller than the screen: the main screen holds the
    // whole room's height, and shows _screenTop on
    if(t._version >= 7 && slot == 0 && t._roomHeight)
      height = t._roomHeight;

    vs.number = slot;
    vs.w = width;
    vs.topline = top;
    vs.h = height;
    vs.xstart = 0;
    vs.pitch = width;
    // with room for the extra strip of v7's smooth scrolling
    if(t._version >= 7) vs.pitch += 8;

    size = vs.pitch * vs.h;
    if(scrollable) {
      // Scrolling moves the window into the buffer rather than the pixels, so
      // the buffer needs room beyond one screen: one byte per pixel of scroll.
      // Without this the sliding window runs off the end as soon as the camera
      // leaves the left edge of a wide room.
      size += vs.pitch * (t._version >= 7 ? 8 : 4);
    }

    res.createResource("buffer", slot+1, size, -1);
    vs.pixels = t.getResourceAddress("buffer", slot+1);
    if(twobufs) {
      vs.backBuf = res.createResource("buffer", slot + 5, size, -1);
    }
  };


  /* --- cursor, ported from ScummVM's cursor.cpp -------------------------- */

  // The built-in cross-hair: 16x16, one bit per pixel, MSB leftmost. Note the
  // gap either side of centre on row 7 -- that is the original shape, not a
  // rounding error.
  var CURSOR_CROSS = [
    0x0080, 0x0080, 0x0080, 0x0080, 0x0080, 0x0080, 0x0000, 0x7e3f,
    0x0000, 0x0080, 0x0080, 0x0080, 0x0080, 0x0080, 0x0080, 0x0000
  ];
  var CURSOR_HOTSPOT_X = 8, CURSOR_HOTSPOT_Y = 7;
  // cursor.cpp default_cursor_colors -- cycling these is what makes the
  // cross pulse
  var CURSOR_COLORS = [15, 15, 7, 8];

  // cursor.cpp advances this once per frame and takes the colour at half that
  // rate, which at the original 60fps is a fast shimmer. This engine runs at a
  // few frames a second, so doing the same left the cross sitting in its dark
  // grey phase for a second at a time -- effectively invisible against a night
  // scene. Drive it off the wall clock instead so the pulse keeps the
  // original's speed whatever the engine is managing.
  var CURSOR_STEP_MS = 60;

  s.cursorColorIndex = function() {
    var t = this;
    if (!t._cursorAnimate) return 0;
    return (Math.floor(Date.now() / CURSOR_STEP_MS)) & 3;
  };

  s.animateCursor = function() {};

  // Painted onto the visible canvas by present(), not into the 320x200
  // buffer. Two reasons: the buffer is only redrawn once per engine frame, so
  // a cursor in it would lag the pointer badly at the rate this runs at; and
  // keeping it out of the buffer means present() can be called on mousemove
  // to move the cursor without smearing the previous one.
  // Returns true if it drew, so the caller knows whether to hide the
  // browser's own pointer.
  s.drawCursorTo = function(ctx, scaleX, scaleY) {
    var t = this, x, y, row, px, py, rgb, color;

    // SCUMM takes the pointer away during cutscenes; mirror that
    if (t._cursorState <= 0) return false;

    if (t._grabbedCursor) return t.drawGrabbedCursorTo(ctx, scaleX, scaleY);

    color =CURSOR_COLORS[t.cursorColorIndex()];
    rgb = t._currentPalette[color];
    if (!rgb) return false;
    ctx.fillStyle = "rgb(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + ")";

    for (y = 0; y < 16; y++) {
      row = CURSOR_CROSS[y];
      if (!row) continue;
      py = t._mouse.y - CURSOR_HOTSPOT_Y + y;
      if (py < 0 || py >= ScummVM.height) continue;
      for (x = 0; x < 16; x++) {
        if (!(row & (1 << (15 - x)))) continue;
        px = t._mouse.x - CURSOR_HOTSPOT_X + x;
        if (px < 0 || px >= ScummVM.width) continue;
        ctx.fillRect(Math.round(px * scaleX), Math.round(py * scaleY),
                     Math.ceil(scaleX), Math.ceil(scaleY));
      }
    }
    return true;
  };

  // A cursor made of colour numbers (v6's setCursorFromImg, grabCursor),
  // 255 see-through, coloured with the palette as it is now -- so it fades
  // with the room -- and placed by its hotspot
  var cursorCanvas = null;
  s.drawGrabbedCursorTo = function(ctx, scaleX, scaleY) {
    var t = this, c = t._grabbedCursor, w = t._cursorWidth, h = t._cursorHeight,
        hot = t._cursorHotspot || {x: 0, y: 0}, cctx, img, i, rgb, smooth;
    if (!w || !h) return false;
    if (!cursorCanvas) cursorCanvas = document.createElement("canvas");
    if (cursorCanvas.width != w) cursorCanvas.width = w;
    if (cursorCanvas.height != h) cursorCanvas.height = h;
    cctx = cursorCanvas.getContext("2d");
    img = cctx.createImageData(w, h);
    for (i = 0; i < w * h; i++) {
      if (c[i] == 0xFF) continue;
      rgb = t._currentPalette[c[i]] || [0, 0, 0];
      img.data[i * 4] = rgb[0];
      img.data[i * 4 + 1] = rgb[1];
      img.data[i * 4 + 2] = rgb[2];
      img.data[i * 4 + 3] = 255;
    }
    cctx.putImageData(img, 0, 0);
    smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(cursorCanvas, Math.round((t._mouse.x - hot.x) * scaleX), Math.round((t._mouse.y - hot.y) * scaleY),
                  Math.round(w * scaleX), Math.round(h * scaleY));
    ctx.imageSmoothingEnabled = smooth;
    return true;
  };

  s.drawDirtyScreenParts = function() {
    // Monkey Island 2's code wheel is answered unseen (scumm.js)
    if(this.inCopyProtection && this.inCopyProtection()) return;
    var t = this, vs,
        ctx = ScummVM.context, width = ScummVM.width, height = ScummVM.height, scale = ScummVM.scale;

    ctx.fillStyle = "black";
    ctx.fillRect(0,0,width,height);

    // gfx.cpp ScummEngine_v6::drawDirtyScreenParts: v6's blast objects go
    // over the finished room for this frame only
    if(t.drawBlastObjects) t.drawBlastObjects();

    // The verb screen holds the image verbs -- inventory icons and arrows
    t.drawImageVerbs();
    vs = t._virtscreens[2];
    if(vs) t.drawStripToScreen(vs, 0, vs.w, 0, vs.h);

    if(true) {
      vs = t._virtscreens[0];
      t.drawStripToScreen(vs, 0, vs.w, 0, vs.h);
    } else {
      t.updateDirtyScreen(0); // Main
    }

    t.renderBoxesUnderVerbs();
    t.drawVerbs();
    // v7: the strings the scripts queued this frame (v7/string_v7.js)
    if(t.drawBlastTexts) t.drawBlastTexts();
    t.renderTexts();
    if(t.clearBlastTextGlyphs) t.clearBlastTextGlyphs();

    t.animateCursor();

    if(t.removeBlastObjects) t.removeBlastObjects();

    // a room transition takes the finished frame and shows it itself
    if(t.finishFrameEffects()) return;

    ScummVM.present();
  };

  s.updateDirtyScreen = function(n) {
    var t = this, vs = t._virtscreens[n];

  };

  s.drawStripToScreen = function(vs, x, width, top, bottom) {
    var t = this, y, height,
        ctx = ScummVM.context,
        pal = t._currentPalette, i, j, scale = ScummVM.scale, src, dst, palcolor, color;

    // v7 shows the part of a tall room from _screenTop down
    var screenTop = (t._version >= 7 && vs.number == 0) ? t._screenTop | 0 : 0;
    if(bottom <= top || top >= vs.h) return;
    if(width > vs.w - x) width = vs.w - x;
    if(top < screenTop) top = screenTop;
    if(bottom > screenTop + t._screenHeight) bottom = screenTop + t._screenHeight;

    y = vs.topline + top - screenTop;
    height = bottom - top;

    if(width <= 0 || height <= 0) return;

    // Scrolling works by moving the window into the buffer, not by moving the
    // pixels: drawBitmap writes each strip at its ABSOLUTE room offset, so the
    // screen has to be read back from xstart. getPixels adds it, the way
    // ScummVM's drawStripToScreen does (gfx.cpp: vs->getPixels(x, top)).
    // Reading from 0 instead showed the room split and wrapped at a vertical
    // seam once the camera left the left edge.
    src = vs.getPixels(x, top);
    dst = ctx.getImageData(x, y, width, height);
    var vsPitch = vs.pitch - width, pitch = vs.pitch, h, w;

    i = 0;
    for(h = 0; h < height; h++) {
      for(w = 0; w < width; w++) {
        palcolor = src.readUI8();
        color = pal[palcolor];
        if(color) {
          dst.data[i * 4] = color[0];
          dst.data[i * 4 + 1] = color[1];
          dst.data[i * 4 + 2] = color[2];
        }
        i++;
      }
      // on to the next row of the buffer, which can be wider than shown
      if(vsPitch) src.seek(vsPitch);
    }
    ctx.putImageData(dst, x, y);
  };


  // --- Bitmap font rendering ---------------------------------------------
  // The game's font is not a browser font: it lives in the CHAR resources
  // inside the .00x data files as a proportional 1- or 2-bit-per-pixel
  // bitmap. This is a port of ScummVM's CharsetRendererClassic.
  //
  // Layout, as offsets into the charset resource stream:
  //    0  8-byte block header (tag + size)
  //    8  4-byte size, 2-byte magic (0x363), 15-byte colour map
  //   29  bitsPerPixel, fontHeight, numChars (LE16)
  //   33  numChars x LE32 glyph offsets, relative to offset 29
  // which is the same place ScummVM lands with its `_fontPtr += 29` for v5.
  // A v4 font is its 90x.LFL file after the size: there, 17.
  var FONT_BASE = 29;

  s.CharsetRenderer = function(engine) {
    var t = this;
    t.engine = engine;
    t.curId = -1;
    t.ptr = null;
    t.bitsPerPixel = 0;
    t.fontHeight = 0;
    t.numChars = 0;
  };

  s.CharsetRenderer.prototype = {
    setCurID: function(id) {
      var t = this, ptr;
      if(id == t.curId && t.ptr) return true;
      ptr = t.engine.getResourceAddress("charset", id);
      if(!ptr) return false;
      t.ptr = ptr;
      t.curId = id;
      t.base = t.engine._version == 4 ? 17 : FONT_BASE;
      t.bitsPerPixel = ptr.seek(t.base, true).readUI8();
      t.fontHeight = ptr.readUI8();
      t.numChars = ptr.readUI16();
      return true;
    },

    // Where a glyph's header sits, or 0 when that slot has no glyph.
    charOffset: function(chr) {
      var t = this;
      if(chr < 0 || chr >= t.numChars) return 0;
      return t.ptr.seek(t.base + chr * 4 + 4, true).readUI32();
    },

    // Advance width: the glyph's own width plus its x offset, as ScummVM's
    // getCharWidth. The font is proportional -- 'A' is 6px, 'I' is 2px.
    getCharWidth: function(chr) {
      var t = this, offs = t.charOffset(chr);
      if(!offs) return 0;
      return t.ptr.seek(t.base + offs, true).readUI8() +
             t.ptr.seek(t.base + offs + 2, true).readSI8();
    },

    getStringWidth: function(codes) {
      var t = this, i, w = 0;
      for(i = 0; i < codes.length; i++) w += t.getCharWidth(codes[i]);
      return w;
    },

    // Split a message into lines of glyph indices. convertMessageToString has
    // already dropped '@' padding and every escape except 0xFF 01/02/03/08,
    // so the bytes left over are glyph indices into the charset.
    lines: function(raw) {
      var out = [[]], i, c;
      for(i = 0; i < raw.length; i++) {
        c = raw.charCodeAt(i) & 0xFF;
        if(c == 0xFF) {
          c = raw.charCodeAt(++i) & 0xFF;
          if(c == 1) out.push([]);        // newline
          else if(c == 2) break;          // end of text
          continue;                       // 3 = wait, 8 = keep text
        }
        if(c == 0) { out.push([]); continue; }
        out[out.length - 1].push(c);
      }
      return out;
    },

    // Break a line so each piece fits maxWidth, preferring word boundaries.
    wrap: function(codes, maxWidth) {
      var t = this, out = [], cur = [], i, cw, w = 0, lastSpace = -1, head, tail;
      for(i = 0; i < codes.length; i++) {
        cw = t.getCharWidth(codes[i]);
        if(cur.length && w + cw > maxWidth) {
          if(lastSpace >= 0) {
            head = cur.slice(0, lastSpace);
            tail = cur.slice(lastSpace + 1);
          } else {
            head = cur; tail = [];
          }
          out.push(head);
          cur = tail;
          w = t.getStringWidth(cur);
          lastSpace = cur.lastIndexOf(32);
        }
        if(codes[i] == 32) lastSpace = cur.length;
        cur.push(codes[i]);
        w += cw;
      }
      out.push(cur);
      return out;
    },

    // Blit one glyph into `data`, the RGBA bytes of a dw x dh ImageData.
    // Returns how far to advance x.
    // A glyph's header: size and the offsets it is drawn at, or null when
    // the charset has no such glyph
    glyphInfo: function(chr) {
      var t = this, offs = t.charOffset(chr);
      if(!offs) return null;
      t.ptr.seek(t.base + offs, true);
      return {w: t.ptr.readUI8(), h: t.ptr.readUI8(), xoff: t.ptr.readSI8(), yoff: t.ptr.readSI8()};
    },

    // noXOff: the caller has already applied (or dropped) the x offset
    printChar: function(data, dw, dh, chr, x, y, color, noXOff) {
      var t = this, offs = t.charOffset(chr);
      if(!offs) return 0;

      var ptr = t.ptr, engine = t.engine;
      ptr.seek(t.base + offs, true);
      var w = ptr.readUI8(), h = ptr.readUI8(),
          xoff = ptr.readSI8(), yoff = ptr.readSI8(),
          bpp = t.bitsPerPixel, mask = (1 << bpp) - 1,
          bits = 0, numbits = 0,
          px, py, sx, sy, v, rgb, idx;

      // The bitmap is one continuous MSB-first bit stream that runs straight
      // across row boundaries -- rows are not padded to a byte.
      for(py = 0; py < h; py++) {
        sy = y + yoff + py;
        for(px = 0; px < w; px++) {
          if(numbits == 0) { bits = ptr.readUI8(); numbits = 8; }
          v = (bits >> (8 - bpp)) & mask;
          bits = (bits << bpp) & 0xFF;
          numbits -= bpp;

          if(!v) continue;                      // 0 is transparent
          sx = x + (noXOff ? 0 : xoff) + px;
          if(sx < 0 || sy < 0 || sx >= dw || sy >= dh) continue;
          // 1bpp glyphs are solid and take the string's colour; deeper ones
          // index the charset colour map, like ScummVM's drawBitsN.
          rgb = engine._currentPalette[bpp == 1 ? color : engine._charsetColorMap[v]];
          if(!rgb) continue;
          idx = (sy * dw + sx) * 4;
          data[idx] = rgb[0]; data[idx + 1] = rgb[1]; data[idx + 2] = rgb[2];
          data[idx + 3] = 255;
        }
      }
      return w + xoff;
    },

    drawLine: function(data, dw, dh, codes, x, y, color) {
      var t = this, i;
      for(i = 0; i < codes.length; i++)
        x += t.printChar(data, dw, dh, codes[i], x, y, color);
    }
  };

  s.addObjectToDrawQueue = function(obj) {
    var t = this;
    t._drawObjectQue.push(obj);
  };

  s.clearDrawObjectQueue = function() {
    var t = this;
    t._drawObjectQue = new Array();
  };

  s.clearDrawQueues = function() {
    this.clearDrawObjectQueue();
    this._blastObjectQueue = [];
  };

  s.processDrawQueue = function() {
    var t = this, i, j;
    for(i = 0; i < t._drawObjectQue.length; i++) {
      j = t._drawObjectQue[i];
      if(j) t.drawObject(j, 0);
    }
    t.clearDrawObjectQueue();
  };

  s.drawObject = function(obj, arg) {
    if(this._skipDrawObject) return;
    var t = this, od = t._objs[obj], height, width, ptr, x, a, numstrip, tmp;

    if(t._bgNeedsRedraw) arg = 0;
    if(od.obj_nr == 0) return;

    var xpos = Math.floor(od.x_pos / 8),
        ypos = od.y_pos;

    width = Math.floor(od.width / 8);
    height = od.height &= 0xFFFFFFF8;

    if(width == 0 || xpos > t._screenEndStrip || xpos + width < s._screenStartStrip)
      return;

    ptr = t.getObjectImage(t.getOBIMFromObjectData(od), t.getState(od.obj_nr));
    if(!ptr) return;


    x = 0xFFFF;
    for(a = numstrip = 0; a < width; a++) {
      tmp = xpos + a;
      if(tmp < t._screenStartStrip || t._screenEndStrip < tmp)
        continue;
      if(arg > 0 && t._screenStartStrip + arg <= tmp)
        continue;
      if(arg < 0 && tmp <= t._screenEndStrip + arg)
        continue;
      if(tmp < x)
        x = tmp;
      numstrip++;
    }

    if(numstrip != 0) {
      var flags = od.flags | t._gdi.dbObjectMode;
      // Sam & Max's inventory and conversation icons: masked all over
      if(t._game == "samnmax" && t.getClass(od.obj_nr, 22)) flags |= t._gdi.dbDrawMaskOnAll;
      t._gdi.drawBitmap(ptr, t._virtscreens[0], x, ypos, width * 8, height, x - xpos, numstrip, flags);
      // ScummVM copies what it drew on to the screen buffer, over any box or
      // printed text there (see drawBox)
      t.uncoverText((x - t._screenStartStrip) * 8, ypos + t._virtscreens[0].topline, numstrip * 8, height);
    }
  };

  s.getObjectImage = function(ptr, state) {
    var t = this, im_ptr;
    im_ptr = t.findResource(IMxx_tags[state], ptr);
    return im_ptr;
  }

  s.getOBIMFromObjectData = function(od) {
    var t = this, ptr;
    if(od.fl_object_index) {
      ptr = t.getResourceAddress("fl_object", od.fl_object_index);
      ptr = t.findResource(_system.MKID_BE("OBIM"), ptr);
    } else {
      // a stream of its own: moving the shared room stream's offset left
      // every later search of the room starting inside this object
      ptr = t.getResourceAddress("room", t._roomResource).newAbsoluteStream(od.OBIMoffset);
    }
    return ptr;
  };

  // object.cpp: only an object in this room needs the background redrawn
  s.isLightOn = function() {
    return (this.scummVar("current_lights") & 2) != 0;   // LIGHTMODE_room_lights_on
  };

  s.markObjectRectAsDirty = function(obj) {
    var t = this, i;
    for(i = 1; i < t._nums['local_objects']; i++) {
      if(t._objs[i] && t._objs[i].obj_nr == obj) {
        t._bgNeedsRedraw = true;
        return;
      }
    }
  };

  // object.cpp drawRoomObject(s): draw every object whose state says it is
  // showing -- open doors and the like -- over the freshly drawn background,
  // provided its parent is in the state it was drawn for
  s.drawRoomObject = function(i, arg) {
    var t = this, od = t._objs[i], a, mask = t._version <= 2 ? 8 : 0xF;
    if(i < 1 || !od || od.obj_nr < 1 || !od.state) return;
    do {
      a = od.parentstate;
      if(!od.parent) {
        t.drawObject(i, arg);
        break;
      }
      od = t._objs[od.parent];
    } while((od.state & mask) == a);
  };

  // v1/v2 objects show while their intrinsic state bit (8) is set
  s.drawRoomObjects = function(arg) {
    var t = this, i, mask = t._version <= 2 ? 8 : 0xF;
    // Sam & Max draws its objects the other way round, whatever their state
    if(t._game == "samnmax") {
      for(i = 1; i < t._nums['local_objects']; i++)
        if(t._objs[i] && t._objs[i].obj_nr > 0) t.drawRoomObject(i, arg);
      return;
    }
    for(i = t._nums['local_objects'] - 1; i > 0; i--)
      if(t._objs[i] && t._objs[i].obj_nr > 0 && (t._objs[i].state & mask))
        t.drawRoomObject(i, arg);
  };

  // object.cpp updateObjectStates
  s.updateObjectStates = function() {
    var t = this, i, od;
    for(i = 1; i < t._nums['local_objects']; i++) {
      od = t._objs[i];
      if(od && od.obj_nr > 0) od.state = t.getState(od.obj_nr);
    }
  };

  s.redrawBGStrip = function(start, num) {
    var t = this, strip = t._screenStartStrip + start, room, i;

    //for(i = 0; i < num; i++)
      // setGfxUsageBits DIRTY

    room = t.getResourceAddress("room", t._roomResource);

    t._gdi.drawBitmap(t._gfx["IM00"], t._virtscreens[0], strip, 0, t._roomWidth, t._virtscreens[0].h, strip, num, 0);

  };

  s.redrawBGAreas = function() {
    var t = this, val = 0, camera = t._camera;
    // gfx.cpp: text over the room goes when the view scrolls
    if(camera.cur.x != camera.last.x && t._charsetHasMask)
      t.stopTalk();
    // and printed text, which is part of the picture, goes when it is
    // repainted
    if(t._fullRedraw || camera.cur.x != camera.last.x)
      t.clearDrawnText();
    t.redrawBGStrip(0, t._gdi.numStrips);

    // The background was just repainted, so put the objects back -- without
    // this an open door or a moved object vanished on every scroll
    t.drawRoomObjects(val);
    t._bgNeedsRedraw = false;
  };

  s.initBGBuffers = function(height) {
    var t = this, room, ptr, i, size, itemsize, vs;
    // gfx.cpp: v7 makes the main screen as high as the room
    if(t._version >= 7) {
      vs = t._virtscreens[0];
      t.initVirtScreen(0, vs.topline, t._screenWidth, height, true, true);
    }
    room = t.getResourceAddress("room", t._roomResource);
    if(t._version == 8) {
      // v8 has no RMIH: the count is in RMHD (setupRoomSubBlocks)
      t._gdi.numZBuffer = t._numZBuffer + 1;
    } else {
      ptr = t.findResource(MKID_BE("RMIH"), t.findResource(MKID_BE("RMIM"), room));
      ptr.seek(8);
      t._gdi.numZBuffer = ptr.readUI16() + 1;
    }

    itemsize = (t._roomHeight + 4) * t._gdi.numStrips;
    size = itemsize * t._gdi.numZBuffer;

    t._res.createResource("buffer", 9, size, -1);
    for(i = 0; i < t._gdi.imgBufOffs.length; i++) {
      if(i < t._gdi.numZBuffer)
        t._gdi.imgBufOffs[i] = i * itemsize;
      else
        t._gdi.imgBufOffs[i] = (t._gdi.numZBuffer - 1) * itemsize;
    }
  };

}());
