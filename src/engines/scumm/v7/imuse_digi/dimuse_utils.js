/*
 * iMUSE Digital utilities (ScummVM engines/scumm/imuse_digi/dimuse_utils.cpp):
 * IMuseDigital methods for the track and stream zone lists and a few
 * number helpers.
 *
 * JS signatures (C++ pointer-to-pointer and reference params go through a
 * holder/out object):
 *
 *   addTrackToList(listHolder, listPtr_Item)            -> 0 | -5
 *   removeTrackFromList(listHolder, listPtr_Item)       -> 0 | -3 | -5
 *   addStreamZoneToList(listHolder, listPtr_Item)       -> 0 | -5
 *   removeStreamZoneFromList(listHolder, listPtr_Item)  -> 0 | -3 | -5
 *     listHolder.list is the list head (C++ *listPtr), read and written:
 *       var h = {list: this._trackList};
 *       this.addTrackToList(h, track);
 *       this._trackList = h.list;
 *
 *   clampNumber(value, minValue, maxValue)              -> int
 *   clampTuning(value, minValue, maxValue)              -> int
 *
 *   checkHookId(sampleHookId, out)                      -> 0 | -1
 *     C++ checkHookId(int &trackHookId, int sampleHookId); trackHookId is
 *     read and written, so the caller passes it in and reads it back:
 *       var out = {trackHookId: trackPtr.jumpHook};
 *       var r = this.checkHookId(hookId, out);
 *       trackPtr.jumpHook = out.trackHookId;
 */
(function() {
  "use strict";

  var s = ScummVM.engines.SCUMM;
  var P = s.IMuseDigital.prototype;

  P.addTrackToList = function(listHolder, listPtr_Item) {
    // [0] is ->prev, [1] is ->next
    if (!listPtr_Item || listPtr_Item.prev || listPtr_Item.next) {
      return -5;
    } else {
      // Set item's next element to the list
      listPtr_Item.next = listHolder.list || null;

      if (listHolder.list) {
        // If the list is empty, use this item as the list
        listHolder.list.prev = listPtr_Item;
      }

      // Set the previous element of the item as null,
      // effectively making the item the first element of the list
      listPtr_Item.prev = null;

      // Update the list with the new data
      listHolder.list = listPtr_Item;
    }
    return 0;
  };

  P.removeTrackFromList = function(listHolder, listPtr_Item) {
    var currentTrack = listHolder.list;
    var nextTrack;
    if (listPtr_Item && currentTrack) {
      do {
        if (currentTrack === listPtr_Item)
          break;
        currentTrack = currentTrack.next;
      } while (currentTrack);

      if (currentTrack) {
        nextTrack = listPtr_Item.next;

        if (nextTrack)
          nextTrack.prev = listPtr_Item.prev;

        if (listPtr_Item.prev) {
          listPtr_Item.prev.next = listPtr_Item.next;
        } else {
          listHolder.list = listPtr_Item.next;
        }

        listPtr_Item.prev = null;
        listPtr_Item.next = null;
        return 0;
      } else {
        return -3;
      }
    } else {
      return -5;
    }
  };

  P.addStreamZoneToList = function(listHolder, listPtr_Item) {
    if (!listPtr_Item || listPtr_Item.prev || listPtr_Item.next) {
      return -5;
    } else {
      // Set item's next element to the list
      listPtr_Item.next = listHolder.list || null;

      if (listHolder.list) {
        // If the list is empty, use this item as the list
        listHolder.list.prev = listPtr_Item;
      }

      // Set the previous element of the item as null,
      // effectively making the item the first element of the list
      listPtr_Item.prev = null;

      // Update the list with the new data
      listHolder.list = listPtr_Item;
    }
    return 0;
  };

  P.removeStreamZoneFromList = function(listHolder, listPtr_Item) {
    var currentStrZone = listHolder.list;
    var nextStrZone;
    if (listPtr_Item && currentStrZone) {
      do {
        if (currentStrZone === listPtr_Item)
          break;
        currentStrZone = currentStrZone.next;
      } while (currentStrZone);

      if (currentStrZone) {
        nextStrZone = listPtr_Item.next;

        if (nextStrZone)
          nextStrZone.prev = listPtr_Item.prev;

        if (listPtr_Item.prev) {
          listPtr_Item.prev.next = listPtr_Item.next;
        } else {
          listHolder.list = listPtr_Item.next;
        }

        listPtr_Item.prev = null;
        listPtr_Item.next = null;
        return 0;
      } else {
        return -3;
      }
    } else {
      return -5;
    }
  };

  P.clampNumber = function(value, minValue, maxValue) {
    if (value < minValue)
      return minValue;

    if (value > maxValue)
      return maxValue;

    return value;
  };

  P.clampTuning = function(value, minValue, maxValue) {
    // C++ evaluates 12 * (x + 11) / 12 left to right, i.e. x + 11; kept as is
    if (minValue > value) {
      value += Math.trunc(12 * ((minValue - value) + 11) / 12);
    }

    if (maxValue < value) {
      value -= Math.trunc(12 * ((value - maxValue) + 11) / 12);
    }

    return value;
  };

  // C++ checkHookId(int &trackHookId, int sampleHookId): out.trackHookId in and out
  P.checkHookId = function(sampleHookId, out) {
    if (sampleHookId) {
      if (out.trackHookId == sampleHookId) {
        out.trackHookId = 0;
        return 0;
      } else {
        return -1;
      }
    } else if (out.trackHookId == 128) {
      out.trackHookId = 0;
      return -1;
    } else {
      return 0;
    }
  };
})();
