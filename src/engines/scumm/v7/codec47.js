/*
 * SMUSH codec 47 -- ported from ScummVM's smush/codec47.cpp (class
 * SmushDeltaGlyphsDecoder). The Dig's movies use it: each frame is 8x8
 * blocks, each copied from one of the two previous frames (at a motion
 * offset), filled with one colour, drawn as a two-colour "glyph" (a line
 * across the block splits it in two), or split into 4x4 and then 2x2 ones.
 *
 * Calling it from smush.js's handleFrameObject (as smush_player.cpp's
 * decodeFrameObject does for SMUSH_CODEC_DELTA_GLYPHS):
 *
 *   - FOBJ chunk data at p: codec = le16(b, p) == 47, width = le16(b, p + 6),
 *     height = le16(b, p + 8); the 14-byte header is codec, left, top,
 *     width, height, objectId, parm2. The codec's payload starts at p + 14
 *     (ScummVM's chunk_buffer) -- pass that as srcOffset.
 *   - Create the decoder once, with the FOBJ's own width and height
 *     (origWidth / origHeight, before any clipping), the first time a
 *     codec 47 FOBJ comes; keep it for the whole movie (it holds the two
 *     previous frames and the sequence number), and drop it when the movie
 *     ends (SmushPlayer::release deletes _deltaGlyphsCodec). Recreating it
 *     when width/height change, as smush.js does for codec 37, is fine.
 *   - case 47:
 *       if (!t.deltaGlyphs || t.deltaGlyphs.width != width || t.deltaGlyphs.height != height)
 *         t.deltaGlyphs = new s.SmushDeltaGlyphsDecoder(width, height);
 *       t.deltaGlyphs.decode(t.dst, b, p + 14);
 *   - decode() writes the whole width*height frame at dst[0..] with pitch =
 *     width, ignoring left/top (ScummVM does the same, memcpy(dst, _curBuf,
 *     _frameSize)), so dst must be the screen buffer and width its pitch:
 *     The Dig's movies are 640x480, the screen's size, so smush.js's
 *     320x200 WIDTH/HEIGHT checks must allow the game's screen size.
 *   - The return value is false only if the decoder has no buffers (never,
 *     here); ScummVM ignores it. Frames are not "skipped" here: a type 2
 *     (glyph) frame whose sequence number is not the previous one + 1 is not
 *     decoded (dst gets whatever _curBuf holds) and the buffers do not rotate;
 *     a sequence number of 0 resets the decoder (fills the two previous
 *     frames with the colours at payload[12] and payload[13]). The player's
 *     own _skipNext (from a SKIP chunk) is handled before this, as now.
 *
 * Payload layout (offsets from srcOffset): 0 seqNb (le16), 2 compression
 * type, 3 buffer rotation (1 or 2), 4 flags (bit 0: 32896 bytes of
 * interpolation table follow the header, skipped), 8..11 the four colours
 * of codes 0xF8..0xFB, 12/13 the reset colours, 14 decoded size (le32, for
 * type 5), 26 the frame data.
 */
(function() {
  "use strict";

  var s = ScummVM.engines.SCUMM;

  var MOTION_OFFSET_TABLE_SIZE = 0xF8;
  var PROCESS_SUBBLOCKS = 0xFF;
  var FILL_SINGLE_COLOR = 0xFE;
  var DRAW_GLYPH = 0xFD;
  var COPY_PREV_BUFFER = 0xFC;

  var NGLYPHS = 256;

  function le16(b, p) { return b[p] | (b[p + 1] << 8); }
  function le32(b, p) { return (b[p] | (b[p + 1] << 8) | (b[p + 2] << 16) | (b[p + 3] << 24)) >>> 0; }
  function int16(v) { return (v << 16) >> 16; }

  var codecGlyph4XVec = [0, 1, 2, 3, 3, 3, 3, 2, 1, 0, 0, 0, 1, 2, 2, 1];
  var codecGlyph4YVec = [0, 0, 0, 0, 1, 2, 3, 3, 3, 3, 2, 1, 1, 1, 2, 2];
  var codecGlyph8XVec = [0, 2, 5, 7, 7, 7, 7, 7, 7, 5, 2, 0, 0, 0, 0, 0];
  var codecGlyph8YVec = [0, 0, 0, 0, 1, 3, 4, 6, 7, 7, 7, 7, 6, 4, 3, 1];

  // motion vectors: (x, y) pairs
  var codecTable = new Int8Array([
      0,   0,  -1, -43,   6, -43,  -9, -42,  13, -41,
    -16, -40,  19, -39, -23, -36,  26, -34,  -2, -33,
      4, -33, -29, -32,  -9, -32,  11, -31, -16, -29,
     32, -29,  18, -28, -34, -26, -22, -25,  -1, -25,
      3, -25,  -7, -24,   8, -24,  24, -23,  36, -23,
    -12, -22,  13, -21, -38, -20,   0, -20, -27, -19,
     -4, -19,   4, -19, -17, -18,  -8, -17,   8, -17,
     18, -17,  28, -17,  39, -17, -12, -15,  12, -15,
    -21, -14,  -1, -14,   1, -14, -41, -13,  -5, -13,
      5, -13,  21, -13, -31, -12, -15, -11,  -8, -11,
      8, -11,  15, -11,  -2, -10,   1, -10,  31, -10,
    -23,  -9, -11,  -9,  -5,  -9,   4,  -9,  11,  -9,
     42,  -9,   6,  -8,  24,  -8, -18,  -7,  -7,  -7,
     -3,  -7,  -1,  -7,   2,  -7,  18,  -7, -43,  -6,
    -13,  -6,  -4,  -6,   4,  -6,   8,  -6, -33,  -5,
     -9,  -5,  -2,  -5,   0,  -5,   2,  -5,   5,  -5,
     13,  -5, -25,  -4,  -6,  -4,  -3,  -4,   3,  -4,
      9,  -4, -19,  -3,  -7,  -3,  -4,  -3,  -2,  -3,
     -1,  -3,   0,  -3,   1,  -3,   2,  -3,   4,  -3,
      6,  -3,  33,  -3, -14,  -2, -10,  -2,  -5,  -2,
     -3,  -2,  -2,  -2,  -1,  -2,   0,  -2,   1,  -2,
      2,  -2,   3,  -2,   5,  -2,   7,  -2,  14,  -2,
     19,  -2,  25,  -2,  43,  -2,  -7,  -1,  -3,  -1,
     -2,  -1,  -1,  -1,   0,  -1,   1,  -1,   2,  -1,
      3,  -1,  10,  -1,  -5,   0,  -3,   0,  -2,   0,
     -1,   0,   1,   0,   2,   0,   3,   0,   5,   0,
      7,   0, -10,   1,  -7,   1,  -3,   1,  -2,   1,
     -1,   1,   0,   1,   1,   1,   2,   1,   3,   1,
    -43,   2, -25,   2, -19,   2, -14,   2,  -5,   2,
     -3,   2,  -2,   2,  -1,   2,   0,   2,   1,   2,
      2,   2,   3,   2,   5,   2,   7,   2,  10,   2,
     14,   2, -33,   3,  -6,   3,  -4,   3,  -2,   3,
     -1,   3,   0,   3,   1,   3,   2,   3,   4,   3,
     19,   3,  -9,   4,  -3,   4,   3,   4,   7,   4,
     25,   4, -13,   5,  -5,   5,  -2,   5,   0,   5,
      2,   5,   5,   5,   9,   5,  33,   5,  -8,   6,
     -4,   6,   4,   6,  13,   6,  43,   6, -18,   7,
     -2,   7,   0,   7,   2,   7,   7,   7,  18,   7,
    -24,   8,  -6,   8, -42,   9, -11,   9,  -4,   9,
      5,   9,  11,   9,  23,   9, -31,  10,  -1,  10,
      2,  10, -15,  11,  -8,  11,   8,  11,  15,  11,
     31,  12, -21,  13,  -5,  13,   5,  13,  41,  13,
     -1,  14,   1,  14,  21,  14, -12,  15,  12,  15,
    -39,  17, -28,  17, -18,  17,  -8,  17,   8,  17,
     17,  18,  -4,  19,   0,  19,   4,  19,  27,  19,
     38,  20, -13,  21,  12,  22, -36,  23, -24,  23,
     -8,  24,   7,  24,  -3,  25,   1,  25,  22,  25,
     34,  26, -18,  28, -32,  29,  16,  29, -11,  31,
      9,  32,  29,  32,  -4,  33,   2,  33, -26,  34,
     23,  36, -19,  39,  16,  40, -13,  41,   9,  42,
     -6,  43,   1,  43,   0,   0,   0,   0,   0,   0
  ]);

  var kEdgeLeft = 0, kEdgeTop = 1, kEdgeRight = 2, kEdgeBottom = 3, kEdgeNone = 4;

  // bomp.cpp bompDecodeLine (setZero): runs of one colour and literal runs
  function bompDecodeLine(dst, d, src, p, len) {
    var code, num, color;
    while (len > 0) {
      code = src[p++];
      num = (code >> 1) + 1;
      if (num > len) num = len;
      len -= num;
      if (code & 1) {
        color = src[p++];
        dst.fill(color, d, d + num);
      } else {
        dst.set(src.subarray(p, p + num), d);
        p += num;
      }
      d += num;
    }
  }

  function SmushDeltaGlyphsDecoder(width, height) {
    var t = this;
    t._prevSeqNb = 0;
    t._dSrc = null;     // the payload array, read at _dSrcPos
    t._dSrcPos = 0;
    t._paramPtr = 0;    // offset into _dSrc; _paramPtr + code is a colour
    t._dPitch = 0;
    t._offset1 = 0;
    t._offset2 = 0;
    t._lastTableWidth = -1;
    t._width = t.width = width;
    t._height = t.height = height;
    t._table = new Int16Array(256);
    t._tableBig = new Uint8Array(NGLYPHS * 388);
    t._tableSmall = new Uint8Array(NGLYPHS * 128);
    t.makeTablesInterpolation(4);
    t.makeTablesInterpolation(8);

    t._frameSize = width * height;
    t._deltaSize = t._frameSize * 3;
    // _deltaBuf holds the three frames; _deltaBufs[0], _deltaBufs[1] and
    // _curBuf are offsets into it
    t._deltaBuf = new Uint8Array(t._deltaSize);
    t._deltaBufs = [0, t._frameSize];
    t._curBuf = t._frameSize * 2;
  }

  SmushDeltaGlyphsDecoder.prototype.makeTablesInterpolation = function(sideLength) {
    var t = this, pos, npoints, edge0, edge1, x1, x0, y1, y0, s, xGlyph, yGlyph,
        ptrSmallBig, ptr, i, x, y, yPoint, xPoint, table,
        tableSmallBig = new Int32Array(64);

    if (sideLength == 8) {
      xGlyph = codecGlyph8XVec;
      yGlyph = codecGlyph8YVec;
      table = t._tableBig;
      ptr = 0;
      for (i = 0; i < NGLYPHS; i++) {
        table[ptr + 384] = 0;
        table[ptr + 385] = 0;
        ptr += 388;
      }
    } else if (sideLength == 4) {
      xGlyph = codecGlyph4XVec;
      yGlyph = codecGlyph4YVec;
      table = t._tableSmall;
      ptr = 0;
      for (i = 0; i < NGLYPHS; i++) {
        table[ptr + 96] = 0;
        table[ptr + 97] = 0;
        ptr += 128;
      }
    } else {
      throw new Error("SmushDeltaGlyphsDecoder::makeTablesInterpolation(): ERROR: Unknown sideLength " + sideLength);
    }

    s = 0;
    for (x = 0; x < 16; x++) {
      x0 = xGlyph[x];
      y0 = yGlyph[x];

      if (y0 == 0) edge0 = kEdgeBottom;
      else if (y0 == sideLength - 1) edge0 = kEdgeTop;
      else if (x0 == 0) edge0 = kEdgeLeft;
      else if (x0 == sideLength - 1) edge0 = kEdgeRight;
      else edge0 = kEdgeNone;

      for (y = 0; y < 16; y++) {
        x1 = xGlyph[y];
        y1 = yGlyph[y];

        if (y1 == 0) edge1 = kEdgeBottom;
        else if (y1 == sideLength - 1) edge1 = kEdgeTop;
        else if (x1 == 0) edge1 = kEdgeLeft;
        else if (x1 == sideLength - 1) edge1 = kEdgeRight;
        else edge1 = kEdgeNone;

        tableSmallBig.fill(0, 0, sideLength * sideLength);

        npoints = Math.max(Math.abs(y1 - y0), Math.abs(x1 - x0));

        for (pos = 0; pos <= npoints; pos++) {
          if (npoints > 0) {
            // Linearly interpolate between x0 and x1 respectively y0 and y1
            // (all operands non-negative, so truncation == C division)
            xPoint = ((x0 * pos + x1 * (npoints - pos) + (npoints >> 1)) / npoints) | 0;
            yPoint = ((y0 * pos + y1 * (npoints - pos) + (npoints >> 1)) / npoints) | 0;
          } else {
            xPoint = x0;
            yPoint = y0;
          }
          ptrSmallBig = sideLength * yPoint + xPoint;
          tableSmallBig[ptrSmallBig] = 1;

          if ((edge0 == kEdgeLeft && edge1 == kEdgeRight) || (edge1 == kEdgeLeft && edge0 == kEdgeRight) ||
              (edge0 == kEdgeBottom && edge1 != kEdgeTop) || (edge1 == kEdgeBottom && edge0 != kEdgeTop)) {
            if (yPoint >= 0) {
              i = yPoint + 1;
              while (i--) {
                tableSmallBig[ptrSmallBig] = 1;
                ptrSmallBig -= sideLength;
              }
            }
          } else if ((edge1 != kEdgeBottom && edge0 == kEdgeTop) || (edge0 != kEdgeBottom && edge1 == kEdgeTop)) {
            if (sideLength > yPoint) {
              i = sideLength - yPoint;
              while (i--) {
                tableSmallBig[ptrSmallBig] = 1;
                ptrSmallBig += sideLength;
              }
            }
          } else if ((edge0 == kEdgeLeft && edge1 != kEdgeRight) || (edge1 == kEdgeLeft && edge0 != kEdgeRight)) {
            if (xPoint >= 0) {
              i = xPoint + 1;
              while (i--) tableSmallBig[ptrSmallBig--] = 1;
            }
          } else if ((edge0 == kEdgeBottom && edge1 == kEdgeTop) || (edge1 == kEdgeBottom && edge0 == kEdgeTop) ||
                     (edge0 == kEdgeRight && edge1 != kEdgeLeft) || (edge1 == kEdgeRight && edge0 != kEdgeLeft)) {
            if (sideLength > xPoint) {
              i = sideLength - xPoint;
              while (i--) tableSmallBig[ptrSmallBig++] = 1;
            }
          }
        }

        if (sideLength == 8) {
          for (i = 64 - 1; i >= 0; i--) {
            if (tableSmallBig[i] != 0) {
              table[256 + s + table[384 + s]] = i;
              table[384 + s]++;
            } else {
              table[320 + s + table[385 + s]] = i;
              table[385 + s]++;
            }
          }
          s += 388;
        }
        if (sideLength == 4) {
          for (i = 16 - 1; i >= 0; i--) {
            if (tableSmallBig[i] != 0) {
              table[64 + s + table[96 + s]] = i;
              table[96 + s]++;
            } else {
              table[80 + s + table[97 + s]] = i;
              table[97 + s]++;
            }
          }
          s += 128;
        }
      }
    }
  };

  // the glyphs' pixel lists become offsets (le16) into a frame of this width
  SmushDeltaGlyphsDecoder.prototype.makeCodecTables = function(width) {
    var t = this, a, c, d, l, tmp, small = t._tableSmall, big = t._tableBig;
    if (t._lastTableWidth == width) return;
    t._lastTableWidth = width;

    for (l = 0; l < codecTable.length; l += 2)
      t._table[l / 2] = int16(codecTable[l + 1] * width + codecTable[l]);
    // Note: _table[255] is never inited; but since only the first 0xF8
    // entries of it are used anyway, this doesn't matter.

    a = 0;
    c = 0;
    do {
      for (d = 0; d < small[96 + c]; d++) {
        tmp = small[64 + c + d];
        tmp = int16(((tmp >> 2) & 0xFF) * width + (tmp & 3));
        small[c + d * 2] = tmp;
        small[c + d * 2 + 1] = tmp >> 8;
      }
      for (d = 0; d < small[97 + c]; d++) {
        tmp = small[80 + c + d];
        tmp = int16(((tmp >> 2) & 0xFF) * width + (tmp & 3));
        small[32 + c + d * 2] = tmp;
        small[32 + c + d * 2 + 1] = tmp >> 8;
      }
      for (d = 0; d < big[384 + a]; d++) {
        tmp = big[256 + a + d];
        tmp = int16(((tmp >> 3) & 0xFF) * width + (tmp & 7));
        big[a + d * 2] = tmp;
        big[a + d * 2 + 1] = tmp >> 8;
      }
      for (d = 0; d < big[385 + a]; d++) {
        tmp = big[320 + a + d];
        tmp = int16(((tmp >> 3) & 0xFF) * width + (tmp & 7));
        big[128 + a + d * 2] = tmp;
        big[128 + a + d * 2 + 1] = tmp >> 8;
      }
      a += 388;
      c += 128;
    } while (c < 32768);
  };

  // 2x2 block at dDst (an offset into _deltaBuf)
  SmushDeltaGlyphsDecoder.prototype.level3 = function(dDst) {
    var t = this, buf = t._deltaBuf, src = t._dSrc, pitch = t._dPitch, tmp, v,
        code = src[t._dSrcPos++];

    if (code < MOTION_OFFSET_TABLE_SIZE) {
      tmp = t._table[code] + t._offset1;
      buf[dDst] = buf[dDst + tmp];
      buf[dDst + 1] = buf[dDst + tmp + 1];
      buf[dDst + pitch] = buf[dDst + pitch + tmp];
      buf[dDst + pitch + 1] = buf[dDst + pitch + tmp + 1];
    } else if (code == PROCESS_SUBBLOCKS) {
      tmp = t._dSrcPos;
      buf[dDst] = src[tmp];
      buf[dDst + 1] = src[tmp + 1];
      buf[dDst + pitch] = src[tmp + 2];
      buf[dDst + pitch + 1] = src[tmp + 3];
      t._dSrcPos += 4;
    } else if (code == FILL_SINGLE_COLOR) {
      v = src[t._dSrcPos++];
      buf[dDst] = buf[dDst + 1] = buf[dDst + pitch] = buf[dDst + pitch + 1] = v;
    } else if (code == COPY_PREV_BUFFER) {
      tmp = t._offset2;
      buf[dDst] = buf[dDst + tmp];
      buf[dDst + 1] = buf[dDst + tmp + 1];
      buf[dDst + pitch] = buf[dDst + pitch + tmp];
      buf[dDst + pitch + 1] = buf[dDst + pitch + tmp + 1];
    } else {
      // 0xF8..0xFB, and 0xFD (no glyphs at this size)
      v = src[t._paramPtr + code];
      buf[dDst] = buf[dDst + 1] = buf[dDst + pitch] = buf[dDst + pitch + 1] = v;
    }
  };

  // copies or fills a w-wide, h-high block
  function copyBlock(buf, d, tmp, w, h, pitch) {
    var i, j;
    for (i = 0; i < h; i++) {
      for (j = 0; j < w; j++) buf[d + j] = buf[d + tmp + j];
      d += pitch;
    }
  }
  function fillBlock(buf, d, v, w, h, pitch) {
    for (var i = 0; i < h; i++) {
      buf.fill(v, d, d + w);
      d += pitch;
    }
  }

  // draws a glyph: the pixel offsets (le16) at glyph, l of them, in val
  function drawGlyph(buf, d, table, glyph, l, val) {
    while (l--) {
      buf[d + (table[glyph] | (table[glyph + 1] << 8))] = val;
      glyph += 2;
    }
  }

  // 4x4 block
  SmushDeltaGlyphsDecoder.prototype.level2 = function(dDst) {
    var t = this, buf = t._deltaBuf, src = t._dSrc, pitch = t._dPitch, tmpPtr, l, val,
        code = src[t._dSrcPos++];

    if (code < MOTION_OFFSET_TABLE_SIZE) {
      copyBlock(buf, dDst, t._table[code] + t._offset1, 4, 4, pitch);
    } else if (code == PROCESS_SUBBLOCKS) {
      t.level3(dDst);
      dDst += 2;
      t.level3(dDst);
      dDst += pitch * 2 - 2;
      t.level3(dDst);
      dDst += 2;
      t.level3(dDst);
    } else if (code == FILL_SINGLE_COLOR) {
      fillBlock(buf, dDst, src[t._dSrcPos++], 4, 4, pitch);
    } else if (code == DRAW_GLYPH) {
      tmpPtr = src[t._dSrcPos++] * 128;
      l = t._tableSmall[tmpPtr + 96];
      val = src[t._dSrcPos++];
      drawGlyph(buf, dDst, t._tableSmall, tmpPtr, l, val);
      l = t._tableSmall[tmpPtr + 97];
      val = src[t._dSrcPos++];
      drawGlyph(buf, dDst, t._tableSmall, tmpPtr + 32, l, val);
    } else if (code == COPY_PREV_BUFFER) {
      copyBlock(buf, dDst, t._offset2, 4, 4, pitch);
    } else {
      fillBlock(buf, dDst, src[t._paramPtr + code], 4, 4, pitch);
    }
  };

  // 8x8 block
  SmushDeltaGlyphsDecoder.prototype.level1 = function(dDst) {
    var t = this, buf = t._deltaBuf, src = t._dSrc, pitch = t._dPitch, tmpPtr, l, val,
        code = src[t._dSrcPos++];

    if (code < MOTION_OFFSET_TABLE_SIZE) {
      copyBlock(buf, dDst, t._table[code] + t._offset1, 8, 8, pitch);
    } else if (code == PROCESS_SUBBLOCKS) {
      t.level2(dDst);
      dDst += 4;
      t.level2(dDst);
      dDst += pitch * 4 - 4;
      t.level2(dDst);
      dDst += 4;
      t.level2(dDst);
    } else if (code == FILL_SINGLE_COLOR) {
      fillBlock(buf, dDst, src[t._dSrcPos++], 8, 8, pitch);
    } else if (code == DRAW_GLYPH) {
      tmpPtr = src[t._dSrcPos++] * 388;
      l = t._tableBig[tmpPtr + 384];
      val = src[t._dSrcPos++];
      drawGlyph(buf, dDst, t._tableBig, tmpPtr, l, val);
      l = t._tableBig[tmpPtr + 385];
      val = src[t._dSrcPos++];
      drawGlyph(buf, dDst, t._tableBig, tmpPtr + 128, l, val);
    } else if (code == COPY_PREV_BUFFER) {
      copyBlock(buf, dDst, t._offset2, 8, 8, pitch);
    } else {
      fillBlock(buf, dDst, src[t._paramPtr + code], 8, 8, pitch);
    }
  };

  // dst: an offset into _deltaBuf; the frame data at src[p]; the colours
  // of codes 0xF8..0xFB at src[paramPos]
  SmushDeltaGlyphsDecoder.prototype.decode2 = function(dst, src, p, width, height, paramPos) {
    var t = this, bw = (width + 7) >> 3, bh = (height + 7) >> 3, nextLine = width * 7, tmpBw;
    t._dSrc = src;
    t._dSrcPos = p;
    t._paramPtr = paramPos - MOTION_OFFSET_TABLE_SIZE;
    t._dPitch = width;

    do {
      tmpBw = bw;
      do {
        t.level1(dst);
        dst += 8;
      } while (--tmpBw);
      dst += nextLine;
    } while (--bh);
  };

  // dst: a Uint8Array of _width * _height; the payload at src[srcOffset]
  SmushDeltaGlyphsDecoder.prototype.decode = function(dst, src, srcOffset) {
    var t = this, buf = t._deltaBuf, seqNb, gfxData, tmp;
    if (!t._tableBig || !t._tableSmall || !buf) return false;

    t._offset1 = t._deltaBufs[1] - t._curBuf;
    t._offset2 = t._deltaBufs[0] - t._curBuf;

    seqNb = le16(src, srcOffset);
    gfxData = srcOffset + 26;

    if (seqNb == 0) {
      t.makeCodecTables(t._width);
      buf.fill(src[srcOffset + 12], t._deltaBufs[0], t._deltaBufs[0] + t._frameSize);
      buf.fill(src[srcOffset + 13], t._deltaBufs[1], t._deltaBufs[1] + t._frameSize);
      t._prevSeqNb = -1;
    }

    if ((src[srcOffset + 4] & 1) != 0) gfxData += 32896;

    switch (src[srcOffset + 2]) {
      case 0:
        buf.set(src.subarray(gfxData, gfxData + t._frameSize), t._curBuf);
        break;
      case 1:
        // Used by Outlaws, but not by any SCUMM game (an error in ScummVM)
        if (!t.warned1) console.warn("SmushDeltaGlyphsDecoder::decode(): case 1 not implemented (used by Outlaws).");
        t.warned1 = true;
        break;
      case 2:
        if (seqNb == t._prevSeqNb + 1)
          t.decode2(t._curBuf, src, gfxData, t._width, t._height, srcOffset + 8);
        break;
      case 3:
        buf.copyWithin(t._curBuf, t._deltaBufs[1], t._deltaBufs[1] + t._frameSize);
        break;
      case 4:
        buf.copyWithin(t._curBuf, t._deltaBufs[0], t._deltaBufs[0] + t._frameSize);
        break;
      case 5:
        bompDecodeLine(buf, t._curBuf, src, gfxData, le32(src, srcOffset + 14));
        break;
      default:
        break;
    }

    dst.set(buf.subarray(t._curBuf, t._curBuf + t._frameSize));

    if (seqNb == t._prevSeqNb + 1) {
      if (src[srcOffset + 3] == 1) {
        tmp = t._curBuf; t._curBuf = t._deltaBufs[1]; t._deltaBufs[1] = tmp;
      } else if (src[srcOffset + 3] == 2) {
        tmp = t._deltaBufs[0]; t._deltaBufs[0] = t._deltaBufs[1]; t._deltaBufs[1] = tmp;
        tmp = t._deltaBufs[1]; t._deltaBufs[1] = t._curBuf; t._curBuf = tmp;
      }
    }
    t._prevSeqNb = seqNb;

    return true;
  };

  s.SmushDeltaGlyphsDecoder = SmushDeltaGlyphsDecoder;
})();
