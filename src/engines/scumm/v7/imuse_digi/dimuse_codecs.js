/*
 * iMUSE Digital bundle codecs (ScummVM engines/scumm/imuse_digi/
 * dimuse_codecs.h and dimuse_codecs.cpp, namespace BundleCodecs): the
 * decompressors for the blocks of The Dig's and CoMI's .bun files.
 *
 * s.DiMUSECodecs.decompressCodec(codec, compInput, compOutput, inputSize)
 * takes Uint8Array views and returns the decompressed size, as the C++.
 * initializeImcTables() must run before codecs 13 and 15 (the "IMC" ADPCM).
 */
(function() {
  "use strict";

  var s = ScummVM.engines.SCUMM;

  /*
   * The "IMC" codec below (see cases 13 & 15 in decompressCodec) is actually a
   * variant of the IMA codec, see also
   *   <https://multimedia.cx/simpleaudio.html>
   *
   * It is somewhat different, though: the standard ADPCM codecs use a fixed
   * size for their data packets (4 bits), while the codec implemented here
   * varies the size of each "packet" between 2 and 7 bits.
   */

  // Audio::Ima_ADPCMStream::_imaTable (audio/decoders/adpcm.cpp)
  var _imaTable = new Int16Array([
    7, 8, 9, 10, 11, 12, 13, 14, 16, 17,
    19, 21, 23, 25, 28, 31, 34, 37, 41, 45,
    50, 55, 60, 66, 73, 80, 88, 97, 107, 118,
    130, 143, 157, 173, 190, 209, 230, 253, 279, 307,
    337, 371, 408, 449, 494, 544, 598, 658, 724, 796,
    876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066,
    2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358,
    5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899,
    15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767
  ]);

  var _destImcTable = null;
  var _destImcTable2 = null;

  // This table is the "big brother" of Audio::ADPCMStream::_stepAdjustTable.
  // Read through (int8) in the C++, so its 0xFF entries are -1 here.
  function imxRow(neg, pos) {
    var row = new Int8Array(64), i;
    for (i = 0; i < neg; i++) row[i] = -1;
    for (i = 0; i < pos.length; i++) row[neg + i] = pos[i];
    return row;
  }
  var imxOtherTable = [
    imxRow(1, [4]),
    imxRow(2, [2, 8]),
    imxRow(4, [1, 2, 4, 6]),
    imxRow(8, [1, 2, 4, 6, 8, 12, 16, 32]),
    imxRow(16, [1, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 32]),
    imxRow(32, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16,
      17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32])
  ];

  function releaseImcTables() {
    _destImcTable = null;
    _destImcTable2 = null;
  }

  function initializeImcTables() {
    var pos, n, put, tableValue, count;

    if (!_destImcTable) _destImcTable = new Uint8Array(89);
    if (!_destImcTable2) _destImcTable2 = new Uint32Array(89 * 64);

    for (pos = 0; pos <= 88; ++pos) {
      put = 1;
      tableValue = (((_imaTable[pos] * 4) / 7) | 0) / 2 | 0;
      while (tableValue != 0) {
        tableValue = (tableValue / 2) | 0;
        put++;
      }
      if (put < 3) {
        put = 3;
      }
      if (put > 8) {
        put = 8;
      }
      _destImcTable[pos] = put - 1;
    }

    for (n = 0; n < 64; n++) {
      for (pos = 0; pos <= 88; ++pos) {
        count = 32;
        put = 0;
        tableValue = _imaTable[pos];
        do {
          if ((count & n) != 0) {
            put += tableValue;
          }
          count = (count / 2) | 0;
          tableValue = (tableValue / 2) | 0;
        } while (count != 0);
        _destImcTable2[n + pos * 64] = put;
      }
    }
  }

  // Bytes past the end of the input read as 0 (in C++ they are whatever
  // follows in memory; BundleMgr pads its input with a zero byte)
  function compDecode(src, dst) {
    var srcptr = 0, dstptr = 0, result;
    var data, size, bit, bitsleft = 16, mask = s.READ_LE_UINT16(src, srcptr) | 0;
    srcptr += 2;

    function NextBit() {
      bit = mask & 1;
      mask >>= 1;
      if (!--bitsleft) {
        mask = (src[srcptr] | 0) | ((src[srcptr + 1] | 0) << 8);
        srcptr += 2;
        bitsleft = 16;
      }
    }

    for (;;) {
      // Not in the C++: corrupt input that runs off the end of either
      // buffer would loop forever here instead of crashing
      if (srcptr > src.length || dstptr > dst.length) {
        log("iMUSE Digital: compDecode() ran past the end of its buffers");
        return dstptr;
      }
      NextBit();
      if (bit) {
        dst[dstptr++] = src[srcptr++] | 0;
      } else {
        NextBit();
        if (!bit) {
          NextBit();
          size = bit << 1;
          NextBit();
          size = (size | bit) + 3;
          data = (src[srcptr++] | 0) | 0xffffff00;
        } else {
          data = src[srcptr++] | 0;
          size = src[srcptr++] | 0;

          data |= 0xfffff000 + ((size & 0xf0) << 4);
          size = (size & 0x0f) + 3;

          if (size == 3)
            if (((src[srcptr++] | 0) + 1) == 1)
              return dstptr;
        }
        result = dstptr + data;
        while (size--)
          dst[dstptr++] = dst[result++];
      }
    }
  }

  function decompressADPCM(compInput, compOutput, channels) {
    var src;

    // Decoder for the IMA ADPCM variants used in COMI.
    // Contrary to regular IMA ADPCM, this codec uses a variable
    // bitsize for the encoded data.

    var MAX_CHANNELS = 2;
    var outputSamplesLeft;
    var destPos;
    var firstWord;
    var initialTablePos = new Uint8Array(MAX_CHANNELS);
    var initialOutputWord = new Int32Array(MAX_CHANNELS);
    var totalBitOffset, curTablePos, outputWord;
    var dst;
    var i, chan, bound;
    var curTableEntryBitCount, readPos, readWord, packet;
    var signBitMask, dataBitMask, data, tmpA, imcTableEntry, delta;

    // We only support mono and stereo
    if (channels != 1 && channels != 2) {
      log("iMUSE Digital: decompressADPCM() bad channel count " + channels);
      return 0;
    }

    src = 0;
    dst = 0;
    outputSamplesLeft = 0x1000;

    // Every data packet contains 0x2000 bytes of audio data
    // when extracted. In order to encode bigger data sets,
    // one has to split the data into multiple blocks.
    //
    // Every block starts with a 2 byte word. If that word is
    // non-zero, it indicates the size of a block of raw audio
    // data (not encoded) following it. That data we simply copy
    // to the output buffer and then proceed by decoding the
    // remaining data.
    //
    // If on the other hand the word is zero, then what follows
    // are 7*channels bytes containing seed data for the decoder.
    firstWord = s.READ_BE_INT16(compInput, src);
    src += 2;
    if (firstWord != 0) {
      // Copy raw data
      compOutput.set(compInput.subarray(src, src + firstWord), dst);
      dst += firstWord;
      src += firstWord;
      outputSamplesLeft -= (firstWord / 2) | 0;
    } else {
      // Read the seed values for the decoder.
      for (i = 0; i < channels; i++) {
        initialTablePos[i] = compInput[src];
        src += 1;
        //initialimcTableEntry[i] = READ_BE_UINT32(src);
        src += 4;
        initialOutputWord[i] = s.READ_BE_INT32(compInput, src);
        src += 4;
      }
    }

    totalBitOffset = 0;
    // The channels are encoded separately.
    for (chan = 0; chan < channels; chan++) {
      // Read initial state (this makes it possible for the data stream
      // to be split & spread across multiple data chunks.
      curTablePos = initialTablePos[chan];
      outputWord = initialOutputWord[chan];

      // We need to interleave the channels in the output; we achieve
      // that by using a variables dest offset:
      destPos = dst + chan * 2;

      bound = (channels == 1)
        ? outputSamplesLeft
        : ((chan == 0)
          ? ((outputSamplesLeft + 1) / 2) | 0
          : (outputSamplesLeft / 2) | 0);
      for (i = 0; i < bound; ++i) {
        // Determine the size (in bits) of the next data packet
        curTableEntryBitCount = _destImcTable[curTablePos];

        // Read the next data packet
        readPos = src + (totalBitOffset >> 3);
        readWord = (((compInput[readPos] | 0) << 8 | (compInput[readPos + 1] | 0)) << (totalBitOffset & 7)) & 0xFFFF;
        packet = (readWord >> (16 - curTableEntryBitCount)) & 0xFF;

        // Advance read position to the next data packet
        totalBitOffset += curTableEntryBitCount;

        // Decode the data packet into a delta value for the output signal.
        signBitMask = (1 << (curTableEntryBitCount - 1)) & 0xFF;
        dataBitMask = (signBitMask - 1) & 0xFF;
        data = packet & dataBitMask;

        tmpA = data << (7 - curTableEntryBitCount);
        imcTableEntry = _imaTable[curTablePos] >> (curTableEntryBitCount - 1);
        delta = (imcTableEntry + _destImcTable2[tmpA + (curTablePos * 64)]) | 0;

        // The topmost bit in the data packet tells is a sign bit
        if ((packet & signBitMask) != 0) {
          delta = -delta;
        }

        // Accumulate the delta onto the output data
        outputWord = (outputWord + delta) | 0;

        // Clip outputWord to 16 bit signed, and write it into the destination stream
        if (outputWord < -0x8000) outputWord = -0x8000;
        else if (outputWord > 0x7fff) outputWord = 0x7fff;

        // Written LE: the internal DiMUSE mixer handles the data in LE format
        compOutput[destPos] = outputWord & 0xFF;
        compOutput[destPos + 1] = (outputWord >> 8) & 0xFF;

        destPos += channels << 1;

        // Adjust the curTablePos
        curTablePos += imxOtherTable[curTableEntryBitCount - 2][data];
        if (curTablePos < 0) curTablePos = 0;
        else if (curTablePos > _imaTable.length - 1) curTablePos = _imaTable.length - 1;
      }
    }

    return 0x2000;
  }

  // The running sums that start codecs 2..12: p[z] += p[z - 1] on bytes
  function sumOnce(p, from, outputSize) {
    for (var z = from; z < outputSize; z++)
      p[z] = p[z] + p[z - 1];
  }

  function decompressCodec(codec, compInput, compOutput, inputSize) {
    var outputSize;
    var offset1, offset2, offset3, length, k, c, s_, j, r, t;
    var src, t_table, p, ptr;
    var t_tmp1, t_tmp2;

    switch (codec) {
    case 0:
      compOutput.set(compInput.subarray(0, inputSize));
      outputSize = inputSize;
      break;

    case 1:
      outputSize = compDecode(compInput, compOutput);
      break;

    case 2:
      outputSize = compDecode(compInput, compOutput);
      p = compOutput;
      sumOnce(p, 1, outputSize);
      break;

    case 3:
      outputSize = compDecode(compInput, compOutput);
      p = compOutput;
      sumOnce(p, 2, outputSize);
      sumOnce(p, 1, outputSize);
      break;

    case 4:
      outputSize = compDecode(compInput, compOutput);
      p = compOutput;
      sumOnce(p, 2, outputSize);
      sumOnce(p, 1, outputSize);

      t_table = new Uint8Array(outputSize);

      src = compOutput;
      length = ((outputSize << 3) / 12) | 0;
      k = 0;
      if (length > 0) {
        c = -12;
        s_ = 0;
        j = 0;
        do {
          ptr = length + (k >> 1);
          t_tmp2 = src[j];
          if (k & 1) {
            r = c >> 3;
            t_table[r + 2] = ((t_tmp2 & 0x0f) << 4) | (src[ptr + 1] >> 4);
            t_table[r + 1] = (t_tmp2 & 0xf0) | (t_table[r + 1]);
          } else {
            r = s_ >> 3;
            t_table[r + 0] = ((t_tmp2 & 0x0f) << 4) | (src[ptr] & 0x0f);
            t_table[r + 1] = t_tmp2 >> 4;
          }
          s_ += 12;
          c += 12;
          k++;
          j++;
        } while (k < length);
      }
      offset1 = ((length - 1) * 3) >> 1;
      t_table[offset1 + 1] = (t_table[offset1 + 1]) | (src[length - 1] & 0xf0);
      src.set(t_table.subarray(0, outputSize));
      break;

    case 5:
      outputSize = compDecode(compInput, compOutput);
      p = compOutput;
      sumOnce(p, 2, outputSize);
      sumOnce(p, 1, outputSize);

      t_table = new Uint8Array(outputSize);

      src = compOutput;
      length = ((outputSize << 3) / 12) | 0;
      k = 1;
      c = 0;
      s_ = 12;
      t_table[0] = src[length] >> 4;
      t = length + k;
      j = 1;
      if (t > k) {
        do {
          t_tmp1 = src[length + (k >> 1)];
          t_tmp2 = src[j - 1];
          if (k & 1) {
            r = c >> 3;
            t_table[r + 0] = (t_tmp2 & 0xf0) | t_table[r];
            t_table[r + 1] = ((t_tmp2 & 0x0f) << 4) | (t_tmp1 & 0x0f);
          } else {
            r = s_ >> 3;
            t_table[r + 0] = t_tmp2 >> 4;
            t_table[r - 1] = ((t_tmp2 & 0x0f) << 4) | (t_tmp1 >> 4);
          }
          s_ += 12;
          c += 12;
          k++;
          j++;
        } while (k < t);
      }
      src.set(t_table.subarray(0, outputSize));
      break;

    case 6:
      outputSize = compDecode(compInput, compOutput);
      p = compOutput;
      sumOnce(p, 2, outputSize);
      sumOnce(p, 1, outputSize);

      t_table = new Uint8Array(outputSize);

      src = compOutput;
      length = ((outputSize << 3) / 12) | 0;
      k = 0;
      c = 0;
      j = 0;
      s_ = -12;
      t_table[0] = src[outputSize - 1];
      t_table[outputSize - 1] = src[length - 1];
      t = length - 1;
      if (t > 0) {
        do {
          t_tmp1 = src[length + (k >> 1)];
          t_tmp2 = src[j];
          if (k & 1) {
            r = s_ >> 3;
            t_table[r + 2] = (t_tmp2 & 0xf0) | t_table[r + 2];
            t_table[r + 3] = ((t_tmp2 & 0x0f) << 4) | (t_tmp1 >> 4);
          } else {
            r = c >> 3;
            t_table[r + 2] = t_tmp2 >> 4;
            t_table[r + 1] = ((t_tmp2 & 0x0f) << 4) | (t_tmp1 & 0x0f);
          }
          s_ += 12;
          c += 12;
          k++;
          j++;
        } while (k < t);
      }
      src.set(t_table.subarray(0, outputSize));
      break;

    case 10:
      outputSize = compDecode(compInput, compOutput);
      p = compOutput;
      sumOnce(p, 2, outputSize);
      sumOnce(p, 1, outputSize);

      t_table = new Uint8Array(outputSize);
      t_table.set(p.subarray(0, outputSize));

      offset1 = (outputSize / 3) | 0;
      offset2 = offset1 << 1;
      offset3 = offset2;
      src = compOutput;

      while (offset1--) {
        offset2 -= 2;
        offset3--;
        t_table[offset2 + 0] = src[offset1];
        t_table[offset2 + 1] = src[offset3];
      }

      src = compOutput;
      length = ((outputSize << 3) / 12) | 0;
      k = 0;
      if (length > 0) {
        c = -12;
        s_ = 0;
        do {
          j = length + (k >> 1);
          t_tmp1 = t_table[k];
          if (k & 1) {
            r = c >> 3;
            t_tmp2 = t_table[j + 1];
            src[r + 2] = ((t_tmp1 & 0x0f) << 4) | (t_tmp2 >> 4);
            src[r + 1] = (src[r + 1]) | (t_tmp1 & 0xf0);
          } else {
            r = s_ >> 3;
            t_tmp2 = t_table[j];
            src[r + 0] = ((t_tmp1 & 0x0f) << 4) | (t_tmp2 & 0x0f);
            src[r + 1] = t_tmp1 >> 4;
          }
          s_ += 12;
          c += 12;
          k++;
        } while (k < length);
      }
      offset1 = ((length - 1) * 3) >> 1;
      src[offset1 + 1] = (t_table[length] & 0xf0) | src[offset1 + 1];
      break;

    case 11:
      outputSize = compDecode(compInput, compOutput);
      p = compOutput;
      sumOnce(p, 2, outputSize);
      sumOnce(p, 1, outputSize);

      t_table = new Uint8Array(outputSize);
      t_table.set(p.subarray(0, outputSize));

      offset1 = (outputSize / 3) | 0;
      offset2 = offset1 << 1;
      offset3 = offset2;
      src = compOutput;

      while (offset1--) {
        offset2 -= 2;
        offset3--;
        t_table[offset2 + 0] = src[offset1];
        t_table[offset2 + 1] = src[offset3];
      }

      src = compOutput;
      length = ((outputSize << 3) / 12) | 0;
      k = 1;
      c = 0;
      s_ = 12;
      t_tmp1 = t_table[length] >> 4;
      src[0] = t_tmp1;
      t = length + k;
      if (t > k) {
        do {
          j = length + (k >> 1);
          t_tmp1 = t_table[k - 1];
          t_tmp2 = t_table[j];
          if (k & 1) {
            r = c >> 3;
            src[r + 0] = (src[r]) | (t_tmp1 & 0xf0);
            src[r + 1] = ((t_tmp1 & 0x0f) << 4) | (t_tmp2 & 0x0f);
          } else {
            r = s_ >> 3;
            src[r + 0] = t_tmp1 >> 4;
            src[r - 1] = ((t_tmp1 & 0x0f) << 4) | (t_tmp2 >> 4);
          }
          s_ += 12;
          c += 12;
          k++;
        } while (k < t);
      }
      break;

    case 12:
      outputSize = compDecode(compInput, compOutput);
      p = compOutput;
      sumOnce(p, 2, outputSize);
      sumOnce(p, 1, outputSize);

      t_table = new Uint8Array(outputSize);
      t_table.set(p.subarray(0, outputSize));

      offset1 = (outputSize / 3) | 0;
      offset2 = offset1 << 1;
      offset3 = offset2;
      src = compOutput;

      while (offset1--) {
        offset2 -= 2;
        offset3--;
        t_table[offset2 + 0] = src[offset1];
        t_table[offset2 + 1] = src[offset3];
      }

      src = compOutput;
      length = ((outputSize << 3) / 12) | 0;
      k = 0;
      c = 0;
      s_ = -12;
      src[0] = t_table[outputSize - 1];
      src[outputSize - 1] = t_table[length - 1];
      t = length - 1;
      if (t > 0) {
        do {
          j = length + (k >> 1);
          t_tmp1 = t_table[k];
          t_tmp2 = t_table[j];
          if (k & 1) {
            r = s_ >> 3;
            src[r + 2] = (src[r + 2]) | (t_tmp1 & 0xf0);
            src[r + 3] = ((t_tmp1 & 0x0f) << 4) | (t_tmp2 >> 4);
          } else {
            r = c >> 3;
            src[r + 2] = t_tmp1 >> 4;
            src[r + 1] = ((t_tmp1 & 0x0f) << 4) | (t_tmp2 & 0x0f);
          }
          s_ += 12;
          c += 12;
          k++;
        } while (k < t);
      }
      break;

    case 13:
    case 15:
      if (!_destImcTable) initializeImcTables();
      outputSize = decompressADPCM(compInput, compOutput, (codec == 13) ? 1 : 2);
      break;

    default:
      log("iMUSE Digital: BundleCodecs::decompressCodec() Unknown codec " + codec);
      outputSize = 0;
      break;
    }

    return outputSize;
  }

  s.DiMUSECodecs = {
    decompressCodec: decompressCodec,
    decompressADPCM: decompressADPCM,
    compDecode: compDecode,
    initializeImcTables: initializeImcTables,
    releaseImcTables: releaseImcTables,
    _imaTable: _imaTable,
    imxOtherTable: imxOtherTable
  };
})();
