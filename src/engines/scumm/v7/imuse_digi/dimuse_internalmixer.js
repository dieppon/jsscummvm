/*
 * iMUSE Digital's internal mixer (ScummVM engines/scumm/imuse_digi/
 * dimuse_internalmixer.h/.cpp): it sums every track into one 16-bit mix
 * buffer through amplitude lookup tables, then maps the sums to output
 * samples through a pseudo-logarithmic soft limiter, and owns the queuing
 * stream the result is played on.
 *
 * The C++ keeps its four tables in one malloc'd block of int32 and reads it
 * as int32, int16, uint16, int8 or uint8 depending on the case. Here that
 * block is one ArrayBuffer with a view of each kind; _amp8Table,
 * _amp12Table, _softLTable and _softLMID are Int32Array subarrays of it (the
 * C++ int32 pointers), and a table pointer passed to the mix routines is
 * such a subarray, whose byteOffset locates it in the other views.
 *
 * The mix buffer (_mixBuf, a Uint8Array) is read and written as uint16 and
 * int16 through views on the same bytes; 16-bit source samples and the
 * output buffer are native-endian as in the C++, which here is little
 * endian (every browser platform is).
 */
(function() {
  "use strict";

  var s = ScummVM.engines.SCUMM, D = s.DiMUSE;

  var kMaxChannelVolume = 255;

  // Lookup table for a linear volume ramp (0 to 16) accounting for panning (-8 to 8)
  var _stereoVolumeTable = new Int8Array([
    0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  1,  1,  1,  1,  1,  1,  1,  1,  1,  1,  1,
    0,  0,  0,  1,  1,  1,  1,  1,  1,  2,  2,  2,  2,  2,  2,  2,  2,  0,  0,  1,  1,  1,  1,  2,  2,  2,
    2,  2,  3,  3,  3,  3,  3,  3,  0,  0,  1,  1,  2,  2,  2,  3,  3,  3,  3,  4,  4,  4,  4,  4,  4,  0,
    0,  1,  1,  2,  2,  3,  3,  4,  4,  4,  4,  5,  5,  5,  5,  5,  0,  1,  1,  2,  2,  3,  3,  4,  4,  5,
    5,  5,  6,  6,  6,  6,  6,  0,  1,  1,  2,  3,  3,  4,  4,  5,  5,  6,  6,  6,  7,  7,  7,  7,  0,  1,
    2,  2,  3,  4,  4,  5,  6,  6,  7,  7,  7,  8,  8,  8,  8,  0,  1,  2,  3,  3,  4,  5,  6,  6,  7,  7,
    8,  8,  9,  9,  9,  9,  0,  1,  2,  3,  4,  5,  6,  6,  7,  8,  8,  9,  9,  10, 10, 10, 10, 0,  1,  2,
    3,  4,  5,  6,  7,  8,  9,  9,  10, 10, 11, 11, 11, 11, 0,  1,  2,  3,  5,  6,  7,  8,  8,  9,  10, 11,
    11, 11, 12, 12, 12, 0,  1,  3,  4,  5,  6,  7,  8,  9,  10, 11, 11, 12, 12, 13, 13, 13, 0,  1,  3,  4,
    5,  7,  8,  9,  10, 11, 12, 12, 13, 13, 14, 14, 14, 0,  1,  3,  4,  6,  7,  8,  10, 11, 12, 12, 13, 14,
    14, 15, 15, 15, 0,  2,  3,  5,  6,  8,  9,  10, 11, 12, 13, 14, 15, 15, 16, 16, 16, 0,  0,  0
  ]);

  // A uint16 view on the bytes of a Uint8Array (the C++ (uint16 *) cast)
  function u16(b) { return new Uint16Array(b.buffer, b.byteOffset, b.length >> 1); }
  function i16(b) { return new Int16Array(b.buffer, b.byteOffset, b.length >> 1); }

  // 12-bit packed samples: two samples in three bytes
  // srcBuf_ptr[0] | ((srcBuf_ptr[1] & 0xF) << 8)
  function lo12(b, p) { return b[p] | ((b[p + 1] & 0xF) << 8); }
  // srcBuf_ptr[2] | ((srcBuf_ptr[1] & 0xF0) << 4)
  function hi12(b, p) { return b[p + 2] | ((b[p + 1] & 0xF0) << 4); }

  // 16-bit samples: the C++ reads (int16)srcBuf_ptr[q] and looks it up at
  // (uint8 *)ampTable + (((int16)sample & (int16)0xFFF7) >> 3) + 4096; this
  // returns that byte offset as an int16 index (it is always even)
  function idx16(b, q) {
    var o = q * 2, v = ((b[o] | (b[o + 1] << 8)) << 16) >> 16;
    return (((v & -9) >> 3) + 4096) >> 1;
  }

  var M = s.IMuseDigiInternalMixer = function(mixer, sampleRate, isEarlyDiMUSE, lowLatencyMode) {
    if (lowLatencyMode === undefined) lowLatencyMode = false;

    this._amp8Table = null;
    this._amp12Table = null;
    this._softLMID = null;
    this._softLTable = null;
    this._mixBuf = null;
    this._mixBufSize = 0;
    this._radioChatter = 0;
    this._outWordSize = 0;
    this._outChannelCount = 0;
    this._stereoReverseFlag = 0;
    this._channelHandle = {};
    this._separateStreams = [];
    this._separateChannelHandles = [];

    this._mixer = mixer;
    this._sampleRate = sampleRate;
    this._lowLatencyMode = lowLatencyMode;

    // Mark all separate streams for low latency mode as available...
    for (var i = 0; i < D.DIMUSE_MAX_TRACKS; i++) {
      this._separateStreams[i] = null;
      this._separateChannelHandles[i] = {};
    }

    this._isEarlyDiMUSE = isEarlyDiMUSE;

    if (!this._lowLatencyMode || this._isEarlyDiMUSE)
      this._stream = s.dimuseMakeQueuingAudioStream(this._sampleRate, this._mixer.getOutputStereo());
    else
      this._stream = null;

    this._radioChatter = 0;
    this._amp8Table = null;
  };

  var P = M.prototype;

  // ~IMuseDigiInternalMixer
  P.destroy = function() {
    this._amp8Table = null;
  };

  // Sets _mixBuf and its uint16/int16 views
  P._setMixBuf = function(mixBuf) {
    this._mixBuf = mixBuf;
    this._mixBuf16 = mixBuf ? u16(mixBuf) : null;
    this._mixBufS16 = mixBuf ? i16(mixBuf) : null;
  };

  P.init = function(bytesPerSample, numChannels, mixBuf, mixBufSize, sizeSampleKB, mixChannelsNum) {
    var amplitudeValue, waveMixChannelsCount, softLdenominator, softLnumerator, softLcurValue, zeroCenterOffset, i, j;

    this._outWordSize = bytesPerSample;
    this._outChannelCount = numChannels;
    this._mixBufSize = mixBufSize;
    this._stereoReverseFlag = sizeSampleKB;
    this._setMixBuf(mixBuf);

    waveMixChannelsCount = mixChannelsNum;

    // We're allocating:
    // - The amplitude quantization table for 8-bit audio ((17 * 256) int16 == 2176 int32)
    // - The amplitude quantization table for 12-bit/16-bit audio ((17 * 4096) int16 == 34816 int32)
    // - The pseudologarithmic curve for volume fade ((8 * 4096) int16 == 16384 int32)
    //
    // For the first two tables 17 represents the volume range (0-16), while
    // 256 and 4096 are respectively the dynamic range for 8-bit and 12-bit audio;
    //
    // Every table is initialized with int16 values, but stored as int32 and manipulated
    // at different levels of granularity depending on the case (as uint32, uint16 or uint8).
    // The latter is populated from the middle, inside-out; hence _softLMID.

    // Any unpopulated cell is expected to be set to 0 (a new ArrayBuffer is)
    var tableBuf = new ArrayBuffer(53376 * 4);
    var tableMalloc = new Int32Array(tableBuf);
    this._t16 = new Int16Array(tableBuf);
    this._t16u = new Uint16Array(tableBuf);
    this._t8 = new Int8Array(tableBuf);
    this._t8u = new Uint8Array(tableBuf);

    this._amp8Table = tableMalloc.subarray(0);      // Dim: 2176
    this._amp12Table = tableMalloc.subarray(2176);  // Dim: 34816
    this._softLTable = tableMalloc.subarray(36992); // Dim: 16384
    this._softLMID = tableMalloc.subarray(45184);   // Mid table

    var t16 = this._t16, t8 = this._t8;
    var amp8_16 = this._amp8Table.byteOffset >> 1, amp12_16 = this._amp12Table.byteOffset >> 1;
    var mid16 = this._softLMID.byteOffset >> 1, mid8 = this._softLMID.byteOffset;

    zeroCenterOffset = 0;
    for (i = 0; i < 17; i++) {
      amplitudeValue = -2048 * zeroCenterOffset;
      for (j = 0; j < 256; j++) {
        // ((int16 *)&_amp8Table[i * 128])[j] = (int16)(amplitudeValue / 127)
        t16[amp8_16 + i * 256 + j] = Math.trunc(amplitudeValue / 127);
        amplitudeValue += 16 * zeroCenterOffset;
      }

      zeroCenterOffset += 8;
      if (zeroCenterOffset == 8)
        zeroCenterOffset = 7;
    }

    zeroCenterOffset = 0;
    for (i = 0; i < 17; i++) {
      amplitudeValue = -2048 * zeroCenterOffset;
      for (j = 0; j < 4096; j++) {
        // ((int16 *)&_amp12Table[i * 2048])[j] = (int16)(amplitudeValue / 127)
        t16[amp12_16 + i * 4096 + j] = Math.trunc(amplitudeValue / 127);
        amplitudeValue += zeroCenterOffset;
      }

      zeroCenterOffset += 8;
      if (zeroCenterOffset == 8)
        zeroCenterOffset = 7;
    }

    // softLnumerator and softLdenominator are uint: their sums wrap at 2^32
    if (this._outWordSize == 8) {
      if (waveMixChannelsCount * 1024 > 0) {
        softLnumerator = 0;
        softLdenominator = 2047 * waveMixChannelsCount;
        for (i = 0; i < waveMixChannelsCount * 2048; i++) {
          softLcurValue = Math.floor(softLnumerator / softLdenominator) + 1;
          softLdenominator = (softLdenominator + waveMixChannelsCount - 1) >>> 0;
          softLnumerator = (softLnumerator + 254 * waveMixChannelsCount) >>> 0;
          softLcurValue = Math.trunc(softLcurValue / 2);

          // Int8Array stores wrap as the C++ (int8) stores do
          t8[mid8 + i] = ((softLcurValue << 24) >> 24) + 128;
          t8[mid8 - i] = 127 - ((softLcurValue << 24) >> 24);
        }
      }
    } else if (waveMixChannelsCount * 2048 > 0) {
      softLdenominator = 2047 * waveMixChannelsCount;
      softLnumerator = 0;
      for (i = 0; i < waveMixChannelsCount * 2048; i++) {
        softLcurValue = Math.floor(softLnumerator / softLdenominator) + 1;
        softLcurValue = Math.trunc(softLcurValue / 2);
        softLdenominator = (softLdenominator + waveMixChannelsCount - 1) >>> 0;
        softLnumerator = (softLnumerator + 65534 * waveMixChannelsCount) >>> 0;
        t16[mid16 + i] = (softLcurValue << 16) >> 16;
        t16[mid16 - i - 1] = -1 - ((softLcurValue << 16) >> 16);
      }
    }

    // In low latency the following stream is still used
    // for FTSMUSH cutscenes, so let's still play it.
    if (!this._lowLatencyMode || this._isEarlyDiMUSE) {
      this._mixer.playStream(
        D.kPlainSoundType,
        this._channelHandle,
        this._stream,
        -1,
        kMaxChannelVolume);
    }

    return 0;
  };

  P.setRadioChatter = function() {
    this._radioChatter = 1;
  };

  P.clearRadioChatter = function() {
    this._radioChatter = 0;
  };

  P.clearMixerBuffer = function() {
    if (!this._mixBuf)
      return -1;

    this._mixBuf.fill(0, 0, this._mixBufSize);

    return 0;
  };

  P.mix = function(srcBuf, inFrameCount, wordSize, channelCount, feedSize, mixBufStartIndex, volume, pan, ftIs11025Hz) {
    var ampTable, rightChannelVolume, leftChannelVolume, channelVolume, channelPan;

    if (this._mixBuf) {
      if (srcBuf) {
        if (inFrameCount) {
          if (channelCount == 1 && this._outChannelCount == 2) {
            channelVolume = Math.trunc(volume / 8);
            if (volume)
              ++channelVolume;
            if (channelVolume >= 17)
              channelVolume = 16;
            channelPan = Math.trunc(pan / 8) - 8;
            if (pan > 64)
              ++channelPan;

            channelPan = channelVolume == 0 ? 0 : channelPan;

            // Linear volume quantization from the lookup table
            rightChannelVolume = _stereoVolumeTable[17 * channelVolume + channelPan];
            leftChannelVolume = _stereoVolumeTable[17 * channelVolume - channelPan];
            if (wordSize == 8) {
              this.mixBits8ConvertToStereo(
                srcBuf,
                inFrameCount,
                feedSize,
                mixBufStartIndex,
                this._amp8Table.subarray(leftChannelVolume * 128),
                this._amp8Table.subarray(rightChannelVolume * 128),
                ftIs11025Hz);
            } else if (wordSize == 12) {
              this.mixBits12ConvertToStereo(
                srcBuf,
                inFrameCount,
                feedSize,
                mixBufStartIndex,
                this._amp12Table.subarray(leftChannelVolume * 2048),
                this._amp12Table.subarray(rightChannelVolume * 2048));
            } else {
              this.mixBits16ConvertToStereo(
                srcBuf,
                inFrameCount,
                feedSize,
                mixBufStartIndex,
                this._amp12Table.subarray(leftChannelVolume * 2048),
                this._amp12Table.subarray(rightChannelVolume * 2048));
            }
          } else {
            channelVolume = Math.trunc(volume / 8);
            if (volume)
              channelVolume++;
            if (channelVolume >= 17)
              channelVolume = 16;

            if (wordSize == 8)
              ampTable = this._amp8Table.subarray(channelVolume * 128);
            else
              ampTable = this._amp12Table.subarray(channelVolume * 2048);

            if (this._outChannelCount == 1) {
              if (channelCount == 1) {
                if (wordSize == 8) {
                  this.mixBits8Mono(srcBuf, inFrameCount, feedSize, mixBufStartIndex, ampTable, ftIs11025Hz);
                } else if (wordSize == 12) {
                  this.mixBits12Mono(srcBuf, inFrameCount, feedSize, mixBufStartIndex, ampTable);
                } else {
                  this.mixBits16Mono(srcBuf, inFrameCount, feedSize, mixBufStartIndex, ampTable);
                }
              } else if (wordSize == 8) {
                this.mixBits8ConvertToMono(srcBuf, inFrameCount, feedSize, mixBufStartIndex, ampTable);
              } else if (wordSize == 12) {
                this.mixBits12ConvertToMono(srcBuf, inFrameCount, feedSize, mixBufStartIndex, ampTable);
              } else {
                this.mixBits16ConvertToMono(srcBuf, inFrameCount, feedSize, mixBufStartIndex, ampTable);
              }
            } else if (wordSize == 8) {
              this.mixBits8Stereo(srcBuf, inFrameCount, feedSize, mixBufStartIndex, ampTable);
            } else if (wordSize == 12) {
              this.mixBits12Stereo(srcBuf, inFrameCount, feedSize, mixBufStartIndex, ampTable);
            } else {
              this.mixBits16Stereo(srcBuf, inFrameCount, feedSize, mixBufStartIndex, ampTable);
            }
          }
        }
      }
    }
  };

  // loop(uint8 **destBuffer, int len): the caller passes out.destBuffer
  P.loop = function(len, out) {
    var mixBuffer = this._mixBufS16, i;
    var destBuffer_tmp = out ? out.destBuffer : null;

    // (the C++ checks destBuffer itself; a null *destBuffer would crash it)
    if (!this._mixBuf || !out || !destBuffer_tmp || !len)
      return -1;

    var mid8 = this._softLMID.byteOffset, mid16 = mid8 >> 1;
    var t8u = this._t8u, t16u = this._t16u, dest16;

    if (this._outChannelCount == 2)
      len *= 2;

    if (!this._stereoReverseFlag || this._outChannelCount == 1) {
      if (this._outWordSize != 16) {
        if (len) {
          for (i = 0; i < len; i++) {
            destBuffer_tmp[i] = t8u[mid8 + mixBuffer[i]];
          }
        }
      }

      if (len) {
        dest16 = u16(destBuffer_tmp);
        for (i = 0; i < len; i++) {
          dest16[i] = t16u[mid16 + mixBuffer[i]];
        }
      }
    } else {
      len = Math.trunc(len / 2);
      if (this._outWordSize == 16) {
        if (len) {
          dest16 = u16(destBuffer_tmp);
          for (i = 0; i < len; i += 2) {
            dest16[i]     = t16u[mid16 + mixBuffer[i + 1]];
            dest16[i + 1] = t16u[mid16 + mixBuffer[i]];
          }
        }
      }

      if (len) {
        for (i = 0; i < len; i += 2) {
          destBuffer_tmp[i] = t8u[mid8 + mixBuffer[i + 1]];
          destBuffer_tmp[i + 1] = t8u[mid8 + mixBuffer[i]];
        }
      }
    }
    return 0;
  };

  P.setCurrentMixerBuffer = function(newBuf) {
    // Used to swap mixer buffers in low latency mode
    this._setMixBuf(newBuf);
  };

  P.endStream = function(idx) {
    // We mark the stream as finished and then remove
    // the reference: in this way, the stream will have time
    // to flush the remaining sound data and will be disposed
    // by the mixer, while we freed up a slot for a new stream.
    if (this._lowLatencyMode && idx != -1) {
      this._separateStreams[idx].finish();
      this._separateStreams[idx] = null;
    }
  };

  P.getStream = function(idx) {
    if (!this._lowLatencyMode || idx == -1) {
      // Stream for the original mode
      return this._stream;
    } else if (!this._separateStreams[idx]) {
      // New stream for a new sound
      this._separateStreams[idx] = s.dimuseMakeQueuingAudioStream(this._sampleRate, this._mixer.getOutputStereo());

      this._mixer.playStream(
        D.kPlainSoundType,
        this._separateChannelHandles[idx],
        this._separateStreams[idx],
        -1,
        kMaxChannelVolume);

      return this._separateStreams[idx];
    } else {
      // On-going stream
      return this._separateStreams[idx];
    }
  };

  /*
   * The mix routines. In all of them:
   * - m is the mix buffer as uint16 and c is mixBufCurCell's index in it;
   * - sb is srcBuf and p is srcBuf_ptr's byte index in it (q, for the 16-bit
   *   routines, is its uint16 index);
   * - T and U are the tables as int16 and uint16, and A (or Lt/Rt) is the
   *   ampTable pointer's int16 index in them;
   * Uint16Array stores wrap exactly like the C++ uint16 += does.
   */

  P.mixBits8Mono = function(srcBuf, inFrameCount, feedSize, mixBufStartIndex, ampTable, ftIs11025Hz) {
    var m = this._mixBuf16, c = mixBufStartIndex, sb = srcBuf, p = 0;
    var T = this._t16, U = this._t16u, A = ampTable.byteOffset >> 1;
    var ptr, residualLength, value, i, j;

    if (this._isEarlyDiMUSE) {
      if (ftIs11025Hz) {
        if (inFrameCount - 1) {
          for (i = 0; i < inFrameCount - 1; i++) {
            m[c] += U[A + sb[p]];
            m[c + 1] += (T[A + sb[p]] + T[A + sb[p + 1]]) >> 1;
            c += 2;
            p += 1;
          }
        }

        m[c] += U[A + sb[p]];
        m[c + 1] += U[A + sb[p]];
      } else {
        if (inFrameCount) {
          for (i = 0; i < inFrameCount; i++) {
            m[c + i] += T[A + sb[p + i]];
          }
        }
      }
    } else {
      if (inFrameCount == feedSize) {
        if (this._radioChatter) {
          ptr = 4;
          value = sb[0] - 128 + sb[1] - 128 + sb[2] - 128 + sb[3] - 128;
          if (feedSize) {
            for (i = 0; i < feedSize; i++) {
              m[c + i] += 4 * U[A + (sb[p + i] - (value >> 2))];
              value += (sb[ptr + i] | 0) - sb[p + i];
            }
          }
        } else {
          if (feedSize) {
            for (i = 0; i < feedSize; i++) {
              m[c + i] += U[A + sb[p + i]];
            }
          }
        }
      } else if (2 * inFrameCount == feedSize) {
        if (inFrameCount - 1 != 0) {
          for (i = 0; i < inFrameCount - 1; i++) {
            m[c] += U[A + sb[p]];
            m[c + 1] += (T[A + sb[p]] + T[A + sb[p + 1]]) >> 1;
            c += 2;
            p += 1;
          }
        }
        m[c] += U[A + sb[p]];
        m[c + 1] += U[A + sb[p]];
      } else if (2 * feedSize == inFrameCount) {
        if (feedSize) {
          for (i = 0, j = 0; i < feedSize; i++, j += 2) {
            m[c + i] += U[A + sb[p + j]];
          }
        }
      } else {
        residualLength = -inFrameCount;
        if (feedSize) {
          for (i = 0; i < feedSize; i++) {
            m[c + i] += U[A + sb[p]];
            // Seek the next srcBuf element until there's excess length
            for (residualLength += inFrameCount; residualLength >= 0; ++p)
              residualLength -= feedSize;
          }
        }
      }
    }
  };

  P.mixBits12Mono = function(srcBuf, inFrameCount, feedSize, mixBufStartIndex, ampTable) {
    var m = this._mixBuf16, c, sb = srcBuf, p;
    var T = this._t16, U = this._t16u, A = ampTable.byteOffset >> 1;
    var xorFlag, residualLength, term_1, term_2, i;

    if ((inFrameCount & 1) != 0) {
      inFrameCount &= ~1;
    }

    c = mixBufStartIndex;
    if (feedSize == inFrameCount) {
      if ((inFrameCount / 2) | 0) {
        p = 0;
        for (i = 0; i < ((inFrameCount / 2) | 0); i++) {
          m[c] += U[A + lo12(sb, p)];
          m[c + 1] += U[A + hi12(sb, p)];
          p += 3;
          c += 2;
        }
      }
    } else if (2 * inFrameCount == feedSize) {
      p = 0;
      if (((inFrameCount / 2) | 0) - 1) {
        for (i = 0; i < ((inFrameCount / 2) | 0) - 1; i++) {
          m[c] += U[A + lo12(sb, p)];

          m[c + 1] += (T[A + hi12(sb, p)] +
                       T[A + lo12(sb, p)]) >> 1;

          m[c + 2] += U[A + hi12(sb, p)];

          m[c + 3] += (T[A + hi12(sb, p)] +
                       T[A + lo12(sb, p + 3)]) >> 1;

          p += 3;
          c += 4;
        }
      }

      m[c] += U[A + lo12(sb, p)];
      m[c + 1] += (T[A + lo12(sb, p)] + T[A + hi12(sb, p)]) >> 1;
      m[c + 2] += U[A + hi12(sb, p)];
      m[c + 3] += U[A + hi12(sb, p)];
    } else if (2 * feedSize == inFrameCount) {
      if (feedSize) {
        p = 0;
        for (i = 0; i < feedSize; i++) {
          m[c + i] += U[A + lo12(sb, p)];
          p += 3;
        }
      }
    } else {
      xorFlag = 0;
      residualLength = -inFrameCount;
      if (feedSize) {
        p = 0;
        for (i = 0; i < feedSize; i++) {
          if (xorFlag) {
            term_1 = (sb[p + 1] & 0xF0) << 4;
            term_2 = sb[p + 2];
          } else {
            term_1 = (sb[p + 1] & 0xF) << 8;
            term_2 = sb[p];
          }

          m[c + i] += U[A + (term_2 | term_1)];
          residualLength += inFrameCount;
          while (residualLength >= 0) {
            residualLength -= feedSize;
            xorFlag ^= 1;
            if (!xorFlag)
              p += 3;
          }
        }
      }
    }
  };

  P.mixBits16Mono = function(srcBuf, inFrameCount, feedSize, mixBufStartIndex, ampTable) {
    var m = this._mixBuf16, c = mixBufStartIndex, sb = srcBuf, q;
    var T = this._t16, U = this._t16u, A = ampTable.byteOffset >> 1;
    var residualLength, i;

    if (feedSize == inFrameCount) {
      if (feedSize) {
        q = 0;
        for (i = 0; i < feedSize; i++) {
          m[c + i] += U[A + idx16(sb, q + i)];
        }
      }
    } else if (2 * inFrameCount == feedSize) {
      q = 0;
      i = 0;
      if (inFrameCount - 1 != 0) {
        for (i = 0; i < inFrameCount - 1; i++) {
          m[c] += U[A + idx16(sb, q + i)];
          m[c + 1] += (T[A + idx16(sb, q + i)]
                     + T[A + idx16(sb, q + i + 1)]) >> 1;
          c += 2;
        }
      }
      m[c] += U[A + idx16(sb, q + i)];
      m[c + 1] += U[A + idx16(sb, q + i)];
    } else {
      if (2 * feedSize == inFrameCount) {
        if (feedSize) {
          q = 0;
          for (i = 0; i < feedSize; i++) {
            m[c + i] += U[A + idx16(sb, q)];
            q += 2;
          }
        }
      } else {
        residualLength = -inFrameCount;

        if (feedSize) {
          q = 0;
          for (i = 0; i < feedSize; i++) {
            m[c + i] += U[A + idx16(sb, q)];

            for (residualLength += inFrameCount; residualLength >= 0; ++q)
              residualLength -= feedSize;
          }
        }
      }
    }
  };

  P.mixBits8ConvertToMono = function(srcBuf, inFrameCount, feedSize, mixBufStartIndex, ampTable) {
    var m = this._mixBuf16, c = mixBufStartIndex, sb = srcBuf, p = 0;
    var T = this._t16, A = ampTable.byteOffset >> 1;
    var residualLength, term_1, term_2, i, j;

    if (inFrameCount == feedSize) {
      if (feedSize) {
        for (i = 0, j = 0; i < feedSize; i++, j += 2) {
          m[c + i] += (2 * T[A + sb[p + j]]) >> 1;
        }
      }
    } else if (2 * inFrameCount == feedSize) {
      if (inFrameCount != 1) {
        for (i = 0; i < inFrameCount - 1; i++) {
          m[c] += (T[A + sb[p + 1]] + T[A + sb[p]]) >> 1;
          term_1 = (T[A + sb[p + 1]] + T[A + sb[p + 3]]) >> 1;
          term_2 =  T[A + sb[p]] + T[A + sb[p + 2]];
          m[c + 1] += ((term_2 >> 1) + term_1) >> 1;

          p += 2;
          c += 2;
        }
      }
      m[c] += (T[A + sb[p + 1]] + T[A + sb[p]]) >> 1;
      m[c + 1] += (T[A + sb[p + 1]] + T[A + sb[p]]) >> 1;
    } else if (2 * feedSize == inFrameCount) {
      if (feedSize) {
        for (i = 0, j = 0; i < feedSize; i++, j += 4) {
          m[c + i] += (2 * T[A + sb[p + j]]) >> 1;
        }
      }
    } else {
      residualLength = -inFrameCount;
      if (feedSize) {
        for (i = 0; i < feedSize; i++) {
          m[c + i] += (T[A + sb[p]] + T[A + sb[p + 1]]) >> 1;
          // Skip srcBuf elements until there's excess length
          for (residualLength += inFrameCount; residualLength >= 0; p += 2)
            residualLength -= feedSize;
        }
      }
    }
  };

  P.mixBits12ConvertToMono = function(srcBuf, inFrameCount, feedSize, mixBufStartIndex, ampTable) {
    var m = this._mixBuf16, c = mixBufStartIndex, sb = srcBuf, p;
    var T = this._t16, A = ampTable.byteOffset >> 1;
    var residualLength, term_1, term_2, i;

    if (feedSize == inFrameCount) {
      if (feedSize) {
        p = 0;

        for (i = 0; i < feedSize; i++) {
          m[c + i] += (T[A + lo12(sb, p)] +
                       T[A + hi12(sb, p)]) >> 1;
          p += 3;
        }
      }
    } else if (2 * inFrameCount == feedSize) {
      p = 0;
      if (inFrameCount - 1 != 0) {
        for (i = 0; i < inFrameCount - 1; i++) {
          // (sic: the nibble masks and shifts are swapped here in the original)
          term_1 = T[A + (sb[p] | ((sb[p + 1] & 0xF0) << 8))];
          term_2 = T[A + (sb[p + 2] | ((sb[p + 1] & 0xF)  << 4))];

          m[c] += (term_1 + term_2) >> 1;
          m[c + 1] += (((term_1 + T[A + lo12(sb, p + 3)]) >> 1)
                     + ((term_2 + T[A + hi12(sb, p + 3)]) >> 1)) >> 1;

          p += 3;
          c += 2;
        }
      }

      m[c] += (T[A + lo12(sb, p)]
             + T[A + hi12(sb, p)]) >> 1;
      m[c + 1] += (T[A + lo12(sb, p)]
                 + T[A + hi12(sb, p)]) >> 1;
    } else if (2 * feedSize == inFrameCount) {
      if (feedSize) {
        p = 0;

        for (i = 0; i < feedSize; i++) {
          m[c + i] += (T[A + lo12(sb, p)]
                     + T[A + hi12(sb, p)]) >> 1;

          p += 6;
        }
      }
    } else {
      residualLength = -inFrameCount;
      if (feedSize) {
        p = 0;
        for (i = 0; i < feedSize; i++) {
          m[c + i] += (T[A + lo12(sb, p)]
                     + T[A + hi12(sb, p)]) >> 1;

          for (residualLength += inFrameCount; residualLength >= 0; p += 3)
            residualLength -= feedSize;
        }
      }
    }
  };

  P.mixBits16ConvertToMono = function(srcBuf, inFrameCount, feedSize, mixBufStartIndex, ampTable) {
    var m = this._mixBuf16, c = mixBufStartIndex, sb = srcBuf, q;
    var T = this._t16, A = ampTable.byteOffset >> 1;
    var residualLength, i;

    if (feedSize == inFrameCount) {
      if (feedSize) {
        q = 0;
        for (i = 0; i < feedSize; i++) {
          m[c + i] += (T[A + idx16(sb, q)]
                     + T[A + idx16(sb, q + 1)]) >> 1;
          q += 2;
        }
      }
    } else if (2 * inFrameCount == feedSize) {
      q = 0;
      if (inFrameCount - 1 != 0) {
        for (i = 0; i < inFrameCount - 1; i++) {
          m[c] += (T[A + idx16(sb, q + 1)]
                 + T[A + idx16(sb, q)]) >> 1;

          m[c + 1] += (((T[A + idx16(sb, q)]
                       + T[A + idx16(sb, q + 2)]) >> 1)
                     + ((T[A + idx16(sb, q + 1)]
                       + T[A + idx16(sb, q + 3)]) >> 1)) >> 1;
          c += 2;
          q += 2;
        }
      }

      m[c] += (T[A + idx16(sb, q + 1)]
             + T[A + idx16(sb, q)]) >> 1;
      m[c + 1] += (T[A + idx16(sb, q + 1)]
                 + T[A + idx16(sb, q)]) >> 1;
    } else if (2 * feedSize == inFrameCount) {
      if (feedSize) {
        q = 0;
        for (i = 0; i < feedSize; i++) {
          m[c + i] += (T[A + idx16(sb, q)]
                     + T[A + idx16(sb, q + 1)]) >> 1;
          q += 4;
        }
      }
    } else {
      residualLength = -inFrameCount;

      if (feedSize) {
        q = 0;
        for (i = 0; i < feedSize; i++) {
          m[c + i] += (T[A + idx16(sb, q)]
                     + T[A + idx16(sb, q + 1)]) >> 1;

          for (residualLength += inFrameCount; residualLength >= 0; q += 2)
            residualLength -= feedSize;
        }
      }
    }
  };

  P.mixBits8ConvertToStereo = function(srcBuf, inFrameCount, feedSize, mixBufStartIndex, leftAmpTable, rightAmpTable, ftIs11025Hz) {
    // mixBufCurCell = (uint16 *)(&_mixBuf[4 * mixBufStartIndex])
    var m = this._mixBuf16, c = 2 * mixBufStartIndex, sb = srcBuf, p, ptr;
    var T = this._t16, U = this._t16u, Lt = leftAmpTable.byteOffset >> 1, Rt = rightAmpTable.byteOffset >> 1;
    var value, residualLength, i;

    if (this._isEarlyDiMUSE) {
      if (ftIs11025Hz) {
        p = 0;
        i = 0;
        if (inFrameCount - 1 != 0) {
          for (i = 0; i < inFrameCount - 1; i++) {
            m[c]     += U[Lt + sb[p + i]];
            m[c + 1] += U[Rt + sb[p + i]];
            m[c + 2] += (T[Lt + sb[p + i]] + T[Lt + sb[p + i + 1]]) >> 1;
            m[c + 3] += (T[Rt + sb[p + i]] + T[Rt + sb[p + i + 1]]) >> 1;
            c += 4;
          }
        }
        m[c]     += U[Lt + sb[p + i]];
        m[c + 1] += U[Rt + sb[p + i]];
        m[c + 2] += U[Lt + sb[p + i]];
        m[c + 3] += U[Rt + sb[p + i]];
      } else {
        p = 0;
        if (inFrameCount) {
          for (i = 0; i < inFrameCount; i++) {
            m[c]     += T[Lt + sb[p + i]];
            m[c + 1] += T[Rt + sb[p + i]];
            c += 2;
          }
        }
      }
    } else {
      if (feedSize == inFrameCount) {
        if (this._radioChatter) {
          p = 0;
          ptr = 4;
          value = sb[0] - 128 + sb[1] - 128 + sb[2] - 128 + sb[3] - 128;
          if (feedSize) {
            for (i = 0; i < feedSize; i++) {
              m[c]     += 4 * U[Lt + (sb[p + i] - (value >> 2))];
              m[c + 1] += 4 * U[Rt + (sb[p + i] - (value >> 2))];
              value += (sb[ptr + i] | 0) - sb[p + i];
              c += 2;
            }
          }
        } else {
          if (feedSize) {
            p = 0;
            for (i = 0; i < feedSize; i++) {
              m[c]     += U[Lt + sb[p + i]];
              m[c + 1] += U[Rt + sb[p + i]];
              c += 2;
            }
          }
        }
      } else if (2 * inFrameCount == feedSize) {
        p = 0;
        i = 0;
        if (inFrameCount - 1 != 0) {
          for (i = 0; i < inFrameCount - 1; i++) {
            m[c]     += U[Lt + sb[p + i]];
            m[c + 1] += U[Rt + sb[p + i]];
            m[c + 2] += (T[Lt + sb[p + i]] + T[Lt + sb[p + i + 1]]) >> 1;
            m[c + 3] += (T[Rt + sb[p + i]] + T[Rt + sb[p + i + 1]]) >> 1;
            c += 4;
          }
        }
        m[c]     += U[Lt + sb[p + i]];
        m[c + 1] += U[Rt + sb[p + i]];
        m[c + 2] += U[Lt + sb[p + i]];
        m[c + 3] += U[Rt + sb[p + i]];
      } else if (2 * feedSize == inFrameCount) {
        if (feedSize) {
          p = 0;
          for (i = 0; i < feedSize; i++) {
            m[c]     += U[Lt + sb[p]];
            m[c + 1] += U[Rt + sb[p]];
            c += 2;
            p += 2;
          }
        }
      } else if (4 * inFrameCount == feedSize) {
        p = 0;
        i = 0;
        if (inFrameCount - 1 != 0) {
          for (i = 0; i < inFrameCount - 1; i++) {
            m[c]     += U[Lt + sb[p + i]];
            m[c + 1] += U[Rt + sb[p + i]];
            m[c + 2] += U[Lt + sb[p + i]];
            m[c + 3] += U[Rt + sb[p + i]];

            m[c + 4] += (T[Lt + sb[p + i]] + T[Lt + sb[p + i + 1]]) >> 1;
            m[c + 5] += (T[Rt + sb[p + i]] + T[Rt + sb[p + i + 1]]) >> 1;
            m[c + 6] += (T[Lt + sb[p + i]] + T[Lt + sb[p + i + 1]]) >> 1;
            m[c + 7] += (T[Rt + sb[p + i]] + T[Rt + sb[p + i + 1]]) >> 1;
            c += 8;
          }
        }
        m[c]     += U[Lt + sb[p + i]];
        m[c + 1] += U[Rt + sb[p + i]];
        m[c + 2] += U[Lt + sb[p + i]];
        m[c + 3] += U[Rt + sb[p + i]];

        m[c + 4] += U[Lt + sb[p + i]];
        m[c + 5] += U[Rt + sb[p + i]];
        m[c + 6] += U[Lt + sb[p + i]];
        m[c + 7] += U[Rt + sb[p + i]];
      } else {
        residualLength = -inFrameCount;
        if (feedSize) {
          p = 0;
          for (i = 0; i < feedSize; i++) {
            m[c]     += U[Lt + sb[p]];
            m[c + 1] += U[Rt + sb[p]];
            c += 2;

            for (residualLength += inFrameCount; residualLength > 0; ++p)
              residualLength -= feedSize;
          }
        }
      }
    }
  };

  P.mixBits12ConvertToStereo = function(srcBuf, inFrameCount, feedSize, mixBufStartIndex, leftAmpTable, rightAmpTable) {
    // mixBufCurCell = (uint16 *)(&_mixBuf[4 * mixBufStartIndex])
    var m = this._mixBuf16, c = 2 * mixBufStartIndex, sb = srcBuf, p;
    var T = this._t16, U = this._t16u, Lt = leftAmpTable.byteOffset >> 1, Rt = rightAmpTable.byteOffset >> 1;
    var xorFlag, residualLength, i;

    if (feedSize == inFrameCount) {
      if ((inFrameCount / 2) | 0) {
        p = 0;
        for (i = 0; i < ((inFrameCount / 2) | 0); i++) {
          m[c]     += U[Lt + lo12(sb, p)];
          m[c + 1] += U[Rt + lo12(sb, p)];
          m[c + 2] += U[Lt + hi12(sb, p)];
          m[c + 3] += U[Rt + hi12(sb, p)];
          p += 3;
          c += 4;
        }
      }
    } else if (2 * inFrameCount == feedSize) {
      p = 0;
      if (((inFrameCount / 2) | 0) - 1 != 0) {
        for (i = 0; i < ((inFrameCount / 2) | 0) - 1; i++) {
          m[c]     += U[Lt + lo12(sb, p)];
          m[c + 1] += U[Rt + lo12(sb, p)];

          m[c + 2] += (T[Lt + hi12(sb, p)]
                     + T[Lt + lo12(sb, p)]) >> 1;

          m[c + 3] += (T[Rt + hi12(sb, p)]
                     + T[Rt + lo12(sb, p)]) >> 1;

          m[c + 4] += U[Lt + hi12(sb, p)];
          m[c + 5] += U[Rt + hi12(sb, p)];

          m[c + 6] += (T[Lt + hi12(sb, p)] +
                       T[Lt + lo12(sb, p + 3)]) >> 1;

          m[c + 7] += (T[Rt + hi12(sb, p)] +
                       T[Rt + lo12(sb, p + 3)]) >> 1;

          p += 3;
          c += 8;
        }
      }
      m[c]     += U[Lt + lo12(sb, p)];
      m[c + 1] += U[Rt + lo12(sb, p)];

      m[c + 2] += (T[Lt + lo12(sb, p)]
                 + T[Lt + hi12(sb, p)]) >> 1;

      m[c + 3] += (T[Rt + lo12(sb, p)]
                 + T[Rt + hi12(sb, p)]) >> 1;

      m[c + 4] += U[Lt + hi12(sb, p)];
      m[c + 5] += U[Rt + hi12(sb, p)];
      m[c + 6] += U[Lt + hi12(sb, p)];
      m[c + 7] += U[Rt + hi12(sb, p)];
    } else if (2 * feedSize == inFrameCount) {
      if (feedSize) {
        p = 0;
        for (i = 0; i < feedSize; i++) {
          m[c]     += U[Lt + lo12(sb, p)];
          m[c + 1] += U[Rt + lo12(sb, p)];
          p += 3;
          c += 2;
        }
      }
    } else if (4 * inFrameCount == feedSize) {
      p = 0;
      if (((inFrameCount / 2) | 0) - 1 != 0) {
        for (i = 0; i < ((inFrameCount / 2) | 0) - 1; i++) {
          m[c]     += U[Lt + lo12(sb, p)];
          m[c + 1] += U[Rt + lo12(sb, p)];
          m[c + 2] += U[Lt + lo12(sb, p)];
          m[c + 3] += U[Rt + lo12(sb, p)];

          m[c + 4] += (T[Lt + hi12(sb, p)] + T[Lt + lo12(sb, p)]) >> 1;
          m[c + 5] += (T[Rt + hi12(sb, p)] + T[Rt + lo12(sb, p)]) >> 1;
          m[c + 6] += (T[Lt + hi12(sb, p)] + T[Lt + lo12(sb, p)]) >> 1;
          m[c + 7] += (T[Rt + hi12(sb, p)] + T[Rt + lo12(sb, p)]) >> 1;

          m[c + 8]  += U[Lt + hi12(sb, p)];
          m[c + 9]  += U[Rt + hi12(sb, p)];
          m[c + 10] += U[Lt + hi12(sb, p)];
          m[c + 11] += U[Rt + hi12(sb, p)];

          m[c + 12] += (T[Lt + hi12(sb, p)] +
                        T[Lt + lo12(sb, p + 3)]) >> 1;
          m[c + 13] += (T[Rt + hi12(sb, p)] +
                        T[Rt + lo12(sb, p + 3)]) >> 1;
          m[c + 14] += (T[Lt + hi12(sb, p)] +
                        T[Lt + lo12(sb, p + 3)]) >> 1;
          m[c + 15] += (T[Rt + hi12(sb, p)] +
                        T[Rt + lo12(sb, p + 3)]) >> 1;

          p += 3;
          c += 16;
        }
      }
      m[c]     += U[Lt + lo12(sb, p)];
      m[c + 1] += U[Rt + lo12(sb, p)];
      m[c + 2] += U[Lt + lo12(sb, p)];
      m[c + 3] += U[Rt + lo12(sb, p)];

      m[c + 4] += (T[Lt + lo12(sb, p)] + T[Lt + hi12(sb, p)]) >> 1;
      m[c + 5] += (T[Rt + lo12(sb, p)] + T[Rt + hi12(sb, p)]) >> 1;
      m[c + 6] += (T[Lt + lo12(sb, p)] + T[Lt + hi12(sb, p)]) >> 1;
      m[c + 7] += (T[Rt + lo12(sb, p)] + T[Rt + hi12(sb, p)]) >> 1;

      m[c + 8]  += U[Lt + hi12(sb, p)];
      m[c + 9]  += U[Rt + hi12(sb, p)];
      m[c + 10] += U[Lt + hi12(sb, p)];
      m[c + 11] += U[Rt + hi12(sb, p)];

      m[c + 12] += U[Lt + hi12(sb, p)];
      m[c + 13] += U[Rt + hi12(sb, p)];
      m[c + 14] += U[Lt + hi12(sb, p)];
      m[c + 15] += U[Rt + hi12(sb, p)];
    } else {
      xorFlag = 0;
      residualLength = -inFrameCount;
      if (feedSize) {
        p = 0;
        for (i = 0; i < feedSize; i++) {
          if (xorFlag) {
            m[c]     += U[Lt + hi12(sb, p)];
            m[c + 1] += U[Rt + hi12(sb, p)];
          } else {
            m[c]     += U[Lt + lo12(sb, p)];
            m[c + 1] += U[Rt + lo12(sb, p)];
          }

          residualLength += inFrameCount;
          while (residualLength > 0) {
            residualLength -= feedSize;
            xorFlag ^= 1;
            if (!xorFlag)
              p += 3;
          }

          c += 2;
        }
      }
    }
  };

  P.mixBits16ConvertToStereo = function(srcBuf, inFrameCount, feedSize, mixBufStartIndex, leftAmpTable, rightAmpTable) {
    // (sic) mixBufCurCell = (uint16 *)(&_mixBuf[2 * mixBufStartIndex])
    var m = this._mixBuf16, c = mixBufStartIndex, sb = srcBuf, q;
    var T = this._t16, U = this._t16u, Lt = leftAmpTable.byteOffset >> 1, Rt = rightAmpTable.byteOffset >> 1;
    var residualLength, i;

    if (feedSize == inFrameCount) {
      if (feedSize) {
        q = 0;
        for (i = 0; i < feedSize; i++) {
          m[c]     += U[Lt + idx16(sb, q + i)];
          m[c + 1] += U[Rt + idx16(sb, q + i)];
          c += 2;
        }
      }
    } else if (2 * inFrameCount == feedSize) {
      q = 0;
      i = 0;
      if (inFrameCount - 1 != 0) {
        for (i = 0; i < inFrameCount - 1; i++) {
          m[c]     += U[Lt + idx16(sb, q + i)];
          m[c + 1] += U[Rt + idx16(sb, q + i)];

          m[c + 2] += (T[Lt + idx16(sb, q + i)]
                     + T[Lt + idx16(sb, q + i + 1)]) >> 1;

          m[c + 3] += (T[Rt + idx16(sb, q + i)]
                     + T[Rt + idx16(sb, q + i + 1)]) >> 1;
          c += 4;
        }
      }
      m[c]     += U[Lt + idx16(sb, q + i)];
      m[c + 1] += U[Rt + idx16(sb, q + i)];
      m[c + 2] += U[Lt + idx16(sb, q + i)];
      m[c + 3] += U[Rt + idx16(sb, q + i)];
    } else if (2 * feedSize == inFrameCount) {
      if (feedSize) {
        q = 0;
        for (i = 0; i < feedSize; i++) {
          m[c]     += U[Lt + idx16(sb, q)];
          m[c + 1] += U[Rt + idx16(sb, q)];
          q += 2;
          c += 2;
        }
      }
    } else if (4 * inFrameCount == feedSize) {
      q = 0;
      i = 0;
      if (inFrameCount - 1 != 0) {
        for (i = 0; i < inFrameCount - 1; i++) {
          m[c]     += U[Lt + idx16(sb, q + i)];
          m[c + 1] += U[Rt + idx16(sb, q + i)];
          m[c + 2] += U[Lt + idx16(sb, q + i)];
          m[c + 3] += U[Rt + idx16(sb, q + i)];

          m[c + 4] += (T[Lt + idx16(sb, q + i)] + T[Lt + idx16(sb, q + i + 1)]) >> 1;
          m[c + 5] += (T[Rt + idx16(sb, q + i)] + T[Rt + idx16(sb, q + i + 1)]) >> 1;
          m[c + 6] += (T[Lt + idx16(sb, q + i)] + T[Lt + idx16(sb, q + i + 1)]) >> 1;
          m[c + 7] += (T[Rt + idx16(sb, q + i)] + T[Rt + idx16(sb, q + i + 1)]) >> 1;
          c += 8;
        }
      }
      m[c]     += U[Lt + idx16(sb, q + i)];
      m[c + 1] += U[Rt + idx16(sb, q + i)];
      m[c + 2] += U[Lt + idx16(sb, q + i)];
      m[c + 3] += U[Rt + idx16(sb, q + i)];

      m[c + 4] += U[Lt + idx16(sb, q + i)];
      m[c + 5] += U[Rt + idx16(sb, q + i)];
      m[c + 6] += U[Lt + idx16(sb, q + i)];
      m[c + 7] += U[Rt + idx16(sb, q + i)];
    } else {
      residualLength = -inFrameCount;
      if (feedSize) {
        q = 0;
        for (i = 0; i < feedSize; i++) {
          m[c]     += U[Lt + idx16(sb, q)];
          m[c + 1] += U[Rt + idx16(sb, q)];

          for (residualLength += inFrameCount; residualLength > 0; ++q)
            residualLength -= feedSize;

          c += 2;
        }
      }
    }
  };

  P.mixBits8Stereo = function(srcBuf, inFrameCount, feedSize, mixBufStartIndex, ampTable) {
    // mixBufCurCell = (uint16 *)(&_mixBuf[4 * mixBufStartIndex])
    var m = this._mixBuf16, c = 2 * mixBufStartIndex, sb = srcBuf, p;
    var T = this._t16, U = this._t16u, A = ampTable.byteOffset >> 1;
    var residualLength, i;

    if (feedSize == inFrameCount) {
      if (feedSize) {
        p = 0;
        for (i = 0; i < feedSize; i++) {
          m[c]     += U[A + sb[p]];
          m[c + 1] += U[A + sb[p + 1]];
          p += 2;
          c += 2;
        }
      }
    } else if (2 * inFrameCount == feedSize) {
      p = 0;
      if (inFrameCount - 1 != 0) {
        for (i = 0; i < inFrameCount - 1; i++) {
          m[c]     += U[A + sb[p]];
          m[c + 1] += U[A + sb[p + 1]];
          m[c + 2] += (T[A + sb[p]] + T[A + sb[p + 2]]) >> 1;
          m[c + 3] += (T[A + sb[p + 1]] + T[A + sb[p + 3]]) >> 1;
          c += 4;
          p += 2;
        }
      }
      m[c]     += U[A + sb[p]];
      m[c + 1] += U[A + sb[p + 1]];
      m[c + 2] += U[A + sb[p]];
      m[c + 3] += U[A + sb[p + 1]];
    } else if (2 * feedSize == inFrameCount) {
      if (feedSize) {
        p = 0;
        for (i = 0; i < feedSize; i++) {
          m[c]     += U[A + sb[p]];
          m[c + 1] += U[A + sb[p + 1]];
          p += 4;
          c += 2;
        }
      }
    } else if (4 * inFrameCount == feedSize) {
      p = 0;
      if (inFrameCount - 1 != 0) {
        for (i = 0; i < inFrameCount - 1; i++) {
          m[c]     += U[A + sb[p]];
          m[c + 1] += U[A + sb[p + 1]];
          m[c + 2] += U[A + sb[p]];
          m[c + 3] += U[A + sb[p + 1]];

          m[c + 4] += (T[A + sb[p]] + T[A + sb[p + 2]]) >> 1;
          m[c + 5] += (T[A + sb[p + 1]] + T[A + sb[p + 3]]) >> 1;
          m[c + 6] += (T[A + sb[p]] + T[A + sb[p + 2]]) >> 1;
          m[c + 7] += (T[A + sb[p + 1]] + T[A + sb[p + 3]]) >> 1;

          c += 8;
          p += 2;
        }
      }
      m[c]     += U[A + sb[p]];
      m[c + 1] += U[A + sb[p + 1]];
      m[c + 2] += U[A + sb[p]];
      m[c + 3] += U[A + sb[p + 1]];

      m[c + 4] += U[A + sb[p]];
      m[c + 5] += U[A + sb[p + 1]];
      m[c + 6] += U[A + sb[p]];
      m[c + 7] += U[A + sb[p + 1]];
    } else {
      residualLength = -inFrameCount;
      if (feedSize) {
        p = 0;
        for (i = 0; i < feedSize; i++) {
          m[c]     += U[A + sb[p]];
          m[c + 1] += U[A + sb[p + 1]];
          c += 2;
          for (residualLength += inFrameCount; residualLength >= 0; p += 2)
            residualLength -= feedSize;
        }
      }
    }
  };

  P.mixBits12Stereo = function(srcBuf, inFrameCount, feedSize, mixBufStartIndex, ampTable) {
    // mixBufCurCell = (uint16 *)(&_mixBuf[4 * mixBufStartIndex])
    var m = this._mixBuf16, c = 2 * mixBufStartIndex, sb = srcBuf, p;
    var T = this._t16, U = this._t16u, A = ampTable.byteOffset >> 1;
    var residualLength, i;

    if (feedSize == inFrameCount) {
      if (feedSize) {
        p = 0;

        for (i = 0; i < feedSize; i++) {
          m[c]     += U[A + lo12(sb, p)];
          m[c + 1] += U[A + hi12(sb, p)];

          p += 3;
          c += 2;
        }
      }
    } else if (2 * inFrameCount == feedSize) {
      p = 0;
      if (inFrameCount - 1 != 0) {
        for (i = 0; i < inFrameCount - 1; i++) {
          m[c]     += U[A + lo12(sb, p)];
          m[c + 1] += U[A + hi12(sb, p)];
          m[c + 2] += (T[A + lo12(sb, p)]
                     + T[A + lo12(sb, p + 3)]) >> 1;
          m[c + 3] += (T[A + hi12(sb, p)]
                     + T[A + hi12(sb, p + 3)]) >> 1;

          p += 3;
          c += 4;
        }
      }
      m[c]     += U[A + lo12(sb, p)];
      m[c + 1] += U[A + hi12(sb, p)];
      m[c + 2] += U[A + lo12(sb, p)];
      m[c + 3] += U[A + hi12(sb, p)];
    } else if (2 * feedSize == inFrameCount) {
      if (feedSize) {
        p = 0;

        for (i = 0; i < feedSize; i++) {
          m[c]     += U[A + lo12(sb, p)];
          m[c + 1] += U[A + hi12(sb, p)];

          p += 6;
          c += 2;
        }
      }
    } else if (4 * inFrameCount == feedSize) {
      p = 0;
      if (inFrameCount - 1 != 0) {
        for (i = 0; i < inFrameCount - 1; i++) {
          m[c]     += U[A + lo12(sb, p)];
          m[c + 1] += U[A + hi12(sb, p)];
          m[c + 2] += U[A + lo12(sb, p)];
          m[c + 3] += U[A + hi12(sb, p)];

          m[c + 4] += (T[A + lo12(sb, p)] + T[A + lo12(sb, p + 3)]) >> 1;
          m[c + 5] += (T[A + hi12(sb, p)] + T[A + hi12(sb, p + 3)]) >> 1;
          m[c + 6] += (T[A + lo12(sb, p)] + T[A + lo12(sb, p + 3)]) >> 1;
          m[c + 7] += (T[A + hi12(sb, p)] + T[A + hi12(sb, p + 3)]) >> 1;

          p += 3;
          c += 8;
        }
      }
      m[c]     += U[A + lo12(sb, p)];
      m[c + 1] += U[A + hi12(sb, p)];
      m[c + 2] += U[A + lo12(sb, p)];
      m[c + 3] += U[A + hi12(sb, p)];

      m[c + 4] += U[A + lo12(sb, p)];
      m[c + 5] += U[A + hi12(sb, p)];
      m[c + 6] += U[A + lo12(sb, p)];
      m[c + 7] += U[A + hi12(sb, p)];
    } else {
      residualLength = -inFrameCount;
      if (feedSize) {
        p = 0;

        for (i = 0; i < feedSize; i++) {
          m[c]     += U[A + lo12(sb, p)];
          m[c + 1] += U[A + hi12(sb, p)];

          c += 2;
          for (residualLength += inFrameCount; residualLength >= 0; p += 3)
            residualLength -= feedSize;
        }
      }
    }
  };

  P.mixBits16Stereo = function(srcBuf, inFrameCount, feedSize, mixBufStartIndex, ampTable) {
    // mixBufCurCell = (uint16 *)(&_mixBuf[4 * mixBufStartIndex])
    var m = this._mixBuf16, c = 2 * mixBufStartIndex, sb = srcBuf, q;
    var U = this._t16u, A = ampTable.byteOffset >> 1;
    var residualLength, i;

    if (feedSize == inFrameCount) {
      if (feedSize) {
        q = 0;

        for (i = 0; i < feedSize; i++) {
          m[c]     += U[A + idx16(sb, q)];
          m[c + 1] += U[A + idx16(sb, q + 1)];
          q += 2;
          c += 2;
        }
      }
    } else if (2 * inFrameCount == feedSize) {
      q = 0;

      if (inFrameCount - 1 != 0) {
        for (i = 0; i < inFrameCount - 1; i++) {
          m[c]     += U[A + idx16(sb, q)];
          m[c + 1] += U[A + idx16(sb, q + 1)];
          m[c + 2] += U[A + idx16(sb, q)];
          m[c + 3] += U[A + idx16(sb, q + 1)];

          c += 4;
          q += 2;
        }
      }
      m[c]     += U[A + idx16(sb, q)];
      m[c + 1] += U[A + idx16(sb, q + 1)];
      m[c + 2] += U[A + idx16(sb, q)];
      m[c + 3] += U[A + idx16(sb, q + 1)];
    } else if (2 * feedSize == inFrameCount) {
      if (feedSize) {
        q = 0;
        for (i = 0; i < feedSize; i++) {
          m[c]     += U[A + idx16(sb, q)];
          m[c + 1] += U[A + idx16(sb, q + 1)];
          c += 2;
          q += 4;
        }
      }
    } else if (4 * inFrameCount == feedSize) {
      q = 0;

      if (inFrameCount - 1 != 0) {
        for (i = 0; i < inFrameCount - 1; i++) {
          m[c]     += U[A + idx16(sb, q)];
          m[c + 1] += U[A + idx16(sb, q + 1)];
          m[c + 2] += U[A + idx16(sb, q)];
          m[c + 3] += U[A + idx16(sb, q + 1)];

          m[c + 4] += U[A + idx16(sb, q)];
          m[c + 5] += U[A + idx16(sb, q + 1)];
          m[c + 6] += U[A + idx16(sb, q)];
          m[c + 7] += U[A + idx16(sb, q + 1)];

          c += 8;
          q += 2;
        }
      }
      m[c]     += U[A + idx16(sb, q)];
      m[c + 1] += U[A + idx16(sb, q + 1)];
      m[c + 2] += U[A + idx16(sb, q)];
      m[c + 3] += U[A + idx16(sb, q + 1)];

      m[c + 4] += U[A + idx16(sb, q)];
      m[c + 5] += U[A + idx16(sb, q + 1)];
      m[c + 6] += U[A + idx16(sb, q)];
      m[c + 7] += U[A + idx16(sb, q + 1)];
    } else {
      residualLength = -inFrameCount;
      if (feedSize) {
        q = 0;
        for (i = 0; i < feedSize; i++) {
          // (sic: the original never advances mixBufCurCell here)
          m[c]     += U[A + idx16(sb, q)];
          m[c + 1] += U[A + idx16(sb, q + 1)];

          for (residualLength += inFrameCount; residualLength >= 0; q += 2)
            residualLength -= feedSize;
        }
      }
    }
  };
})();
