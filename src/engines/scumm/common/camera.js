/*
 * Camera, ported from ScummVM's engines/scumm/camera.cpp.
 *
 * Rooms are wider than the 320px screen, so the view scrolls. camera.cur is
 * where the view is now, camera.dest where it is heading; moveCamera() closes
 * the gap 8 pixels (one strip) a frame. In follow mode the camera watches the
 * actor and retargets itself once the actor crosses a trigger strip.
 */
(function() {
  var _system = ScummVM.system,
      s = ScummVM.engines.SCUMM;

  s.setCameraAtEx = function(at) {
    var t = this, camera = t._camera;
    camera.mode = "normal";
    camera.cur.x = at;
    t.setCameraAt(at, 0);
    camera.movingToActor = false;
    t._fullRedraw = true;
  };

  s.setCameraAt = function(pos_x, pos_y) {
    var t = this, camera = t._camera;
    if(t._version >= 7) return setCameraAtV7(t, pos_x, pos_y);

    // A jump of more than half a screen is a cut, not a pan, so snap even
    // while following an actor.
    if(camera.mode != "follow_actor" ||
       Math.abs(pos_x - camera.cur.x) > (t._screenWidth / 2))
      camera.cur.x = pos_x;

    camera.dest.x = pos_x;

    if(camera.cur.x < t.scummVar("camera_min_x")) camera.cur.x = t.scummVar("camera_min_x");
    if(camera.cur.x > t.scummVar("camera_max_x")) camera.cur.x = t.scummVar("camera_max_x");

    if(t.scummVar("scroll_script")) {
      t.scummVar("camera_pos_x", camera.cur.x);
      t.runScript(t.scummVar("scroll_script"), 0, 0, 0);
    }

    // Text is drawn at a fixed screen position, so scrolling has to drop it.
    if(camera.cur.x != camera.last.x && t._charsetHasMask)
      t.stopTalk();
  };

  s.setCameraFollows = function(a, setCamera) {
    var t = this, i, j, camera = t._camera;
    if(!a) return;
    if(t._version >= 7) return setCameraFollowsV7(t, a);
    camera.mode = "follow_actor";
    camera.follows = a.number;

    if(!a.isInCurrentRoom()) {
      t.startScene(a.room, 0, 0);
      camera.mode = "follow_actor";
      camera.cur.x = a.getPos().x;
      t.setCameraAt(camera.cur.x, 0);
    }

    i = Math.floor(a.getPos().x / 8) - t._screenStartStrip;

    if(i < camera.leftTrigger || i > camera.rightTrigger || setCamera == true)
      t.setCameraAt(a.getPos().x, 0);

    for(j = 1; j < t._actors.length; j++) {
      if(t._actors[j].isInCurrentRoom())
        t._actors[j].needRedraw = true;
    }
    t.runInventoryScript(0);
  };

  s.panCameraTo = function(x, y) {
    var camera = this._camera;
    if(this._version >= 7) {
      camera.follows = 0;
      this.scummVar("camera_dest_x", camera.dest.x = x);
      this.scummVar("camera_dest_y", camera.dest.y = y);
      return;
    }
    camera.dest.x = x;
    camera.mode = "panning";
    camera.movingToActor = false;
  };

  /* One frame of camera movement, ported from ScummEngine::moveCamera. */
  s.moveCamera = function() {
    var t = this, camera = t._camera, pos = camera.cur.x, i, a,
        minX = t.scummVar("camera_min_x"), maxX = t.scummVar("camera_max_x"),
        snapToX = t._version < 7 && !!t.scummVar("camera_fast_x");
    if(t._version >= 7) return moveCameraV7(t);

    // The camera only ever sits on a strip boundary.
    camera.cur.x &= 0xFFF8;

    if(camera.cur.x < minX) {
      camera.cur.x = snapToX ? minX : camera.cur.x + 8;
      t.cameraMoved();
      return;
    }

    if(camera.cur.x > maxX) {
      camera.cur.x = snapToX ? maxX : camera.cur.x - 8;
      t.cameraMoved();
      return;
    }

    if(camera.mode == "follow_actor") {
      a = t.getActor(camera.follows);
      if(a) {
        i = Math.floor(a.getPos().x / 8) - t._screenStartStrip;

        // The actor has wandered into the margin, so start chasing them.
        if(i < camera.leftTrigger || i > camera.rightTrigger) {
          if(snapToX) {
            if(i > 40 - 5) camera.dest.x = a.getPos().x + 80;
            if(i < 5)      camera.dest.x = a.getPos().x - 80;
          } else {
            camera.movingToActor = true;
          }
        }
      }
    }

    if(camera.movingToActor) {
      a = t.getActor(camera.follows);
      if(a) camera.dest.x = a.getPos().x;
    }

    if(camera.dest.x < minX) camera.dest.x = minX;
    if(camera.dest.x > maxX) camera.dest.x = maxX;

    if(snapToX) {
      camera.cur.x = camera.dest.x;
    } else {
      if(camera.cur.x < camera.dest.x) camera.cur.x += 8;
      if(camera.cur.x > camera.dest.x) camera.cur.x -= 8;
    }

    if(camera.movingToActor && a &&
       Math.floor(camera.cur.x / 8) == Math.floor(a.getPos().x / 8))
      camera.movingToActor = false;

    t.cameraMoved();

    if(t.scummVar("scroll_script") && pos != camera.cur.x) {
      t.scummVar("camera_pos_x", camera.cur.x);
      t.runScript(t.scummVar("scroll_script"), 0, 0, 0);
    }
  };

  s.cameraMoved = function() {
    var t = this, camera = t._camera, screenLeft, oldStart = t._screenStartStrip,
        oldLeft = t._virtscreens[0].xstart, oldTop = t._screenTop;

    if(t._version >= 7) {
      clampCameraPos(t, camera.cur);
    } else if(camera.cur.x < (t._screenWidth / 2)) {
      camera.cur.x = Math.floor(t._screenWidth / 2);
    } else if(camera.cur.x > t._roomWidth - (t._screenWidth / 2)) {
      camera.cur.x = t._roomWidth - Math.floor(t._screenWidth / 2);
    }

    t._screenStartStrip = Math.floor(camera.cur.x / 8) - Math.floor(t._gdi.numStrips / 2);
    t._screenEndStrip = t._screenStartStrip + t._gdi.numStrips - 1;
    t._screenTop = camera.cur.y - Math.floor(t._screenHeight / 2);
    // v7 scrolls a pixel at a time: the screen shows the buffer from xstart
    // on, one strip more drawn than fits (the Gdi's numStrips) for the part
    // strip at the right
    screenLeft = t._version >= 7 ? camera.cur.x - Math.floor(t._screenWidth / 2) : t._screenStartStrip * 8;
    t._virtscreens[0].xstart = screenLeft;

    // ScummVM repaints from redrawBGAreas by comparing camera.last; ours
    // repaints the whole strip range, so just ask for it when the view moved.
    if(t._screenStartStrip != oldStart || screenLeft != oldLeft || t._screenTop != oldTop) {
      t._bgNeedsRedraw = true;
      for(var i = 1; i < t._actors.length; i++)
        if(t._actors[i].isInCurrentRoom()) t._actors[i].needRedraw = true;
    }
    // camera.last is updated at the end of the frame (scumm.js), as in
    // scumm.cpp -- setting it here hid the move from redrawBGAreas and
    // displayDialog, so speech stayed on screen while the room scrolled
  };

  s.actorFollowCamera = function(act) {
    var t = this, camera = t._camera, old = camera.follows;
    t.setCameraFollows(t.getActor(act));
    if(camera.follows != old)
      t.runInventoryScript(0);
    camera.movingToActor = false;
  };

  /* --- v7's camera (camera.cpp ScummEngine_v7): it has a y, follows its
     actor within thresholds, and speeds up and slows down by the
     scripts' speed and acceleration variables --------------------------- */

  function clampCameraPos(t, pt) {
    pt.x = Math.max(t.scummVar("camera_min_x"), Math.min(t.scummVar("camera_max_x"), pt.x));
    pt.y = Math.max(t.scummVar("camera_min_y"), Math.min(t.scummVar("camera_max_y"), pt.y));
  }
  // (short) in the C++
  function i16(v) { v &= 0xFFFF; return v >= 0x8000 ? v - 0x10000 : v; }

  function setCameraAtV7(t, pos_x, pos_y) {
    var camera = t._camera, oldX = camera.cur.x, oldY = camera.cur.y;
    camera.cur.x = pos_x;
    camera.cur.y = pos_y;
    clampCameraPos(t, camera.cur);
    camera.dest.x = camera.cur.x;
    camera.dest.y = camera.cur.y;
    if(camera.cur.x != oldX || camera.cur.y != oldY) {
      if(t.scummVar("scroll_script")) {
        t.scummVar("camera_pos_x", camera.cur.x);
        t.scummVar("camera_pos_y", camera.cur.y);
        t.runScript(t.scummVar("scroll_script"), 0, 0, 0);
      }
    }
  }

  function setCameraFollowsV7(t, a) {
    var camera = t._camera, oldfollow = camera.follows, ax, ay;
    camera.follows = a.number;
    if(!a.isInCurrentRoom()) t.startScene(a.room, 0, 0);
    ax = Math.abs(a.getPos().x - camera.cur.x);
    ay = Math.abs(a.getPos().y - camera.cur.y);
    if(ax > t.scummVar("camera_threshold_x") || ay > t.scummVar("camera_threshold_y") ||
       ax > t._screenWidth / 2 || ay > t._screenHeight / 2)
      setCameraAtV7(t, a.getPos().x, a.getPos().y);
    if(a.number != oldfollow) t.runInventoryScript(0);
  }

  function moveCameraV7(t) {
    var camera = t._camera, oldX = camera.cur.x, oldY = camera.cur.y, a = null,
        speedX, speedY;

    if(camera.follows) {
      a = t.getActor(camera.follows);
      if(a && (Math.abs(camera.cur.x - a.getPos().x) > t.scummVar("camera_threshold_x") ||
               Math.abs(camera.cur.y - a.getPos().y) > t.scummVar("camera_threshold_y"))) {
        camera.movingToActor = true;
        if(t.scummVar("camera_threshold_x") == 0) camera.cur.x = a.getPos().x;
        if(t.scummVar("camera_threshold_y") == 0) camera.cur.y = a.getPos().y;
        clampCameraPos(t, camera.cur);
      }
    } else {
      camera.movingToActor = false;
    }

    if(camera.movingToActor && a) {
      t.scummVar("camera_dest_x", camera.dest.x = a.getPos().x);
      t.scummVar("camera_dest_y", camera.dest.y = a.getPos().y);
    }

    clampCameraPos(t, camera.dest);

    speedX = i16(t.scummVar("camera_speed_x"));
    speedY = i16(t.scummVar("camera_speed_y"));
    if(camera.cur.x < camera.dest.x) {
      camera.cur.x += speedX;
      if(camera.cur.x > camera.dest.x) camera.cur.x = camera.dest.x;
    }
    if(camera.cur.x > camera.dest.x) {
      camera.cur.x -= speedX;
      if(camera.cur.x < camera.dest.x) camera.cur.x = camera.dest.x;
    }
    if(camera.cur.y < camera.dest.y) {
      camera.cur.y += speedY;
      if(camera.cur.y > camera.dest.y) camera.cur.y = camera.dest.y;
    }
    if(camera.cur.y > camera.dest.y) {
      camera.cur.y -= speedY;
      if(camera.cur.y < camera.dest.y) camera.cur.y = camera.dest.y;
    }

    if(camera.cur.x == camera.dest.x && camera.cur.y == camera.dest.y) {
      camera.movingToActor = false;
      camera.accel.x = camera.accel.y = 0;
      t.scummVar("camera_speed_x", 0);
      t.scummVar("camera_speed_y", 0);
    } else {
      camera.accel.x = i16(camera.accel.x + i16(t.scummVar("camera_accel_x")));
      camera.accel.y = i16(camera.accel.y + i16(t.scummVar("camera_accel_y")));
      speedX = t.scummVar("camera_speed_x") + Math.trunc(camera.accel.x / 100);
      speedY = t.scummVar("camera_speed_y") + Math.trunc(camera.accel.y / 100);
      t.scummVar("camera_speed_x", speedX > 8 ? 8 : speedX);
      t.scummVar("camera_speed_y", speedY > 8 ? 8 : speedY);
    }

    t.cameraMoved();

    if(t._game != "ft") {
      t.scummVar("camera_pos_x", camera.cur.x);
      t.scummVar("camera_pos_y", camera.cur.y);
      t.scummVar("camera_dest_x", camera.dest.x);
      t.scummVar("camera_dest_y", camera.dest.y);
      t.scummVar("camera_followed_actor", camera.follows);
    }

    if(camera.cur.x != oldX || camera.cur.y != oldY) {
      if(t._game == "ft") {
        t.scummVar("camera_pos_x", camera.cur.x);
        t.scummVar("camera_pos_y", camera.cur.y);
      }
      if(t.scummVar("scroll_script"))
        t.runScript(t.scummVar("scroll_script"), 0, 0, 0);
    }
  }

}());
