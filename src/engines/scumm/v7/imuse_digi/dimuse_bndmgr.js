/*
 * iMUSE Digital bundle manager (ScummVM engines/scumm/imuse_digi/
 * dimuse_bndmgr.h and dimuse_bndmgr.cpp): BundleDirCache keeps the
 * directories of the .bun files read so far; BundleMgr reads one sound out of
 * a bundle, decompressing its 0x2000-byte blocks with s.DiMUSECodecs.
 *
 * Bundle files come from vm.openBundleFile(name) (name as ScummVM opens it,
 * e.g. "digmusic.bun", "voxdisk1.bun"), which returns null when the file is
 * not available, or a file object with at least:
 *   seek(pos)  move to the absolute byte position pos
 *   pos()      the current byte position
 *   read(n)    the next n bytes (fewer at the end of the file) as a
 *              Uint8Array, advancing the position
 * Every read here is preceded by a seek, so several BundleMgrs may share one
 * file object. s.DiMUSEByteFile(bytes) implements it over a Uint8Array.
 */
(function() {
  "use strict";

  var s = ScummVM.engines.SCUMM, D = s.DiMUSE;

  var SEEK_SET = 0, SEEK_END = 2;

  // A bundle file held whole in memory
  function DiMUSEByteFile(bytes) {
    this._bytes = bytes;
    this._pos = 0;
  }
  DiMUSEByteFile.prototype.size = function() { return this._bytes.length; };
  DiMUSEByteFile.prototype.seek = function(pos) { this._pos = Math.max(0, Math.min(pos, this._bytes.length)); };
  DiMUSEByteFile.prototype.pos = function() { return this._pos; };
  DiMUSEByteFile.prototype.read = function(n) {
    var start = this._pos, end = Math.min(start + n, this._bytes.length);
    this._pos = end;
    return this._bytes.subarray(start, end);
  };
  s.DiMUSEByteFile = DiMUSEByteFile;

  // ScummFile's readUint32BE / readByte over the interface above (0 at EOF)
  function readUint32BE(file) {
    var b = file.read(4);
    return b.length == 4 ? s.READ_BE_UINT32(b, 0) : 0;
  }
  function readInt32BE(file) {
    return readUint32BE(file) | 0;
  }
  function readByte(file) {
    var b = file.read(1);
    return b.length ? b[0] : 0;
  }

  // scumm_stricmp, as the qsort/bsearch comparator on file names
  function scumm_stricmp(a, b) {
    var i, ca, cb, n = Math.max(a.length, b.length);
    for (i = 0; i < n; i++) {
      ca = i < a.length ? a.charCodeAt(i) : 0;
      cb = i < b.length ? b.charCodeAt(i) : 0;
      if (ca >= 65 && ca <= 90) ca += 32;
      if (cb >= 65 && cb <= 90) cb += 32;
      if (ca != cb) return ca - cb;
    }
    return 0;
  }

  // bsearch over an IndexNode table sorted with scumm_stricmp
  function findIndexNode(indexTable, numFiles, filename) {
    var lo = 0, hi = numFiles - 1, mid, cmp;
    while (lo <= hi) {
      mid = (lo + hi) >> 1;
      cmp = scumm_stricmp(filename, indexTable[mid].filename);
      if (cmp == 0) return indexTable[mid];
      if (cmp < 0) hi = mid - 1;
      else lo = mid + 1;
    }
    return null;
  }

  function openFile(vm, filename) {
    return (vm && vm.openBundleFile) ? vm.openBundleFile(filename) : null;
  }

  // BundleDirCache

  function BundleDirCache(vm) {
    this._vm = vm;
    this._bundleDirCache = [];
    for (var fileId = 0; fileId < 4; fileId++) {
      this._bundleDirCache.push({
        fileName: "",
        bundleTable: null, // [{filename, offset, size}] (AudioTable)
        numFiles: 0,
        isCompressed: false,
        indexTable: null // [{filename, index}] (IndexNode)
      });
    }
  }

  var C = BundleDirCache.prototype;

  C.getTable = function(slot) {
    return this._bundleDirCache[slot].bundleTable;
  };

  C.getNumFiles = function(slot) {
    return this._bundleDirCache[slot].numFiles;
  };

  C.getIndexTable = function(slot) {
    return this._bundleDirCache[slot].indexTable;
  };

  C.isSndDataExtComp = function(slot) {
    return this._bundleDirCache[slot].isCompressed;
  };

  C.matchFile = function(filename) {
    var tag, offset;
    var found = false;
    var freeSlot = -1;
    var fileId;
    var file, cache, i, name, c, z2, entry;

    for (fileId = 0; fileId < this._bundleDirCache.length; fileId++) {
      if ((this._bundleDirCache[fileId].bundleTable == null) && (freeSlot == -1)) {
        freeSlot = fileId;
      }
      if (scumm_stricmp(filename, this._bundleDirCache[fileId].fileName) == 0) {
        found = true;
        break;
      }
    }

    if (!found) {
      file = openFile(this._vm, filename);
      if (!file) {
        log("iMUSE Digital: BundleDirCache::matchFile() Can't open bundle file: " + filename);
        return -1;
      }

      if (freeSlot == -1) {
        log("iMUSE Digital: BundleDirCache::matchFile() Can't find free slot for file bundle dir cache");
        return -1;
      }

      cache = this._bundleDirCache[freeSlot];
      file.seek(0);
      tag = readUint32BE(file);
      if (tag == s.MKTAG('L', 'B', '2', '3'))
        cache.isCompressed = true;
      offset = readUint32BE(file);

      cache.fileName = String(filename).substring(0, 19);
      cache.numFiles = readInt32BE(file);
      cache.bundleTable = [];

      file.seek(offset);

      cache.indexTable = [];

      for (i = 0; i < cache.numFiles; i++) {
        entry = {filename: "", offset: 0, size: 0};

        if (tag == s.MKTAG('L', 'B', '2', '3')) {
          entry.filename = s.dimuseCString(file.read(24), 0, 24);
        } else {
          name = "";
          for (z2 = 0; z2 < 8; z2++)
            if ((c = readByte(file)) != 0)
              name += String.fromCharCode(c);
          name += ".";
          for (z2 = 0; z2 < 4; z2++)
            if ((c = readByte(file)) != 0)
              name += String.fromCharCode(c);

          entry.filename = name.substring(0, 23);
        }
        entry.offset = readInt32BE(file);
        entry.size = readInt32BE(file);
        cache.bundleTable.push(entry);
        cache.indexTable.push({filename: entry.filename.substring(0, 23), index: i});
      }
      cache.indexTable.sort(function(a, b) { return scumm_stricmp(a.filename, b.filename); });
      return freeSlot;
    } else {
      return fileId;
    }
  };

  // BundleMgr

  function BundleMgr(vm, cache) {
    this._vm = vm;
    this._cache = cache;
    this._bundleTable = null;
    this._indexTable = null;
    this._compTable = null; // [{offset, size, codec}] (CompTable)
    this._numFiles = 0;
    this._numCompItems = 0;
    this._lastBlockDecompressedSize = 0;
    this._curSampleId = -1;
    this._curDecompressedFilePos = 0;
    this._fileBundleId = -1;
    this._file = null; // null while not open (ScummFile::isOpen())
    this._compTableLoaded = false;
    this._isUncompressed = false;
    this._compOutputBuff = new Uint8Array(D.DIMUSE_BUN_CHUNK_SIZE);
    this._compInputBuff = null;
    this._outputSize = 0;
    this._lastBlock = 0;
  }

  var P = BundleMgr.prototype;

  // getFile(filename, int32 &offset, int32 &size): out.offset, out.size
  P.getFile = function(filename, out) {
    var found = findIndexNode(this._indexTable, this._numFiles, String(filename).substring(0, 23));
    if (found) {
      this._file.seek(this._bundleTable[found.index].offset);
      out.offset = this._bundleTable[found.index].offset;
      out.size = this._bundleTable[found.index].size;
      return this._file;
    }

    return null;
  };

  // open(filename, bool &isCompressed, errorFlag): out.isCompressed
  P.open = function(filename, out, errorFlag) {
    if (this._file)
      return true;

    var file = openFile(this._vm, filename);
    if (!file) {
      log("iMUSE Digital: BundleMgr::open() Can't open bundle file: " + filename);
      return false;
    }

    var slot = this._cache.matchFile(filename);
    if (slot == -1)
      return false;
    if (out) out.isCompressed = this._cache.isSndDataExtComp(slot);
    this._numFiles = this._cache.getNumFiles(slot);
    this._bundleTable = this._cache.getTable(slot);
    this._indexTable = this._cache.getIndexTable(slot);
    if (!this._numFiles || !this._bundleTable) {
      log("iMUSE Digital: BundleMgr::open() Empty bundle file: " + filename);
      return false;
    }
    this._file = file;
    this._compTableLoaded = false;
    this._isUncompressed = false;
    this._outputSize = 0;
    this._lastBlockDecompressedSize = 0;
    this._curDecompressedFilePos = 0;
    this._lastBlock = -1;

    return true;
  };

  P.close = function() {
    if (this._file) {
      this._file = null; // (not closed: the object may be shared)
      this._bundleTable = null;
      this._numFiles = 0;
      this._numCompItems = 0;
      this._lastBlockDecompressedSize = 0;
      this._curDecompressedFilePos = 0;
      this._compTableLoaded = false;
      this._isUncompressed = false;
      this._lastBlock = -1;
      this._outputSize = 0;
      this._curSampleId = -1;
      this._compTable = null;
      this._compInputBuff = null;
    }
  };

  P.loadCompTable = function(index) {
    var file = this._file, tag, i, maxSize;

    file.seek(this._bundleTable[index].offset);
    tag = readUint32BE(file);

    if (tag == s.MKTAG('i', 'M', 'U', 'S')) {
      this._isUncompressed = true;
      return true;
    }

    this._numCompItems = readInt32BE(file);
    file.seek(file.pos() + 4);
    this._lastBlockDecompressedSize = readInt32BE(file);
    if (tag != s.MKTAG('C', 'O', 'M', 'P') || this._numCompItems <= 0) {
      log("iMUSE Digital: BundleMgr::loadCompTable() Compressed sound " + index + " (offset " + this._bundleTable[index].offset + ") invalid");
      return false;
    }

    this._compTable = [];
    maxSize = 0;
    for (i = 0; i < this._numCompItems; i++) {
      this._compTable.push({
        offset: readInt32BE(file),
        size: readInt32BE(file),
        codec: readInt32BE(file)
      });
      file.seek(file.pos() + 4);
      if (this._compTable[i].size > maxSize)
        maxSize = this._compTable[i].size;
    }
    // CMI hack: one more byte at the end of input buffer
    this._compInputBuff = new Uint8Array(maxSize + 1);

    return true;
  };

  P.seekFile = function(offset, mode) {
    // We don't actually seek the file, but instead try to find that the specified offset exists
    // within the decompressed blocks, and save that offset in _curDecompressedFilePos
    var result = 0, destBlock;
    switch (mode) {
    case SEEK_END:
      if (this._isUncompressed) {
        result = offset + this._bundleTable[this._curSampleId].size;
      } else {
        result = offset + ((this._numCompItems - 1) * D.DIMUSE_BUN_CHUNK_SIZE) + this._lastBlockDecompressedSize;
      }
      this._curDecompressedFilePos = result;
      break;
    case SEEK_SET:
    default:
      if (this._isUncompressed) {
        result = offset;
        this._curDecompressedFilePos = result;
      } else {
        destBlock = ((offset / D.DIMUSE_BUN_CHUNK_SIZE) | 0) + (offset % D.DIMUSE_BUN_CHUNK_SIZE != 0 ? 1 : 0);
        if (destBlock <= this._numCompItems) {
          result = offset;
          this._curDecompressedFilePos = result;
        }
      }
      break;
    }
    return result;
  };

  // readFile(name, size, byte **comp_final, header_outside): out.compFinal
  P.readFile = function(name, size, out, headerOutside) {
    var final_size = 0;
    var file = this._file;

    out.compFinal = null;

    if (!file) {
      log("iMUSE Digital: BundleMgr::readFile() File is not open");
      return 0;
    }

    // Find the sound in the bundle
    var found = findIndexNode(this._indexTable, this._numFiles, String(name).substring(0, 23));

    if (found) {
      var i, finalSize, outputSize, data, compFinal, blocksFinalSize, entry;
      var skip, firstBlock, lastBlock;
      var headerSize = 0;
      var CHUNK = D.DIMUSE_BUN_CHUNK_SIZE;

      if (this._curSampleId == -1)
        this._curSampleId = found.index;

      if (this._curSampleId != found.index) {
        log("iMUSE Digital: BundleMgr::readFile() " + name + " is not the sound this bundle was opened for");
        return 0;
      }

      if (!this._compTableLoaded) {
        this._compTableLoaded = this.loadCompTable(found.index);
        if (!this._compTableLoaded)
          return 0;
      }

      if (this._isUncompressed) {
        file.seek(this._bundleTable[found.index].offset + this._curDecompressedFilePos + headerSize);
        compFinal = out.compFinal = new Uint8Array(size);
        data = file.read(size);
        compFinal.set(data);
        this._curDecompressedFilePos += size;
        return size;
      }

      firstBlock = ((this._curDecompressedFilePos + headerSize) / CHUNK) | 0;
      lastBlock = ((this._curDecompressedFilePos + headerSize + size - 1) / CHUNK) | 0;

      // Clip last_block by the total number of blocks (= "comp items")
      if ((lastBlock >= this._numCompItems) && (this._numCompItems > 0))
        lastBlock = this._numCompItems - 1;

      blocksFinalSize = CHUNK * (1 + lastBlock - firstBlock);
      if (blocksFinalSize <= 0) {
        // (the C++ asserts on the malloc of a non-positive size)
        log("iMUSE Digital: BundleMgr::readFile() read past the end of " + name);
        return 0;
      }
      compFinal = out.compFinal = new Uint8Array(blocksFinalSize);
      finalSize = 0;

      skip = (this._curDecompressedFilePos + headerSize) % CHUNK; // Excess length after the last block

      for (i = firstBlock; i <= lastBlock; i++) {
        if (this._lastBlock != i) {
          entry = this._compTable[i];
          // CMI hack: one more zero byte at the end of input buffer
          this._compInputBuff[entry.size] = 0;
          file.seek(this._bundleTable[found.index].offset + entry.offset);
          data = file.read(entry.size);
          this._compInputBuff.set(data);
          this._outputSize = s.DiMUSECodecs.decompressCodec(entry.codec, this._compInputBuff, this._compOutputBuff, entry.size);

          if (this._outputSize > CHUNK) {
            log("iMUSE Digital: BundleMgr::readFile() _outputSize: " + this._outputSize);
            this._lastBlock = -1;
            return 0;
          }
          this._lastBlock = i;
        }

        outputSize = this._outputSize;

        if (headerOutside) {
          outputSize -= skip;
        } else {
          if ((headerSize != 0) && (skip >= headerSize))
            outputSize -= skip;
        }

        if ((outputSize + skip) > CHUNK) // workaround
          outputSize -= (outputSize + skip) - CHUNK;

        if (outputSize > size)
          outputSize = size;

        if (outputSize < 0 || finalSize + outputSize > blocksFinalSize) {
          log("iMUSE Digital: BundleMgr::readFile() bad block size in " + name);
          break;
        }

        compFinal.set(this._compOutputBuff.subarray(skip, skip + outputSize), finalSize);
        finalSize += outputSize;

        size -= outputSize;
        if (size == 0)
          break;

        skip = 0;
      }
      this._curDecompressedFilePos += finalSize;

      return finalSize;
    }

    return final_size;
  };

  // gameId: "comi" or "dig"
  P.isExtCompBun = function(gameId) {
    var isExtComp = false, o1 = {isCompressed: false}, o2 = {isCompressed: false}, o3, o4;
    if (gameId == "comi") {
      o3 = {isCompressed: false};
      o4 = {isCompressed: false};
      this.open("voxdisk1.bun", o1); this.close();
      this.open("voxdisk2.bun", o2); this.close();
      this.open("musdisk1.bun", o3); this.close();
      this.open("musdisk2.bun", o4); this.close();

      isExtComp = o1.isCompressed || o2.isCompressed || o3.isCompressed || o4.isCompressed;
    } else {
      this.open("digvoice.bun", o1); this.close();
      this.open("digmusic.bun", o2); this.close();
      isExtComp = o1.isCompressed || o2.isCompressed;
    }

    return isExtComp;
  };

  s.BundleDirCache = BundleDirCache;
  s.BundleMgr = BundleMgr;
})();
