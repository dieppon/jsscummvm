/*
 * SMUSH, v7's movie player -- ported from ScummVM's smush/ (smush_player.cpp,
 * codec1.cpp, codec20.cpp, codec37.cpp). Full Throttle's and The Dig's
 * movies are .SAN files: an ANIM block of an AHDR (frame count, palette,
 * speed) and one FRME per frame, each a list of chunks -- pictures (FOBJ),
 * palettes (NPAL, XPAL), sound (PSAD), text (TRES) and so on.
 *
 * ScummVM plays a movie inside the script opcode that starts it, with a
 * loop of its own; here the game holds (scumm.js's loop returns while
 * _smushActive is set) and the movie runs on its own timer until it ends
 * or Esc ends it. The script that started it goes on in the next frame.
 */
(function() {
  "use strict";

  var s = ScummVM.engines.SCUMM;

  var WIDTH = 320, HEIGHT = 200;

  function tag(b, p) {
    return String.fromCharCode(b[p], b[p + 1], b[p + 2], b[p + 3]);
  }
  function be32(b, p) { return ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0; }
  function be16(b, p) { return (b[p] << 8) | b[p + 1]; }
  function le16(b, p) { return b[p] | (b[p + 1] << 8); }
  function les16(b, p) { var v = le16(b, p); return v & 0x8000 ? v - 0x10000 : v; }
  function le32(b, p) { return (b[p] | (b[p + 1] << 8) | (b[p + 2] << 16) | (b[p + 3] << 24)) >>> 0; }

  // bomp.cpp bompDecodeLine: runs of one colour and runs of literal bytes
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

  // codec1.cpp smushDecodeRLE: a BOMP line per row, each after its size
  function decodeRLE(dst, src, p, left, top, width, height, pitch) {
    var d = top * pitch;
    do {
      d += left;
      bompDecodeLine(dst, d, src, p + 2, width);
      p += le16(src, p) + 2;
      d += pitch - left;
    } while (--height);
  }

  // codec20.cpp smushDecodeUncompressed (left and top swapped, as there)
  function decodeUncompressed(dst, src, p, left, top, width, height, pitch) {
    var d = left * pitch + top;
    if (!width || !height) return;
    while (height--) {
      dst.set(src.subarray(p, p + width), d);
      p += width;
      d += pitch;
    }
  }

  // --- codec 37: 4x4 blocks copied from the previous frame or filled -----

  var MAKE_TABLE_BYTES = new Int8Array([
    0,0,1,0,2,0,3,0,5,0,8,0,13,0,21,0,-1,0,-2,0,-3,0,-5,0,
    -8,0,-13,0,-17,0,-21,0,0,1,1,1,2,1,3,1,5,1,8,1,13,1,21,1,
    -1,1,-2,1,-3,1,-5,1,-8,1,-13,1,-17,1,-21,1,0,2,1,2,2,2,3,2,
    5,2,8,2,13,2,21,2,-1,2,-2,2,-3,2,-5,2,-8,2,-13,2,-17,2,-21,2,
    0,3,1,3,2,3,3,3,5,3,8,3,13,3,21,3,-1,3,-2,3,-3,3,-5,3,
    -8,3,-13,3,-17,3,-21,3,0,5,1,5,2,5,3,5,5,5,8,5,13,5,21,5,
    -1,5,-2,5,-3,5,-5,5,-8,5,-13,5,-17,5,-21,5,0,8,1,8,2,8,3,8,
    5,8,8,8,13,8,21,8,-1,8,-2,8,-3,8,-5,8,-8,8,-13,8,-17,8,-21,8,
    0,13,1,13,2,13,3,13,5,13,8,13,13,13,21,13,-1,13,-2,13,-3,13,-5,13,
    -8,13,-13,13,-17,13,-21,13,0,21,1,21,2,21,3,21,5,21,8,21,13,21,21,21,
    -1,21,-2,21,-3,21,-5,21,-8,21,-13,21,-17,21,-21,21,0,-1,1,-1,2,-1,3,-1,
    5,-1,8,-1,13,-1,21,-1,-1,-1,-2,-1,-3,-1,-5,-1,-8,-1,-13,-1,-17,-1,-21,-1,
    0,-2,1,-2,2,-2,3,-2,5,-2,8,-2,13,-2,21,-2,-1,-2,-2,-2,-3,-2,-5,-2,
    -8,-2,-13,-2,-17,-2,-21,-2,0,-3,1,-3,2,-3,3,-3,5,-3,8,-3,13,-3,21,-3,
    -1,-3,-2,-3,-3,-3,-5,-3,-8,-3,-13,-3,-17,-3,-21,-3,0,-5,1,-5,2,-5,3,-5,
    5,-5,8,-5,13,-5,21,-5,-1,-5,-2,-5,-3,-5,-5,-5,-8,-5,-13,-5,-17,-5,-21,-5,
    0,-8,1,-8,2,-8,3,-8,5,-8,8,-8,13,-8,21,-8,-1,-8,-2,-8,-3,-8,-5,-8,
    -8,-8,-13,-8,-17,-8,-21,-8,0,-13,1,-13,2,-13,3,-13,5,-13,8,-13,13,-13,21,-13,
    -1,-13,-2,-13,-3,-13,-5,-13,-8,-13,-13,-13,-17,-13,-21,-13,0,-17,1,-17,2,-17,3,-17,
    5,-17,8,-17,13,-17,21,-17,-1,-17,-2,-17,-3,-17,-5,-17,-8,-17,-13,-17,-17,-17,-21,-17,
    0,-21,1,-21,2,-21,3,-21,5,-21,8,-21,13,-21,21,-21,-1,-21,-2,-21,-3,-21,-5,-21,
    -8,-21,-13,-21,-17,-21,0,0,-8,-29,8,-29,-18,-25,17,-25,0,-23,-6,-22,6,-22,-13,-19,
    12,-19,0,-18,25,-18,-25,-17,-5,-17,5,-17,-10,-15,10,-15,0,-14,-4,-13,4,-13,19,-13,
    -19,-12,-8,-11,-2,-11,0,-11,2,-11,8,-11,-15,-10,-4,-10,4,-10,15,-10,-6,-9,-1,-9,
    1,-9,6,-9,-29,-8,-11,-8,-8,-8,-3,-8,3,-8,8,-8,11,-8,29,-8,-5,-7,-2,-7,
    0,-7,2,-7,5,-7,-22,-6,-9,-6,-6,-6,-3,-6,-1,-6,1,-6,3,-6,6,-6,9,-6,
    22,-6,-17,-5,-7,-5,-4,-5,-2,-5,0,-5,2,-5,4,-5,7,-5,17,-5,-13,-4,-10,-4,
    -5,-4,-3,-4,-1,-4,0,-4,1,-4,3,-4,5,-4,10,-4,13,-4,-8,-3,-6,-3,-4,-3,
    -3,-3,-2,-3,-1,-3,0,-3,1,-3,2,-3,4,-3,6,-3,8,-3,-11,-2,-7,-2,-5,-2,
    -3,-2,-2,-2,-1,-2,0,-2,1,-2,2,-2,3,-2,5,-2,7,-2,11,-2,-9,-1,-6,-1,
    -4,-1,-3,-1,-2,-1,-1,-1,0,-1,1,-1,2,-1,3,-1,4,-1,6,-1,9,-1,-31,0,
    -23,0,-18,0,-14,0,-11,0,-7,0,-5,0,-4,0,-3,0,-2,0,-1,0,0,-31,1,0,
    2,0,3,0,4,0,5,0,7,0,11,0,14,0,18,0,23,0,31,0,-9,1,-6,1,
    -4,1,-3,1,-2,1,-1,1,0,1,1,1,2,1,3,1,4,1,6,1,9,1,-11,2,
    -7,2,-5,2,-3,2,-2,2,-1,2,0,2,1,2,2,2,3,2,5,2,7,2,11,2,
    -8,3,-6,3,-4,3,-2,3,-1,3,0,3,1,3,2,3,3,3,4,3,6,3,8,3,
    -13,4,-10,4,-5,4,-3,4,-1,4,0,4,1,4,3,4,5,4,10,4,13,4,-17,5,
    -7,5,-4,5,-2,5,0,5,2,5,4,5,7,5,17,5,-22,6,-9,6,-6,6,-3,6,
    -1,6,1,6,3,6,6,6,9,6,22,6,-5,7,-2,7,0,7,2,7,5,7,-29,8,
    -11,8,-8,8,-3,8,3,8,8,8,11,8,29,8,-6,9,-1,9,1,9,6,9,-15,10,
    -4,10,4,10,15,10,-8,11,-2,11,0,11,2,11,8,11,19,12,-19,13,-4,13,4,13,
    0,14,-10,15,10,15,-5,17,5,17,25,17,-25,18,0,18,-12,19,13,19,-6,22,6,22,
    0,23,-17,25,18,25,-8,29,8,29,0,31,0,0,-6,-22,6,-22,-13,-19,12,-19,0,-18,
    -5,-17,5,-17,-10,-15,10,-15,0,-14,-4,-13,4,-13,19,-13,-19,-12,-8,-11,-2,-11,0,-11,
    2,-11,8,-11,-15,-10,-4,-10,4,-10,15,-10,-6,-9,-1,-9,1,-9,6,-9,-11,-8,-8,-8,
    -3,-8,0,-8,3,-8,8,-8,11,-8,-5,-7,-2,-7,0,-7,2,-7,5,-7,-22,-6,-9,-6,
    -6,-6,-3,-6,-1,-6,1,-6,3,-6,6,-6,9,-6,22,-6,-17,-5,-7,-5,-4,-5,-2,-5,
    -1,-5,0,-5,1,-5,2,-5,4,-5,7,-5,17,-5,-13,-4,-10,-4,-5,-4,-3,-4,-2,-4,
    -1,-4,0,-4,1,-4,2,-4,3,-4,5,-4,10,-4,13,-4,-8,-3,-6,-3,-4,-3,-3,-3,
    -2,-3,-1,-3,0,-3,1,-3,2,-3,3,-3,4,-3,6,-3,8,-3,-11,-2,-7,-2,-5,-2,
    -4,-2,-3,-2,-2,-2,-1,-2,0,-2,1,-2,2,-2,3,-2,4,-2,5,-2,7,-2,11,-2,
    -9,-1,-6,-1,-5,-1,-4,-1,-3,-1,-2,-1,-1,-1,0,-1,1,-1,2,-1,3,-1,4,-1,
    5,-1,6,-1,9,-1,-23,0,-18,0,-14,0,-11,0,-7,0,-5,0,-4,0,-3,0,-2,0,
    -1,0,0,-23,1,0,2,0,3,0,4,0,5,0,7,0,11,0,14,0,18,0,23,0,
    -9,1,-6,1,-5,1,-4,1,-3,1,-2,1,-1,1,0,1,1,1,2,1,3,1,4,1,
    5,1,6,1,9,1,-11,2,-7,2,-5,2,-4,2,-3,2,-2,2,-1,2,0,2,1,2,
    2,2,3,2,4,2,5,2,7,2,11,2,-8,3,-6,3,-4,3,-3,3,-2,3,-1,3,
    0,3,1,3,2,3,3,3,4,3,6,3,8,3,-13,4,-10,4,-5,4,-3,4,-2,4,
    -1,4,0,4,1,4,2,4,3,4,5,4,10,4,13,4,-17,5,-7,5,-4,5,-2,5,
    -1,5,0,5,1,5,2,5,4,5,7,5,17,5,-22,6,-9,6,-6,6,-3,6,-1,6,
    1,6,3,6,6,6,9,6,22,6,-5,7,-2,7,0,7,2,7,5,7,-11,8,-8,8,
    -3,8,0,8,3,8,8,8,11,8,-6,9,-1,9,1,9,6,9,-15,10,-4,10,4,10,
    15,10,-8,11,-2,11,0,11,2,11,8,11,19,12,-19,13,-4,13,4,13,0,14,-10,15,
    10,15,-5,17,5,17,0,18,-12,19,13,19,-6,22,6,22,0,23
  ]);

  function DeltaBlocks(width, height) {
    var t = this;
    t.width = width;
    t.height = height;
    t.frameSize = width * height;
    t.deltaSize = t.frameSize * 3 + 0x13600;
    t.buf = new Uint8Array(t.deltaSize);
    t.bufs = [0x4D80, 0xE880 + t.frameSize];
    t.offsetTable = new Int32Array(255);
    t.curTable = 0;
    t.lastPitch = -1;
    t.lastIndex = -1;
  }

  DeltaBlocks.prototype.makeTable = function(pitch, index) {
    var t = this, i, j;
    if (t.lastPitch == pitch && t.lastIndex == index) return;
    t.lastPitch = pitch;
    t.lastIndex = index;
    index *= 255;
    for (i = 0; i < 255; i++) {
      j = (i + index) * 2;
      t.offsetTable[i] = MAKE_TABLE_BYTES[j + 1] * pitch + MAKE_TABLE_BYTES[j];
    }
  };

  // COPY_4X4: from d2 to d, a block
  function copy4x4(buf, d2, d, pitch) {
    for (var x = 0; x < 4; x++) {
      var r = pitch * x;
      buf[d + r] = buf[d2 + r];
      buf[d + r + 1] = buf[d2 + r + 1];
      buf[d + r + 2] = buf[d2 + r + 2];
      buf[d + r + 3] = buf[d2 + r + 3];
    }
  }
  // LITERAL_4X4: a block of one colour
  function fill4x4(buf, d, v, pitch) {
    for (var x = 0; x < 4; x++) buf.fill(v, d + pitch * x, d + pitch * x + 4);
  }
  // LITERAL_1X1: sixteen pixels; the source position after them
  function literal1x1(buf, d, src, p, pitch) {
    for (var x = 0; x < 4; x++) {
      buf.set(src.subarray(p, p + 4), d + pitch * x);
      p += 4;
    }
    return p;
  }
  // LITERAL_2X2: four 2x2 squares of one colour each
  function literal2x2(buf, d, src, p, pitch) {
    var p1 = src[p], p2 = src[p + 1], p3 = src[p + 2], p4 = src[p + 3];
    buf[d] = buf[d + 1] = buf[d + pitch] = buf[d + pitch + 1] = p1;
    buf[d + 2] = buf[d + 3] = buf[d + pitch + 2] = buf[d + pitch + 3] = p2;
    buf[d + pitch * 2] = buf[d + pitch * 2 + 1] = buf[d + pitch * 3] = buf[d + pitch * 3 + 1] = p3;
    buf[d + pitch * 2 + 2] = buf[d + pitch * 2 + 3] = buf[d + pitch * 3 + 2] = buf[d + pitch * 3 + 3] = p4;
    return p + 4;
  }
  // LITERAL_4X1: four rows of one colour each
  function literal4x1(buf, d, src, p, pitch) {
    for (var x = 0; x < 4; x++) buf.fill(src[p++], d + pitch * x, d + pitch * x + 4);
    return p;
  }

  DeltaBlocks.prototype.proc1 = function(d, src, p, nextOffs, bw, bh, pitch) {
    var buf = this.buf, table = this.offsetTable, pitches = [], i = bw, code = 0,
        filling = false, len = -1, skipCode, q;
    for (q = 0; q < 16; q++) pitches[q] = (q >> 2) * pitch + (q & 3);
    for (;;) {
      if (len < 0) {
        filling = (src[p] & 1) == 1;
        len = src[p++] >> 1;
        skipCode = false;
      } else {
        skipCode = true;
      }
      if (!filling || !skipCode) {
        code = src[p++];
        if (code == 0xFF) {
          --len;
          for (q = 0; q < 16; q++) {
            if (len < 0) {
              filling = (src[p] & 1) == 1;
              len = src[p++] >> 1;
              if (filling) code = src[p++];
            }
            buf[d + pitches[q]] = filling ? code : src[p++];
            --len;
          }
          d += 4;
          if (--i == 0) {
            d += pitch * 3;
            if (--bh == 0) return;
            i = bw;
          }
          continue;
        }
      }
      copy4x4(buf, d + table[code] + nextOffs, d, pitch);
      d += 4;
      if (--i == 0) {
        d += pitch * 3;
        if (--bh == 0) return;
        i = bw;
      }
      --len;
    }
  };

  // proc3WithFDFE and proc3WithoutFDFE
  DeltaBlocks.prototype.proc3 = function(d, src, p, nextOffs, bw, bh, pitch, fdfe) {
    var buf = this.buf, table = this.offsetTable, i, code;
    do {
      i = bw;
      do {
        code = src[p++];
        if (fdfe && code == 0xFD) {
          fill4x4(buf, d, src[p++], pitch);
        } else if (fdfe && code == 0xFE) {
          p = literal2x2(buf, d, src, p, pitch);
        } else if (code == 0xFF) {
          p = literal1x1(buf, d, src, p, pitch);
        } else {
          copy4x4(buf, d + table[code] + nextOffs, d, pitch);
        }
        d += 4;
      } while (--i);
      d += pitch * 3;
    } while (--bh);
  };

  // proc4WithFDFE and proc4WithoutFDFE: proc3 with runs of unchanged blocks
  DeltaBlocks.prototype.proc4 = function(d, src, p, nextOffs, bw, bh, pitch, fdfe) {
    var buf = this.buf, table = this.offsetTable, i, code, length, l;
    do {
      i = bw;
      do {
        code = src[p++];
        if (fdfe && code == 0xFD) {
          fill4x4(buf, d, src[p++], pitch);
          d += 4;
        } else if (fdfe && code == 0xFE) {
          p = literal4x1(buf, d, src, p, pitch);
          d += 4;
        } else if (code == 0xFF) {
          p = literal1x1(buf, d, src, p, pitch);
          d += 4;
        } else if (code == 0x00) {
          length = src[p++] + 1;
          for (l = 0; l < length; l++) {
            copy4x4(buf, d + nextOffs, d, pitch);
            d += 4;
            i--;
            if (i == 0) {
              d += pitch * 3;
              bh--;
              i = bw;
            }
          }
          if (bh == 0) return;
          i++;
        } else {
          copy4x4(buf, d + table[code] + nextOffs, d, pitch);
          d += 4;
        }
      } while (--i);
      d += pitch * 3;
    } while (--bh);
  };

  DeltaBlocks.prototype.clearAround = function(decodedSize) {
    var t = this, at = t.bufs[t.curTable];
    if (at > 0) t.buf.fill(0, 0, at);
    if (t.deltaSize - at - decodedSize > 0) t.buf.fill(0, at + decodedSize, t.deltaSize);
  };

  DeltaBlocks.prototype.decode = function(dst, src, p) {
    var t = this, bw = (t.width + 3) >> 2, bh = (t.height + 3) >> 2, pitch = bw * 4,
        seqNb = le16(src, p + 2), decodedSize = le32(src, p + 4), maskFlags = src[p + 12], cur;
    t.makeTable(pitch, src[p + 1]);
    switch (src[p]) {
      case 0:
        t.clearAround(decodedSize);
        t.buf.set(src.subarray(p + 16, p + 16 + decodedSize), t.bufs[t.curTable]);
        break;
      case 1:
        if ((seqNb & 1) || !(maskFlags & 1)) t.curTable ^= 1;
        cur = t.bufs[t.curTable];
        t.proc1(cur, src, p + 16, t.bufs[t.curTable ^ 1] - cur, bw, bh, pitch);
        break;
      case 2:
        bompDecodeLine(t.buf, t.bufs[t.curTable], src, p + 16, decodedSize);
        t.clearAround(decodedSize);
        break;
      case 3:
      case 4:
        if ((seqNb & 1) || !(maskFlags & 1)) t.curTable ^= 1;
        cur = t.bufs[t.curTable];
        t[src[p] == 3 ? "proc3" : "proc4"](cur, src, p + 16, t.bufs[t.curTable ^ 1] - cur, bw, bh, pitch,
                                           (maskFlags & 4) != 0);
        break;
    }
    cur = t.bufs[t.curTable];
    dst.set(t.buf.subarray(cur, cur + t.frameSize));
  };

  // --- sound: the PSAD chunks' SAUD tracks --------------------------------
  //
  // smush_player.cpp feeds each track's blocks to a mixer of its own, which
  // runs the little program in the track's STRK header. The movies played
  // here start each track at the beginning of its SDAT and play it through,
  // so each block's samples (8-bit unsigned) are queued in turn on the
  // page's AudioContext. saud.cpp readSaudHeader: 11025 a second, unless
  // the program starts by giving another rate.

  var SAUD_OP_SET_OFFSET = 6, DEFAULT_RATE = 11025;

  function SmushAudio() {
    this.tracks = {};
    this.sources = [];
  }

  SmushAudio.prototype.context = function() {
    var ctx = s.getAudioContext && s.getAudioContext();
    return ctx && ctx.state == "running" && ScummVM.audioOut ? ctx : null;
  };

  // feedAudio: a PSAD chunk, from its tag
  SmushAudio.prototype.feed = function(b, p) {
    var size = be32(b, p + 4), vol, pan;
    if (b[p + 8] == 0 && b[p + 9] == 0 && b[p + 12] == 0 && b[p + 13] == 0 && b[p + 16] == 0 && b[p + 17] == 0) {
      this.saud(b, p + 20, size - 12, 127, 0, be16(b, p + 10), be16(b, p + 14), be16(b, p + 18));
    } else {
      vol = (((127 * b[p + 16]) >> 7) * b[p + 16]) >> 7;
      pan = b[p + 17] == 128 ? 128 : b[p + 17];
      this.saud(b, p + 18, size - 10, vol, pan, le16(b, p + 8), le16(b, p + 10), le16(b, p + 12));
    }
  };

  // handleSAUDChunk: the first block of a track has its SAUD header
  SmushAudio.prototype.saud = function(b, p, size, vol, pan, trkId, index, maxFrames) {
    var t = this, trk, strk, start;
    if (!index) {
      if (tag(b, p) != "SAUD") return;
      strk = be32(b, p + 12);
      start = p + strk + 24;
      trk = t.tracks[trkId] = {index: 0, maxFrames: maxFrames, left: be32(b, p + strk + 20),
                               next: 0, volume: 127, pan: 0, rate: DEFAULT_RATE};
      if (strk >= 14 && b[p + 16] == SAUD_OP_SET_OFFSET && b[p + 17] == 12) trk.rate = be32(b, p + 16 + 10) || DEFAULT_RATE;
      if (vol >= 0 && vol < 128) trk.volume = vol;
      if (pan > -128 && pan < 128) trk.pan = pan;
      t.play(trk, b.subarray(start, p + size));
      return;
    }
    trk = t.tracks[trkId];
    if (!trk || index != trk.index + 1 || maxFrames != trk.maxFrames) return;
    trk.index++;
    if (vol >= 0 && vol < 128) trk.volume = vol;
    if (pan > -128 && pan < 128) trk.pan = pan;
    t.play(trk, b.subarray(p, p + size));
  };

  SmushAudio.prototype.play = function(trk, bytes) {
    var t = this, ctx = t.context(), n = Math.min(bytes.length, trk.left), buf, data, i, src, gain, panner, at;
    trk.left -= n;
    if (!ctx || n <= 0) return;
    buf = ctx.createBuffer(1, n, trk.rate);
    data = buf.getChannelData(0);
    for (i = 0; i < n; i++) data[i] = (bytes[i] - 128) / 128;
    src = ctx.createBufferSource();
    src.buffer = buf;
    gain = ctx.createGain();
    gain.gain.value = trk.volume / 127;
    src.connect(gain);
    if (ctx.createStereoPanner && trk.pan) {
      panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, trk.pan / 127));
      gain.connect(panner);
      panner.connect(ScummVM.audioOut);
    } else {
      gain.connect(ScummVM.audioOut);
    }
    at = Math.max(trk.next, ctx.currentTime + 0.05);
    src.start(at);
    trk.next = at + n / trk.rate;
    t.sources.push(src);
    src.onended = function() {
      var k = t.sources.indexOf(src);
      if (k >= 0) t.sources.splice(k, 1);
    };
  };

  SmushAudio.prototype.stop = function() {
    this.sources.forEach(function(src) { try { src.stop(); } catch (e) { /* not started */ } });
    this.sources = [];
    this.tracks = {};
  };

  // --- text: TRS strings in NUT fonts --------------------------------------

  // nut_renderer.cpp NutRenderer::loadFont: each glyph a FRME of one FOBJ,
  // decoded up front (codec 1, or 21/44 with transparent runs)
  function NutFont(data) {
    var t = this, length = be32(data, 4), base = 8, offset = 0, n, l, codec, g, fobj;
    t.chars = [];
    t.fontHeight = 0;
    if (tag(data, 0) != "ANIM" || tag(data, base) != "AHDR") return;
    n = le16(data, base + 10);
    for (l = 0; l < n; l++) {
      if (offset + 8 > length) break;
      offset += be32(data, base + offset + 4) + 8 + (be32(data, base + offset + 4) & 1);
      if (offset + 8 > length || tag(data, base + offset) != "FRME") break;
      offset += 8;
      if (offset + 22 > length || tag(data, base + offset) != "FOBJ") break;
      fobj = base + offset;
      codec = le16(data, fobj + 8);
      g = {xoffs: les16(data, fobj + 10), yoffs: les16(data, fobj + 12),
           width: le16(data, fobj + 14), height: le16(data, fobj + 16)};
      g.transparency = codec == 44 ? 2 : 0;
      g.src = new Uint8Array(g.width * g.height).fill(g.transparency);
      if (g.width && g.height) {
        if (codec == 1) decodeRLE(g.src, data, fobj + 22, 0, 0, g.width, g.height, g.width);
        else if (codec == 21 || codec == 44) codec21(g.src, data, fobj + 22, g.width, g.height);
      }
      t.chars[l] = g;
      t.fontHeight = g.height;
    }
  }

  // NutRenderer::codec21: runs to skip and runs to copy, row by row
  function codec21(dst, src, p, width, height) {
    var d = 0, next, len, offs, w, row = 0;
    while (height--) {
      next = p + 2 + le16(src, p);
      p += 2;
      len = width;
      d = row;
      do {
        offs = le16(src, p); p += 2;
        d += offs;
        len -= offs;
        if (len <= 0) break;
        w = le16(src, p) + 1; p += 2;
        len -= w;
        if (len < 0) w += len;
        dst.set(src.subarray(p, p + w), d);
        d += w;
        p += w;
      } while (len > 0);
      row += width;
      p = next;
    }
  }

  NutFont.prototype.getCharWidth = function(c) { return c < this.chars.length ? this.chars[c].width : 0; };
  NutFont.prototype.getCharHeight = function(c) { return c < this.chars.length ? this.chars[c].height : this.fontHeight; };

  // NutRenderer::drawCharV7, as SmushFont calls it: a v7 game's movie
  // fonts are drawn in their own colours (FT), or in the text's colour
  // where the glyph has 1
  NutFont.prototype.drawChar = function(buf, clip, x, y, col, chr, hardcoded) {
    var g = this.chars[chr], width, height, minX, minY, i, j, v, color = col != -1 ? col : 1, row;
    if (!g) return 0;
    width = Math.min(g.width, clip.right - x);
    height = Math.min(g.height, clip.bottom - y);
    minX = x < clip.left ? clip.left - x : 0;
    minY = y < clip.top ? clip.top - y : 0;
    if (width <= 0 || height <= 0) return 0;
    for (j = minY; j < height; j++) {
      row = (y + j) * WIDTH + x;
      for (i = minX; i < width; i++) {
        v = g.src[j * g.width + i];
        if (hardcoded) {
          if (v != g.transparency) buf[row + i] = v;
        } else if (v == 1) {
          buf[row + i] = color;
        } else if (v != g.transparency) {
          buf[row + i] = 0;
        }
      }
    }
    return width;
  };

  // smush_player.cpp StringResourceImpl::init: "#<id>" lines, each string
  // up to an empty line; a following line starting "//" is joined on
  function parseStrings(data) {
    var text = "", i, out = {}, re = /#[^\n]*?(\d+)[^\d\n]*\n[\r\n]*([\s\S]*?)(?:\r\n\r\n|\n\n|\r\n(?=#)|$)/g, m;
    for (i = 0; i < data.length; i++) text += String.fromCharCode(data[i]);
    if (text.slice(0, 4) == "ETRS") {
      // getStrings with is_encoded: The Dig's digtxt.trs
      var dec = "";
      for (i = 16; i < data.length; i++) dec += String.fromCharCode(data[i] ^ 0xCC);
      text = dec;
    }
    while ((m = re.exec(text))) {
      out[+m[1]] = m[2].replace(/\r?\n\/\//g, " ");
      if (!m[0].length) re.lastIndex++;
    }
    return out;
  }

  var kStyleAlignCenter = 1, kStyleAlignRight = 2, kStyleWordWrap = 4;

  function trunc(v) { return v < 0 ? Math.ceil(v) : Math.floor(v); }

  // string_v7.cpp TextRenderer_v7, new style (SmushFont: newStyleWrapping),
  // over byte arrays ending in 0
  function TextRenderer(font, hardcoded) {
    this.font = font;
    this.hardcoded = hardcoded;
  }

  TextRenderer.prototype.getStringWidth = function(str, p, n) {
    var max = 0, width = 0, c;
    if (!n) return 0;
    while (str[p] && n > 0) {
      c = str[p];
      if (c == 0x5E) {                       // '^'
        if (str[p + 1] == 0x66) { p += 4; n -= 4; continue; }   // ^f
        if (str[p + 1] == 0x63) { p += 5; n -= 5; continue; }   // ^c
        if (str[p + 1] == 0x6C) { p += 2; n -= 2; continue; }   // ^l
      }
      if (c == 10) {
        max = Math.max(width, max);
        width = 0;
      } else if (c != 13) {
        width += this.font.getCharWidth(c);
      }
      p++;
      n--;
    }
    return Math.max(width, max);
  };

  TextRenderer.prototype.getStringHeight = function(str, p, n) {
    var total = 0, line = 0, c, f = this.font;
    if (!n) return 0;
    while (str[p] && n > 0) {
      c = str[p];
      if (c == 0x5E) {
        if (str[p + 1] == 0x66) { p += 4; n -= 4; continue; }
        if (str[p + 1] == 0x63) { p += 5; n -= 5; continue; }
        if (str[p + 1] == 0x6C) { p += 2; n -= 2; continue; }
      }
      if (c == 10) {
        total += (line ? line : f.fontHeight) + 1;
        line = 0;
      } else if (c != 13) {
        line = Math.max(line, f.getCharHeight(c));
      }
      p++;
      n--;
    }
    return total + (line ? line : f.fontHeight) + 1;
  };

  TextRenderer.prototype.drawSubstring = function(str, p, n, buf, clip, x, y, col) {
    var i, c;
    for (i = p; str[i] && n > 0; ++i) {
      c = str[i];
      if (c == 0x5E) {
        if (str[i + 1] == 0x66) { i += 3; n -= 4; continue; }
        if (str[i + 1] == 0x63) { col.v = str[i + 4] - 48 + 10 * (str[i + 3] - 48); i += 4; n -= 5; continue; }
        if (str[i + 1] == 0x6C) { i++; n -= 2; continue; }
      }
      if (c != 10) x += this.font.drawChar(buf, clip, x, y, col.v, c, this.hardcoded);
      n--;
    }
  };

  TextRenderer.prototype.drawString = function(str, buf, clip, x, y, color, flags) {
    var t = this, total = 0, lineStart = 0, pos, len, height, width, xpos, col = {v: color};
    while (str[total]) total++;
    for (pos = 0; pos <= total; ++pos) {
      if (str[pos] && str[pos] != 10) continue;
      len = pos - lineStart;
      height = t.getStringHeight(str, lineStart, len);
      if (y < clip.bottom) {
        width = t.getStringWidth(str, lineStart, len);
        xpos = x;
        if (flags & kStyleAlignCenter) xpos = x - trunc(width / 2);
        else if (flags & kStyleAlignRight) xpos = x - width;
        t.drawSubstring(str, lineStart, len, buf, clip, xpos, y, col);
        y += height;
      }
      lineStart = pos + 1;
    }
  };

  TextRenderer.prototype.drawStringWrap = function(str, buf, clip, x, y, color, flags) {
    var t = this, len = 0, subW = [], subLen = [], subStart = [0], n = 0, height = 0, lastHeight = 0,
        maxWidth = 0, curWidth = 0, curPos = -1, textStart, sepWidth, nextSep, wordWidth, newWidth,
        i, clipHeight, xpos, l, col = {v: color};
    function isSpace(c) { return c == 32 || !c; }
    function isBreak(c) { return c == 32 || c == 10 || !c; }
    while (str[len]) len++;
    while (curPos < len) {
      textStart = curPos + 1;
      while (str[textStart] && isSpace(str[textStart])) ++textStart;
      sepWidth = curPos > 0 ? t.getStringWidth(str, curPos, textStart - curPos) : 0;
      nextSep = textStart;
      while (!isBreak(str[nextSep])) {
        if (++nextSep == len) break;
      }
      wordWidth = t.getStringWidth(str, textStart, nextSep - textStart);
      newWidth = curWidth + sepWidth + wordWidth;
      if (curWidth && newWidth > clip.right - clip.left) {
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
      lastHeight = subLen[i] > 0 ? t.getStringHeight(str, subStart[i], subLen[i]) : 0;
      height += lastHeight;
    }
    clipHeight = height + trunc(lastHeight / 2);
    if (y > clip.bottom - clipHeight) y = clip.bottom - clipHeight;
    if (y < clip.top) y = clip.top;
    if (flags & kStyleAlignCenter) {
      if (x + (maxWidth >> 1) > clip.right) x = clip.right - (maxWidth >> 1);
      if (x - (maxWidth >> 1) < clip.left) x = clip.left + (maxWidth >> 1);
    } else if (flags & kStyleAlignRight) {
      if (x > clip.right) x = clip.right;
      if (x < clip.left + maxWidth) x = clip.left + maxWidth;
    } else {
      if (x > clip.right - maxWidth) x = clip.right - maxWidth;
      if (x < clip.left) x = clip.left;
    }
    for (i = 0; i < n; i++) {
      xpos = x;
      if (flags & kStyleAlignCenter) xpos = x - trunc(subW[i] / 2);
      else if (flags & kStyleAlignRight) xpos = x - subW[i];
      l = subLen[i] > 0 ? subLen[i] : 0;
      t.drawSubstring(str, subStart[i], l, buf, clip, xpos, y, col);
      y += t.getStringHeight(str, subStart[i], l);
    }
  };

  // the movie fonts, by number (smush_player.cpp getFont)
  function fontFiles(game) {
    return game == "ft" ? ["scummfnt.nut", "techfnt.nut", "titlfnt.nut", "specfnt.nut"]
                        : ["font0.nut", "font1.nut", "font2.nut", "font3.nut"];
  }

  // --- the player ---------------------------------------------------------

  function SmushPlayer(vm) {
    var t = this;
    t.vm = vm;
    t.dst = new Uint8Array(WIDTH * HEIGHT);
    t.pal = new Uint8Array(0x300);
    t.deltaPal = new Int16Array(0x300);
    t.shiftedDeltaPal = new Int32Array(0x300);
    t.audio = new SmushAudio();
    t.image = null;
  }

  // play: from the file's bytes; done() once it has ended
  SmushPlayer.prototype.play = function(name, data, speed, strings, fonts, done) {
    var t = this;
    t.strings = strings;
    t.fonts = fonts;
    t.name = name;
    t.base = data;
    t.baseSize = be32(data, 4);
    t.pos = 8;
    t.frame = 0;
    t.speed = speed;
    t.endOfFile = false;
    t.storeFrame = false;
    t.frameBuffer = null;
    t.deltaBlocks = null;
    t.palDirty = true;
    t.updateNeeded = false;
    t.shouldFinish = false;
    t.warned = {};
    t.dst.fill(0);
    t.done = done;
    t.startTime = Date.now();
    t.pauseTime = 0;
    t.pausedAt = 0;
    t.skipped = 0;
    t.tick();
  };

  // one turn of smush_player.cpp play()'s loop, every 10 ms
  SmushPlayer.prototype.tick = function() {
    var t = this, vm = t.vm, now, elapsed, skipFrame = false;
    if (vm._shouldQuit) { t.release(); return; }
    if (vm._menuOpen) {
      if (!t.pausedAt) t.pausedAt = Date.now();
      t.timer = window.setTimeout(function() { t.tick(); }, 50);
      return;
    }
    if (t.pausedAt) {
      t.pauseTime += Date.now() - t.pausedAt;
      t.pausedAt = 0;
    }
    now = Date.now() - t.pauseTime;
    elapsed = now - t.startTime;
    if (elapsed >= t.frame * 1000 / t.speed) {
      skipFrame = elapsed >= (t.frame + 1) * 1000 / t.speed;
      t.parseNextFrame();
    }
    t.checkKeys();
    if (t.palDirty) {
      t.setPalette();
      skipFrame = false;
    }
    if (skipFrame) {
      if (++t.skipped > 10) { skipFrame = false; t.skipped = 0; }
    } else {
      t.skipped = 0;
    }
    if (t.updateNeeded && !skipFrame) {
      t.show();
      t.updateNeeded = false;
    }
    if (t.endOfFile || t.shouldFinish) {
      if (t.shouldFinish) t.audio.stop();
      t.release();
      return;
    }
    t.timer = window.setTimeout(function() { t.tick(); }, 10);
  };

  // input.cpp ScummEngine_v7::processKeyboard: Esc, while the cutscene
  // exit key is on, ends the movie, and those after it in the cutscene
  // (_skipVideo, which processInput turns into the cutscene's end).
  // ScummVM's workaround for bug #12022: not when Ben starts his bike
  // outside the bar, or the first bike fight is skipped as well.
  SmushPlayer.prototype.checkKeys = function() {
    var vm = this.vm, key;
    while ((key = vm._keyQueue.shift())) {
      if (key.ascii != 27 || vm.scummVar("cutsceneexit_key") == 0) continue;
      this.shouldFinish = true;
      vm._skipVideo = !(vm._game == "ft" && vm._currentRoom == 6 && (vm._smushCaller == 64 || vm._smushCaller == 65));
    }
  };

  SmushPlayer.prototype.release = function() {
    var t = this, done = t.done;
    window.clearTimeout(t.timer);
    t.base = null;
    t.frameBuffer = null;
    t.deltaBlocks = null;
    t.done = null;
    if (done) done();
  };

  SmushPlayer.prototype.setPalette = function() {
    var t = this, i;
    t.rgba = t.rgba || new Uint32Array(256);
    for (i = 0; i < 256; i++)
      t.rgba[i] = (0xFF000000 | (t.pal[i * 3 + 2] << 16) | (t.pal[i * 3 + 1] << 8) | t.pal[i * 3]) >>> 0;
    t.palDirty = false;
  };

  // handleGameUpdateScreen: the frame onto the page's screen
  SmushPlayer.prototype.show = function() {
    var t = this, ctx = ScummVM.context, w = Math.min(WIDTH, ScummVM.width), h = Math.min(HEIGHT, ScummVM.height),
        out, x, y, d, src;
    if (!t.image || t.image.width != w || t.image.height != h) {
      t.image = ctx.createImageData(w, h);
      t.out32 = new Uint32Array(t.image.data.buffer);
    }
    out = t.out32;
    for (y = 0, d = 0; y < h; y++) {
      src = y * WIDTH;
      for (x = 0; x < w; x++) out[d++] = t.rgba[t.dst[src + x]];
    }
    ctx.putImageData(t.image, 0, 0);
    ScummVM.present();
  };

  SmushPlayer.prototype.parseNextFrame = function() {
    var t = this, b = t.base, type, size, offset;
    if (t.pos + 8 > b.length) { t.endOfFile = true; return; }
    type = tag(b, t.pos);
    size = be32(b, t.pos + 4);
    t.pos += 8;
    offset = t.pos;
    if (t.pos >= t.baseSize) {
      t.endOfFile = true;
      return;
    }
    if (type == "AHDR") t.handleAnimHeader(b, offset, size);
    else if (type == "FRME") t.handleFrame(b, offset, size);
    else { log("SMUSH: unknown chunk " + type + " in " + t.name); t.endOfFile = true; return; }
    t.pos = offset + size;
  };

  SmushPlayer.prototype.handleAnimHeader = function(b, p, size) {
    var t = this, major = b[p], speed;
    t.nbframes = le16(b, p + 2);
    if (major > 1) {
      speed = le16(b, p + 6 + 0x300);
      if (speed) t.speed = speed;
    }
    t.pal.set(b.subarray(p + 6, p + 6 + 0x300));
    t.palDirty = true;
  };

  SmushPlayer.prototype.handleFrame = function(b, p, frameSize) {
    var t = this, type, size, offset;
    while (frameSize > 0) {
      if (frameSize < 8) break;
      type = tag(b, p);
      size = be32(b, p + 4);
      offset = p + 8;
      switch (type) {
        case "NPAL":
          t.pal.set(b.subarray(offset, offset + 0x300));
          t.palDirty = true;
          break;
        case "XPAL":
          t.handleDeltaPalette(b, offset);
          break;
        case "FOBJ":
          t.handleFrameObject(b, offset, size);
          break;
        case "PSAD":
          t.audio.feed(b, p);
          break;
        case "STOR":
          t.storeFrame = true;
          break;
        case "FTCH":
          if (t.frameBuffer) t.dst.set(t.frameBuffer);
          break;
        case "TRES":
        case "TEXT":
          t.handleTextResource(type, b, offset, size);
          break;
        default:
          if (!t.warned[type]) log("SMUSH: " + type + " chunks not played (" + t.name + ")");
          t.warned[type] = true;
      }
      frameSize -= size + 8;
      p = offset + size;
      if (size & 1) { p++; frameSize--; }
    }
    t.updateNeeded = true;
    t.frame++;
  };

  SmushPlayer.prototype.handleDeltaPalette = function(b, p) {
    var t = this, cmd = le16(b, p + 2), i;
    if (cmd == 256) {
      for (i = 0; i < 0x300; i++) {
        t.shiftedDeltaPal[i] += t.deltaPal[i];
        t.pal[i] = Math.max(0, Math.min(255, t.shiftedDeltaPal[i] >> 7));
      }
    } else {
      p += 4;
      for (i = 0; i < 0x300; i++) {
        t.shiftedDeltaPal[i] = t.pal[i] << 7;
        t.deltaPal[i] = les16(b, p);
        p += 2;
      }
      if (cmd == 512) t.pal.set(b.subarray(p, p + 0x300));
    }
    t.palDirty = true;
  };

  // handleTextResource: TRES, a string of the movie's TRS file, or TEXT,
  // the string itself, drawn into the frame
  SmushPlayer.prototype.handleTextResource = function(type, b, p, size) {
    var t = this, x = les16(b, p), y = les16(b, p + 2), flags = les16(b, p + 4),
        left = les16(b, p + 6), top = les16(b, p + 8), width = les16(b, p + 10), height = les16(b, p + 12),
        str, bytes = [], i = 0, color = 15, fontId = 0, font, r, clip;
    if (type == "TEXT") {
      for (i = p + 16; i < p + size && b[i]; i++) bytes.push(b[i]);
    } else {
      str = t.strings && t.strings[le16(b, p + 16)];
      if (str == null) return;
      for (i = 0; i < str.length; i++) bytes.push(str.charCodeAt(i) & 0xFF);
    }
    bytes.push(0);
    i = 0;
    while (bytes[i] == 0x2F) i++;                    // FT's "/" prefixes
    while (bytes[i] == 0x5E) {                       // ^fNN, ^cNNN
      if (bytes[i + 1] == 0x66) { fontId = bytes[i + 3] - 48; i += 4; }
      else if (bytes[i + 1] == 0x63) { color = bytes[i + 4] - 48 + 10 * (bytes[i + 3] - 48); i += 5; }
      else break;
    }
    bytes = bytes.slice(i);
    font = t.fonts && t.fonts[fontId];
    if (!font) return;
    r = new TextRenderer(font, t.vm._game == "ft" || (t.vm._game == "dig" && fontId != 0));
    flags &= 7;
    if (flags & kStyleWordWrap) {
      clip = {left: Math.max(0, left), top: Math.max(0, top),
              right: Math.min(left + width, WIDTH), bottom: Math.min(top + height, HEIGHT)};
      r.drawStringWrap(bytes, t.dst, clip, x, y, color, flags);
    } else {
      r.drawString(bytes, t.dst, {left: 0, top: 0, right: WIDTH, bottom: HEIGHT}, x, y, color, flags);
    }
  };

  SmushPlayer.prototype.handleFrameObject = function(b, p, size) {
    var t = this, codec = le16(b, p), left = les16(b, p + 2), top = les16(b, p + 4),
        width = le16(b, p + 6), height = le16(b, p + 8), src = p + 14;
    // decodeFrameObject: outside the insane scenes, frames other than the
    // screen's size are left out
    if (width != WIDTH || height != HEIGHT) return;
    switch (codec) {
      case 1:
      case 3:
        decodeRLE(t.dst, b, src, left, top, width, height, WIDTH);
        break;
      case 20:
        decodeUncompressed(t.dst, b, src, left, top, width, height, WIDTH);
        break;
      case 37:
        if (!t.deltaBlocks) t.deltaBlocks = new DeltaBlocks(width, height);
        t.deltaBlocks.decode(t.dst, b, src);
        break;
      default:
        if (!t.warned["codec" + codec]) log("SMUSH: codec " + codec + " not done (" + t.name + ")");
        t.warned["codec" + codec] = true;
    }
    if (t.storeFrame) {
      t.frameBuffer = new Uint8Array(t.dst);
      t.storeFrame = false;
    }
  };

  s.SmushPlayer = SmushPlayer;

  // script_v6.cpp o6_kernelSetFunctions 6: play a movie, holding the game
  // until it has ended. A movie the archive does not have is passed over,
  // as ScummVM passes over one it cannot find.
  s.playSmush = function(filename) {
    var t = this, name = filename.replace(/^.*[\/\\]/, ""), speed = t._smushFrameRate,
        source = ScummVM.source;
    if (!(speed > 0)) speed = t._game == "ft" ? 10 : 12;
    if (!source || !source.readFile) { log("SMUSH: no files to play " + name + " from"); return; }
    t._smushActive = true;
    t._smushPlayer = t._smushPlayer || new SmushPlayer(t);
    function finish() {
      t._smushActive = false;
      // smush_player.cpp release: the room is drawn afresh
      t._fullRedraw = true;
      if (t.setDirtyColors) t.setDirtyColors(0, 255);
      t._lastWaitTime = _system.getMillis();
      // clicks during the movie went to it (play() reads the input each turn)
      t._leftBtnPressed &= ~MS_CLICKED;
      t._rightBtnPressed &= ~MS_CLICKED;
    }
    // the movie, its strings (setupAnim: the .trs of the same name) and
    // the fonts, read before it starts: the archive gives files only as
    // promises, and the movie cannot wait in the middle of a frame
    t._smushFonts = t._smushFonts || Promise.all(fontFiles(t._game).map(function(f) {
      return source.readFile(f).then(function(d) { return d ? new NutFont(d) : null; }, function() { return null; });
    }));
    Promise.all([source.readFile(name), source.readFile(name.replace(/\.[^.]*$/, "") + ".trs"), t._smushFonts]).then(function(got) {
      var data = got[0];
      if (!data || data.length < 16 || tag(data, 0) != "ANIM") {
        log("SMUSH: " + name + " not found");
        finish();
        return;
      }
      t._smushPlayer.play(name, data, speed, got[1] ? parseStrings(got[1]) : null, got[2], finish);
    }).catch(function(err) {
      log("SMUSH: " + name + ": " + err.message);
      finish();
    });
  };
})();
