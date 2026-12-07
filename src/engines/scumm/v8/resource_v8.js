/*
 * SCUMM v8 -- The Curse of Monkey Island -- its files, index and rooms,
 * ported from ScummVM's resource.cpp, room.cpp, object.cpp, boxes.cpp and
 * vars.cpp (the ScummEngine_v8 parts and the `_game.version == 8` branches).
 * v8 is v7 with these replaced (applyVersion chain 8: 6, 7, then 8).
 *
 * What changes from v7:
 *   - the index (COMI.LA0) counts in 32 bits, and has a directory of the
 *     rooms' scripts (DRSC) as well as of the rooms;
 *   - the rooms are on two discs, COMI.LA1 and COMI.LA2, each with its own
 *     table of where its rooms are (LOFF); the table is read again whenever
 *     the other disc is opened;
 *   - a room (LFLF) holds its pictures and boxes in ROOM and its code --
 *     entry and exit scripts, local scripts, objects' code -- in RMSC, a
 *     resource of its own;
 *   - headers are 32-bit, and an object's image is known by its name, which
 *     the index maps to the object's number.
 */
(function() {
  "use strict";

  var s = ScummVM.engines.SCUMM,
      _system = ScummVM.system,
      MKID_BE = _system.MKID_BE;

  var RES_INVALID_OFFSET = 0xFFFFFFFF;

  function cString(str) { return str.replace(/\0.*$/, ""); }

  s.defineVersion("8", {
    // --- the index ---------------------------------------------------------

    // resource.cpp readIndexFile: as v7's, but each directory's count is
    // 32 bits
    readIndexFile: function() {
      var t = this, file, blocktype, itemsize, pos;
      t.closeRoom();
      t.openRoom(0);
      file = t._file;
      file.reset();
      while (true) {
        blocktype = file.readUI32(true);
        itemsize = file.readUI32(true);
        if (file.eof()) break;
        pos = file.offset;
        switch (blocktype) {
        case MKID_BE("DOBJ"): t._nums.global_objects = file.readUI32(); break;
        case MKID_BE("DROO"): t._nums.rooms = file.readUI32(); break;
        case MKID_BE("DSCR"): t._nums.scripts = file.readUI32(); break;
        case MKID_BE("DCOS"): t._nums.costumes = file.readUI32(); break;
        case MKID_BE("DSOU"): t._nums.sounds = file.readUI32(); break;
        }
        file.seek(pos + itemsize - 8, true);
      }
      file.reset();
      while (true) {
        blocktype = file.readUI32(true);
        itemsize = file.readUI32(true);
        if (file.eof()) break;
        pos = file.offset;
        t.readIndexBlock(file, blocktype, itemsize);
        // whatever the block's reader took, the next block is where it says
        file.seek(pos + itemsize - 8, true);
      }
      t.closeRoom();
    },

    // resource.cpp ScummEngine_v7::readIndexBlock: DRSC, the directory of
    // the rooms' scripts. The room names (RNAM) are not wanted.
    readIndexBlock: function(file, blocktype, itemsize) {
      var t = this;
      if (blocktype == MKID_BE("DRSC")) { t.readResTypeList(file, "room_script"); return; }
      if (blocktype == MKID_BE("RNAM")) return;
      t._baseMethods.readIndexBlock.call(t, file, blocktype, itemsize);
    },

    // resource.cpp readResTypeList: the count is 32 bits in v8
    readResTypeList: function(file, type) {
      var t = this, res = t._res.types[type], num = file.readUI32(), i;
      if (num != res.num) log("readResTypeList: " + type + " has " + num + ", not " + res.num);
      res.num = num;
      for (i = 0; i < num; i++) res.roomno[i] = file.readUI8();
      for (i = 0; i < num; i++) res.roomoffs[i] = file.readUI32();
    },

    // resource.cpp ScummEngine_v8::readMAXS
    readMAXS: function(file, itemsize) {
      var n = this._nums;
      this._engineVersionString = cString(file.readString(50));
      this._dataFileVersionString = cString(file.readString(50));
      n.variables = file.readUI32();       // 1500
      n.bit_variables = file.readUI32();   // 2048
      file.readUI32();                     // 40
      n.scripts = file.readUI32();         // 458
      n.sounds = file.readUI32();          // 789
      n.charsets = file.readUI32();        // 1
      n.costumes = file.readUI32();        // 446
      n.rooms = file.readUI32();           // 95
      file.readUI32();                     // 80
      n.global_objects = file.readUI32();  // 1401
      file.readUI32();                     // 60
      n.local_objects = file.readUI32();   // 200
      n.new_names = file.readUI32();       // 100
      n.fl_object = file.readUI32();       // 128
      n.inventory = file.readUI32();       // 80
      n.array = file.readUI32();           // 200
      n.verbs = file.readUI32();           // 50
      n.global_scripts = 2000;
      // NUM_SHADOW_PALETTE (8) palettes of 256
      n.shadow_pallete_size = 8 * 256;
      n.images = 0;
      n.actors = 80;
      this._objectRoomTable = [];
      this._arrays = {};
    },

    // resource.cpp allocateArrays: the rooms' scripts are a resource type
    allocateArrays: function() {
      var t = this;
      t._baseMethods.allocateArrays.call(t);
      t._res.allocResTypeData("room_script", MKID_BE("RMSC"), t._nums.rooms, "room script", 1);
    },

    // resource.cpp ScummEngine_v8::readGlobalObjects: each object's name,
    // state, room and classes together. The names are how a room's object
    // images say whose they are (getObjectIdFromOBIM).
    readGlobalObjects: function(file) {
      var t = this, num = file.readUI32(), i, name;
      t._objectIDMap = {};
      for (i = 0; i < num; i++) {
        name = cString(file.readString(40));
        if (!(name in t._objectIDMap)) t._objectIDMap[name] = i;
        t._objectStateTable[i] = file.readUI8();
        t._objectRoomTable[i] = file.readUI8();
        t._classData[i] = file.readUI32();
        t._objectOwnerTable[i] = 0xFF;
      }
    },

    // --- the discs -----------------------------------------------------------

    // resource.cpp openRoom: a room's offset is known while its disc's file
    // is the one open; opening the other disc forgets them all and reads
    // that disc's table instead
    openRoom: function(room) {
      var t = this, res = t._res.types["room"], diskNumber, filename;
      if (t._lastLoadedRoom == room) return;
      t._lastLoadedRoom = room;
      debug(3, "loading room " + room);
      if (room == -1) {
        t.deleteRoomOffsets();
        return;
      }
      diskNumber = room ? res.roomno[room] : 0;
      if (room && res.roomoffs[room] == RES_INVALID_OFFSET) {
        t.deleteRoomOffsets();
        t._fileOffset = 0;
        return;
      }
      if (room && res.roomoffs[room]) {
        t._fileOffset = res.roomoffs[room];
        return;
      }
      filename = t.generateFilename(room);
      if (room > 0) t.scummVar("currentdisk", diskNumber);
      if (!(filename in t._filenames)) {
        error("Room " + room + " is on disc " + diskNumber + ", " + filename.toUpperCase() + ", which the archive has not got");
        return;
      }
      t.openResourceFile(filename);
      if (room == 0) return;
      t.deleteRoomOffsets();
      t.readRoomsOffsets();
      t._fileOffset = res.roomoffs[room];
      if (t._fileOffset == 8) error("Room " + room + " not in " + filename);
    },

    // resource.cpp readRoomsOffsets: the open disc's LOFF table
    readRoomsOffsets: function() {
      var t = this, res = t._res.types["room"], file = t._file, num, room, offset;
      file.seek(16, true);
      num = file.readUI8();
      while (num--) {
        room = file.readUI8();
        offset = file.readUI32();
        if (res.roomoffs[room] != RES_INVALID_OFFSET) res.roomoffs[room] = offset;
      }
      file.reset();
    },

    // resource.cpp deleteRoomOffsets
    deleteRoomOffsets: function() {
      var res = this._res && this._res.types["room"], i;
      if (!res) return;
      for (i = 0; i < res.num; i++)
        if (res.roomoffs[i] != RES_INVALID_OFFSET) res.roomoffs[i] = 0;
    },

    closeRoom: function() {
      if (this._lastLoadedRoom != -1) {
        this._lastLoadedRoom = -1;
        this.deleteRoomOffsets();
      }
    },

    // --- a room --------------------------------------------------------------

    // room.cpp setupRoomSubBlocks, v8: the size, object count and see-through
    // colour from RMHD; the picture is the room's own first image; entry,
    // exit and local scripts come from the room's scripts, RMSC
    setupRoomSubBlocks: function() {
      var t = this, roomptr, scriptsptr, rmhd, ptr, searchptr, id, size;

      t._gfx = {ENCD: 0, EXCD: 0, EPAL: 0, CLUT: 0, PALS: 0};
      roomptr = t.getResourceAddress("room", t._roomResource);
      scriptsptr = t.getRoomScriptsAddress();
      if (!roomptr || !scriptsptr) error("Room " + t._roomResource + ": data not found");

      rmhd = t.findResourceData(MKID_BE("RMHD"), roomptr);
      rmhd.readUI32();                         // version
      t._roomWidth = rmhd.readUI32();
      t._roomHeight = rmhd.readUI32();
      t._numObjectsInRoom = rmhd.readUI32() & 0xFF;
      t._numZBuffer = rmhd.readUI32();
      t._gdi.transparentColor = rmhd.readUI32() & 0xFF;

      t._gfx["IM00"] = t.getObjectImage(roomptr, 1);

      ptr = t.findResource(MKID_BE("EXCD"), scriptsptr);
      if (ptr) t._gfx["EXCD"] = ptr;
      ptr = t.findResource(MKID_BE("ENCD"), scriptsptr);
      if (ptr) t._gfx["ENCD"] = ptr;

      // local scripts: numbered from 2000, in a dword, the code after it
      searchptr = scriptsptr.newRelativeStream(8);
      while (searchptr.findNext(MKID_BE("LSCR"))) {
        id = searchptr.readUI32();
        searchptr.seek(-4 - 4);
        size = searchptr.readUI32(true);
        t._localScriptOffsets[id - t._nums.global_scripts] = searchptr.offset + 4;
        searchptr.seek(size - 8);
      }

      ptr = t.findResource(MKID_BE("PALS"), roomptr);
      if (ptr) t._gfx["PALS"] = ptr;
    },

    // object.cpp getObjectImage, v8: an image (OBIM, or the room itself)
    // has an IMAG holding a WRAP, whose OFFS says where each state's
    // picture starts
    // (The offsets count from the OFFS block, which the port's findResource
    // would cut off on its own, so the picture is found within the WRAP.)
    getObjectImage: function(ptr, state) {
      var t = this, wrap, pos, size, offs, at;
      ptr = t.findResource(MKID_BE("IMAG"), ptr);
      if (!ptr) return null;
      wrap = t.findResource(MKID_BE("WRAP"), ptr);
      if (!wrap) return null;
      for (pos = 8; pos + 8 <= wrap.length; pos += size) {
        at = wrap.newAbsoluteStream(pos);
        if (at.readUI32(true) == MKID_BE("OFFS")) break;
        size = at.readUI32(true);
        if (size < 8) return null;
      }
      if (pos + 8 > wrap.length) return null;
      offs = wrap.newAbsoluteStream(pos + 4 + 4 * state).readUI32();
      if (!offs) return null;
      at = wrap.newAbsoluteStream(pos + offs + 4);
      return wrap.newStream(pos + offs, at.readUI32(true));
    },

    // object.cpp resetRoomObjects: the objects' code in RMSC, their
    // images in ROOM
    resetRoomObjects: function() {
      var t = this, room, rootptr, searchptr, i, j, od, cdhd, obimId;
      room = t.getResourceAddress("room", t._roomResource);
      if (!t._numObjectsInRoom) return;
      rootptr = t.getRoomScriptsAddress();
      searchptr = rootptr.newRelativeStream(8);
      for (i = 0; i < t._numObjectsInRoom; i++) {
        od = t._objs[t.findLocalObjectSlot()];
        if (!searchptr.findNext(MKID_BE("OBCD"))) { error("Room " + t._roomResource + " missing object code block(s)"); break; }
        od.OBCDoffset = searchptr.offset - 8;
        cdhd = t.findResourceData(MKID_BE("CDHD"), searchptr.newRelativeStream(-8));
        od.obj_nr = t.readHeaderObjId(cdhd);
      }
      searchptr = room.newRelativeStream(8);
      for (i = 0; i < t._numObjectsInRoom; i++) {
        if (!searchptr.findNext(MKID_BE("OBIM"))) { error("Room " + t._roomResource + " missing image block(s)"); break; }
        obimId = t.getObjectIdFromOBIM(searchptr);
        for (j = 1; j < t._nums.local_objects; j++)
          if (t._objs[j].obj_nr == obimId) t._objs[j].OBIMoffset = searchptr.offset - 8;
      }
      for (i = 1; i < t._nums.local_objects; i++)
        if (t._objs[i].obj_nr && !t._objs[i].fl_object_index)
          t.resetRoomObject(t._objs[i], room);
    },

    // object.cpp resetRoomObject, v8: number, parent and its state from
    // the code header; place, size and facing from the image header
    resetRoomObject: function(od, room, searchptr) {
      var t = this, c, im, version, flags;
      if (!searchptr) searchptr = t.getRoomScriptsAddress().newAbsoluteStream(0);
      c = t.findResourceData(MKID_BE("CDHD"), searchptr.newAbsoluteStream(od.OBCDoffset));
      if (!c) { error("Room " + t._roomResource + " missing CDHD blocks(s)"); return; }
      od.flags = t._gdi.dbAllowMaskOr;
      c.readUI32();
      od.obj_nr = c.readUI16();
      od.parent = c.readUI8();
      od.parentstate = c.readUI8();
      od.x_pos = od.y_pos = od.width = od.height = od.actordir = 0;
      if (od.OBIMoffset) {
        im = t.findResourceData(MKID_BE("IMHD"), room.newAbsoluteStream(od.OBIMoffset));
        if (im) {
          im.seek(32 + 8);                   // name, two unknowns
          version = im.readUI32();
          im.readUI32();                     // image_count
          od.x_pos = im.readSI32();
          od.y_pos = im.readSI32();
          od.width = im.readUI32();
          od.height = im.readUI32();
          // an angle does not fit in a byte: kept as one of the 8 directions
          od.actordir = _system.toSimpleDir(im.readUI32());
          flags = im.readUI32();
          if (version == 801) od.flags = ((flags & 0xFF) & 16) == 0 ? t._gdi.dbAllowMaskOr : 0;
        }
      }
      od.fl_object_index = 0;
    },

    // object.cpp ScummEngine_v8::getObjectIdFromOBIM: the image header
    // names its object; the index's names say which number that is
    getObjectIdFromOBIM: function(obim) {
      var t = this, imhd = t.findResourceData(MKID_BE("IMHD"), obim.newRelativeStream(-8)), id;
      id = t._objectIDMap[cString(imhd.readString(32))];
      return id === undefined ? 0 : id;
    },

    // boxes.cpp, v8: 32-bit counts and corners, and a box's scale given
    // as a slot or a fixed scale. The port's boxes keep a slot as old
    // versions do, 0x8000 | (slot - 1).
    loadBoxes: function(roomptr) {
      var t = this, boxd, boxm, ptr, n, i, slot, scale, s1, y1, s2, y2;
      t._scaleSlots = [];
      t._boxes = [];
      t._boxMatrix = [];
      boxd = t.findResourceData(MKID_BE("BOXD"), roomptr);
      if (boxd) {
        n = boxd.readUI32();
        for (i = 0; i < n; i++) {
          t._boxes[i] = {
            ulx: boxd.readSI32(), uly: boxd.readSI32(),
            urx: boxd.readSI32(), ury: boxd.readSI32(),
            lrx: boxd.readSI32(), lry: boxd.readSI32(),
            llx: boxd.readSI32(), lly: boxd.readSI32(),
            mask: boxd.readUI32() & 0xFF, flags: boxd.readUI32() & 0xFF
          };
          slot = boxd.readUI32();
          scale = boxd.readUI32();
          boxd.readUI32();                   // 52 bytes a box (SIZEOF_BOX_V8)
          t._boxes[i].scale = slot ? 0x8000 | (slot - 1) : scale;
        }
      }
      ptr = t.findResource(MKID_BE("BOXM"), roomptr);
      boxm = t.findResourceData(MKID_BE("BOXM"), roomptr);
      if (boxm) {
        n = t.getResourceDataSize(ptr);
        for (i = 0; i < n; i++) t._boxMatrix[i] = boxm.readUI8();
      }
      // room.cpp: four scale slots of 32-bit scale, y, scale, y
      ptr = t.findResourceData(MKID_BE("SCAL"), roomptr);
      if (ptr) {
        for (i = 1; i < 5; i++) {
          s1 = ptr.readUI32(); y1 = ptr.readUI32();
          s2 = ptr.readUI32(); y2 = ptr.readUI32();
          if (s1 || y1 || s2 || y2) t.setScaleSlot(i, 0, y1, s1, 0, y2, s2);
        }
      }
    },

    // --- variables -----------------------------------------------------------

    // vars.cpp ScummEngine_v8::setupScummVars: numbered afresh again
    setupScummVars: function() {
      this._vars = {
        room_width: 1, room_height: 2, mouse_x: 3, mouse_y: 4,
        virt_mouse_x: 5, virt_mouse_y: 6, cursorstate: 7, userput: 8,
        camera_pos_x: 9, camera_pos_y: 10, camera_dest_x: 11, camera_dest_y: 12,
        camera_followed_actor: 13, talk_actor: 14, have_msg: 15,
        leftbtn_down: 16, rightbtn_down: 17, leftbtn_hold: 18, rightbtn_hold: 19,
        timedate_year: 24, timedate_month: 25, timedate_day: 26,
        timedate_hour: 27, timedate_minute: 28, timedate_second: 29,
        override: 30, room: 31, new_room: 32, walkto_obj: 33, timer: 34,
        voice_mode: 39, game_loaded: 40, language: 41, currentdisk: 42,
        music_bundle_loaded: 45, voice_bundle_loaded: 46,
        scroll_script: 50, entry_script: 51, entry_script2: 52,
        exit_script: 53, exit_script2: 54, verb_script: 55,
        sentence_script: 56, inventory_script: 57,
        cutscene_start_script: 58, cutscene_end_script: 59,
        cutsceneexit_key: 62, pause_key: 64, mainmenu_key: 65,
        version_key: 66, talkstop_key: 67,
        customscaletable: 111, timer_next: 112, tmr_1: 113, tmr_2: 114, tmr_3: 115,
        camera_min_x: 116, camera_max_x: 117, camera_min_y: 118, camera_max_y: 119,
        camera_speed_x: 120, camera_speed_y: 121, camera_accel_x: 122, camera_accel_y: 123,
        camera_threshold_x: 124, camera_threshold_y: 125,
        ego: 126, default_talk_delay: 128, charinc: 129, debugmode: 130,
        keypress: 132, blast_above_text: 133, sync: 134,
        saveload_page: 175, object_label_flag: 176
      };
    },

    // vars.cpp ScummEngine_v8::resetScummVars: v7's without its EMS space
    // and object count; the first disc in, and English
    resetScummVars: function() {
      var t = this;
      t._baseMethods.resetScummVars.call(t);
      t._scummVars[74] = 0;
      t.scummVar("default_talk_delay", 60);
      // voice and text, as ScummVM with subtitles on
      t.scummVar("voice_mode", 1);
      t.scummVar("currentdisk", 1);
      t.scummVar("language", 0);
    }
  });
})();
