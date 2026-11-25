(function() {
  "use strict";
  var s = ScummVM.engines.SCUMM, C = s.InsaneConst, P = s.Insane.prototype;

  P.enemyBenHandler = function(actor1, actor2, probability) {
    var retval, tmp;

    retval = this.processMouse();

    // Joystick support is skipped

    retval |= this.processKeyboard();

    tmp = this._enemyState[C.EN_BEN][0] - 160;
    if (tmp < -160)
      tmp = -160;

    if (tmp > 160)
      tmp = 160;

    this._actor[actor1].cursorX = tmp;

    this.smush_warpMouse(this._enemyState[C.EN_BEN][0], this._enemyState[C.EN_BEN][1], -1);

    return (retval & 3);
  };

  P.turnBen = function(controllable) {
    var buttons;

    switch (this._currSceneId) {
    case 21:
    case 25:
    case 3:
    case 13:
      if (this._actor[0].damage < this._actor[0].maxdamage) {
        this._actor[0].lost = false;
      } else {
        if (!this._actor[0].lost && !this._actor[1].lost) {
          this._actor[0].lost = true;
          this._actor[0].act[2].state = 36;
          this._actor[0].act[1].state = 36;
          this._actor[0].act[1].room = 0;
          this._actor[0].act[0].state = 36;
          this._actor[0].act[0].room = 0;

          if (this.smlayer_isSoundRunning(95))
            this.smlayer_stopSound(95);
        }
      }
      buttons = 0;
      if (!this._actor[0].lost && controllable) {
        buttons = this.actionBen();
        if (this._currSceneId === 13)
          buttons &= 2;
        if (this._currEnemy === C.EN_TORQUE)
          buttons = 0;
      }
      this.actor01Reaction(buttons);
      this.actor02Reaction(buttons);
      this.actor03Reaction(buttons);
      this.actor00Reaction(buttons);
      break;
    case 17:
      this.mineChooseRoad(this.processBenOnRoad(false));
      break;
    default:
      if (this._actor[0].damage < this._actor[0].maxdamage) {
        this._actor[0].lost = false;
      } else {
        if (!this._actor[0].lost && !this._actor[1].lost) {
          this.queueSceneSwitch(10, 0, "wr2_ben.san", 64, 0, 0, 0);
          this._actor[0].lost = true;
          this._actor[0].act[2].state = 36;
          this._actor[0].act[2].room = 0;
          this._actor[0].act[0].state = 36;
          this._actor[0].act[0].room = 0;
          this._actor[0].act[1].state = 36;
          this._actor[0].act[1].room = 0;
          this.mineChooseRoad(0);
          return;
        }
      }

      if (!this._actor[0].lost && controllable)
        this.mineChooseRoad(this.processBenOnRoad(true));
      else
        this.mineChooseRoad(0);
      break;
    }
  };

  P.actionBen = function() {
    var buttons, tmp;
    var doDamage = false;
    var sound = 95;

    if (this._actor[0].enemyHandler !== -1)
      buttons = this.enemyHandler(this._actor[0].enemyHandler, 0, 1, this._actor[0].probability);
    else
      buttons = this.enemyHandler(C.EN_TORQUE, 0, 1, this._actor[0].probability);

    if (this._actor[0].tilt) {
      this._actor[0].speed += (this._actor[0].cursorX / 40) | 0;
    } else {
      if (this._actor[0].speed < 0)
        this._actor[0].speed++;
      else
        this._actor[0].speed--;
    }

    if (this._actor[0].speed > 8)
      this._actor[0].speed = 8;

    if (this._actor[0].speed < -8)
      this._actor[0].speed = -8;

    this._actor[0].x += this._actor[0].speed;

    if (this._actor[0].x > 100)
      this._actor[0].x--;
    else
      if (this._actor[0].x < 100)
        this._actor[0].x++;

    if (this._actor[0].x >= 0) {
      if (this._actor[1].x - 90 <= this._actor[0].x && !this._actor[0].lost && !this._actor[1].lost) {
        this._val213d++;
        this._actor[0].x = this._actor[1].x - 90;

        tmp = this._actor[1].speed;
        this._actor[1].speed = this._actor[0].speed;
        this._actor[0].speed = tmp;

        if (this._val213d > 50) {
          this._actor[0].cursorX = -320;
          this._val213d = 0;
        }

        if (!this.smlayer_isSoundRunning(sound))
          this.smlayer_startSfx(sound);
      } else {
        if (this.smlayer_isSoundRunning(sound))
          this.smlayer_stopSound(sound);

        this._val213d = 0;
      }
    } else {
      this._actor[0].x = 0;
      this._actor[0].damage++; // FIXME: apparently it is a bug in original
                               // and damage is doubled
      doDamage = true;
    }

    if (this._actor[0].x > 320) {
      this._actor[0].x = 320;
      doDamage = true;
    }

    if (this._actor[0].x < 10 || this._actor[0].x > 310 || doDamage) {
      this._tiresRustle = 1;
      this._actor[0].x1 = -this._actor[0].x1;
      this._actor[0].damage++; // PATCH
    }

    return buttons;
  };

  P.processBenOnRoad = function(flag) {
    var buttons;

    if (this._actor[0].enemyHandler !== -1)
      buttons = this.enemyHandler(this._actor[0].enemyHandler, 0, 1, this._actor[0].probability);
    else
      buttons = this.enemyHandler(C.EN_TORQUE, 0, 1, this._actor[0].probability);

    if (flag) {
      this._actor[0].speed = this._actor[0].tilt;

      if (this._actor[0].speed > 8)
        this._actor[0].speed = 8;

      if (this._actor[0].speed < -8)
        this._actor[0].speed = -8;

      this._actor[0].x += ((this._actor[0].speed / 2) | 0) + this._actor[0].speed;

      if (this._actor[0].x < 0)
        this._actor[0].x = 0;

      if (this._actor[0].x > 320)
        this._actor[0].x = 320;
    }

    return buttons;
  };

  P.mineChooseRoad = function(buttons) {
    var tmp;
    var a = this._actor[0];

    if (a.field_8 < 1)
      return;

    if (a.field_8 === 112) {
      if (a.frame < 18 || this._needSceneSwitch)
        return;

      this.queueSceneSwitch(18, 0, "fishgogg.san", 64, 0, 0, 0);
    } else if (a.field_8 === 1) {
      tmp = (((a.cursorX / 22) | 0) << 16) >> 16;

      switch (this._currSceneId) {
      case 17:
        if (buttons & 1) {
          if (this._mineCaveIsNear) {
            this.writeArray(1, this._posCave);
            this.smush_setToFinish();
          }

          if (this._roadBranch && !this._needSceneSwitch) {
            this._iactSceneId2 = this._iactSceneId;
            this.queueSceneSwitch(2, 0, "mineexit.san", 64, 0, 0, 0);
          }
        }

        if ((buttons & 2) === 0 || this._needSceneSwitch)
          return;

        this.queueSceneSwitch(19, 0, "fishgog2.san", 64, 0, 0, 0);
        break;
      case 1:
        a.tilt = tmp;

        if (tmp < -7)
          a.tilt = -7;
        if (tmp > 7)
          a.tilt = 7;

        this.drawSpeedyActor(buttons);

        if ((buttons & 1) && this._currSceneId === 1 && this._roadBranch && !this._needSceneSwitch) {
          this._iactSceneId2 = this._iactSceneId;
          this.queueSceneSwitch(2, 0, "mineexit.san", 64, 0, 0, 0);
        }

        if ((buttons & 2) === 0 || !this._benHasGoggles)
          return;

        a.frame = 0;
        a.field_8 = 112;
        this.smlayer_setActorFacing(0, 2, 26, 180);
        break;
      case 4:
      case 5:
        a.tilt = tmp;

        if (tmp < -7)
          a.tilt = -7;
        if (tmp > 7)
          a.tilt = 7;

        this.drawSpeedyActor(buttons);

        if ((buttons & 1) === 0)
          return;

        if (this._roadBranch && !this._needSceneSwitch) {
          this._iactSceneId2 = this._iactSceneId;

          if (this.readArray(4) && this._val211d < 3) {
            this._val211d++;
            this.queueSceneSwitch(8, 0, "fishfear.san", 64, 0, 0, 0);
          } else {
            this.queueSceneSwitch(8, 0, "tomine.san", 64, 0, 0, 0);
          }
        }

        if (this._roadStop) {
          this.writeArray(1, this._posBrokenTruck);
          this.writeArray(3, this._val57d);
          this.smush_setToFinish();
        }

        if (!this._carIsBroken)
          return;

        this.writeArray(1, this._posBrokenCar);
        this.writeArray(3, this._val57d);
        this.smush_setToFinish();
        break;
      case 6:
        a.tilt = tmp;

        if (tmp < -7)
          a.tilt = -7;
        if (tmp > 7)
          a.tilt = 7;

        this.drawSpeedyActor(buttons);

        if ((buttons & 1) === 0)
          return;

        if (this._roadBranch && !this._needSceneSwitch) {
          this._iactSceneId2 = this._iactSceneId;

          if (this.readArray(4) && this._val211d < 3) {
            this._val211d++;
            this.queueSceneSwitch(7, 0, "fishfear.san", 64, 0, 0, 0);
          } else {
            this.queueSceneSwitch(7, 0, "tomine.san", 64, 0, 0, 0);
          }
        }

        if (this._roadStop) {
          this.writeArray(1, this._posBrokenTruck);
          this.writeArray(3, this._posVista);
          this.smush_setToFinish();
        }

        if (!this._carIsBroken)
          return;

        this.writeArray(1, this._posBrokenCar);
        this.writeArray(3, this._posVista);
        this.smush_setToFinish();
        break;
      default:
        break;
      }
    }
  };

  // tilt -> [facing, state]
  var SPEEDY = {
    "-7": [13, 47], "-6": [11, 44], "-5": [10, 43], "-4": [9, 42],
    "-3": [8, 41], "-2": [7, 40], "-1": [6, 39], "0": [22, 1],
    "1": [14, 55], "2": [15, 56], "3": [16, 57], "4": [17, 58],
    "5": [18, 59], "6": [19, 60], "7": [21, 50]
  };

  P.drawSpeedyActor = function(buttons) {
    var e = SPEEDY[String(this._actor[0].tilt)];
    if (e) {
      if (this._actor[0].act[2].state !== e[1]) {
        this.smlayer_setActorFacing(0, 2, e[0], 180);
        this._actor[0].act[2].state = e[1];
      }
    }

    if (!this._actor[0].act[2].room)
      return;

    this.smlayer_putActor(0, 2, this._actor[0].x + this._actor[0].x1, this._actor[0].y + this._actor[0].y1,
                          this._smlayer_room2);
  };

  P.weaponBenIsEffective = function() {
    if ((this._actor[1].x - this._actor[0].x > this.weaponMaxRange(0)) ||
        (this._actor[1].x - this._actor[0].x < this.weaponMinRange(0)) ||
        !this._actor[1].kicking)
      return false;

    return true;
  };

  P.calcBenDamage = function(arg_0, arg_4) {
    if ((this._actor[1].x - this._actor[0].x > this.weaponMaxRange(1)) ||
        (this._actor[1].x - this._actor[0].x < this.weaponMinRange(1)))
      return 0;

    if (this._actor[0].field_44 && arg_4)
      return 1000;

    if (!this.actor1StateFlags(this._actor[0].act[2].state))
      return 0;

    if (arg_0) {
      this.ouchSoundBen();
      this._actor[0].damage += this.weaponDamage(1); // PATCH
    }

    return 1;
  };

  // Ben
  P.actor02Reaction = function(buttons) {
    var tmp, tmp2;
    var A = this._actor;

    switch (A[0].act[2].state) {
    case 1:
      this.smlayer_setActorLayer(0, 2, 5);
      A[0].weaponClass = 2;
      A[0].kicking = false;

      switch (A[0].tilt) {
      case -3:
        if (A[0].act[2].animTilt !== -3) {
          this.smlayer_setActorFacing(0, 2, 6, 180);
          A[0].act[2].animTilt = -3;
        }
        break;
      case -2:
        if (A[0].field_8 === 48)
          this.smlayer_setActorFacing(0, 2, 7, 180);
        A[0].act[2].animTilt = -2;
        break;
      case -1:
        if (A[0].field_8 === 46)
          this.smlayer_setActorFacing(0, 2, 8, 180);
        A[0].act[2].animTilt = -1;
        break;
      case 0:
        if (A[0].act[2].animTilt) {
          this.smlayer_setActorFacing(0, 2, 9, 180);
          A[0].act[2].animTilt = 0;
        }
        break;
      case 1:
        if (A[0].field_8 === 49)
          this.smlayer_setActorFacing(0, 2, 10, 180);
        A[0].act[2].animTilt = 1;
        break;
      case 2:
        if (A[0].field_8 === 51)
          this.smlayer_setActorFacing(0, 2, 11, 180);
        A[0].act[2].animTilt = 2;
        break;
      case 3:
        if (A[0].act[2].animTilt !== 3) {
          this.smlayer_setActorFacing(0, 2, 12, 180);
          A[0].act[2].animTilt = 3;
        }
        break;
      default:
        break;
      }
      A[0].act[2].tilt = 0;
      break;
    case 2:
      this.smlayer_setActorLayer(0, 2, 4);
      this.smlayer_setActorFacing(0, 2, 17, 180);
      A[0].kicking = true;
      A[0].weaponClass = 1;
      A[0].act[2].state = 3;
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      this.smlayer_startSfx(63);
      break;
    case 3:
      this.smlayer_setActorLayer(0, 2, 4);
      A[0].weaponClass = 1;
      if (A[0].act[2].frame === 2) {
        if (this._currEnemy !== C.EN_CAVEFISH) {
          tmp = this.calcEnemyDamage(1, 1);
          if (tmp === 1)
            this.smlayer_startSfx(60);
          if (tmp === 1000)
            this.smlayer_startSfx(62);
        } else {
          if ((A[1].x - A[0].x <= this.weaponMaxRange(0)) &&
              (A[1].x - A[0].x >= this.weaponMinRange(0)) &&
              !A[0].field_54)
            this.prepareScenePropScene(1, 0, 0);
        }
      }
      if (A[0].act[2].frame >= 4) {
        this.smlayer_setActorFacing(0, 2, 20, 180);
        A[0].act[2].state = 4;
      }

      A[0].kicking = true;
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 4:
      this.smlayer_setActorLayer(0, 2, 5);
      A[0].weaponClass = 1;
      A[0].kicking = false;
      if (A[0].act[2].frame >= 2) {
        this.smlayer_setActorFacing(0, 2, 9, 180);
        A[0].act[2].state = 1;
        A[0].act[2].animTilt = -1000;
        A[0].weaponClass = 2;
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 5:
      this.smlayer_setActorLayer(0, 2, 5);
      break;
    case 6:
      this.smlayer_setActorLayer(0, 2, 4);
      A[0].weaponClass = 2;
      A[0].newFacingFlag = 1;
      A[0].kicking = false;
      this.smlayer_setActorCostume(0, 2, this.readArray(22));
      this.smlayer_setActorFacing(0, 2, 19, 180);
      A[0].act[2].state = 7;
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      this.smlayer_startSfx(66);
      break;
    case 7:
      this.smlayer_setActorLayer(0, 2, 4);
      A[0].weaponClass = 2;
      A[0].newFacingFlag = 1;
      A[0].kicking = false;
      if (A[0].act[2].frame >= 1) {
        this.smlayer_setActorFacing(0, 2, 20, 180);
        A[0].act[2].state = 8;
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 8:
      this.smlayer_setActorLayer(0, 2, 4);
      A[0].weaponClass = 2;
      A[0].newFacingFlag = 1;
      A[0].kicking = false;
      if ((A[0].act[2].frame === 3) && (this.calcEnemyDamage(0, 0) === 1)) {
        A[1].damage += this.weaponDamage(0);
        this.smlayer_startSfx(64);
        A[1].cursorX = 320;
      }
      if (A[0].act[2].frame >= 5) {
        this.smlayer_setActorFacing(0, 2, 21, 180);
        A[0].act[2].state = 9;
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 9:
      this.smlayer_setActorLayer(0, 2, 5);
      A[0].weaponClass = 2;
      A[0].newFacingFlag = 1;
      A[0].kicking = false;
      if (A[0].act[2].frame >= 3) {
        this.smlayer_setActorCostume(0, 2, this.readArray(12));
        A[0].newFacingFlag = 2;
        A[0].act[2].state = 1;
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 10:
      this.smlayer_setActorLayer(0, 2, 4);
      A[0].weaponClass = 1;
      A[0].kicking = true;
      this.smlayer_setActorFacing(0, 2, 19, 180);
      A[0].act[2].state = 11;
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      this.smlayer_startSfx(75);
      break;
    case 11:
      this.smlayer_setActorLayer(0, 2, 4);
      A[0].weaponClass = 1;
      A[0].kicking = true;
      if (A[0].act[2].frame >= 2) {
        if (this._currEnemy === C.EN_VULTM2) {
          if ((A[1].x - A[0].x <= this.weaponMaxRange(0)) &&
              (A[1].x - A[0].x >= this.weaponMinRange(0)) &&
              this.calcEnemyDamage(0, 0)) {
            this.smlayer_setActorFacing(0, 2, 20, 180);
            A[0].act[2].state = 97;
            A[0].act[2].room = 0;
            A[0].act[1].room = 0;
            A[0].act[0].room = 0;
            this.smlayer_setActorLayer(0, 2, 25);
            this.smlayer_setActorCostume(1, 2, this.readArray(45));
            this.smlayer_setActorFacing(1, 2, 6, 180);
            this.smlayer_startSfx(101);
            A[1].act[2].state = 97;
            A[1].lost = true;
            A[1].act[2].room = 1;
            A[1].act[1].room = 0;
            A[1].act[0].room = 0;
          } else {
            this.smlayer_setActorFacing(0, 2, 20, 180);
            A[0].act[2].state = 12;
          }
        } else {
          this.smlayer_setActorFacing(0, 2, 20, 180);
          A[0].act[2].state = 12;
        }
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 12:
      this.smlayer_setActorLayer(0, 2, 4);
      A[0].weaponClass = 1;
      A[0].kicking = true;
      if (A[0].act[2].frame >= 1) {
        if (this._currEnemy !== C.EN_CAVEFISH) {
          switch (A[1].weapon) {
          case C.INV_CHAIN:
          case C.INV_CHAINSAW:
          case C.INV_MACE:
          case C.INV_2X4:
          case C.INV_DUST:
            tmp = this.calcEnemyDamage(1, 1);
            if (tmp === 1)
              this.smlayer_startSfx(73);
            if (tmp === 1000)
              this.smlayer_startSfx(74);
            break;
          default:
            if (this.calcEnemyDamage(1, 0) === 1)
              this.smlayer_startSfx(73);
            break;
          }
        } else {
          if ((A[1].x - A[0].x <= this.weaponMaxRange(0)) &&
              (A[1].x - A[0].x >= this.weaponMinRange(0)) &&
              !A[0].field_54)
            this.prepareScenePropScene(1, 0, 0);

        }
        this.smlayer_setActorFacing(0, 2, 21, 180);
        A[0].act[2].state = 13;
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 13:
      this.smlayer_setActorLayer(0, 2, 5);
      A[0].weaponClass = 1;
      A[0].kicking = false;
      if (A[0].act[2].frame >= 3) {
        this.smlayer_setActorFacing(0, 2, 25, 180);
        A[0].act[2].state = 63;
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 14:
      this.smlayer_setActorLayer(0, 2, 8);
      A[0].weaponClass = 1;
      A[0].kicking = true;
      this.smlayer_setActorFacing(0, 2, 19, 180);
      A[0].act[2].state = 15;
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      this.smlayer_startSfx(78);
      break;
    case 15:
      this.smlayer_setActorLayer(0, 2, 8);
      A[0].weaponClass = 1;
      A[0].kicking = true;
      if (A[0].act[2].frame >= 2) {
        switch (A[1].weapon) {
        case C.INV_CHAIN:
        case C.INV_CHAINSAW:
          if (this.weaponBenIsEffective()) {
            this.smlayer_setActorFacing(0, 2, 22, 180);
            A[0].act[2].state = 81;
          } else {
            this.smlayer_setActorFacing(0, 2, 20, 180);
            A[0].act[2].state = 16;
          }
          break;
        case C.INV_MACE:
          if (!A[1].kicking || A[1].field_44)
            if (this.actor1StateFlags(A[1].act[2].state)) {
              this.smlayer_setActorFacing(0, 2, 20, 180);
              A[0].act[2].state = 106;
              break;
            }
          break;
        default:
          this.smlayer_setActorFacing(0, 2, 20, 180);
          A[0].act[2].state = 16;
          break;
        }
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 16:
      this.smlayer_setActorLayer(0, 2, 8);
      A[0].weaponClass = 1;
      A[0].kicking = true;
      if (A[0].act[2].frame >= 1) {
        switch (A[1].weapon) {
        case C.INV_CHAIN:
        case C.INV_CHAINSAW:
          tmp = this.calcEnemyDamage(1, 1);
          if (tmp === 1)
            this.smlayer_startSfx(76);
          if (tmp === 1000)
            this.smlayer_startSfx(77);
          break;
        case C.INV_BOOT:
          this.calcEnemyDamage(0, 1);
          break;
        case C.INV_DUST:
          if ((A[1].x - A[0].x <= this.weaponMaxRange(0)) &&
              (A[1].x - A[0].x >= this.weaponMinRange(0))) {
            this.smlayer_startSfx(76);
            A[1].damage += this.weaponDamage(0);
          }
          break;
        default:
          if (this.calcEnemyDamage(1, 0))
            this.smlayer_startSfx(76);
          break;
        }
        this.smlayer_setActorFacing(0, 2, 21, 180);
        A[0].act[2].state = 17;
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 17:
      this.smlayer_setActorLayer(0, 2, 5);
      A[0].weaponClass = 1;
      A[0].kicking = false;
      if (A[0].act[2].frame >= 2) {
        this.smlayer_setActorFacing(0, 2, 26, 180);
        A[0].act[2].state = 64;
        this.smlayer_stopSound(76);
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 18:
      this.smlayer_setActorLayer(0, 2, 4);
      A[0].weaponClass = 1;
      A[0].kicking = true;
      this.smlayer_setActorFacing(0, 2, 19, 180);
      A[0].act[2].state = 19;
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      this.smlayer_startSfx(69);
      break;
    case 19:
      this.smlayer_setActorLayer(0, 2, 4);
      A[0].weaponClass = 1;
      A[0].kicking = true;
      if (A[0].act[2].frame >= 1) {
        switch (A[1].weapon) {
        case C.INV_CHAIN:
          if (A[1].kicking) {
            A[1].act[2].state = 108;
            A[0].act[2].state = 110;
          } else {
            this.smlayer_setActorFacing(0, 2, 20, 180);
            A[0].act[2].state = 20;
          }
          break;
        case C.INV_CHAINSAW:
          if (A[1].kicking || A[1].field_44)
            A[0].act[2].state = 106;
          else {
            this.smlayer_setActorFacing(0, 2, 20, 180);
            A[0].act[2].state = 20;
          }
          break;
        case C.INV_MACE:
        case C.INV_2X4:
          if (this.weaponBenIsEffective()) {
            this.smlayer_setActorFacing(0, 2, 22, 180);
            A[0].act[2].state = 77;
            break;
          }
          // fall through
        default:
          this.smlayer_setActorFacing(0, 2, 20, 180);
          A[0].act[2].state = 20;
          break;
        }
      }

      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 20:
      this.smlayer_setActorLayer(0, 2, 4);
      A[0].weaponClass = 1;
      A[0].kicking = true;
      if (A[0].act[2].frame >= 1) {
        if (this._currEnemy !== C.EN_CAVEFISH) {
          switch (A[1].weapon) {
          case C.INV_CHAINSAW:
          case C.INV_MACE:
          case C.INV_2X4:
          case C.INV_BOOT:
            tmp = this.calcEnemyDamage(1, 1);
            if (tmp === 1)
              this.smlayer_startSfx(67);
            if (tmp === 1000)
              this.smlayer_startSfx(68);
            break;
          default:
            if (this.calcEnemyDamage(1, 0))
              this.smlayer_startSfx(67);
            break;
          }
        } else {
          if ((A[1].x - A[0].x <= this.weaponMaxRange(0)) &&
              (A[1].x - A[0].x >= this.weaponMinRange(0)) &&
              !A[0].field_54)
            this.prepareScenePropScene(1, 0, 0);
        }
        this.smlayer_setActorFacing(0, 2, 21, 180);
        A[0].act[2].state = 21;
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 21:
      this.smlayer_setActorLayer(0, 2, 5);
      A[0].weaponClass = 1;
      A[0].kicking = false;
      if (A[0].act[2].frame >= 6) {
        this.smlayer_setActorFacing(0, 2, 25, 180);
        A[0].act[2].state = 65;
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 22:
      this.smlayer_setActorLayer(0, 2, 6);
      A[0].weaponClass = 0;
      A[0].kicking = true;
      this.smlayer_setActorFacing(0, 2, 19, 180);
      A[0].act[2].state = 23;
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      this.smlayer_startSfx(81);
      break;
    case 23:
      this.smlayer_setActorLayer(0, 2, 6);
      A[0].weaponClass = 0;
      A[0].kicking = true;
      if (A[0].act[2].frame >= 4) {
        switch (A[1].weapon) {
        case C.INV_CHAIN:
        case C.INV_CHAINSAW:
        case C.INV_MACE:
        case C.INV_2X4:
        case C.INV_BOOT:
        case C.INV_DUST:
          if (this.weaponBenIsEffective()) {
            this.smlayer_setActorFacing(0, 2, 22, 180);
            A[0].act[2].state = 83;
            break;
          }
          // fall through
        default:
          this.smlayer_setActorFacing(0, 2, 20, 180);
          A[0].act[2].state = 24;
          break;
        }
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 24:
      this.smlayer_setActorLayer(0, 2, 4);
      A[0].weaponClass = 0;
      A[0].kicking = true;
      if (A[0].act[2].frame >= 1) {
        switch (A[1].weapon) {
        case C.INV_CHAIN:
        case C.INV_CHAINSAW:
        case C.INV_MACE:
        case C.INV_2X4:
        case C.INV_BOOT:
        case C.INV_DUST:
          tmp = this.calcEnemyDamage(1, 1);
          if (tmp === 1) {
            if (this._currEnemy === C.EN_CAVEFISH) {
              A[1].lost = true;
              A[1].act[2].state = 102;
              A[1].damage = A[1].maxdamage + 10;
            }
            this.smlayer_startSfx(79);
          }
          if (tmp === 1000)
            this.smlayer_startSfx(80);
          break;
        default:
          if (!this.calcEnemyDamage(1, 0))
            this.smlayer_startSfx(79);
          break;
        }
        this.smlayer_setActorFacing(0, 2, 21, 180);
        A[0].act[2].state = 25;
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 25:
      this.smlayer_setActorLayer(0, 2, 5);
      A[0].weaponClass = 0;
      A[0].kicking = false;
      if (A[0].act[2].frame >= 6) {
        this.smlayer_setActorFacing(0, 2, 25, 180);
        A[0].act[2].state = 66;
        A[0].weaponClass = 1;
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 26:
      this.smlayer_setActorLayer(0, 2, 4);
      A[0].weaponClass = 1;
      A[0].kicking = true;
      this.smlayer_setActorFacing(0, 2, 19, 180);
      A[0].act[2].state = 27;
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      this.smlayer_startSfx(72);
      break;
    case 27:
      this.smlayer_setActorLayer(0, 2, 4);
      A[0].weaponClass = 1;
      A[0].kicking = true;
      if (A[0].act[2].frame >= 1) {
        switch (A[1].weapon) {
        case C.INV_CHAIN:
        case C.INV_CHAINSAW:
        case C.INV_MACE:
        case C.INV_2X4:
        case C.INV_BOOT:
        case C.INV_DUST:
          if (this.weaponBenIsEffective()) {
            this.smlayer_setActorFacing(0, 2, 22, 180);
            A[0].act[2].state = 75;
            break;
          }
          // fall through
        default:
          this.smlayer_setActorFacing(0, 2, 20, 180);
          A[0].act[2].state = 28;
          break;
        }
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 28:
      this.smlayer_setActorLayer(0, 2, 4);
      A[0].weaponClass = 1;
      A[0].kicking = true;
      if (A[0].act[2].frame >= 3) {
        if (this._currEnemy !== C.EN_CAVEFISH) {
          switch (A[1].weapon) {
          case C.INV_CHAIN:
          case C.INV_CHAINSAW:
          case C.INV_MACE:
          case C.INV_2X4:
          case C.INV_BOOT:
          case C.INV_DUST:
            tmp = this.calcEnemyDamage(1, 1);
            if (tmp === 1)
              this.smlayer_startSfx(70);
            if (tmp === 1000)
              this.smlayer_startSfx(71);
            break;
          case C.INV_HAND:
            if (!this.calcEnemyDamage(1, 0))
              this.smlayer_startSfx(70);
            break;
          default:
            break;
          }
        } else {
          if ((A[1].x - A[0].x <= this.weaponMaxRange(0)) &&
              (A[1].x - A[0].x >= this.weaponMinRange(0)) &&
              !A[0].field_54)
            this.prepareScenePropScene(1, 0, 0);
        }
        this.smlayer_setActorFacing(0, 2, 21, 180);
        A[0].act[2].state = 29;
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 29:
      this.smlayer_setActorLayer(0, 2, 5);
      A[0].weaponClass = 1;
      A[0].kicking = false;
      if (A[0].act[2].frame >= 6) {
        this.smlayer_setActorFacing(0, 2, 25, 180);
        A[0].act[2].state = 62;
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 30:
      this.smlayer_setActorLayer(0, 2, 4);
      A[0].weaponClass = 1;
      this.smlayer_setActorCostume(0, 2, this.readArray(21));
      this.smlayer_setActorFacing(0, 2, 18, 180);
      A[0].act[2].state = 31;
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      this.smlayer_startSfx(84);
      break;
    case 31:
      this.smlayer_setActorLayer(0, 2, 4);
      A[0].weaponClass = 1;
      if (A[0].act[2].frame >= 6) {
        this.smlayer_setActorFacing(0, 2, 20, 180);
        A[0].act[2].state = 32;
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 32:
      this.smlayer_setActorLayer(0, 2, 4);
      A[0].weaponClass = 1;
      if (A[0].act[2].frame >= 5) {
        switch (this._currEnemy) {
        case C.EN_ROTT3:
          if (this.calcEnemyDamage(0, 0))
            A[1].act[2].state = 115;
          break;
        case C.EN_VULTF2:
          if (this.calcEnemyDamage(0, 0))
            A[1].act[2].state = 113;
          break;
        default:
          tmp = this.calcEnemyDamage(1, 1);
          if (tmp === 1)
            this.smlayer_startSfx(82);
          if (tmp === 1000)
            this.smlayer_startSfx(83);
          break;
        }
        this.smlayer_setActorFacing(0, 2, 21, 180);
        A[0].act[2].state = 33;
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 33:
      this.smlayer_setActorLayer(0, 2, 5);
      A[0].weaponClass = 1;
      A[0].kicking = false;
      if (A[0].act[2].frame >= 5) {
        this.smlayer_setActorCostume(0, 2, this.readArray(12));
        A[0].act[2].state = 1;
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 34:
      this.smlayer_setActorLayer(0, 2, 5);
      A[0].kicking = false;

      if (!this.smlayer_actorNeedRedraw(0, 2)) {
        this.setBenState();
        A[0].act[2].tilt = 0;
        // for some reason there is no break at this
        // place, so tilt gets overridden on next line
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 35:
      this.smlayer_setActorLayer(0, 2, 5);
      A[0].kicking = false;

      if (!this.smlayer_actorNeedRedraw(0, 2)) {
        this.switchBenWeapon();
        A[0].act[2].state = 1;
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 36:
      A[0].lost = true;
      this.smlayer_setActorLayer(0, 2, 5);
      A[0].kicking = false;
      this.smlayer_setActorCostume(0, 2, this.readArray(18));
      this.smlayer_setActorFacing(0, 2, 6, 180);
      this.smlayer_startSfx(96);
      switch (this._currEnemy) {
      case C.EN_ROTT1:
        this.prepareScenePropScene(33, 0, 0);
        break;
      case C.EN_ROTT2:
        tmp = this._vm._rnd.getRandomNumber(4);
        if (!tmp)
          this.prepareScenePropScene(35, 0, 0);
        if (tmp === 3)
          this.prepareScenePropScene(36, 0, 0);
        break;
      case C.EN_VULTF1:
        this.prepareScenePropScene(6, 0, 0);
        break;
      case C.EN_VULTM1:
        tmp = this._vm._rnd.getRandomNumber(4);
        if (!tmp)
          this.prepareScenePropScene(40, 0, 0);
        if (tmp === 3)
          this.prepareScenePropScene(41, 0, 0);
        break;
      default:
        break;
      }
      A[0].act[2].state = 37;
      break;
    case 37:
      this.smlayer_setActorLayer(0, 2, 25);
      A[0].cursorX = 0;
      A[0].kicking = false;
      if (A[0].act[2].frame >= 18 ||
          (A[0].x < 50 && A[0].act[2].frame >= 10) ||
          (A[0].x > 270 && A[0].act[2].frame >= 10)) {
        if (this._currSceneId === 21) {
          this.queueSceneSwitch(23, 0, "benflip.san", 64, 0, 0, 0);
        } else {
          switch (this._currEnemy) {
          case C.EN_ROTT1:
          case C.EN_ROTT2:
          case C.EN_ROTT3:
            this.queueSceneSwitch(9, 0, "wr2_benr.san", 64, 0, 0, 0);
            break;
          case C.EN_VULTF1:
          case C.EN_VULTM1:
          case C.EN_VULTF2:
          case C.EN_VULTM2:
            this.queueSceneSwitch(9, 0, "wr2_benv.san", 64, 0, 0, 0);
            break;
          case C.EN_CAVEFISH:
            this.queueSceneSwitch(9, 0, "wr2_benc.san", 64, 0, 0, 0);
            break;
          default:
            this.queueSceneSwitch(9, 0, "wr2_ben.san", 64, 0, 0, 0);
            break;
          }
        }
        A[0].act[2].state = 38;
      }
      break;
    case 38:
      if (A[0].act[2].frame >= 36) {
        A[0].act[2].frame = 0;
        if (this._currSceneId === 21) {
          this.queueSceneSwitch(23, 0, "benflip.san", 64, 0, 0, 0);
        } else {
          switch (this._currEnemy) {
          case C.EN_ROTT1:
          case C.EN_ROTT2:
          case C.EN_ROTT3:
            this.queueSceneSwitch(9, 0, "wr2_benr.san", 64, 0, 0, 0);
            break;
          case C.EN_VULTF1:
          case C.EN_VULTM1:
          case C.EN_VULTF2:
          case C.EN_VULTM2:
            this.queueSceneSwitch(9, 0, "wr2_benv.san", 64, 0, 0, 0);
            break;
          case C.EN_CAVEFISH:
            this.queueSceneSwitch(9, 0, "wr2_benc.san", 64, 0, 0, 0);
            break;
          default:
            this.queueSceneSwitch(9, 0, "wr2_ben.san", 64, 0, 0, 0);
            break;
          }
        }
        A[0].act[2].state = 38;
      }
      break;
    case 63:
    case 65:
    case 66:
    case 62:
      this.smlayer_setActorLayer(0, 2, 5);
      if (A[0].act[2].animTilt) {
        this.smlayer_setActorFacing(0, 2, 25, 180);
        A[0].act[2].animTilt = 0;
      }
      A[0].weaponClass = 1;
      A[0].kicking = false;
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 64:
      this.smlayer_setActorLayer(0, 2, 5);
      if (A[0].act[2].animTilt) {
        this.smlayer_setActorFacing(0, 2, 26, 180);
        A[0].act[2].animTilt = 0;
      }
      A[0].weaponClass = 1;
      A[0].kicking = false;
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 73:
      this.smlayer_setActorLayer(0, 2, 6);
      A[0].weaponClass = 1;
      A[0].kicking = false;
      A[0].field_44 = true;
      if (A[0].act[2].frame >= 2 && !this._kickBenProgress) {
        this.smlayer_setActorFacing(0, 2, 19, 180);
        A[0].act[2].state = 74;
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 74:
      this.smlayer_setActorLayer(0, 2, 6);
      A[0].weaponClass = 1;
      A[0].kicking = false;
      A[0].field_44 = false;
      if (A[0].act[2].frame >= 2) {
        this.smlayer_setActorFacing(0, 2, 9, 180);
        A[0].act[2].state = 1;
        A[0].weaponClass = 2;
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 75:
      this.smlayer_setActorLayer(0, 2, 6);
      A[0].weaponClass = 1;
      A[0].kicking = false;
      A[0].field_44 = true;
      if (A[0].act[2].frame >= 4 && !this._kickBenProgress) {
        this.smlayer_setActorFacing(0, 2, 23, 180);
        A[0].act[2].state = 76;
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 76:
      this.smlayer_setActorLayer(0, 2, 6);
      A[0].weaponClass = 1;
      A[0].kicking = false;
      A[0].field_44 = false;
      if (A[0].act[2].frame >= 4) {
        this.smlayer_setActorFacing(0, 2, 25, 180);
        A[0].act[2].state = 62;
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 77:
      this.smlayer_setActorLayer(0, 2, 6);
      A[0].weaponClass = 1;
      A[0].kicking = false;
      A[0].field_44 = true;
      if (A[0].act[2].frame >= 2) {
        this.smlayer_setActorFacing(0, 2, 23, 180);
        A[0].act[2].state = 78;
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 78:
      this.smlayer_setActorLayer(0, 2, 6);
      A[0].weaponClass = 1;
      A[0].kicking = false;
      A[0].field_44 = false;
      if (A[0].act[2].frame >= 5) {
        this.smlayer_setActorFacing(0, 2, 25, 180);
        A[0].act[2].state = 65;
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 79:
      this.smlayer_setActorLayer(0, 2, 6);
      A[0].weaponClass = 1;
      A[0].kicking = false;
      A[0].field_44 = true;
      if (A[0].act[2].frame >= 2) {
        this.smlayer_setActorFacing(0, 2, 23, 180);
        A[0].act[2].state = 80;
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 80:
      this.smlayer_setActorLayer(0, 2, 6);
      A[0].weaponClass = 1;
      A[0].kicking = false;
      A[0].field_44 = false;
      if (A[0].act[2].frame >= 6) {
        this.smlayer_setActorFacing(0, 2, 25, 180);
        A[0].act[2].state = 63;
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 81:
      this.smlayer_setActorLayer(0, 2, 6);
      A[0].weaponClass = 1;
      A[0].kicking = false;
      A[0].field_44 = true;
      if (A[0].act[2].frame >= 2 && !this._kickBenProgress) {
        this.smlayer_setActorFacing(0, 2, 23, 180);
        A[0].act[2].state = 82;
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 82:
      this.smlayer_setActorLayer(0, 2, 6);
      A[0].weaponClass = 1;
      A[0].kicking = false;
      A[0].field_44 = false;
      if (A[0].act[2].frame >= 3) {
        this.smlayer_setActorFacing(0, 2, 26, 180);
        A[0].act[2].state = 64;
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 83:
      this.smlayer_setActorLayer(0, 2, 6);
      A[0].weaponClass = 0;
      A[0].kicking = false;
      A[0].field_44 = true;
      if (A[0].act[2].frame >= 2 && !this._kickBenProgress) {
        this.smlayer_setActorFacing(0, 2, 23, 180);
        A[0].act[2].state = 84;
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 84:
      this.smlayer_setActorLayer(0, 2, 6);
      A[0].weaponClass = 0;
      A[0].kicking = false;
      A[0].field_44 = false;
      if (A[0].act[2].frame >= 5) {
        this.smlayer_setActorFacing(0, 2, 25, 180);
        A[0].act[2].state = 66;
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 97:
      this.smlayer_setActorLayer(0, 2, 5);
      A[0].weaponClass = 1;
      A[0].kicking = true;
      if (A[0].act[2].frame >= 5) {
        A[0].act[2].room = 1;
        A[0].act[1].room = 1;
        A[0].act[0].room = 1;
        this.smlayer_setActorFacing(0, 2, 21, 180);
        A[0].act[2].state = 13;
        A[0].x = A[1].x - 116;
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 104:
      this.smlayer_setActorLayer(0, 2, 5);
      A[0].weaponClass = 1;
      A[0].kicking = false;
      this.smlayer_setActorFacing(0, 2, 28, 180);
      A[0].act[2].state = 105;
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 105:
      this.smlayer_setActorLayer(0, 2, 5);
      A[0].weaponClass = 1;
      A[0].kicking = false;
      if (A[0].act[2].frame >= 5) {
        A[0].act[2].state = 1;
        A[0].inventory[C.INV_MACE] = 0;
        this.smlayer_startVoice(318);
        this.switchBenWeapon();
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 106:
      this.smlayer_setActorLayer(0, 2, 5);
      A[0].weaponClass = 1;
      A[0].kicking = false;
      this.smlayer_setActorFacing(0, 2, 29, 180);
      A[0].act[2].state = 107;
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 107:
      this.smlayer_setActorLayer(0, 2, 5);
      A[0].weaponClass = 1;
      A[0].kicking = false;
      if (A[0].act[2].frame >= 9) {
        A[0].act[2].state = 1;
        A[0].inventory[C.INV_MACE] = 0;
        this.smlayer_startVoice(318);
        this.switchBenWeapon();
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 108:
      this.smlayer_setActorLayer(0, 2, 5);
      A[0].weaponClass = 1;
      A[0].kicking = false;
      this.smlayer_setActorFacing(0, 2, 28, 180);
      A[0].act[2].state = 109;
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 109:
      this.smlayer_setActorLayer(0, 2, 5);
      A[0].weaponClass = 1;
      A[0].kicking = false;
      if (A[0].act[2].frame >= 5) {
        A[0].act[2].state = 1;
        A[0].inventory[C.INV_CHAIN] = 0; // Chain
        this.smlayer_startVoice(318);
        this.switchBenWeapon();
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 110:
      this.smlayer_setActorLayer(0, 2, 4);
      A[0].weaponClass = 1;
      A[0].kicking = false;
      this.smlayer_setActorFacing(0, 2, 30, 180);
      A[0].act[2].state = 111;
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    case 111:
      this.smlayer_setActorLayer(0, 2, 4);
      A[0].weaponClass = 1;
      A[0].kicking = false;
      if (A[0].act[2].frame >= 7) {
        this.smlayer_setActorFacing(0, 2, 25, 180);
        A[0].act[2].state = 65;
        A[0].inventory[C.INV_CHAIN] = 1; // Chain
      }
      A[0].act[2].tilt = this.calcTilt(A[0].tilt);
      break;
    default:
      break;
    }
    tmp = A[0].x + A[0].act[2].tilt + 17 + A[0].x1;
    tmp2 = A[0].y + A[0].y1 - 98;

    if (A[0].act[2].room)
      this.smlayer_putActor(0, 2, tmp, tmp2, this._smlayer_room2);
    else
      this.smlayer_putActor(0, 2, tmp, tmp2, this._smlayer_room);
  };

  // Bike
  P.actor00Reaction = function(buttons) {
    var tmpx, tmpy;
    var a = this._actor[0];
    var T = { "-3": [6, 41], "-2": [7, 40], "-1": [8, 39], "0": [9, 1],
              "1": [10, 55], "2": [11, 56], "3": [12, 57] };
    var e = T[String(a.tilt)];
    if (e) {
      if (a.act[0].state !== e[1]) {
        this.smlayer_setActorFacing(0, 0, e[0], 180);
        a.act[0].state = e[1];
      }
    }
    tmpx = a.x + a.x1;
    tmpy = a.y + a.y1;

    if (a.act[0].room)
      this.smlayer_putActor(0, 0, tmpx, tmpy, this._smlayer_room2);
    else
      this.smlayer_putActor(0, 0, tmpx, tmpy, this._smlayer_room);
  };

  // Bike top
  P.actor01Reaction = function(buttons) {
    var tmpx, tmpy;
    var a = this._actor[0];

    this.chooseBenWeaponAnim(buttons);

    switch (a.tilt) {
    case -3:
      if (a.act[1].state !== 41 || a.weaponClass !== a.animWeaponClass) {
        this.setBenAnimation(0, 6);
        a.act[1].state = 41;
      }

      if (a.cursorX >= -100) {
        this.setBenAnimation(0, 7);
        a.act[1].state = 40;
        a.field_8 = 48;
        a.tilt = -2;
      }
      break;
    case -2:
      if (a.act[1].state !== 40 || a.weaponClass !== a.animWeaponClass) {
        this.setBenAnimation(0, 7);
        a.act[1].state = 40;
      }
      if (a.field_8 === 48)
        a.tilt = -1;
      else
        a.tilt = -3;
      break;
    case -1:
      if (a.act[1].state !== 39 || a.weaponClass !== a.animWeaponClass) {
        this.setBenAnimation(0, 8);
        a.act[1].state = 39;
      }

      if (a.field_8 === 48)
        a.tilt = 0;
      else
        a.tilt = -2;
      break;
    case 0:
      if (a.act[1].state !== 1 || a.weaponClass !== a.animWeaponClass) {
        this.setBenAnimation(0, 9);
        a.act[1].state = 1;
      }
      a.field_8 = 1;
      if (a.cursorX < -100) {
        this.setBenAnimation(0, 8);
        a.act[1].state = 39;
        a.field_8 = 46;
        a.tilt = -1;
      } else {
        if (a.cursorX > 100) {
          this.setBenAnimation(0, 10);
          a.act[1].state = 55;
          a.field_8 = 49;
          a.tilt = 1;
        }
      }
      break;
    case 1:
      if (a.act[1].state !== 55 || a.weaponClass !== a.animWeaponClass) {
        this.setBenAnimation(0, 10);
        a.act[1].state = 55;
      }
      if (a.field_8 === 51)
        a.tilt = 0;
      else
        a.tilt = 2;
      break;
    case 2:
      if (a.act[1].state !== 56 || a.weaponClass !== a.animWeaponClass) {
        this.setBenAnimation(0, 11);
        a.act[1].state = 56;
      }
      if (a.field_8 === 51)
        a.tilt = 1;
      else
        a.tilt = 3;
      break;
    case 3:
      if (a.act[1].state !== 57 || a.weaponClass !== a.animWeaponClass) {
        this.setBenAnimation(0, 12);
        a.act[1].state = 57;
      }

      if (a.cursorX <= 100) {
        this.setBenAnimation(0, 11);
        a.act[1].state = 56;
        a.field_8 = 51;
        a.tilt = 2;
      }
      break;
    default:
      break;
    }

    if (a.curFacingFlag !== a.newFacingFlag) {
      if (a.newFacingFlag === 2)
        this.smlayer_setActorFacing(0, 1, 28, 180);
      else
        this.smlayer_setActorFacing(0, 1, 27, 180);
    }

    tmpx = a.x + a.x1;
    tmpy = a.y + a.y1;

    if (a.act[1].room)
      this.smlayer_putActor(0, 1, tmpx, tmpy, this._smlayer_room2);
    else
      this.smlayer_putActor(0, 1, tmpx, tmpy, this._smlayer_room);

    a.animWeaponClass = a.weaponClass;
    a.curFacingFlag = a.newFacingFlag;
  };

  P.actor03Reaction = function(buttons) {
    var tmp;
    var a = this._actor[0];

    switch (a.act[3].state) {
    case 1:
      a.field_54 = 0;
      break;
    case 52:
      if (a.runningSound)
        this.smlayer_stopSound(a.runningSound);

      if (this._currScenePropIdx)
        this.shutCurrentScene();

      a.runningSound = 0;
      a.defunct = 0;
      a.field_54 = 0;
      this.smlayer_setActorFacing(0, 3, 15, 180);
      a.act[3].state = 53;
      break;
    case 53:
      if (a.act[3].frame >= 2) {
        this.smlayer_setActorFacing(0, 3, 16, 180);
        a.act[3].state = 54;
      }
      break;
    case 54:
      break;
    case 69:
      if (a.act[3].frame >= 2)
        a.act[3].state = 70;
      break;
    case 70:
      if (a.scenePropSubIdx) {
        this.smlayer_setActorFacing(0, 3, 4, 180);
        tmp = this._currScenePropIdx + a.scenePropSubIdx;
        if (!this.smlayer_startVoice(this._sceneProp[tmp].sound))
          a.runningSound = 0;
        else
          a.runningSound = this._sceneProp[tmp].sound;
        a.act[3].state = 72;
      } else {
        a.act[3].state = 118;
      }
      break;
    case 71:
      a.field_54 = 0;
      if (a.act[3].frame >= 2)
        a.act[3].state = 1;
      break;
    case 72:
      if (a.runningSound) {
        if (!this.smlayer_isSoundRunning(a.runningSound)) {
          this.smlayer_setActorFacing(0, 3, 5, 180);
          a.act[3].state = 70;
          a.scenePropSubIdx = 0;
        }
      } else {
        tmp = this._currScenePropIdx + a.scenePropSubIdx;
        if (this._sceneProp[tmp].counter >= this._sceneProp[tmp].maxCounter) {
          this.smlayer_setActorFacing(0, 3, 5, 180);
          a.act[3].state = 70;
          a.scenePropSubIdx = 0;
          a.runningSound = 0;
        }
      }
      break;
    case 117:
      this.reinitActors();
      this.smlayer_setActorFacing(0, 3, 13, 180);
      a.act[3].state = 69;
      break;
    case 118:
      this.smlayer_setActorFacing(0, 3, 14, 180);
      a.act[3].state = 71;
      break;
    default:
      break;
    }
  };

  P.chooseBenWeaponAnim = function(buttons) {
    var a = this._actor[0];
    // kick
    if ((buttons & 1) && (this._currEnemy !== C.EN_TORQUE)) {
      if (!this._kickBenProgress && this.actor0StateFlags2(a.act[2].state + a.weapon * 119)) {
        switch (a.weapon) {
        case C.INV_CHAIN:
          a.act[2].state = 10;
          break;
        case C.INV_CHAINSAW:
          a.act[2].state = 14;
          break;
        case C.INV_MACE:
          a.act[2].state = 18;
          break;
        case C.INV_2X4:
          a.act[2].state = 22;
          break;
        case C.INV_WRENCH:
          a.act[2].state = 26;
          break;
        case C.INV_BOOT:
          a.act[2].state = 6;
          break;
        case C.INV_HAND:
          a.act[2].state = 2;
          break;
        case C.INV_DUST:
          a.act[2].state = 30;
          break;
        default:
          break;
        }
        a.kicking = true;
        this._kickBenProgress = true;
      }
    } else {
      this._kickBenProgress = false;
    }

    // switch weapon
    if ((buttons & 2) && (this._currEnemy !== C.EN_TORQUE)) {
      if (this._weaponBenJustSwitched)
        return;

      if (!this.actor0StateFlags1(a.act[2].state))
        return;

      switch (a.weapon) {
      case C.INV_CHAIN:
      case C.INV_CHAINSAW:
      case C.INV_MACE:
      case C.INV_2X4:
      case C.INV_WRENCH:
        a.act[2].state = 35;
        this.smlayer_setActorFacing(0, 2, 24, 180);
        break;
      case C.INV_BOOT:
      case C.INV_HAND:
      case C.INV_DUST:
        a.act[2].state = 0;
        this.switchBenWeapon();
        break;
      default:
        break;
      }

      this._weaponBenJustSwitched = true;
    } else {
      this._weaponBenJustSwitched = false;
    }
  };

  P.switchBenWeapon = function() {
    var a = this._actor[0];
    do {
      a.weapon++;
      if (a.weapon > 7)
        a.weapon = C.INV_CHAIN;

    } while (!a.inventory[a.weapon]);

    switch (a.weapon) {
    case C.INV_CHAIN:
      this.smlayer_setActorCostume(0, 2, this.readArray(20));
      this.smlayer_setActorFacing(0, 2, 18, 180);
      a.weaponClass = 1;
      a.act[2].state = 34;
      break;
    case C.INV_CHAINSAW:
      this.smlayer_setActorCostume(0, 2, this.readArray(24));
      this.smlayer_setActorFacing(0, 2, 18, 180);
      a.weaponClass = 1;
      a.act[2].state = 34;
      break;
    case C.INV_MACE:
      this.smlayer_setActorCostume(0, 2, this.readArray(23));
      this.smlayer_setActorFacing(0, 2, 18, 180);
      a.weaponClass = 1;
      a.act[2].state = 34;
      break;
    case C.INV_2X4:
      if (this._currEnemy === C.EN_CAVEFISH)
        this.smlayer_setActorCostume(0, 2, this.readArray(38));
      else
        this.smlayer_setActorCostume(0, 2, this.readArray(19));
      this.smlayer_setActorFacing(0, 2, 18, 180);
      a.weaponClass = 1;
      a.act[2].state = 34;
      break;
    case C.INV_WRENCH:
      this.smlayer_setActorCostume(0, 2, this.readArray(25));
      this.smlayer_setActorFacing(0, 2, 18, 180);
      a.weaponClass = 1;
      a.act[2].state = 34;
      break;
    case C.INV_BOOT:
    case C.INV_HAND:
    case C.INV_DUST:
      this.smlayer_setActorCostume(0, 2, this.readArray(12));
      a.weaponClass = 2;
      a.act[2].state = 1;
      break;
    default:
      break;
    }
  };

  P.setBenState = function() {
    var a = this._actor[0];
    a.act[2].animTilt = -1000;

    switch (a.weapon) {
    case C.INV_CHAIN:
      a.weaponClass = 1;
      a.act[2].state = 63;
      break;
    case C.INV_CHAINSAW:
      a.weaponClass = 1;
      a.act[2].state = 64;
      break;
    case C.INV_MACE:
      a.weaponClass = 1;
      a.act[2].state = 65;
      break;
    case C.INV_2X4:
      a.weaponClass = 1;
      a.act[2].state = 66;
      break;
    case C.INV_WRENCH:
      a.weaponClass = 1;
      a.act[2].state = 62;
      break;
    case C.INV_BOOT:
    case C.INV_HAND:
    case C.INV_DUST:
      a.weaponClass = 2;
      a.act[2].state = 1;
      break;
    default:
      break;
    }
    return a.act[2].state;
  };

  P.ouchSoundBen = function() {
    this._actor[0].act[3].state = 52;

    switch (this._vm._rnd.getRandomNumber(3)) {
    case 0:
      this.smlayer_startVoice(315);
      break;
    case 1:
      this.smlayer_startVoice(316);
      break;
    case 2:
      this.smlayer_startVoice(317);
      break;
    case 3:
      this.smlayer_startVoice(98);
      break;
    default:
      break;
    }
  };
})();
