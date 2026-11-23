/*
 * SCUMM v7 -- Full Throttle, The Dig -- ported from ScummVM's resource.cpp
 * (ScummEngine_v7::readIndexBlock, readMAXS, readGlobalObjects). v7 is the
 * v6 engine with these replaced (applyVersion chain 7: 6, then 7). Its
 * files are <game>.LA0, the index, and <game>.LA1, the rooms, not XOR-ed.
 */
(function() {
  "use strict";

  var s = ScummVM.engines.SCUMM;

  s.defineVersion("7", {
    generateFilename: function(room) {
      var res = this._res.types["room"], disk = room > 0 ? res.roomno[room] : 0;
      return this._game + ".la" + disk;
    },

    // ANAM: the names of the iMUSE Digital sounds, 9 bytes each
    readIndexBlock: function(file, blocktype, itemsize) {
      var t = this, MKID_BE = ScummVM.system.MKID_BE, num, i;
      if (blocktype == MKID_BE("ANAM")) {
        num = file.readUI16();
        t._audioNames = [];
        for (i = 0; i < num; i++) t._audioNames.push(file.readString(9).replace(/\0.*$/, ""));
        return;
      }
      t._baseMethods.readIndexBlock.call(t, file, blocktype, itemsize);
    },

    // resource.cpp ScummEngine_v7::readMAXS: two 50-byte version strings,
    // then the counts in another order than v6's
    readMAXS: function(file, itemsize) {
      var n = this._nums;
      this._engineVersionString = file.readString(50).replace(/\0.*$/, "");
      this._dataFileVersionString = file.readString(50).replace(/\0.*$/, "");
      n.variables = file.readUI16();
      n.bit_variables = file.readUI16();
      file.readUI16();
      n.global_objects = file.readUI16();
      n.local_objects = file.readUI16();
      n.new_names = file.readUI16();
      n.verbs = file.readUI16();
      n.fl_object = file.readUI16();
      n.inventory = file.readUI16();
      n.array = file.readUI16();
      n.rooms = file.readUI16();
      n.scripts = file.readUI16();
      n.sounds = file.readUI16();
      n.charsets = file.readUI16();
      n.costumes = file.readUI16();
      n.global_scripts = 2000;
      // NUM_SHADOW_PALETTE (8) palettes of 256
      n.shadow_pallete_size = 8 * 256;
      n.images = 0;
      n.actors = 30;
      this._objectRoomTable = [];
      this._arrays = {};
    },

    // vars.cpp ScummEngine_v7::setupScummVars: v7 numbers its variables
    // afresh, so none of v5's or v6's are kept
    setupScummVars: function() {
      var v = {
        mouse_x: 1, mouse_y: 2, virt_mouse_x: 3, virt_mouse_y: 4,
        room_width: 5, room_height: 6, camera_pos_x: 7, camera_pos_y: 8,
        override: 9, room: 10, room_resource: 11, talk_actor: 12, have_msg: 13,
        timer: 14, timer_total: 15,
        timedate_year: 16, timedate_month: 17, timedate_day: 18,
        timedate_hour: 19, timedate_minute: 20, timedate_second: 21,
        leftbtn_down: 22, rightbtn_down: 23, leftbtn_hold: 24, rightbtn_hold: 25,
        memory_performance: 26, video_performance: 27, game_loaded: 29,
        v6_emsspace: 32, voice_mode: 33, random_nr: 34, new_room: 35,
        walkto_obj: 36, num_global_objs: 37,
        camera_dest_x: 38, camera_dest_y: 39, camera_followed_actor: 40,
        scroll_script: 50, entry_script: 51, entry_script2: 52,
        exit_script: 53, exit_script2: 54, verb_script: 55,
        sentence_script: 56, inventory_script: 57,
        cutscene_start_script: 58, cutscene_end_script: 59,
        pre_saveload_script: 60, post_saveload_script: 61,
        cutsceneexit_key: 62, restart_key: 63, pause_key: 64,
        mainmenu_key: 65, version_key: 66, talkstop_key: 67, keypress: 118,
        timer_next: 97, tmr_1: 98, tmr_2: 99, tmr_3: 100,
        camera_min_x: 101, camera_max_x: 102, camera_min_y: 103, camera_max_y: 104,
        camera_threshold_x: 105, camera_threshold_y: 106,
        camera_speed_x: 107, camera_speed_y: 108,
        camera_accel_x: 109, camera_accel_y: 110,
        ego: 111, cursorstate: 112, userput: 113, default_talk_delay: 114,
        charinc: 115, debugmode: 116, fade_delay: 117,
        videoname: 123, string2draw: 130, customscaletable: 131,
        blast_above_text: 133, music_bundle_loaded: 135, voice_bundle_loaded: 136
      };
      if (this._game == "ft") v.charset_mask = 119;
      this._vars = v;
    },

    // vars.cpp ScummEngine_v7::resetScummVars
    resetScummVars: function() {
      var t = this;
      t._baseMethods.resetScummVars.call(t);
      // (v5's puts Monkey Island's light in var 74; here it is the game's)
      t._scummVars[74] = 0;
      t.scummVar("v6_emsspace", 10000);
      t.scummVar("num_global_objs", t._nums.global_objects - 1);
      t.scummVar("default_talk_delay", 60);
      // scumm.cpp syncSoundSettings: voice and text (1), as ScummVM with
      // subtitles on
      t.scummVar("voice_mode", 1);
    },

    // object.cpp resetRoomObject, v7: the code header has the number, the
    // parent and its state; the position and size are in the image header
    resetRoomObject: function(od, room, searchptr) {
      var t = this, MKID_BE = ScummVM.system.MKID_BE, c, im;
      if (!searchptr) searchptr = room.newAbsoluteStream(0);
      c = t.findResourceData(MKID_BE("CDHD"), searchptr.newAbsoluteStream(od.OBCDoffset));
      if (!c) { error("Room " + t._roomResource + " missing CDHD blocks(s)"); return; }
      od.flags = t._gdi.dbAllowMaskOr;
      c.readUI32();
      od.obj_nr = c.readUI16();
      od.parent = c.readUI8();
      od.parentstate = c.readUI8();
      od.x_pos = od.y_pos = od.width = od.height = od.actordir = 0;
      if (od.OBIMoffset) {
        im = t.findResourceData(MKID_BE("IMHD"), searchptr.newAbsoluteStream(od.OBIMoffset));
        if (im) {
          im.seek(8);
          od.x_pos = im.readSI16();
          od.y_pos = im.readSI16();
          od.width = im.readUI16();
          od.height = im.readUI16();
          im.seek(3);
          od.actordir = im.readUI8();
        }
      }
      od.fl_object_index = 0;
    },

    // resource.cpp ScummEngine_v7::readGlobalObjects: the states, the rooms
    // and the classes, each a table of its own; no owners
    readGlobalObjects: function(file) {
      var t = this, num = file.readUI16(), i;
      for (i = 0; i < num; i++) t._objectStateTable[i] = file.readUI8();
      for (i = 0; i < num; i++) t._objectRoomTable[i] = file.readUI8();
      for (i = 0; i < num; i++) t._objectOwnerTable[i] = 0xFF;
      for (i = 0; i < num; i++) t._classData[i] = file.readUI32();
    }
  });
})();
