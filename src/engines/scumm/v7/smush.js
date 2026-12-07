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

  // the game's screen: 320x200 before v8, 640x480 in The Curse of Monkey
  // Island (set as each movie starts, from the engine)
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
        if (d >= 0 && d + num <= dst.length) dst.set(src.subarray(p, p + num), d);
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

  // A stream over bytes with Common::SeekableReadStream's names, for the
  // ports that read chunks the way ScummVM does (INSANE's IACT and SKIP)
  function SmushStream(bytes, start, end) {
    this.bytes = bytes;
    this.start = start || 0;
    this.end = end === undefined ? bytes.length : end;
    this.p = this.start;
  }
  SmushStream.prototype = {
    pos: function() { return this.p - this.start; },
    size: function() { return this.end - this.start; },
    eos: function() { return this.p >= this.end; },
    seek: function(off, whence) {
      this.p = whence == 1 ? this.p + off : whence == 2 ? this.end + off : this.start + off;
    },
    skip: function(n) { this.p += n; },
    readByte: function() { return this.bytes[this.p++]; },
    readSByte: function() { var v = this.bytes[this.p++]; return v > 127 ? v - 256 : v; },
    readUint16LE: function() { var v = le16(this.bytes, this.p); this.p += 2; return v; },
    readSint16LE: function() { var v = les16(this.bytes, this.p); this.p += 2; return v; },
    readUint16BE: function() { var v = be16(this.bytes, this.p); this.p += 2; return v; },
    readSint16BE: function() { var v = be16(this.bytes, this.p); this.p += 2; return v & 0x8000 ? v - 0x10000 : v; },
    readUint32LE: function() { var v = le32(this.bytes, this.p); this.p += 4; return v; },
    readSint32LE: function() { var v = le32(this.bytes, this.p) | 0; this.p += 4; return v; },
    readUint32BE: function() { var v = be32(this.bytes, this.p); this.p += 4; return v; },
    readSint32BE: function() { var v = be32(this.bytes, this.p) | 0; this.p += 4; return v; },
    // the next n bytes, as a view
    read: function(n) { var v = this.bytes.subarray(this.p, this.p + n); this.p += n; return v; }
  };
  s.SmushStream = SmushStream;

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

  // --- sound through iMUSE Digital (smush_player.h / saud.h) -------------
  //
  // With iMUSE Digital running, the SAUD tracks go into SmushPlayer's own
  // four track buffers, and iMUSE's callback asks for them each feed
  // (processDispatches), which runs each track's STRK program and mixes its
  // samples through receiveAudioFromSMUSH -- as in ScummVM. Without iMUSE,
  // SmushAudio above plays them.

  var SMUSH_MAX_TRACKS = 4, SMUSH_FADE_SIZE = 0xC00;
  var IS_SFX = 0x00, IS_BKG_MUSIC = 0x40, IS_SPEECH = 0x80;
  var CHN_BKGMUS = 1, CHN_SPEECH = 2, CHN_OTHER = 3;
  var GRP_MASTER = 0xFF01, GRP_SFX = 0xFF02, GRP_BKGMUS = 0xFF03, GRP_SPEECH = 0xFF04;
  var TRK_STATE_INACTIVE = 0, TRK_STATE_PLAYING = 1, TRK_STATE_FADING = 2, TRK_STATE_ENDING = 3;
  var TRK_TYPE_MASK = 0xC0;
  var SAUD_OP_INIT = 1, SAUD_OP_UPDATE_HEADER = 2, SAUD_OP_SET_PARAM = 3, SAUD_OP_INCR_PARAM = 4,
      SAUD_OP_SET_LENGTH = 7, SAUD_OP_COMPARE_GT = 8, SAUD_OP_COMPARE_LT = 9,
      SAUD_OP_COMPARE_EQ = 10, SAUD_OP_COMPARE_NE = 11;
  // (SAUD_OP_SET_OFFSET is above; SAUD_OP_STOP, 5, falls to the default)
  var SAUD_VALUEID_ALL_VOLS = 0xFF, SAUD_VALUEID_TRK_VOL = 0xFE, SAUD_VALUEID_TRK_PAN = 0xFD;

  // C++ integer division, and the int16 the C++ keeps some values in
  function idiv(a, b) { return (a / b) | 0; }
  function int16(v) { return (v << 16) >> 16; }
  // p + n on a byte pointer (a negative n, which the C++ never reaches,
  // stays at the start rather than wrapping to the end as subarray would)
  function ptrAdd(p, n) { return p.subarray(n > 0 ? n : 0); }
  // memcpy(dst + dstOff, src + srcOff, n), kept within both buffers
  function memcpy(dst, dstOff, src, srcOff, n) {
    n = Math.min(n, dst.length - dstOff, src.length - srcOff);
    if (n > 0) dst.set(src.subarray(srcOff, srcOff + n), dstOff);
  }

  // the engine's iMUSE Digital, if it is the real one (not dimuseSilent)
  function realDiMUSE(vm) {
    var d = vm && vm._imuseDigital;
    return d && s.IMuseDigital && d instanceof s.IMuseDigital ? d : null;
  }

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

  // NutRenderer::drawFrame: a glyph as a picture (INSANE's icons and
  // Ben's cut-ins), its 0 and 231 transparent
  NutFont.prototype.drawFrame = function(dst, c, x, y, pitch) {
    var g = this.chars[c], width, height, minX, minY, tx, ty, v;
    if (!g) return;
    if (pitch == -1 || !pitch) pitch = WIDTH;
    width = Math.min(g.width, WIDTH - x);
    height = Math.min(g.height, HEIGHT - y);
    minX = x < 0 ? -x : 0;
    minY = y < 0 ? -y : 0;
    if (height <= 0 || width <= 0) return;
    for (ty = minY; ty < height; ty++) {
      for (tx = minX; tx < width; tx++) {
        v = g.src[ty * g.width + tx];
        if (v != 231 && v) dst[pitch * (y + ty) + x + tx] = v;
      }
    }
  };
  NutFont.prototype.getNumChars = function() { return this.chars.length; };
  NutFont.prototype.getCharWidth = function(c) { return c < this.chars.length ? this.chars[c].width : 0; };
  NutFont.prototype.getCharHeight = function(c) { return c < this.chars.length ? this.chars[c].height : this.fontHeight; };

  // NutRenderer::drawCharV7, as SmushFont calls it: a v7 game's movie
  // fonts are drawn in their own colours (FT), or in the text's colour
  // where the glyph has 1
  // smushColorMode, v8's movies (nut_renderer.cpp drawCharV7): the glyph's
  // -colour is the text's white (255), its -31 the black outline, the rest
  // its own colours
  NutFont.prototype.drawChar = function(buf, clip, x, y, col, chr, hardcoded, smushColorMode) {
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
        } else if (smushColorMode) {
          if ((v << 24 >> 24) == -color) buf[row + i] = 0xFF;
          else if ((v << 24 >> 24) == -31) buf[row + i] = 0;
          else if (v != g.transparency) buf[row + i] = v;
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
      if (c != 10) x += this.font.drawChar(buf, clip, x, y, col.v, c, this.hardcoded, this.smushColorMode);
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
    // (The Curse of Monkey Island has a fifth, the titles' "Deep in the
    // Caribbean")
    return game == "ft" ? ["scummfnt.nut", "techfnt.nut", "titlfnt.nut", "specfnt.nut"]
         : game == "comi" ? ["font0.nut", "font1.nut", "font2.nut", "font3.nut", "font4.nut"]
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

    // the constructor's audio part (smush_player.cpp SmushPlayer::SmushPlayer)
    t._paused = false;
    t._smushTracks = [];
    t._smushDispatch = [];
    for (var i = 0; i < SMUSH_MAX_TRACKS; i++) {
      t._smushTracks[i] = {blockPtr: null, fadeBuf: null, dataBuf: null, subChunkPtr: null, blockSize: 0,
                           volume: 0, pan: 0, state: 0, flags: 0, groupId: 0, parsedChunks: 0, dataSize: 0,
                           availableSize: 0, audioRemaining: 0, sdatSize: 0};
      t._smushDispatch[i] = {headerPtr: null, dataBuf: null, dataSize: 0, audioRemaining: 0, currentOffset: 0,
                             sampleRate: 0, state: 0, fadeSampleRate: 0, fadeVolume: 0, fadeRemaining: 0,
                             volumeStep: 0, elapsedAudio: 0, audioLength: 0};
    }
    t._smushMaxFrames = new Int32Array(SMUSH_MAX_TRACKS);
    t._smushTrackIds = new Int32Array(SMUSH_MAX_TRACKS);
    t._smushTrackIdxs = new Int32Array(SMUSH_MAX_TRACKS);
    t._smushAudioTable = new Uint8Array(256);
    t._smushTrackFlags = new Int32Array(SMUSH_MAX_TRACKS);
    t._smushTrackVols = new Int32Array(SMUSH_MAX_TRACKS);
    t._smushNumTracks = 0;
    t._smushAudioSampleRate = 0;
    t._gainReductionLowerBound = 64;
    t._gainReductionFactor = 256;
    t._gainReductionMultiplier = 256;
    t._smushTracksNeedInit = true;
    t._smushAudioInitialized = false;
    t._smushAudioCallbackEnabled = false;
    t._imuseDigital = null;
    t.setupAudio();
  }

  // play: from the file's bytes; done() once it has ended
  // play: the strings and fonts set beforehand (setupAnim); the file is
  // read as the first seek. done() once it has ended.
  SmushPlayer.prototype.play = function(name, speed, offset, startFrame, done) {
    var t = this;
    if (WIDTH != t.vm._screenWidth || HEIGHT != t.vm._screenHeight || t.dst.length != WIDTH * HEIGHT) {
      WIDTH = t.vm._screenWidth;
      HEIGHT = t.vm._screenHeight;
      t.dst = new Uint8Array(WIDTH * HEIGHT);
    }
    t.name = name;
    // init(): no IACT audio block seen yet
    t._iactTable = [0, 0, 0, 0];
    t.base = null;
    // play(): the file is opened by the first parseNextFrame, as a seek
    t._seekFile = name;
    t._seekPos = offset || 0;
    t._seekFrame = startFrame || 0;
    t._skipPalette = false;
    t._skipNext = false;
    t._width = WIDTH;
    t._height = HEIGHT;
    t.frame = startFrame || 0;
    t.startFrame = t.frame;
    t.speed = speed;
    t.endOfFile = false;
    t.storeFrame = false;
    t.frameBuffer = null;
    t.deltaBlocks = null;
    t.deltaGlyphs = null;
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
    t.waiting = false;
    t._paused = false;
    t.vm._smushVideoShouldFinish = false;
    // the iMUSE Digital this player feeds, if the engine has made another
    t.setupAudio();
    // no audio hiccups while the movie loads: each engine version fills
    // its streams its own way
    if (t._imuseDigital) {
      if (t._imuseDigital.isFTSoundEngine()) t._imuseDigital.fillStreamsWhileMusicCritical(20);
      else t._imuseDigital.floodMusicBuffer();
    }
    t.tick();
  };

  // ScummVM makes the player once, with the engine's iMUSE Digital, and
  // sets up its audio then (initAudio from the constructor); here iMUSE
  // can be made again (or not at all), so the player follows it
  SmushPlayer.prototype.setupAudio = function() {
    var t = this, dimuse = realDiMUSE(t.vm);
    if (t._smushAudioInitialized && dimuse === t._imuseDigital && (!dimuse || dimuse._splayer === t)) return;
    t.terminateAudio();
    t._imuseDigital = dimuse;
    if (dimuse) t.initAudio(dimuse.getSampleRate(), 200000);
    else t.initAudio(11025, 200000);
  };

  // one turn of smush_player.cpp play()'s loop, every 10 ms
  SmushPlayer.prototype.tick = function() {
    var t = this, vm = t.vm, now, elapsed, skipFrame = false;
    if (vm._shouldQuit) { t.release(); return; }
    if (vm._menuOpen) {
      // pause(): the movie's tracks hold too (processDispatches)
      if (!t.pausedAt) t.pausedAt = Date.now();
      t._paused = true;
      t.timer = window.setTimeout(function() { t.tick(); }, 50);
      return;
    }
    if (t.pausedAt) {
      t.pauseTime += Date.now() - t.pausedAt;
      t.pausedAt = 0;
    }
    t._paused = false;
    now = Date.now() - t.pauseTime;
    elapsed = now - t.startTime;
    if (t.waiting) {
      // a file being read for a seek: the movie's clock stops meanwhile
      t.timer = window.setTimeout(function() { t.tick(); }, 10);
      return;
    }
    if (elapsed >= (t.frame - t.startFrame) * 1000 / t.speed) {
      skipFrame = elapsed >= (t.frame + 1 - t.startFrame) * 1000 / t.speed;
      t.parseNextFrame();
    }
    t.checkKeys();
    if (t.palDirty) {
      t.applyPalette();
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
    if (t.endOfFile || t.shouldFinish || vm._smushVideoShouldFinish) {
      // play(): a movie cut short stops its sound; one played to its end
      // lets the tracks play out
      if (!t.endOfFile) {
        t.resetAudioTracks();                                // for DIG demo
        if (t._imuseDigital) t._imuseDigital.stopSMUSHAudio(); // for DIG & COMI
      }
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
      // FT hands Esc to INSANE, which ends the movie unless a scene runs
      if (vm._game == "ft" && vm._insane) vm._insane.escapeKeyHandler();
      else this.shouldFinish = true;
      vm._skipVideo = !(vm._game == "ft" && vm._currentRoom == 6 && (vm._smushCaller == 64 || vm._smushCaller == 65));
    }
  };

  SmushPlayer.prototype.release = function() {
    var t = this, done = t.done;
    window.clearTimeout(t.timer);
    // CoMI's movie sound: played out to its end, or cut short with the movie
    if (t._IACTstream) {
      if (t.endOfFile) t._IACTstream.finish(); else t._IACTstream.stop();
      t._IACTstream = null;
    }
    t._IACTpos = 0;
    t.base = null;
    t.frameBuffer = null;
    t.deltaBlocks = null;
    t.deltaGlyphs = null;
    t.done = null;
    if (done) done();
  };

  // the palette as the screen's colours
  SmushPlayer.prototype.applyPalette = function() {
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

  // seekSan: where parseNextFrame goes next -- another file (file given)
  // or this one, from `pos`, the frame counter then contFrame
  SmushPlayer.prototype.seekSan = function(file, pos, contFrame) {
    this._seekFile = file || "";
    this._seekPos = pos;
    this._seekFrame = contFrame;
    this.pauseTime = 0;
  };

  // the start of parseNextFrame: a seek waiting to be done. False while
  // its file is still being read.
  SmushPlayer.prototype.doSeek = function() {
    var t = this, data, size, type, sub;
    if (t._seekFile) {
      data = t.vm.readSmushFile(t._seekFile);
      if (!data) {
        if (data === null) { log("SMUSH: " + t._seekFile + " not found"); t.endOfFile = true; return false; }
        t.waiting = true;
        t.vm.fetchSmushFile(t._seekFile).then(function() { t.waiting = false; });
        return false;
      }
      t.base = data;
      t.name = t._seekFile;
      t.baseSize = be32(data, 4);
      if (t._seekPos > 0) {
        // the palette and the number of frames are in the header
        type = tag(data, 8);
        size = be32(data, 12);
        if (type == "AHDR") t.handleAnimHeader(data, 16, size);
        t._seekPos -= 8;
      }
      t._skipPalette = false;
    } else {
      t._skipPalette = true;
    }
    t.pos = t._seekPos + 8;
    t.frame = t._seekFrame;
    t.startFrame = t.frame;
    t.startTime = Date.now();
    t.pauseTime = 0;
    t._seekPos = -1;
    return true;
  };

  SmushPlayer.prototype.parseNextFrame = function() {
    var t = this, b, type, size, offset;
    if (t._seekPos >= 0 && !t.doSeek()) return;
    b = t.base;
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
    // (a seek during the frame has set where to go next)
    if (t._seekPos < 0) t.pos = offset + size;
    if (t.vm._imuseDigital) t.vm._imuseDigital.flushTracks();
  };

  SmushPlayer.prototype.handleAnimHeader = function(b, p, size) {
    var t = this, major = b[p], speed;
    t.nbframes = le16(b, p + 2);
    if (major > 1) {
      speed = le16(b, p + 6 + 0x300);
      if (speed && !(t._curVideoFlags & 8)) t.speed = speed;
    }
    if (!t._skipPalette) {
      t.pal.set(b.subarray(p + 6, p + 6 + 0x300));
      t.palDirty = true;
    }
  };

  SmushPlayer.prototype.handleFrame = function(b, p, frameSize) {
    var t = this, type, size, offset, ins = t._insanity && t.vm._insane, st;
    t._skipNext = false;
    if (ins) ins.procPreRendering(t.dst);
    while (frameSize > 0) {
      if (frameSize < 8) break;
      type = tag(b, p);
      size = be32(b, p + 4);
      offset = p + 8;
      switch (type) {
        case "NPAL":
          if (t._skipPalette) break;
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
          // the whole chunk, its tag and size too
          if (t._imuseDigital) t.feedAudio(b.subarray(p, offset + size), 0, 127, 0, 0);
          else t.audio.feed(b, p);
          break;
        case "STOR":
          t.storeFrame = true;
          break;
        case "IACT":
          // not FT's sound (code 8, flags 46): INSANE's
          st = new SmushStream(b, offset, offset + size);
          var code = st.readUint16LE(), fl = st.readUint16LE(), unknown = st.readSint16LE(), userId = st.readUint16LE();
          if (!(code == 8 && fl == 46)) {
            if (t.vm._insane) t.vm._insane.procIACT(t.dst, 0, 0, 0, st, size - 8, 0, code, fl, unknown, userId);
          } else if (t.vm._game == "comi") {
            t.handleIACTComi(b, offset + 18, size - 18);
          } else if (t.vm._game == "dig" && !t.vm._demo && t._imuseDigital) {
            t.handleIACTAudio(b, offset, size, userId);
          }
          break;
        case "SKIP":
          if (t.vm._insane) t.vm._insane.procSKIP(size, new SmushStream(b, offset, offset + size));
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
    if (ins) ins.procPostRendering(t.dst, 0, 0, 0, t.frame, t.nbframes - 1);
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
    // The Curse of Monkey Island's start with their translation code,
    // "/OPEN023/": ScummVM looks the code up in LANGUAGE.TAB and goes past
    // it; the English text follows it here as it is
    if (t.vm._game == "comi" && i > 0) {
      while (bytes[i] && bytes[i] != 0x2F) i++;
      if (bytes[i] == 0x2F) i++;
    }
    while (bytes[i] == 0x5E) {                       // ^fNN, ^cNNN
      if (bytes[i + 1] == 0x66) { fontId = bytes[i + 3] - 48; i += 4; }
      else if (bytes[i + 1] == 0x63) { color = bytes[i + 4] - 48 + 10 * (bytes[i + 3] - 48); i += 5; }
      else break;
    }
    bytes = bytes.slice(i);
    font = t.fonts && t.fonts[fontId];
    if (!font) return;
    r = new TextRenderer(font, t.vm._game == "ft" || (t.vm._game == "dig" && fontId != 0));
    r.smushColorMode = t.vm._version >= 8;
    flags &= 7;
    // CoMI queues its wrapped text with a default rectangle in place of the
    // one in the movie (smush_player.cpp)
    if ((flags & kStyleWordWrap) && t.vm._game == "comi") {
      left = top = 10;
      width = WIDTH - 20;
      height = HEIGHT - 20;
    }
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
    if (t._skipNext) { t._skipNext = false; return; }
    // decodeFrameObject: outside the insane scenes, frames other than the
    // screen's size are left out; in them, smaller ones are overlays
    if (height > HEIGHT || width > WIDTH) return;
    if (!t._insanity && (width != WIDTH || height != HEIGHT)) return;
    if (!width || !height) return;
    switch (codec) {
      case 1:
      case 3:
        decodeRLE(t.dst, b, src, left, top, width, height, WIDTH);
        break;
      case 20:
        decodeUncompressed(t.dst, b, src, left, top, width, height, WIDTH);
        break;
      case 37:
        if (!t.deltaBlocks || t.deltaBlocks.width != width || t.deltaBlocks.height != height)
          t.deltaBlocks = new DeltaBlocks(width, height);
        t.deltaBlocks.decode(t.dst, b, src);
        break;
      case 47:
        // The Dig's (codec47.js): it keeps the two frames before, so one
        // decoder serves the whole movie
        if (!t.deltaGlyphs || t.deltaGlyphs.width != width || t.deltaGlyphs.height != height)
          t.deltaGlyphs = new s.SmushDeltaGlyphsDecoder(width, height);
        t.deltaGlyphs.decode(t.dst, b, src);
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

  // smush_player.cpp handleIACT, The Curse of Monkey Island's half: its
  // movies' sound comes in IACT blocks, cut up anywhere, which join into
  // packets of a 2-byte length and 1024 stereo frames, each sample a byte
  // shifted up by the packet's nibble for its side, or 0x80 and the sample
  // itself; out as 16-bit big-endian stereo at 22050 Hz
  SmushPlayer.prototype.handleIACTComi = function(b, p, bsize) {
    var t = this, D = s.DiMUSE, out, o, q, count, v1, v2, value, val, len;
    if (!t._IACToutput) { t._IACToutput = new Uint8Array(0x1000 + 4); t._IACTpos = 0; }
    var buf = t._IACToutput;
    while (bsize > 0) {
      if (t._IACTpos >= 2) {
        len = ((buf[0] << 8) | buf[1]) + 2 - t._IACTpos;
        if (len > bsize) {
          buf.set(b.subarray(p, p + bsize), t._IACTpos);
          t._IACTpos += bsize;
          bsize = 0;
        } else {
          buf.set(b.subarray(p, p + len), t._IACTpos);
          out = new Uint8Array(4096);
          o = 0; q = 2;
          v1 = buf[q++];
          v2 = v1 >> 4;
          v1 &= 0x0F;
          for (count = 0; count < 1024; count++) {
            value = buf[q++];
            if (value == 0x80) { out[o++] = buf[q++]; out[o++] = buf[q++]; }
            else { val = ((value << 24 >> 24) << v2) & 0xFFFF; out[o++] = val >> 8; out[o++] = val & 0xFF; }
            value = buf[q++];
            if (value == 0x80) { out[o++] = buf[q++]; out[o++] = buf[q++]; }
            else { val = ((value << 24 >> 24) << v1) & 0xFFFF; out[o++] = val >> 8; out[o++] = val & 0xFF; }
          }
          if (!t._IACTstream && s.dimuseMakeQueuingAudioStream) t._IACTstream = s.dimuseMakeQueuingAudioStream(22050, true);
          if (t._IACTstream) t._IACTstream.queueBuffer(out, 0x1000, true, D.FLAG_STEREO | D.FLAG_16BITS);
          bsize -= len;
          p += len;
          t._IACTpos = 0;
        }
      } else {
        if (bsize > 1 && t._IACTpos == 0) {
          buf[0] = b[p++];
          t._IACTpos = 1;
          bsize--;
        }
        buf[t._IACTpos] = b[p++];
        t._IACTpos++;
        bsize--;
      }
    }
  };

  // smush_player.cpp handleIACT, The Dig's half: the movie's speech, music
  // and effects come as iMUS streams in IACT blocks (code 8, flags 46),
  // which iMUSE Digital plays as its sounds DIMUSE_SMUSH_SOUNDID + buffer
  SmushPlayer.prototype.handleIACTAudio = function(b, offset, size, userId) {
    var t = this, im = t._imuseDigital, D = s.DiMUSE, index = le16(b, offset + 10),
        nbframes = le16(b, offset + 12), bsize = size - 18, data, bufId, volume, paused, curSoundId;
    if (bsize <= 0) return;
    data = b.slice(offset + 18, offset + 18 + bsize);
    switch (userId) {
      case 1: bufId = D.DIMUSE_BUFFER_SPEECH; volume = 127; break;
      case 2: bufId = D.DIMUSE_BUFFER_MUSIC; volume = 127; break;
      case 3: bufId = D.DIMUSE_BUFFER_SFX; volume = 127; break;
      default:
        if (userId >= 100 && userId <= 163) { bufId = D.DIMUSE_BUFFER_SPEECH; volume = 2 * userId - 200; }
        else if (userId >= 200 && userId <= 263) { bufId = D.DIMUSE_BUFFER_MUSIC; volume = 2 * userId - 400; }
        else if (userId >= 300 && userId <= 363) { bufId = D.DIMUSE_BUFFER_SFX; volume = 2 * userId - 600; }
        else { log("SMUSH: invalid IACT userId " + userId); return; }
    }
    paused = nbframes - index == 1 ? 1 : 0;
    t._iactTable = t._iactTable || [0, 0, 0, 0];
    // (out of order blocks are expected, e.g. Brink's death)
    if (index && t._iactTable[bufId] - index != -1) return;
    t._iactTable[bufId] = index;
    if (index) {
      if (im.diMUSEGetParam(bufId + D.DIMUSE_SMUSH_SOUNDID, D.DIMUSE_P_SND_TRACK_NUM))
        im.diMUSEFeedStream(bufId + D.DIMUSE_SMUSH_SOUNDID, data, bsize, paused);
      return;
    }
    if (s.READ_BE_UINT32(data, 0) != s.MKTAG("i", "M", "U", "S")) { log("SMUSH: non-iMUS IACT block"); return; }
    curSoundId = 0;
    do {
      curSoundId = im.diMUSEGetNextSound(curSoundId);
      if (!curSoundId) break;
    } while (im.diMUSEGetParam(curSoundId, D.DIMUSE_P_SND_HAS_STREAM) != 1 ||
             im.diMUSEGetParam(curSoundId, D.DIMUSE_P_STREAM_BUFID) != bufId);
    if (!curSoundId) {
      if (im.diMUSEStartStream(bufId + D.DIMUSE_SMUSH_SOUNDID, 126, bufId)) { log("SMUSH: couldn't start stream"); return; }
    } else {
      im.diMUSESwitchStream(curSoundId, bufId + D.DIMUSE_SMUSH_SOUNDID, bufId == D.DIMUSE_BUFFER_MUSIC ? 1000 : 150, 0, 0);
    }
    im.diMUSESetParam(bufId + D.DIMUSE_SMUSH_SOUNDID, D.DIMUSE_P_VOLUME, volume);
    im.diMUSESetParam(bufId + D.DIMUSE_SMUSH_SOUNDID, D.DIMUSE_P_GROUP,
      bufId == D.DIMUSE_BUFFER_SPEECH ? D.DIMUSE_GROUP_SPEECH : bufId == D.DIMUSE_BUFFER_MUSIC ? D.DIMUSE_GROUP_MUSIC : D.DIMUSE_GROUP_SFX);
    im.diMUSEFeedStream(bufId + D.DIMUSE_SMUSH_SOUNDID, data, bsize, paused);
  };

  // what INSANE asks of the player (smush_player.cpp)
  SmushPlayer.prototype.insanity = function(flag) { this._insanity = flag; };
  SmushPlayer.prototype.setPalette = function(pal) { this.pal.set(pal.subarray(0, 0x300)); this.palDirty = true; };
  SmushPlayer.prototype.setPaletteValue = function(n, r, g, b) {
    this.pal[n * 3] = r; this.pal[n * 3 + 1] = g; this.pal[n * 3 + 2] = b;
    this.palDirty = true;
  };
  SmushPlayer.prototype.setCurVideoFlags = function(flags) { this._curVideoFlags = flags; };
  // the browser's pointer cannot be moved; INSANE's own idea of it can
  // INSANE steers by moving the pointer; ScummVM's real pointer stops at
  // the screen's edges, so the position read back on the next frame does too
  SmushPlayer.prototype.warpMouse = function(x, y) {
    this.vm._mouse.x = Math.max(0, Math.min(this._width - 1, x));
    this.vm._mouse.y = Math.max(0, Math.min(this._height - 1, y));
  };
  SmushPlayer.prototype.getString = function(id) {
    var str = this.strings && this.strings[id];
    if (str == null) log("SMUSH: no string " + id);
    return str == null ? null : str;
  };
  SmushPlayer.prototype.getFont = function(n) {
    var font = this.fonts && this.fonts[n], hardcoded = this.vm._game == "ft" || n != 0;
    function bytes(str) {
      var out = [], i;
      for (i = 0; i < str.length; i++) out.push(str.charCodeAt(i) & 0xFF);
      out.push(0);
      return out;
    }
    return font && {
      drawString: function(str, buffer, clip, x, y, col, flags) {
        new TextRenderer(font, hardcoded).drawString(bytes(str), buffer, clip, x, y, col, flags);
      },
      drawStringWrap: function(str, buffer, clip, x, y, col, flags) {
        new TextRenderer(font, hardcoded).drawStringWrap(bytes(str), buffer, clip, x, y, col, flags);
      }
    };
  };

  // --- smush_player.cpp's audio, fed to iMUSE Digital ----------------------

  SmushPlayer.prototype.initAudio = function(samplerate, maxChunkSize) {
    var t = this, maxSizes = [100000, 100000, 100000, 400000], i, d;

    if (t._imuseDigital)
      t._imuseDigital.setSmushPlayer(t);

    // DIG demo uses this audio system but doesn't use INSANE
    if (t.vm._insane)
      t.vm._insane.setSmushPlayer(t);

    t.setGainReductionParams(114, 2048);

    t._smushAudioTable.fill(0);

    // Initialize dispatch structures to safe defaults
    for (i = 0; i < SMUSH_MAX_TRACKS; i++) {
      d = t._smushDispatch[i];
      d.headerPtr = null;
      d.dataBuf = null;
      d.dataSize = 0;
      d.audioRemaining = 0;
      d.currentOffset = 0;
      d.sampleRate = 0;
      d.state = TRK_STATE_INACTIVE;
      d.fadeSampleRate = 0;
      d.fadeVolume = 0;
      d.fadeRemaining = 0;
      d.volumeStep = 0;
      d.elapsedAudio = 0;
      d.audioLength = 0;
    }

    for (i = 0; i < SMUSH_MAX_TRACKS; i++) {
      t._smushTrackVols[i] = 127;
      t._smushTrackFlags[i] = 1;
      t.addAudioTrack(maxSizes[i], maxChunkSize);
    }

    t._smushAudioSampleRate = samplerate;
    t._smushAudioInitialized = true;
    t._smushAudioCallbackEnabled = true;

    t.resetAudioTracks();
  };

  SmushPlayer.prototype.terminateAudio = function() {
    var t = this, i;
    if (t._smushAudioInitialized) {
      t._smushAudioInitialized = false;
      t._smushAudioCallbackEnabled = false;
    }

    for (i = 0; i < t._smushNumTracks; i++) {
      t._smushTracks[i].blockPtr = null;
      t._smushTracks[i].fadeBuf = null;
    }
    t._smushNumTracks = 0;
  };

  SmushPlayer.prototype.isChanActive = function(flagId) {
    return this._smushTrackFlags[flagId];
  };

  // (the C++ takes a bool where the engine passes one: kept as 0 or 1)
  SmushPlayer.prototype.setChanFlag = function(id, flagVal) {
    if (id >= 0 && id <= this._smushNumTracks)
      this._smushTrackFlags[id] = +flagVal;

    return id;
  };

  SmushPlayer.prototype.addAudioTrack = function(trackBlockSize, maxBlockSize) {
    var id = this._smushNumTracks, trk = this._smushTracks[id];
    trk.state = TRK_STATE_INACTIVE;
    trk.audioRemaining = 0;
    trk.flags = 0;
    trk.groupId = GRP_MASTER;
    trk.blockSize = trackBlockSize;
    trk.parsedChunks = 0;
    trk.dataBuf = null;
    trk.subChunkPtr = null;
    trk.dataSize = 0;

    trk.fadeBuf = new Uint8Array(SMUSH_FADE_SIZE);
    trk.blockPtr = new Uint8Array(trk.blockSize);

    trk.blockPtr.fill(127);
    // Track the effective number of tracks, so that if only one fails,
    // the others can carry on as they should
    this._smushNumTracks++;

    return 0;
  };

  SmushPlayer.prototype.resetAudioTracks = function() {
    var i;
    for (i = 0; i < this._smushNumTracks; i++) {
      this._smushTracks[i].state = TRK_STATE_INACTIVE;
      this._smushTracks[i].groupId = GRP_MASTER;
    }
    // the tracks played without iMUSE (SmushAudio) stop too
    if (this.audio) this.audio.stop();
  };

  SmushPlayer.prototype.setGainReductionParams = function(gainReductionLowerBound, gainReductionMultiplier) {
    if (gainReductionLowerBound)
      this._gainReductionLowerBound = gainReductionLowerBound;
    if (gainReductionMultiplier)
      this._gainReductionFactor = gainReductionMultiplier;
  };

  SmushPlayer.prototype.setGroupVolume = function(groupId, volValue) {
    var i;
    switch (groupId) {
      case GRP_MASTER:
        this._smushTrackVols[0] = volValue; // Master
        break;
      case GRP_SFX:
        this._smushTrackVols[1] = volValue; // Sfx
        break;
      case GRP_BKGMUS:
        this._smushTrackVols[3] = volValue; // Music
        break;
      case GRP_SPEECH:
        this._smushTrackVols[2] = volValue; // Voice
        break;
      default: // Internal groups
        for (i = 0; i < SMUSH_MAX_TRACKS; i++) {
          if (this._smushTracks[i].groupId == groupId)
            this._smushTracks[i].volume = volValue & 0xFF;
        }
    }
  };

  SmushPlayer.prototype.handleSAUDChunk = function(srcBuf, size, groupId, vol, pan, flags, trkId, index, maxFrames) {
    var t = this, targetTrk, diff1, diff2, dataSize, mod, maxBlockSize, saudSize, i, trk,
        flagsAccumulator = new Uint16Array(SMUSH_MAX_TRACKS);

    if (!index) {
      saudSize = s.READ_BE_UINT32(srcBuf, 4) | 0;

      // Find the maximum block sizes between the current ones
      maxBlockSize = 0;
      for (i = 0; i < t._smushNumTracks; i++) {
        if (t._smushTracks[i].blockSize > maxBlockSize) {
          maxBlockSize = t._smushTracks[i].blockSize;
        }
      }

      diff2 = 10000000;
      if ((flags & TRK_TYPE_MASK) != IS_BKG_MUSIC) {
        for (i = 0; i < t._smushNumTracks; i++) {
          if (t._smushTracks[i].blockSize - saudSize >= 0) {
            diff1 = t._smushTracks[i].blockSize - saudSize;
          } else {
            diff1 = saudSize - t._smushTracks[i].blockSize;
          }

          if (diff1 < diff2 && saudSize < idiv(3 * t._smushTracks[i].blockSize, 2)) {
            if (t._smushTracks[i].blockSize - saudSize >= 0) {
              diff2 = t._smushTracks[i].blockSize - saudSize;
            } else {
              diff2 = saudSize - t._smushTracks[i].blockSize;
            }

            maxBlockSize = t._smushTracks[i].blockSize;
          }
        }
      }

      for (i = 0; i < t._smushNumTracks; i++) {
        trk = t._smushTracks[i];
        flagsAccumulator[i] = 0;
        if (trk.blockSize == maxBlockSize) {
          if (trk.state == TRK_STATE_INACTIVE ||
              trk.state == TRK_STATE_ENDING ||
              trk.flags <= flags) {
            if (trk.state == TRK_STATE_INACTIVE)
              flagsAccumulator[i] = 0x1000;

            if (trk.state == TRK_STATE_ENDING)
              flagsAccumulator[i] += 0x200;

            if (trk.flags == flags)
              flagsAccumulator[i] += 0x400;

            if (trk.flags < flags)
              flagsAccumulator[i] += 0x800;

            flagsAccumulator[i] += trk.parsedChunks + 1;
          }
        }
      }
      t.fillAudioTrackInfo(srcBuf, flagsAccumulator, size, groupId, vol, pan, flags, trkId, index, maxFrames);
      return;
    }

    targetTrk = -1;
    for (i = 0; i < t._smushNumTracks; i++) {
      if (t._smushTracks[i].state != TRK_STATE_INACTIVE &&
          trkId == t._smushTrackIds[i] &&
          index == (t._smushTrackIdxs[i] + 1) &&
          maxFrames == t._smushMaxFrames[i]) {
        targetTrk = i;
        break;
      }
    }

    if (targetTrk != -1) {
      trk = t._smushTracks[targetTrk];
      t._smushTrackIdxs[targetTrk]++;
      dataSize = trk.dataSize;
      mod = trk.availableSize % dataSize;

      if (mod + size <= dataSize) {
        memcpy(trk.subChunkPtr, mod, srcBuf, 0, size);
      } else {
        memcpy(trk.subChunkPtr, mod, srcBuf, 0, dataSize - mod);
        memcpy(trk.subChunkPtr, 0, srcBuf, trk.dataSize - mod, size + mod - trk.dataSize);
      }

      if (vol >= 0 && vol < 128)
        trk.volume = vol;

      if (pan > -128 && pan < 128)
        trk.pan = pan & 0xFF;

      trk.availableSize += size;
    }
  };

  SmushPlayer.prototype.fillAudioTrackInfo = function(srcBuf, flagsAccumulator, size, groupId, vol, pan, flags, trkId, index, maxFrames) {
    var t = this, sdatSize, subChunkOffset, chunkSize, maxFlagAcc = -1, maxAccId = -1, i, trk;

    for (i = 0; i < t._smushNumTracks; i++) {
      if (flagsAccumulator[i] && flagsAccumulator[i] > maxFlagAcc) {
        maxFlagAcc = flagsAccumulator[i];
        maxAccId = i;
      }
    }

    if (maxAccId != -1) {
      for (i = 0; i < t._smushNumTracks; i++) {
        if (t._smushTracks[i].parsedChunks < 255) {
          t._smushTracks[i].parsedChunks++;
        }
      }

      trk = t._smushTracks[maxAccId];
      trk.parsedChunks = 0;
      trk.state = TRK_STATE_INACTIVE;
      t._smushTrackIds[maxAccId] = trkId;
      t._smushTrackIdxs[maxAccId] = 0;
      t._smushMaxFrames[maxAccId] = maxFrames;
      subChunkOffset = s.READ_BE_UINT32(srcBuf, 12);
      sdatSize = s.READ_BE_UINT32(srcBuf, subChunkOffset + 20);

      chunkSize = trk.blockSize;

      if (size < chunkSize)
        chunkSize = size;

      trk.blockPtr.fill(127, 0, trk.blockSize);
      memcpy(trk.blockPtr, 0, srcBuf, 0, chunkSize);
      trk.dataBuf = trk.blockPtr.subarray(16);
      trk.dataSize = trk.blockSize - subChunkOffset - 24;
      trk.subChunkPtr = trk.dataBuf.subarray(subChunkOffset + 8);
      trk.availableSize = (size - subChunkOffset - 24) | 0;
      trk.sdatSize = sdatSize | 0;
      trk.groupId = groupId;
      trk.volume = 127;
      trk.pan = 0;

      if (vol >= 0 && vol < 128)
        trk.volume = vol;

      if (pan > -128 && pan < 128)
        trk.pan = pan & 0xFF;

      trk.flags = flags;
      trk.audioRemaining = 0;
      trk.state = TRK_STATE_FADING;
    }
  };

  SmushPlayer.prototype.processDispatches = function(feedSize) {
    var t = this, fadeStartOffset, cpySize, fadeRemaining, fadeFeedSize, mixFeedSize, mixInFrameCount,
        offset, tmpFeedSize, maxFadeChunkSize, fadeInFrameCount, flags, fadeMixStartingPoint,
        fadePan, fadeVolume, mixPan, mixVolume, baseVolume, mixStartingPoint,
        isPlayableTrack, speechIsPlaying = false, engineBaseFeedSize, i, trk, disp, codes;

    if (!t._imuseDigital) {
      // handleGameProcessAudio(feedSize): nothing, for these games
      return;
    }

    engineBaseFeedSize = t._imuseDigital.getFeedSize();

    if (!t._paused) {
      if (t._smushTracksNeedInit) {
        t._smushTracksNeedInit = false;
        for (i = 0; i < SMUSH_MAX_TRACKS; i++) {
          t._smushDispatch[i].fadeRemaining = 0;
          t._smushDispatch[i].fadeVolume = 0;
          t._smushDispatch[i].fadeSampleRate = 0;
          t._smushDispatch[i].elapsedAudio = 0;
          t._smushDispatch[i].audioLength = 0;
        }
      }

      for (i = 0; i < t._smushNumTracks; i++) {
        trk = t._smushTracks[i];
        disp = t._smushDispatch[i];
        isPlayableTrack = ((trk.flags & TRK_TYPE_MASK) == IS_SPEECH    && !!t.isChanActive(CHN_SPEECH)) ||
                          ((trk.flags & TRK_TYPE_MASK) == IS_BKG_MUSIC && !!t.isChanActive(CHN_BKGMUS)) ||
                          ((trk.flags & TRK_TYPE_MASK) == IS_SFX       && !!t.isChanActive(CHN_OTHER));
        flags = trk.flags;

        switch (flags & TRK_TYPE_MASK) {
          case IS_SFX:
            baseVolume = (t._smushTrackVols[1] * trk.volume) >> 7;
            break;
          case IS_BKG_MUSIC:
            baseVolume = (t._smushTrackVols[3] * trk.volume) >> 7;
            break;
          case IS_SPEECH:
            baseVolume = (t._smushTrackVols[2] * trk.volume) >> 7;
            break;
          default:
            // error() in ScummVM; here the track is left out, said once
            if (!t._badTrackFlagsWarned) log("SmushPlayer::processDispatches(): unrecognized flag " + (trk.flags & TRK_TYPE_MASK));
            t._badTrackFlagsWarned = true;
            continue;
        }

        mixVolume = idiv(baseVolume * t._smushTrackVols[0], 127);
        if ((flags & TRK_TYPE_MASK) == IS_BKG_MUSIC && t.isChanActive(CHN_SPEECH))
          mixVolume = (idiv(baseVolume * t._smushTrackVols[0], 127) * t._gainReductionMultiplier) >> 8;

        // Check if there's the need to allocate a crossfade
        if (trk.state == TRK_STATE_FADING && disp.state == TRK_STATE_PLAYING) {
          fadeStartOffset = disp.audioRemaining % disp.dataSize;
          disp.fadeRemaining = SMUSH_FADE_SIZE;
          disp.fadeVolume = trk.volume;
          disp.fadeSampleRate = disp.sampleRate;

          trk.fadeBuf.fill(127, 0, disp.fadeRemaining);
          cpySize = disp.dataSize - fadeStartOffset;

          if (cpySize > disp.fadeRemaining)
            cpySize = disp.fadeRemaining;
          memcpy(trk.fadeBuf, 0, disp.dataBuf, Math.max(0, fadeStartOffset), cpySize);

          disp.volumeStep = 0;
        } else if (trk.state == TRK_STATE_PLAYING) {
          if (disp.audioRemaining < trk.availableSize - trk.dataSize + 15000) {
            if (trk.availableSize < trk.sdatSize) {
              disp.volumeStep = 0;
              mixInFrameCount = trk.availableSize - disp.audioRemaining - 15000;

              if (mixInFrameCount > disp.currentOffset)
                mixInFrameCount = disp.currentOffset;

              if (disp.audioRemaining + mixInFrameCount > trk.sdatSize - disp.dataSize)
                mixInFrameCount = trk.sdatSize - disp.dataSize - disp.audioRemaining;

              if (mixInFrameCount > 0) {
                disp.fadeRemaining = SMUSH_FADE_SIZE;
                disp.fadeSampleRate = disp.sampleRate;

                memcpy(trk.fadeBuf, 0, disp.dataBuf, Math.max(0, disp.audioRemaining % disp.dataSize), disp.fadeRemaining);

                disp.audioRemaining += mixInFrameCount;
                disp.currentOffset -= mixInFrameCount;
              }
            }
          }
        }

        // If the fade has been allocated, flush it in the mixer
        if (disp.fadeRemaining) {
          maxFadeChunkSize = idiv(disp.fadeSampleRate * feedSize, t._smushAudioSampleRate);

          if (disp.fadeRemaining > maxFadeChunkSize) {
            fadeRemaining = maxFadeChunkSize;
          } else {
            fadeRemaining = disp.fadeRemaining;
          }

          fadeMixStartingPoint = 0;
          while (fadeRemaining) {
            fadeInFrameCount = int16(fadeRemaining < idiv(engineBaseFeedSize, 4) ? fadeRemaining : idiv(engineBaseFeedSize, 4));

            if (fadeInFrameCount == maxFadeChunkSize) {
              fadeFeedSize = feedSize;
            } else {
              fadeFeedSize = idiv(t._smushAudioSampleRate * fadeInFrameCount, disp.fadeSampleRate);
            }

            if (isPlayableTrack) {
              fadeVolume = idiv(disp.fadeRemaining * disp.fadeVolume * t._smushTrackVols[0], SMUSH_FADE_SIZE * 127);
              fadePan = trk.pan;

              t.sendAudioToDiMUSE(
                ptrAdd(trk.fadeBuf, SMUSH_FADE_SIZE - disp.fadeRemaining),
                fadeMixStartingPoint,
                fadeFeedSize,
                fadeInFrameCount,
                fadeVolume,
                fadePan);
            }

            fadeMixStartingPoint = int16(fadeMixStartingPoint + fadeFeedSize);
            fadeRemaining -= fadeInFrameCount;
            disp.fadeRemaining -= fadeInFrameCount;
          }
        }

        if (trk.state == TRK_STATE_FADING) {
          if (disp.state != TRK_STATE_PLAYING)
            disp.volumeStep = 16;

          disp.headerPtr = trk.dataBuf;
          disp.dataBuf = trk.subChunkPtr;
          disp.dataSize = trk.dataSize;
          disp.currentOffset = 0;
          disp.audioLength = 0;
          trk.state = TRK_STATE_PLAYING;
        }

        if (trk.state != TRK_STATE_INACTIVE) {
          tmpFeedSize = feedSize;
          mixStartingPoint = 0;
          if (feedSize > 0) {
            for (;;) {
              mixInFrameCount = disp.currentOffset;
              if (mixInFrameCount > 0) {
                offset = disp.audioRemaining % disp.dataSize;

                if (mixInFrameCount > idiv(disp.sampleRate * tmpFeedSize, t._smushAudioSampleRate))
                  mixInFrameCount = idiv(disp.sampleRate * tmpFeedSize, t._smushAudioSampleRate);

                if (offset + mixInFrameCount > disp.dataSize)
                  mixInFrameCount = disp.dataSize - offset;

                if (mixInFrameCount + disp.audioRemaining <= trk.availableSize) {
                  // Fade-in until full volume is reached
                  if (disp.volumeStep < 16) {
                    disp.volumeStep++;
                  }

                  if (mixInFrameCount > idiv(engineBaseFeedSize, 4))
                    mixInFrameCount = idiv(engineBaseFeedSize, 4);

                  trk.state = TRK_STATE_PLAYING;

                  // This flag is toggled one time per chunk: if it's yields "true" for
                  // even one track, it stays like that for the whole chunk
                  speechIsPlaying = !speechIsPlaying ? (trk.flags & TRK_TYPE_MASK) == IS_SPEECH : true;
                } else {
                  // Fade-out until silent
                  if (disp.volumeStep) {
                    disp.volumeStep--;
                  }

                  trk.state = TRK_STATE_ENDING;

                  if (mixInFrameCount > idiv(engineBaseFeedSize, 4))
                    mixInFrameCount = idiv(engineBaseFeedSize, 4);

                  disp.audioRemaining -= mixInFrameCount;
                  disp.currentOffset += mixInFrameCount;
                  offset = disp.audioRemaining % disp.dataSize;
                }

                if (mixInFrameCount == idiv(disp.sampleRate * tmpFeedSize, t._smushAudioSampleRate)) {
                  mixFeedSize = tmpFeedSize;
                } else {
                  mixFeedSize = idiv(mixInFrameCount * t._smushAudioSampleRate, disp.sampleRate);
                }

                if (isPlayableTrack) {
                  mixPan = trk.pan;
                  t.sendAudioToDiMUSE(
                    ptrAdd(disp.dataBuf, offset),
                    mixStartingPoint,
                    mixFeedSize,
                    mixInFrameCount,
                    (mixVolume * disp.volumeStep) >> 4,
                    mixPan);
                }

                disp.currentOffset -= mixInFrameCount;
                disp.audioRemaining += mixInFrameCount;
                tmpFeedSize -= mixFeedSize;
                mixStartingPoint += mixFeedSize;
              }

              if (disp.currentOffset <= 0) {
                codes = {tmpFeedSize: tmpFeedSize, mixVolume: mixVolume};
                if (t.processAudioCodes(i, codes) && codes.tmpFeedSize <= 0) {
                  tmpFeedSize = codes.tmpFeedSize;
                  mixVolume = codes.mixVolume;
                  break;
                }
                tmpFeedSize = codes.tmpFeedSize;
                mixVolume = codes.mixVolume;
              } else if (tmpFeedSize <= 0) {
                break;
              }
            }
          }
        }

        trk.audioRemaining = disp.audioRemaining;
        disp.state = trk.state;
      }

      if (speechIsPlaying) {
        if (t._gainReductionMultiplier > t._gainReductionLowerBound) {
          t._gainReductionMultiplier -= (feedSize * 2 * t._gainReductionFactor) >> 13;
          if (t._gainReductionMultiplier < t._gainReductionLowerBound)
            t._gainReductionMultiplier = t._gainReductionLowerBound;
        }
      } else {
        if (t._gainReductionMultiplier < 256) {
          t._gainReductionMultiplier += (feedSize * 2 * t._gainReductionFactor) >> 15;
          if (t._gainReductionMultiplier > 256)
            t._gainReductionMultiplier = 256;
        }
      }
    }
  };

  // processAudioCodes(int idx, int32 &tmpFeedSize, int &mixVolume): the
  // two references are out.tmpFeedSize and out.mixVolume
  SmushPlayer.prototype.processAudioCodes = function(idx, out) {
    var t = this, disp = t._smushDispatch[idx], trk = t._smushTracks[idx], code, buf, subcode, value, chunk;

    while (out.tmpFeedSize) {
      code = disp.headerPtr;

      switch (code[0]) {
        case SAUD_OP_INIT:
          disp.audioLength = 0;
          buf = disp.headerPtr;
          disp.audioRemaining = s.READ_BE_UINT32(buf, 2) | 0;
          disp.currentOffset = s.READ_BE_UINT32(buf, 6) | 0;
          disp.sampleRate = t._smushAudioSampleRate;
          disp.headerPtr = ptrAdd(disp.headerPtr, disp.headerPtr[1] + 2);
          if (disp.audioRemaining < trk.availableSize + (trk.availableSize >= trk.sdatSize ? 0 : 15000) - trk.dataSize) {
            chunk = trk.availableSize - trk.dataSize - disp.audioRemaining + 15000;
            if (chunk > disp.currentOffset) {
              trk.state = TRK_STATE_INACTIVE;
              trk.groupId = GRP_MASTER;
              out.tmpFeedSize = 0;
              break;
            }

            disp.audioRemaining += chunk;
            disp.currentOffset -= chunk;
          }
          break;

        case SAUD_OP_UPDATE_HEADER:
        case SAUD_OP_COMPARE_GT:
        case SAUD_OP_COMPARE_LT:
        case SAUD_OP_COMPARE_EQ:
        case SAUD_OP_COMPARE_NE:
          subcode = code[4];
          switch (subcode) {
            case SAUD_VALUEID_ALL_VOLS:
              value = t._smushTrackVols[0] & 0xFF;
              break;
            case SAUD_VALUEID_TRK_VOL:
              value = trk.volume;
              break;
            case SAUD_VALUEID_TRK_PAN:
              value = trk.pan;
              break;
            default:
              value = t._smushAudioTable[subcode];
              break;
          }

          switch (code[0]) {
            case SAUD_OP_UPDATE_HEADER:
              if (value || (subcode == 0)) {
                disp.headerPtr = ptrAdd(code, s.READ_BE_UINT16(code, 2));
              }
              break;
            case SAUD_OP_COMPARE_GT:
              value = value > code[5] ? 1 : 0;
              break;
            case SAUD_OP_COMPARE_LT:
              value = value < code[5] ? 1 : 0;
              break;
            case SAUD_OP_COMPARE_EQ:
              value = value == code[5] ? 1 : 0;
              break;
            case SAUD_OP_COMPARE_NE:
              value = value != code[5] ? 1 : 0;
              break;
            default:
              break;
          }

          if (!value) {
            disp.headerPtr = ptrAdd(code, code[1] + 2);
          } else {
            disp.headerPtr = ptrAdd(code, s.READ_BE_UINT16(code, 2));
          }
          break;

        case SAUD_OP_SET_PARAM:
          switch (code[2]) {
            case SAUD_VALUEID_ALL_VOLS:
              t._smushTrackVols[0] = code[3];
              break;
            case SAUD_VALUEID_TRK_VOL:
              trk.volume = code[3];
              out.mixVolume = idiv(t._smushTrackVols[0] * trk.volume, 127);

              // Set a lower mix volume of the background music if speech is active
              if ((trk.flags & TRK_TYPE_MASK) == IS_BKG_MUSIC && t.isChanActive(CHN_SPEECH))
                out.mixVolume = (out.mixVolume * t._gainReductionMultiplier) >> 8;
              break;
            case SAUD_VALUEID_TRK_PAN:
              trk.pan = code[3];
              break;
            default:
              t._smushAudioTable[code[2]] = code[3];
              break;
          }
          disp.headerPtr = ptrAdd(code, code[1] + 2);
          break;

        case SAUD_OP_INCR_PARAM:
          switch (code[2]) {
            case SAUD_VALUEID_ALL_VOLS:
              t._smushTrackVols[0] += code[3];
              break;
            case SAUD_VALUEID_TRK_VOL:
              trk.volume = (trk.volume + code[3]) & 0xFF;
              break;
            case SAUD_VALUEID_TRK_PAN:
              trk.pan = (trk.pan + code[3]) & 0xFF;
              break;
            default:
              t._smushAudioTable[code[2]] += code[3];
              break;
          }
          disp.headerPtr = ptrAdd(code, code[1] + 2);
          break;

        case SAUD_OP_SET_OFFSET:
          disp.audioLength = 0;
          buf = disp.headerPtr;
          disp.audioRemaining = s.READ_BE_UINT32(buf, 2) | 0;
          disp.currentOffset = s.READ_BE_UINT32(buf, 6) | 0;
          disp.sampleRate = t._smushAudioSampleRate;

          disp.headerPtr = ptrAdd(disp.headerPtr, disp.headerPtr[1] + 2);
          if (disp.audioRemaining < trk.availableSize + (trk.availableSize >= trk.sdatSize ? 0 : 15000) - trk.dataSize) {
            chunk = trk.availableSize - trk.dataSize - disp.audioRemaining + 15000;
            if (chunk > disp.currentOffset) {
              trk.state = TRK_STATE_INACTIVE;
              trk.groupId = GRP_MASTER;
              out.tmpFeedSize = 0;
              break;
            }

            disp.audioRemaining += chunk;
            disp.currentOffset -= chunk;
          }
          break;

        case SAUD_OP_SET_LENGTH:
          if (!disp.audioLength) {
            disp.audioLength = s.READ_BE_UINT32(code, 6) | 0;
            disp.elapsedAudio = 0;
          }

          buf = disp.headerPtr;
          disp.audioRemaining = (disp.elapsedAudio + s.READ_BE_UINT32(buf, 2)) | 0;

          disp.currentOffset = s.READ_BE_UINT32(buf, 14) | 0;
          if (disp.currentOffset > disp.audioLength)
            disp.currentOffset = disp.audioLength;

          disp.sampleRate = t._smushAudioSampleRate;

          disp.audioLength -= disp.currentOffset;
          disp.elapsedAudio += disp.currentOffset;

          if (disp.audioLength) {
            disp.headerPtr = ptrAdd(code, code[1] + 2);
          } else {
            disp.headerPtr = ptrAdd(code, s.READ_BE_UINT16(code, 18));
          }

          if (disp.audioRemaining >= trk.availableSize + (trk.availableSize >= trk.sdatSize ? 0 : 15000) - trk.dataSize) {
            chunk = trk.availableSize - trk.dataSize - disp.audioRemaining + 15000;
            if (chunk > disp.currentOffset) {
              trk.state = TRK_STATE_INACTIVE;
              trk.groupId = GRP_MASTER;
              out.tmpFeedSize = 0;
            } else {
              disp.audioRemaining += chunk;
              disp.currentOffset -= chunk;
            }
          }
          break;

        default:
          trk.state = TRK_STATE_INACTIVE;
          trk.groupId = GRP_MASTER;
          out.tmpFeedSize = 0;
      }

      if (disp.currentOffset > 0) {
        return false;
      }
    }

    return true;
  };

  SmushPlayer.prototype.sendAudioToDiMUSE = function(mixBuf, mixStartingPoint, mixFeedSize, mixInFrameCount, volume, pan) {
    var clampedVol, clampedPan, is11025Hz = false;

    if (!this._imuseDigital)
      return;

    if (mixFeedSize == 2 * mixInFrameCount) {
      is11025Hz = true;
    } else if (mixFeedSize != mixInFrameCount) {
      return;
    }

    clampedPan = Math.max(0, Math.min(127, idiv(pan, 2) + 64));
    clampedVol = Math.max(0, Math.min(127, volume));
    this._imuseDigital.receiveAudioFromSMUSH(mixBuf, mixInFrameCount, mixFeedSize, mixStartingPoint, clampedVol, clampedPan, is11025Hz);
  };

  // feedAudio: srcBuf the PSAD chunk from its tag
  SmushPlayer.prototype.feedAudio = function(srcBuf, groupId, volume, pan, flags) {
    var panDelta, effPan, maxFrames, trkId, index;

    if (this._smushAudioInitialized) {
      // Check file encoding
      if (srcBuf[8] == 0 && srcBuf[9] == 0 && srcBuf[12] == 0 && srcBuf[13] == 0 && srcBuf[16] == 0 && srcBuf[17] == 0) {
        trkId = s.READ_BE_INT16(srcBuf, 10) & 0xFFFF;
        index = s.READ_BE_INT16(srcBuf, 14) & 0xFFFF;
        maxFrames = s.READ_BE_INT16(srcBuf, 18);

        this.handleSAUDChunk(
          srcBuf.subarray(20),
          (s.READ_BE_UINT32(srcBuf, 4) - 12) >>> 0,
          groupId,
          volume,
          pan,
          flags,
          trkId,
          index,
          maxFrames);
      } else {
        trkId = s.READ_LE_INT16(srcBuf, 8) & 0xFFFF;
        index = s.READ_LE_INT16(srcBuf, 10) & 0xFFFF;
        maxFrames = s.READ_LE_INT16(srcBuf, 12);
        flags = int16(flags | s.READ_LE_INT16(srcBuf, 14));
        volume = (volume * srcBuf[16]) >> 7;
        panDelta = srcBuf[17];

        if (panDelta == 128) {
          effPan = 128;
        } else {
          effPan = pan + panDelta;
        }

        this.handleSAUDChunk(
          srcBuf.subarray(18),
          (s.READ_BE_UINT32(srcBuf, 4) - 10) >>> 0,
          groupId,
          (volume * srcBuf[16]) >> 7,
          effPan,
          flags,
          trkId,
          index,
          maxFrames);
      }
    }
  };

  SmushPlayer.prototype.isAudioCallbackEnabled = function() {
    return this._smushAudioCallbackEnabled;
  };

  s.SmushPlayer = SmushPlayer;
  s.NutFont = NutFont;
  s.parseSmushStrings = parseStrings;
  s.smushFontFiles = fontFiles;

  // script_v6.cpp o6_kernelSetFunctions 6: play a movie, holding the game
  // until it has ended. A movie the archive does not have is passed over,
  // as ScummVM passes over one it cannot find.
  // --- the engine's side -----------------------------------------------

  // The movies' files, read from the archive when first wanted and kept:
  // readSmushFile gives one at once if it is here (null if the archive
  // has none, undefined while it is not read yet), fetchSmushFile reads it
  s.readSmushFile = function(name) {
    var c = this._smushFiles || (this._smushFiles = {});
    return c[name.toLowerCase()];
  };
  s.fetchSmushFile = function(name) {
    var t = this, c = t._smushFiles || (t._smushFiles = {}), key = name.toLowerCase(),
        source = ScummVM.source;
    if (c[key] !== undefined) return Promise.resolve(c[key]);
    if (!source || !source.readFile) return Promise.resolve(c[key] = null);
    return source.readFile(key).then(function(d) { return (c[key] = d || null); },
                                    function() { return (c[key] = null); });
  };
  s.forgetSmushFile = function(name) {
    if (this._smushFiles) delete this._smushFiles[name.toLowerCase()];
  };

  // the movie fonts (getFont), read once
  s.loadSmushFonts = function() {
    var t = this;
    return t._smushFonts || (t._smushFonts = Promise.all(fontFiles(t._game).map(function(f) {
      return t.fetchSmushFile(f).then(function(d) { return d ? new NutFont(d) : null; });
    })));
  };

  s.smushPlayer = function() {
    return this._smushPlayer || (this._smushPlayer = new SmushPlayer(this));
  };

  // the game holds while a movie plays; afterwards, as smush_player.cpp
  // release leaves it, the room is drawn afresh
  s.smushStarted = function() {
    this._smushActive = true;
    this._smushVideoShouldFinish = false;
  };
  s.smushEnded = function() {
    var t = this;
    t._smushActive = false;
    t._fullRedraw = true;
    if (t.setDirtyColors) t.setDirtyColors(0, 255);
    t._lastWaitTime = ScummVM.system.getMillis();
    // clicks during the movie went to it (play() reads the input each turn)
    t._leftBtnPressed &= ~MS_CLICKED;
    t._rightBtnPressed &= ~MS_CLICKED;
  };

  // script_v6.cpp o6_kernelSetFunctions 6: play a movie, holding the game
  // until it has ended. A movie the archive does not have is passed over,
  // as ScummVM passes over one it cannot find.
  s.playSmush = function(filename) {
    var t = this, name = filename.replace(/^.*[\/\\]/, "").toLowerCase(), speed = t._smushFrameRate,
        player = t.smushPlayer();
    if (!(speed > 0)) speed = t._game == "ft" ? 10 : 12;
    t.smushStarted();
    player.insanity(false);
    // setupAnim: the .trs of the same name; then the movie, the fonts read
    // before it starts (a frame cannot wait for them)
    Promise.all([t.fetchSmushFile(name.replace(/\.[^.]*$/, "") + ".trs"), t.loadSmushFonts(),
                 t.fetchSmushFile(name)]).then(function(got) {
      player.strings = got[0] ? parseStrings(got[0]) : null;
      player.fonts = got[1];
      player.play(name, speed, 0, 0, function() {
        t.forgetSmushFile(name);
        t.smushEnded();
      });
    }).catch(function(err) {
      log("SMUSH: " + name + ": " + err.message);
      t.smushEnded();
    });
  };
})();
