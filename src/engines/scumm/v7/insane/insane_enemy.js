(function() {
  "use strict";
  var s = ScummVM.engines.SCUMM, C = s.InsaneConst, P = s.Insane.prototype;

  function ABS(v) { return v < 0 ? -v : v; }

  P.enemyInitializer = function(num, actor1, actor2, probability) {
    switch (num) {
    case C.EN_ROTT1: return this.enemy0initializer(actor1, actor2, probability);
    case C.EN_ROTT2: return this.enemy1initializer(actor1, actor2, probability);
    case C.EN_ROTT3: return this.enemy2initializer(actor1, actor2, probability);
    case C.EN_VULTF1: return this.enemy3initializer(actor1, actor2, probability);
    case C.EN_VULTM1: return this.enemy4initializer(actor1, actor2, probability);
    case C.EN_VULTF2: return this.enemy5initializer(actor1, actor2, probability);
    case C.EN_VULTM2: return this.enemy6initializer(actor1, actor2, probability);
    case C.EN_CAVEFISH: return this.enemy7initializer(actor1, actor2, probability);
    case C.EN_TORQUE: return this.enemy8initializer(actor1, actor2, probability);
    default: break;
    }
    return 0;
  };

  P.enemyHandler = function(num, actor1, actor2, probability) {
    switch (num) {
    case C.EN_ROTT1: return this.enemy0handler(actor1, actor2, probability);
    case C.EN_ROTT2: return this.enemy1handler(actor1, actor2, probability);
    case C.EN_ROTT3: return this.enemy2handler(actor1, actor2, probability);
    case C.EN_VULTF1: return this.enemy3handler(actor1, actor2, probability);
    case C.EN_VULTM1: return this.enemy4handler(actor1, actor2, probability);
    case C.EN_VULTF2: return this.enemy5handler(actor1, actor2, probability);
    case C.EN_VULTM2: return this.enemy6handler(actor1, actor2, probability);
    case C.EN_CAVEFISH: return this.enemy7handler(actor1, actor2, probability);
    case C.EN_TORQUE: return this.enemy8handler(actor1, actor2, probability);
    case C.EN_BEN: return this.enemyBenHandler(actor1, actor2, probability);
    default: break;
    }
    return 0;
  };

  // Shared tail of the "Shift+V" cheat check
  P._enemyCheatCheck = function() {
    return this._vm.getActionState("kScummActionInsaneCheat") && !this._beenCheated &&
      !this._actor[0].lost && !this._actor[1].lost;
  };

  P.enemy0handler = function(actor1, actor2, probability) {
    var dist;
    var retval = 0;
    var act1damage = this._actor[actor1].damage;
    var act2damage = this._actor[actor2].damage;
    var act1x = this._actor[actor1].x;
    var act2x = this._actor[actor2].x;
    var H = this._enHdlVar[C.EN_ROTT1], S = this._enemyState[C.EN_ROTT1];
    var rnd = this._vm._rnd;

    if (!this._actor[actor1].defunct) {
      if (H[1] > H[2]) {
        if (act1damage - act2damage >= 30) {
          if (rnd.getRandomNumber(probability - 1) != 1)
            H[0] = 0;
          else
            H[0] = 1;
        }
        H[1] = 0;
        H[2] = rnd.getRandomNumber(probability * 2 - 1);
      }

      dist = ABS(act1x - act2x);

      if (H[3] > H[4]) {
        if (H[0] == 1) {
          if (this.weaponMaxRange(actor1) < dist) {
            if (act2x < act1x)
              this._actor[actor1].cursorX = -101;
            else
              this._actor[actor1].cursorX = 101;
          } else {
            if (this.weaponMinRange(actor1) > dist) {
              if (act2x < act1x)
                this._actor[actor1].cursorX = 101;
              else
                this._actor[actor1].cursorX = -101;
            } else {
              this._actor[actor1].cursorX = 0;
            }
          }
        } else {
          if (this.weaponMaxRange(actor2) >= dist) {
            if (act2x < act1x)
              this._actor[actor1].cursorX = 101;
            else
              this._actor[actor1].cursorX = -101;
          } else {
            this._actor[actor1].cursorX = 0;
          }
        }
        H[3] = 0;
        H[4] = rnd.getRandomNumber(probability - 1);
      }

      if (H[5] > H[6]) {
        if (this.weaponMaxRange(actor2) + 40 >= dist) {
          if (rnd.getRandomNumber(probability - 1) == 1)
            retval = 1;
        }
        if (this._actor[actor2].kicking) {
          if (this.weaponMaxRange(actor2) >= dist)
            if (rnd.getRandomNumber(probability * 2 - 1) <= 1)
              retval = 1;
        }
        H[5] = 0;
        H[6] = (rnd.getRandomNumber(probability - 1) / 2) | 0;
      }

      if (this._actor[actor1].weapon == -1)
        retval = 2;

      if ((this._actor[actor1].field_54 == 0) &&
          (this._actor[actor2].lost == 0) &&
          (this._actor[actor1].lost == 0)) {
        if (this._actor[actor1].act[3].state == 54) {
          switch (rnd.getRandomNumber(9)) {
          case 3:
            if (!S[6]) { S[6] = 1; this.prepareScenePropScene(54, 0, 0); }
            break;
          case 8:
            if (!S[4]) { S[4] = 1; this.prepareScenePropScene(52, 0, 0); }
            break;
          default: break;
          }
        } else {
          switch (rnd.getRandomNumber(14)) {
          case 2:
            if (!S[2]) { S[2] = 1; this.prepareScenePropScene(50, 0, 0); }
            break;
          case 4:
            if (!S[3]) { S[3] = 1; this.prepareScenePropScene(51, 0, 0); }
            break;
          case 6:
            if (!S[7]) {
              S[7] = 1;
              if (this._enemy[C.EN_ROTT1].occurrences)
                this.prepareScenePropScene(55, 0, 0);
            }
            break;
          case 9:
            if (!S[5]) { S[5] = 1; this.prepareScenePropScene(53, 0, 0); }
            break;
          case 11:
            if (!S[8]) { S[8] = 1; this.prepareScenePropScene(56, 0, 0); }
            break;
          default: break;
          }
        }
      }
      H[1]++;
      H[3]++;
      H[5]++;
    }

    if (act1x > 310)
      this._actor[actor1].cursorX = -320;
    else if (act1x < 10)
      this._actor[actor1].cursorX = 320;
    else if (act1x > 280)
      this._actor[actor1].cursorX = -160;

    // Shift+V cheat to win the battle
    if (this._enemyCheatCheck()) {
      this._beenCheated = 1;
      this._actor[1].damage = this._actor[1].maxdamage + 10;
    }

    return retval;
  };

  P.enemy0initializer = function(actor1, actor2, probability) {
    var i;
    for (i = 0; i < 9; i++) this._enemyState[C.EN_ROTT1][i] = 0;
    for (i = 0; i < 9; i++) this._enHdlVar[C.EN_ROTT1][i] = 0;
    this._beenCheated = 0;
    return 1;
  };

  P.enemy1handler = function(actor1, actor2, probability) {
    var dist;
    var retval = 0;
    var act1damage = this._actor[actor1].damage;
    var act2damage = this._actor[actor2].damage;
    var act1x = this._actor[actor1].x;
    var act2x = this._actor[actor2].x;
    var H = this._enHdlVar[C.EN_ROTT2], S = this._enemyState[C.EN_ROTT2];
    var H1 = this._enHdlVar[C.EN_ROTT1], S1 = this._enemyState[C.EN_ROTT1];
    var rnd = this._vm._rnd;

    if (!this._actor[actor1].defunct) {
      if (H[1] > H[2]) {
        if (act1damage - act2damage >= 30) {
          if (rnd.getRandomNumber(probability - 1) != 1)
            H[0] = 0;
          else
            H[0] = 1;
        } else {
          H[0] = 1;
        }
        H[1] = 0;
        H[2] = rnd.getRandomNumber(probability * 2 - 1);
      }

      dist = ABS(act1x - act2x);

      if (H[3] > H[4]) {
        if (H[0] == 1) {
          if (this.weaponMaxRange(actor1) < dist) {
            if (act2x < act1x)
              this._actor[actor1].cursorX = -101;
            else
              this._actor[actor1].cursorX = 101;
          } else {
            if (this.weaponMinRange(actor1) > dist) {
              if (act2x < act1x)
                this._actor[actor1].cursorX = 101;
              else
                this._actor[actor1].cursorX = -101;
            } else {
              this._actor[actor1].cursorX = 0;
            }
          }
        } else {
          if (this.weaponMaxRange(actor2) >= dist) {
            if (act2x < act1x)
              this._actor[actor1].cursorX = 101;
            else
              this._actor[actor1].cursorX = -101;
          } else {
            this._actor[actor1].cursorX = 0;
          }
        }
        H[3] = 0;
        H[4] = rnd.getRandomNumber(probability - 1);
      }

      if (H[5] > H[6]) {
        if (this.weaponMaxRange(actor2) + 40 >= dist) {
          if (rnd.getRandomNumber(probability - 1) == 1)
            retval = 1;
        }
        if (this._actor[actor2].kicking) {
          if (this.weaponMaxRange(actor2) >= dist)
            if (rnd.getRandomNumber(probability * 2 - 1) <= 1)
              retval = 1;
        }
        // (sic) original resets the EN_ROTT1 variables here
        H1[5] = 0;
        H1[6] = (rnd.getRandomNumber(probability - 1) / 2) | 0;
      }

      if (this._actor[actor1].weapon == -1)
        retval = 2;

      if ((this._actor[actor1].field_54 == 0) &&
          (this._actor[actor2].lost == 0) &&
          (this._actor[actor1].lost == 0)) {
        if (this._actor[actor1].act[3].state == 54) {
          switch (rnd.getRandomNumber(9)) {
          case 3:
            if (!S[6]) { S[6] = 1; this.prepareScenePropScene(38, 0, 0); }
            break;
          case 8:
            if (!S[5]) { S[5] = 1; this.prepareScenePropScene(37, 0, 0); }
            break;
          default: break;
          }
        } else {
          switch (rnd.getRandomNumber(14)) {
          case 2:
            if (!S[2]) { S[2] = 1; this.prepareScenePropScene(34, 0, 0); }
            break;
          case 11:
            if (!S1[7]) { S1[7] = 1; this.prepareScenePropScene(39, 0, 0); }
            break;
          default: break;
          }
        }
      }
      H[1]++;
      H[3]++;
      H[5]++;
    }

    if (act1x > 310)
      this._actor[actor1].cursorX = -320;
    else if (act1x < 10)
      this._actor[actor1].cursorX = 320;
    else if (act1x > 280)
      this._actor[actor1].cursorX = -160;
    else if (this._actor[actor1].defunct)
      this._actor[actor1].cursorX = 0;

    // Shift+V cheat to win the battle
    if (this._enemyCheatCheck()) {
      this._beenCheated = 1;
      this._actor[1].damage = this._actor[1].maxdamage + 10;
    }

    return retval;
  };

  P.enemy1initializer = function(actor1, actor2, probability) {
    var i;
    for (i = 0; i < 9; i++) this._enemyState[C.EN_ROTT2][i] = 0;
    for (i = 0; i < 9; i++) this._enHdlVar[C.EN_ROTT2][i] = 0;
    this._beenCheated = 0;
    return 1;
  };

  P.enemy2handler = function(actor1, actor2, probability) {
    var dist;
    var retval = 0;
    var act1damage = this._actor[actor1].damage;
    var act2damage = this._actor[actor2].damage;
    var act1x = this._actor[actor1].x;
    var act2x = this._actor[actor2].x;
    var H = this._enHdlVar[C.EN_ROTT3], S = this._enemyState[C.EN_ROTT3];
    var rnd = this._vm._rnd;

    if (!this._actor[actor1].defunct) {
      if (H[1] > H[2]) {
        if (act1damage - act2damage >= 30) {
          if (rnd.getRandomNumber(probability - 1) != 1)
            H[0] = 0;
          else
            H[0] = 1;
        } else
          H[0] = 1;

        H[1] = 0;
        H[2] = rnd.getRandomNumber(probability * 2 - 1);
      }

      dist = ABS(act1x - act2x);

      if (H[3] > H[4]) {
        if (H[0] == 1) {
          if (this.weaponMaxRange(actor1) < dist) {
            if (act2x < act1x)
              this._actor[actor1].cursorX = -101;
            else
              this._actor[actor1].cursorX = 101;
          } else {
            if (this.weaponMinRange(actor1) > dist) {
              if (act2x < act1x)
                this._actor[actor1].cursorX = 101;
              else
                this._actor[actor1].cursorX = -101;
            } else {
              this._actor[actor1].cursorX = 0;
            }
          }
        } else {
          if (this.weaponMaxRange(actor2) >= dist) {
            if (act2x < act1x)
              this._actor[actor1].cursorX = 101;
            else
              this._actor[actor1].cursorX = -101;
          } else {
            this._actor[actor1].cursorX = 0;
          }
        }
        H[3] = 0;
        H[4] = rnd.getRandomNumber(probability - 1);
      }
      if (H[5] > H[6]) {
        if (this.weaponMaxRange(actor2) + 40 >= dist) {
          if (rnd.getRandomNumber(probability - 1) == 1)
            retval = 1;
        }
        if (this._actor[actor2].kicking) {
          if (this.weaponMaxRange(actor2) <= dist)
            if (rnd.getRandomNumber(probability * 2 - 1) <= 1)
              retval = 1;
        }
        H[5] = 0;
        H[6] = (rnd.getRandomNumber(probability - 1) / 2) | 0;
      }

      if (this._actor[actor1].weapon == -1)
        retval = 2;

      if ((this._actor[actor1].field_54 == 0) &&
          (this._actor[actor2].lost == 0) &&
          (this._actor[actor1].lost == 0)) {
        if (this._actor[actor1].act[3].state == 54) {
          switch (rnd.getRandomNumber(9)) {
          case 3:
            if (!S[1]) { S[1] = 1; this.prepareScenePropScene(26, 0, 0); }
            break;
          case 5:
            if (!S[3]) { S[3] = 1; this.prepareScenePropScene(28, 0, 0); }
            break;
          case 8:
            if (!S[2]) { S[2] = 1; this.prepareScenePropScene(27, 0, 0); }
            break;
          default: break;
          }
        } else {
          if (this._actor[actor1].kicking) {
            if (rnd.getRandomNumber(9) == 9) {
              if (!S[6]) { S[6] = 1; this.prepareScenePropScene(31, 0, 0); }
            }
          } else {
            if (rnd.getRandomNumber(14) == 7) {
              if (!S[5]) { S[5] = 1; this.prepareScenePropScene(30, 0, 0); }
            }
          }
        }
      }
      H[1]++;
      H[3]++;
      H[5]++;
    }

    if (act1x > 310)
      this._actor[actor1].cursorX = -320;
    else if (act1x < 10)
      this._actor[actor1].cursorX = 320;
    else if (act1x > 280)
      this._actor[actor1].cursorX = -160;

    // Shift+V cheat to win the battle
    if (this._enemyCheatCheck()) {
      this._beenCheated = 1;
      this._actor[1].damage = this._actor[1].maxdamage + 10;
    }

    return retval;
  };

  P.enemy2initializer = function(actor1, actor2, probability) {
    var i;
    for (i = 0; i < 7; i++) this._enemyState[C.EN_ROTT3][i] = 0;
    for (i = 0; i < 9; i++) this._enHdlVar[C.EN_ROTT3][i] = 0;
    this._beenCheated = 0;
    return 1;
  };

  P.enemy3handler = function(actor1, actor2, probability) {
    var dist;
    var retval = 0;
    var act1damage = this._actor[actor1].damage;
    var act2damage = this._actor[actor2].damage;
    var act1x = this._actor[actor1].x;
    var act2x = this._actor[actor2].x;
    var H = this._enHdlVar[C.EN_VULTF1], S = this._enemyState[C.EN_VULTF1];
    var rnd = this._vm._rnd;

    if (!this._actor[actor1].defunct) {
      if (H[1] > H[2]) {
        if (act1damage - act2damage >= 30) {
          if (rnd.getRandomNumber(probability - 1) != 1)
            H[0] = 0;
          else
            H[0] = 1;
        } else
          H[0] = 1;

        H[1] = 0;
        H[2] = rnd.getRandomNumber(probability * 2 - 1);
      }

      dist = ABS(act1x - act2x);

      if (H[3] > H[4]) {
        if (H[0] == 1) {
          if (this.weaponMaxRange(actor1) < dist) {
            if (act2x < act1x)
              this._actor[actor1].cursorX = -101;
            else
              this._actor[actor1].cursorX = 101;
          } else {
            if (this.weaponMinRange(actor1) > dist) {
              if (act2x < act1x)
                this._actor[actor1].cursorX = 101;
              else
                this._actor[actor1].cursorX = -101;
            } else {
              this._actor[actor1].cursorX = 0;
            }
          }
        } else {
          if (this.weaponMaxRange(actor2) >= dist) {
            if (act2x < act1x)
              this._actor[actor1].cursorX = 101;
            else
              this._actor[actor1].cursorX = -101;
          } else {
            this._actor[actor1].cursorX = 0;
          }
        }
        H[3] = 0;
        H[4] = rnd.getRandomNumber(probability - 1);
      }

      if (H[5] > H[6]) {
        if (H[0] == 1) {
          if (this.weaponMaxRange(actor2) + 40 >= dist)
            if (rnd.getRandomNumber(probability - 1) == 1)
              retval = 1;
        } else {
          if (this._actor[actor1].kicking)
            if (this.weaponMaxRange(actor2) >= dist)
              if (rnd.getRandomNumber(probability - 1) <= 1)
                retval = 1;
        }
        H[5] = 0;
        H[6] = (rnd.getRandomNumber(probability - 1) / 2) | 0;
      }

      if (this._actor[actor1].weapon == -1)
        retval = 2;

      if ((this._actor[actor1].field_54 == 0) &&
          (this._actor[actor2].lost == 0) &&
          (this._actor[actor1].lost == 0)) {
        H[8] = rnd.getRandomNumber(25);
        if (H[8] != H[7]) {
          switch (H[8]) {
          case 0:
            if (!S[4]) { S[4] = 1; this.prepareScenePropScene(3, 0, 0); }
            break;
          case 1:
            if (!S[1]) { S[1] = 1; this.prepareScenePropScene(4, 0, 0); }
            break;
          case 2:
            if (!S[2]) { S[2] = 1; this.prepareScenePropScene(5, 0, 0); }
            break;
          case 3:
            if (!S[3]) { S[3] = 1; this.prepareScenePropScene(6, 0, 0); }
            break;
          case 4:
            if (!S[4]) { S[4] = 1; this.prepareScenePropScene(7, 0, 0); }
            break;
          case 5:
            if (!S[5]) { S[5] = 1; this.prepareScenePropScene(8, 0, 0); }
            break;
          default: break;
          }
          H[7] = H[8];
        }
      }
      H[1]++;
      H[3]++;
      H[5]++;
    } else {
      this._actor[actor1].cursorX = 0;
    }

    if (act1x > 310)
      this._actor[actor1].cursorX = -320;
    else if (act1x < 10)
      this._actor[actor1].cursorX = 320;
    else if (act1x > 280)
      this._actor[actor1].cursorX = -160;

    // Shift+V cheat to win the battle
    if (this._enemyCheatCheck()) {
      this._beenCheated = 1;
      this._actor[1].damage = this._actor[1].maxdamage + 10;
    }

    return retval;
  };

  P.enemy3initializer = function(actor1, actor2, probability) {
    var i;
    for (i = 0; i < 6; i++) this._enemyState[C.EN_VULTF1][i] = 0;
    for (i = 0; i < 9; i++) this._enHdlVar[C.EN_VULTF1][i] = 0;
    this._beenCheated = 0;
    return 1;
  };

  P.enemy4handler = function(actor1, actor2, probability) {
    var dist;
    var retval = 0;
    var act1damage = this._actor[actor1].damage;
    var act2damage = this._actor[actor2].damage;
    var act1x = this._actor[actor1].x;
    var act2x = this._actor[actor2].x;
    var H = this._enHdlVar[C.EN_VULTM1], S = this._enemyState[C.EN_VULTM1];
    var rnd = this._vm._rnd;

    if (!this._actor[actor1].defunct) {
      if (H[1] > H[2]) {
        if (act1damage - act2damage >= 30) {
          if (rnd.getRandomNumber(probability - 1) != 1)
            H[0] = 0;
          else
            H[0] = 1;
        } else
          H[0] = 1;

        H[1] = 0;
        H[2] = rnd.getRandomNumber(probability * 2 - 1);
      }

      dist = ABS(act1x - act2x);

      if (H[3] > H[4]) {
        if (H[0] == 1) {
          if (this.weaponMaxRange(actor1) < dist) {
            if (act2x < act1x)
              this._actor[actor1].cursorX = -101;
            else
              this._actor[actor1].cursorX = 101;
          } else {
            if (this.weaponMinRange(actor1) > dist) {
              if (act2x < act1x)
                this._actor[actor1].cursorX = 101;
              else
                this._actor[actor1].cursorX = -101;
            } else {
              this._actor[actor1].cursorX = 0;
            }
          }
        } else {
          if (this.weaponMaxRange(actor2) >= dist) {
            if (act2x < act1x)
              this._actor[actor1].cursorX = 101;
            else
              this._actor[actor1].cursorX = -101;
          } else {
            this._actor[actor1].cursorX = 0;
          }
        }
        H[3] = 0;
        H[4] = rnd.getRandomNumber(probability - 1);
      }
      if (H[5] > H[6]) {
        if (this.weaponMaxRange(actor2) + 40 >= dist) {
          if (rnd.getRandomNumber(probability - 1) == 1)
            retval = 1;
        }
        if (this._actor[actor2].kicking) {
          if (this.weaponMaxRange(actor2) >= dist)
            if (rnd.getRandomNumber(probability * 2 - 1) <= 1)
              retval = 1;
        }
        H[5] = 0;
        H[6] = (rnd.getRandomNumber(probability - 1) / 2) | 0;
      }

      if (this._actor[actor1].weapon == -1)
        retval = 2;

      if ((this._actor[actor1].field_54 == 0) &&
          (this._actor[actor2].lost == 0) &&
          (this._actor[actor1].lost == 0)) {
        if (this._actor[actor1].act[3].state == 54) {
          switch (rnd.getRandomNumber(9)) {
          case 4:
            if (!S[7]) { S[7] = 1; this.prepareScenePropScene(46, 0, 0); }
            break;
          case 8:
            if (!S[8]) { S[8] = 1; this.prepareScenePropScene(47, 0, 0); }
            break;
          default: break;
          }
        } else {
          if (this._actor[actor1].kicking) {
            switch (rnd.getRandomNumber(9)) {
            case 3:
              this.prepareScenePropScene(44, 0, 0);
              break;
            case 9: // Original is 10 here which never happens
              this.prepareScenePropScene(45, 0, 0);
              break;
            default: break;
            }
          } else {
            if (this.weaponMaxRange(actor2) >= dist) {
              switch (rnd.getRandomNumber(9)) {
              case 3:
                if (!S[3]) { S[3] = 1; this.prepareScenePropScene(42, 0, 0); }
                break;
              case 9: // Original is 10 here which never happens
                if (!S[4]) { S[4] = 1; this.prepareScenePropScene(43, 0, 0); }
                break;
              default: break;
              }
            } else {
              switch (rnd.getRandomNumber(14)) {
              case 7:
                if (!S[9]) { S[9] = 1; this.prepareScenePropScene(48, 0, 0); }
                break;
              case 11:
                if (!S[1]) { S[1] = 1; this.prepareScenePropScene(40, 0, 0); }
                break;
              default: break;
              }
            }
          }
        }
      }
      H[1]++;
      H[3]++;
      H[5]++;
    }

    if (act1x > 310)
      this._actor[actor1].cursorX = -320;
    else if (act1x < 10)
      this._actor[actor1].cursorX = 320;
    else if (act1x > 280)
      this._actor[actor1].cursorX = -160;

    // Shift+V cheat to win the battle
    if (this._enemyCheatCheck()) {
      this._beenCheated = 1;
      this._actor[1].damage = this._actor[1].maxdamage + 10;
    }

    return retval;
  };

  P.enemy4initializer = function(actor1, actor2, probability) {
    var i;
    for (i = 0; i < 10; i++) this._enemyState[C.EN_VULTM1][i] = 0;
    for (i = 0; i < 9; i++) this._enHdlVar[C.EN_VULTM1][i] = 0;
    this._beenCheated = 0;
    return 1;
  };

  P.enemy5handler = function(actor1, actor2, probability) {
    var retval = 0;
    var act1damage = this._actor[actor1].damage;
    var act1x = this._actor[actor1].x;
    var act2x = this._actor[actor2].x;
    var H = this._enHdlVar[C.EN_VULTF2], S = this._enemyState[C.EN_VULTF2];
    var rnd = this._vm._rnd;

    var dist = ABS(act1x - act2x);

    if (this.weaponMaxRange(actor1) >= dist) {
      if (!H[2])
        H[3]++;
      H[1] = 1;
    } else {
      H[1] = 0;
    }

    if (!this._actor[actor1].defunct) {
      if (H[3] >= 2 || act1damage) {
        this._actor[actor1].damage = 10;

        if (this.weaponMaxRange(actor1) <= dist) {
          if (act2x < act1x)
            this._actor[actor1].cursorX = -101;
          else
            this._actor[actor1].cursorX = 101;
        } else {
          this._actor[actor1].cursorX = 0;
        }

        if (this.weaponMaxRange(actor1) + 20 >= dist)
          if (rnd.getRandomNumber(probability - 1) == 1)
            retval = 1;
      } else {
        if (this.weaponMaxRange(actor2) >= dist && this._actor[actor2].weapon == C.INV_CHAINSAW) {
          if (this._actor[actor2].kicking || (rnd.getRandomNumber(probability - 1) == 1))
            retval = 1;
        }
        this._actor[actor1].cursorX = 0;
        if (H[0] >= 100)
          H[3] = 3;
      }

      if ((this._actor[actor1].field_54 == 0) &&
          (this._actor[actor2].lost == 0) &&
          (this._actor[actor1].lost == 0)) {
        if (this._actor[actor1].act[3].state == 54)
          switch (rnd.getRandomNumber(9)) {
          case 4:
            if (!S[6]) { S[6] = 1; this.prepareScenePropScene(15, 0, 0); }
            break;
          case 8:
            if (!S[3]) { S[3] = 1; this.prepareScenePropScene(12, 0, 0); }
            break;
          default: break;
          }
        else {
          if (this._actor[actor1].kicking) {
            switch (rnd.getRandomNumber(9)) {
            case 2:
              if (!S[8]) { S[8] = 1; this.prepareScenePropScene(17, 0, 0); }
              break;
            case 5:
              this.prepareScenePropScene(11, 0, 0);
              S[2] = 1;
              break;
            case 9: // Original is 10
              S[1] = 1;
              this.prepareScenePropScene(10, 0, 0);
              break;
            default: break;
            }
          } else {
            switch (rnd.getRandomNumber(14)) {
            case 3:
              if (!S[4]) { S[4] = 1; this.prepareScenePropScene(13, 0, 0); }
              break;
            case 11:
              if (!S[5]) { S[5] = 1; this.prepareScenePropScene(14, 0, 0); }
              break;
            default: break;
            }
          }
        }
      }
    }

    if (this._actor[actor1].weapon == -1)
      retval = 2;

    if (act1x > 310)
      this._actor[actor1].cursorX = -320;
    else if (act1x < 10)
      this._actor[actor1].cursorX = 320;
    else if (act1x > 280)
      this._actor[actor1].cursorX = -160;
    else if (this._actor[actor1].defunct)
      this._actor[actor1].cursorX = 0;

    H[2] = H[1];
    H[0]++;

    // Shift+V cheat to win the battle
    if (this._enemyCheatCheck()) {
      this._beenCheated = 1;
      this._actor[1].damage = this._actor[1].maxdamage + 10;
      this._actor[1].act[2].state = 113;
    }

    return retval;
  };

  P.enemy5initializer = function(actor1, actor2, probability) {
    var i;
    for (i = 0; i < 9; i++) this._enemyState[C.EN_VULTF2][i] = 0;
    for (i = 0; i < 9; i++) this._enHdlVar[C.EN_VULTF2][i] = 0;
    this._beenCheated = 0;
    return 1;
  };

  P.enemy6handler = function(actor1, actor2, probability) {
    var retval = 0;
    var act1damage = this._actor[actor1].damage;
    var act1x = this._actor[actor1].x;
    var act2x = this._actor[actor2].x;
    var H = this._enHdlVar[C.EN_VULTM2], S = this._enemyState[C.EN_VULTM2];
    var S1 = this._enemyState[C.EN_VULTF1];
    var rnd = this._vm._rnd;

    if (this._actor[actor2].weapon == C.INV_CHAINSAW)
      retval = 1;

    var dist = ABS(act1x - act2x);

    _label1: {
      if (this._actor[actor1].defunct) {
        if (this._currScenePropIdx == 50 && this._currScenePropSubIdx == 3)
          retval = 1;
      } else {
        if (act1damage > 0 || H[0] > 20) {
          this._actor[actor1].damage = 10;
          if (!H[1] && !this._actor[actor1].lost) {
            if (!this._actor[actor1].field_54) {
              switch (rnd.getRandomNumber(3)) {
              case 0:
                if (!S[1]) { S[1] = 1; this.prepareScenePropScene(19, 0, 0); }
                break;
              case 1:
                if (!S[2]) { S[2] = 1; this.prepareScenePropScene(20, 0, 0); }
                break;
              case 2:
                if (!S[3]) { S[3] = 1; this.prepareScenePropScene(21, 0, 0); }
                break;
              case 3:
                if (!S[4]) { S[4] = 1; this.prepareScenePropScene(22, 0, 0); }
                break;
              default: break;
              }
              H[1] = 1;
              break _label1;
            }
          } else {
            if (this._actor[actor1].field_54 == 0 &&
                this._actor[actor1].lost == 0) {
              retval = 1;
              H[0] = 0;
            }
          }
        } else {
          if (this.weaponMaxRange(actor2) >= dist) {
            if (act2x < act1x)
              this._actor[actor1].cursorX = 101;
            else
              this._actor[actor1].cursorX = -101;
          } else {
            this._actor[actor1].cursorX = 0;
          }
        }

        if ((H[1] == 0) &&
            (this._actor[actor1].field_54 == 0) &&
            (this._actor[actor2].lost == 0) &&
            (this._actor[actor1].lost == 0)) {
          switch (rnd.getRandomNumber(14)) {
          case 2:
            if (!S[5]) { S[5] = 1; this.prepareScenePropScene(23, 0, 0); }
            break;
          case 7:
            if (!S1[6]) { S1[6] = 1; this.prepareScenePropScene(24, 0, 0); }
            break;
          default: break;
          }
        }
      }
    }

    if (act1x > 310)
      this._actor[actor1].cursorX = -320;
    else if (act1x < 219)
      this._actor[actor1].cursorX = 320;
    else if (act1x > 280)
      this._actor[actor1].cursorX = -160;
    else
      this._actor[actor1].cursorX = 0;

    if (this._actor[actor1].weapon == -1)
      retval = 2;

    H[0]++;

    // Shift+V cheat to win the battle
    if (this._enemyCheatCheck()) {
      this._beenCheated = 1;
      this._actor[0].act[2].state = 97;
      this.smlayer_setActorFacing(0, 2, 20, 180);
      this._actor[0].act[2].room = 0;
      this._actor[0].act[1].room = 0;
      this._actor[0].act[0].room = 0;
      this.smlayer_setActorLayer(1, 2, 25);
      this.smlayer_setActorCostume(1, 2, this.readArray(45));
      this.smlayer_setActorFacing(1, 2, 6, 180);
      this._actor[1].act[2].state = 97;
      this._actor[1].act[2].room = 1;
      this._actor[1].act[1].room = 0;
      this._actor[1].act[0].room = 0;
    }

    if (this._actor[actor1].lost)
      retval = 0;

    return retval;
  };

  P.enemy6initializer = function(actor1, actor2, probability) {
    var i;
    for (i = 0; i < 7; i++) this._enemyState[C.EN_VULTM2][i] = 0;
    for (i = 0; i < 9; i++) this._enHdlVar[C.EN_VULTM2][i] = 0;
    this._beenCheated = 0;
    return 1;
  };

  P.enemy7handler = function(actor1, actor2, probability) {
    var retval = 0;
    var act1damage = this._actor[actor1].damage;
    var act1x = this._actor[actor1].x;
    var act2x = this._actor[actor2].x;
    var H = this._enHdlVar[C.EN_CAVEFISH];

    var dist = ABS(act1x - act2x);

    _labelA: {
      if (H[1] >= 600) {
        H[2] = 1;
        H[1] = 0;
      } else {
        if (!H[2]) {
          if (this.weaponMaxRange(actor2) + 30 >= dist) {
            if (act2x < act1x)
              this._actor[actor1].cursorX = 101;
            else
              this._actor[actor1].cursorX = -101;
          } else {
            this._actor[actor1].cursorX = 0;
          }
          break _labelA;
        }
      }

      if (this.weaponMaxRange(actor1) <= dist) {
        if (act2x < act1x)
          this._actor[actor1].cursorX = -101;
        else
          this._actor[actor1].cursorX = 101;
      } else {
        this._actor[actor1].cursorX = 0;
      }
    }

    if (act1x > 310)
      this._actor[actor1].cursorX = -320;
    else if (act1x < 10)
      this._actor[actor1].cursorX = 320;

    if (dist <= 95)
      retval = 1;

    if (this._actor[actor1].weapon == -1)
      retval = 2;

    H[1]++;
    H[0] = act1damage;

    // Shift+V cheat to win the battle
    if (this._enemyCheatCheck()) {
      this._beenCheated = 1;
      this._actor[1].damage = this._actor[1].maxdamage + 10;
      this._actor[1].act[2].state = 102;
    }

    return retval;
  };

  P.enemy7initializer = function(actor1, actor2, probability) {
    var i;
    for (i = 0; i < 9; i++) this._enHdlVar[C.EN_CAVEFISH][i] = 0;
    this._beenCheated = 0;
    return 1;
  };

  P.enemy8handler = function(actor1, actor2, probability) {
    this._actor[actor1].cursorX = 0;
    return 0;
  };

  P.enemy8initializer = function(actor1, actor2, probability) {
    return 1;
  };

  P.ouchSoundEnemy = function() {
    var tmp;

    this._actor[1].act[3].state = 52;

    switch (this._currEnemy) {
    case C.EN_VULTF1:
      if (this._actor[0].weapon == C.INV_DUST) {
        this.smlayer_startVoice(287);
      } else {
        if (this._vm._rnd.getRandomNumber(1)) {
          this.smlayer_startVoice(279);
        } else {
          this.smlayer_startVoice(280);
        }
      }
      break;
    case C.EN_VULTF2:
      this.smlayer_startVoice(271);
      break;
    case C.EN_VULTM1:
      this.smlayer_startVoice(162);
      break;
    case C.EN_ROTT1:
      tmp = this._vm._rnd.getRandomNumber(2);
      if (!tmp) {
        this.smlayer_startVoice(216);
      } else if (tmp == 1) {
        this.smlayer_startVoice(217);
      } else {
        this.smlayer_startVoice(218);
      }
      break;
    case C.EN_ROTT2:
      tmp = this._vm._rnd.getRandomNumber(2);
      if (!tmp) {
        this.smlayer_startVoice(243);
      } else if (tmp == 1) {
        this.smlayer_startVoice(244);
      } else {
        this.smlayer_startVoice(245);
      }
      break;
    case C.EN_ROTT3:
      this.smlayer_startVoice(230);
      break;
    case C.EN_VULTM2:
      this.smlayer_startVoice(180);
      break;
    default:
      this.smlayer_startVoice(99);
      break;
    }
  };

  P.loadScenePropSounds = function(scenePropNum) {
    var num = 0;
    var res = 1;

    if (this._sceneProp[scenePropNum + num].index != 1) {
      while (num < 12) {
        res &= this.smlayer_loadSound(this._sceneProp[scenePropNum + num].sound, 0, 2) ? 1 : 0;
        num = this._sceneProp[scenePropNum + num].index;

        if (!num)
          break;
      }
    }

    return res != 0;
  };

  P.turnEnemy = function(battle) {
    var buttons;

    if (this._actor[1].damage < this._actor[1].maxdamage) {
      this._actor[1].lost = false;
    } else {
      if (!this._actor[1].lost && !this._actor[0].lost) {
        this._actor[1].lost = true;
        this._actor[1].act[2].state = 36;
        this._actor[1].act[1].state = 36;
        this._actor[1].act[0].state = 36;
        this._actor[1].act[1].room = 0;
        this._actor[1].act[0].room = 0;
      }
    }

    buttons = 0;

    if (this._actor[1].lost == 0)
      if (battle)
        buttons = this.actionEnemy();

    this.actor11Reaction(buttons);
    this.actor12Reaction(buttons);
    this.actor13Reaction(buttons);
    this.actor10Reaction(buttons);
  };

  P.actor11Reaction = function(buttons) {
    var tmpx, tmpy;
    var a = this._actor[1];

    this.chooseEnemyWeaponAnim(buttons);

    switch (a.tilt) {
    case -3:
      if (a.act[1].state != 41 || a.weaponClass != a.animWeaponClass) {
        this.setEnemyAnimation(1, 6);
        a.act[1].state = 41;
      }

      if (a.cursorX >= -100) {
        this.setEnemyAnimation(1, 7);
        a.act[1].state = 40;
        a.field_8 = 48;
        a.tilt = -2;
      }

      a.x += (a.cursorX / 32) | 0;
      break;
    case -2:
      if (a.act[1].state != 40 || a.weaponClass != a.animWeaponClass) {
        this.setEnemyAnimation(1, 7);
        a.act[1].state = 40;
      }
      if (a.field_8 == 48)
        a.tilt = -1;
      else
        a.tilt = -3;

      a.x += (a.cursorX / 32) | 0;
      break;
    case -1:
      if (a.act[1].state != 39 || a.weaponClass != a.animWeaponClass) {
        this.setEnemyAnimation(1, 8);
        a.act[1].state = 39;
      }

      if (a.field_8 == 48)
        a.tilt = 0;
      else
        a.tilt = -2;

      a.x += (a.cursorX / 32) | 0;
      break;
    case 0:
      if (a.act[1].state != 1 || a.weaponClass != a.animWeaponClass) {
        this.setEnemyAnimation(1, 9);
        a.act[1].state = 1;
      }
      a.field_8 = 1;
      if (a.cursorX < -100) {
        this.setEnemyAnimation(1, 8);
        a.act[1].state = 39;
        a.field_8 = 46;
        a.tilt = -1;
      } else {
        if (a.cursorX > 100) {
          this.setEnemyAnimation(1, 10);
          a.act[1].state = 55;
          a.field_8 = 49;
          a.tilt = 1;
        }
      }
      break;
    case 1:
      if (a.act[1].state != 55 || a.weaponClass != a.animWeaponClass) {
        this.setEnemyAnimation(1, 10);
        a.act[1].state = 55;
      }
      if (a.field_8 == 51)
        a.tilt = 0;
      else
        a.tilt = 2;

      a.x += (a.cursorX / 32) | 0;
      break;
    case 2:
      if (a.act[1].state != 56 || a.weaponClass != a.animWeaponClass) {
        this.setEnemyAnimation(1, 11);
        a.act[1].state = 56;
      }
      if (a.field_8 == 51)
        a.tilt = 1;
      else
        a.tilt = 3;

      a.x += (a.cursorX / 32) | 0;
      break;
    case 3:
      if (a.act[1].state != 57 || a.weaponClass != a.animWeaponClass) {
        this.setEnemyAnimation(1, 12);
        a.act[1].state = 57;
      }

      if (a.cursorX <= 100) {
        this.setEnemyAnimation(1, 11);
        a.act[1].state = 56;
        a.field_8 = 51;
        a.tilt = 2;
      }

      a.x += (a.cursorX / 32) | 0;
      break;
    default:
      break;
    }

    tmpx = a.x;
    tmpy = a.y + a.y1;

    if (a.act[1].room)
      this.smlayer_putActor(1, 1, tmpx, tmpy, this._smlayer_room2);
    else
      this.smlayer_putActor(1, 1, tmpx, tmpy, this._smlayer_room);

    a.animWeaponClass = a.weaponClass;
  };

  P.chooseEnemyWeaponAnim = function(buttons) {
    // kick
    if ((buttons & 1) && (!this._actor[0].lost)) {
      if (!this._kickEnemyProgress && this.actor0StateFlags2(this._actor[1].act[2].state + this._actor[1].weapon * 119)) {
        switch (this._actor[1].weapon) {
        case C.INV_CHAIN: this._actor[1].act[2].state = 10; break;
        case C.INV_CHAINSAW: this._actor[1].act[2].state = 14; break;
        case C.INV_MACE: this._actor[1].act[2].state = 18; break;
        case C.INV_2X4: this._actor[1].act[2].state = 22; break;
        case C.INV_WRENCH: this._actor[1].act[2].state = 26; break;
        case C.INV_BOOT: this._actor[1].act[2].state = 93; break;
        case C.INV_HAND: this._actor[1].act[2].state = 2; break;
        case C.INV_DUST: this._actor[1].act[2].state = 89; break;
        default: break;
        }
        this._kickEnemyProgress = true;
      }
    } else {
      this._kickEnemyProgress = false;
    }

    // switch weapon
    if ((buttons & 2) && (this._currEnemy != C.EN_TORQUE)) {
      if (this._weaponEnemyJustSwitched || this._actor[1].act[2].state == 35 ||
          this._actor[1].act[2].state == 34)
        return;

      switch (this._actor[1].weapon) {
      case C.INV_CHAIN:
      case C.INV_CHAINSAW:
      case C.INV_MACE:
      case C.INV_2X4:
      case C.INV_WRENCH:
        this._actor[1].act[2].state = 35;
        this.smlayer_setActorFacing(1, 2, 24, 180);
        break;
      case C.INV_BOOT:
      case C.INV_HAND:
      case C.INV_DUST:
        // fallthrough
      default:
        this.switchEnemyWeapon();
      }

      this._weaponEnemyJustSwitched = true;
    } else {
      this._weaponEnemyJustSwitched = false;
    }
  };

  P.switchEnemyWeapon = function() {
    do {
      this._actor[1].weapon++;
      if (this._actor[1].weapon > 7)
        this._actor[1].weapon = C.INV_CHAIN;
    } while (!this._actor[1].inventory[this._actor[1].weapon]);

    switch (this._actor[1].weapon) {
    case C.INV_CHAIN:
    case C.INV_CHAINSAW:
    case C.INV_MACE:
    case C.INV_2X4:
    case C.INV_WRENCH:
      this.smlayer_setActorCostume(1, 2, this.readArray(this._enemy[this._currEnemy].costume4));
      this.smlayer_setActorFacing(1, 2, 18, 180);
      this._actor[1].weaponClass = 1;
      this._actor[1].act[2].state = 34;
      break;
    case C.INV_BOOT:
      this._actor[1].weaponClass = 2;
      this._actor[1].act[2].state = 1;
      break;
    case C.INV_HAND:
      this.smlayer_setActorCostume(1, 2, this.readArray(this._enemy[this._currEnemy].costume4));
      this._actor[1].weaponClass = 2;
      this._actor[1].act[2].state = 1;
      break;
    case C.INV_DUST:
      this.setEnemyState();
      break;
    default:
      break;
    }
  };

  P.setEnemyState = function() {
    if (this._actor[1].lost)
      return;

    this._actor[1].act[2].animTilt = -1000;

    if (this._currEnemy == C.EN_CAVEFISH) {
      this._actor[1].weaponClass = 2;
      if (!this._roadBumps)
        this._actor[1].act[2].state = 98;
      else
        this._actor[1].act[2].state = 99;

      return;
    }

    switch (this._actor[1].weapon) {
    case C.INV_CHAIN:
      this._actor[1].weaponClass = 1;
      this._actor[1].act[2].state = 63;
      break;
    case C.INV_CHAINSAW:
      this._actor[1].weaponClass = 1;
      this._actor[1].act[2].state = 64;
      break;
    case C.INV_MACE:
      this._actor[1].weaponClass = 1;
      this._actor[1].act[2].state = 65;
      break;
    case C.INV_2X4:
      this._actor[1].weaponClass = 1;
      this._actor[1].act[2].state = 66;
      break;
    case C.INV_WRENCH:
      this._actor[1].weaponClass = 1;
      this._actor[1].act[2].state = 62;
      break;
    case C.INV_BOOT:
    case C.INV_HAND:
    case C.INV_DUST:
      this._actor[1].weaponClass = 2;
      this._actor[1].act[2].state = 1;
      break;
    default:
      break;
    }
  };

  P.actor12Reaction = function(buttons) {
    var tmp, tmp2;
    var A1 = this._actor[1], A0 = this._actor[0], B = A1.act[2];
    var E = this._enemy[this._currEnemy];

    switch (B.state) {
    case 1:
      this.smlayer_setActorLayer(1, 2, 5);
      A1.weaponClass = 2;
      A1.kicking = false;

      switch (A1.tilt) {
      case -3:
        if (B.animTilt != -3) {
          this.smlayer_setActorFacing(1, 2, 6, 180);
          B.animTilt = -3;
        }
        break;
      case -2:
        if (A1.field_8 == 48)
          this.smlayer_setActorFacing(1, 2, 7, 180);
        B.animTilt = -2;
        break;
      case -1:
        if (A1.field_8 == 46)
          this.smlayer_setActorFacing(1, 2, 8, 180);
        B.animTilt = -1;
        break;
      case 0:
        if (B.animTilt) {
          this.smlayer_setActorFacing(1, 2, 9, 180);
          B.animTilt = 0;
        }
        break;
      case 1:
        if (A1.field_8 == 49)
          this.smlayer_setActorFacing(1, 2, 10, 180);
        B.animTilt = 1;
        break;
      case 2:
        if (A1.field_8 == 51)
          this.smlayer_setActorFacing(1, 2, 11, 180);
        B.animTilt = 2;
        break;
      case 3:
        if (B.animTilt != 3) {
          this.smlayer_setActorFacing(1, 2, 12, 180);
          B.animTilt = 3;
        }
        break;
      default:
        break;
      }
      B.tilt = 0;
      break;
    case 2:
      this.smlayer_setActorLayer(1, 2, 4);
      this.smlayer_setActorFacing(1, 2, 17, 180);
      A1.kicking = true;
      A1.weaponClass = 1;
      B.state = 3;
      B.tilt = this.calcTilt(A1.tilt);
      this.smlayer_startSfx(63);
      break;
    case 3:
      this.smlayer_setActorLayer(1, 2, 4);
      A1.weaponClass = 1;
      if (B.frame >= 6) {
        tmp = this.calcBenDamage(1, 1);
        if (tmp == 1)
          this.smlayer_startSfx(60);
        else if (tmp == 1000)
          this.smlayer_startSfx(62);
        this.smlayer_setActorFacing(1, 2, 20, 180);
        B.state = 4;
      }
      A1.kicking = true;
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 4:
      this.smlayer_setActorLayer(1, 2, 5);
      A1.weaponClass = 1;
      A1.kicking = true;
      if (B.frame >= 2) {
        this.smlayer_setActorFacing(1, 2, 9, 180);
        B.state = 1;
        B.animTilt = -1000;
        A1.weaponClass = 2;
        A1.kicking = false;
      }
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 5:
      this.smlayer_setActorLayer(1, 2, 5);
      break;
    case 10:
      this.smlayer_setActorLayer(1, 2, 4);
      A1.weaponClass = 1;
      A1.kicking = true;
      this.smlayer_setActorFacing(1, 2, 19, 180);
      B.state = 11;
      B.tilt = this.calcTilt(A1.tilt);
      this.smlayer_startSfx(75);
      break;
    case 11:
      this.smlayer_setActorLayer(1, 2, 4);
      A1.weaponClass = 1;
      A1.kicking = true;
      if (B.frame >= 2) {
        if (this.weaponEnemyIsEffective()) {
          this.smlayer_setActorFacing(1, 2, 22, 180);
          B.state = 79;
        } else {
          this.smlayer_setActorFacing(1, 2, 20, 180);
          B.state = 12;
        }
      }
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 12:
      this.smlayer_setActorLayer(1, 2, 4);
      A1.weaponClass = 1;
      A1.kicking = true;
      if (B.frame >= 1) {
        switch (A0.weapon) {
        case C.INV_CHAIN:
        case C.INV_CHAINSAW:
        case C.INV_MACE:
        case C.INV_2X4:
        case C.INV_DUST:
        case C.INV_WRENCH:
        case C.INV_BOOT:
          tmp = this.calcBenDamage(1, 1);
          if (tmp == 1)
            this.smlayer_startSfx(73);
          if (tmp == 1000)
            this.smlayer_startSfx(74);
          break;
        case C.INV_HAND:
          if (this.calcBenDamage(1, 0))
            this.smlayer_startSfx(73);
          break;
        default:
          break;
        }
        this.smlayer_setActorFacing(1, 2, 21, 180);
        B.state = 13;
      }
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 13:
      this.smlayer_setActorLayer(1, 2, 5);
      A1.weaponClass = 1;
      A1.kicking = false;
      if (B.frame >= 3) {
        this.smlayer_setActorFacing(1, 2, 25, 180);
        B.state = 63;
      }
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 14:
      this.smlayer_setActorLayer(1, 2, 8);
      A1.weaponClass = 1;
      A1.kicking = true;
      this.smlayer_setActorFacing(1, 2, 19, 180);
      B.state = 15;
      B.tilt = this.calcTilt(A1.tilt);
      this.smlayer_startSfx(78);
      break;
    case 15:
      this.smlayer_setActorLayer(1, 2, 8);
      A1.weaponClass = 1;
      A1.kicking = true;
      if (B.frame >= 5) {
        switch (A0.weapon) {
        case C.INV_CHAIN:
        case C.INV_CHAINSAW:
        case C.INV_MACE:
        case C.INV_2X4:
        case C.INV_WRENCH:
          if (this.weaponEnemyIsEffective()) {
            this.smlayer_setActorFacing(1, 2, 22, 180);
            B.state = 81;
          } else {
            this.smlayer_setActorFacing(1, 2, 20, 180);
            B.state = 16;
          }
          break;
        default:
          this.smlayer_setActorFacing(1, 2, 20, 180);
          B.state = 16;
          break;
        }
      }
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 16:
      this.smlayer_setActorLayer(1, 2, 8);
      A1.weaponClass = 1;
      A1.kicking = true;
      if (B.frame >= 3) {
        switch (A0.weapon) {
        case C.INV_CHAIN:
        case C.INV_CHAINSAW:
        case C.INV_MACE:
        case C.INV_2X4:
        case C.INV_WRENCH:
          tmp = this.calcBenDamage(1, 1);
          if (tmp == 1)
            this.smlayer_startSfx(76);
          if (tmp == 1000)
            this.smlayer_startSfx(77);
          break;
        default:
          this.calcBenDamage(1, 0);
          break;
        }
        this.smlayer_setActorFacing(1, 2, 21, 180);
        B.state = 17;
      }
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 17:
      this.smlayer_setActorLayer(1, 2, 5);
      A1.weaponClass = 1;
      A1.kicking = false;
      if (B.frame >= 1) {
        this.smlayer_setActorFacing(1, 2, 26, 180);
        B.state = 64;
        this.smlayer_stopSound(76);
      }
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 18:
      this.smlayer_setActorLayer(1, 2, 4);
      A1.weaponClass = 1;
      A1.kicking = true;
      this.smlayer_setActorFacing(1, 2, 19, 180);
      B.state = 19;
      B.tilt = this.calcTilt(A1.tilt);
      this.smlayer_startSfx(69);
      if (!A1.field_54) {
        tmp = this._vm._rnd.getRandomNumber(4);
        if (tmp == 1)
          this.smlayer_startSfx(213);
        else if (tmp == 3)
          this.smlayer_startSfx(215);
      }
      break;
    case 19:
      this.smlayer_setActorLayer(1, 2, 4);
      A1.weaponClass = 1;
      if (B.frame >= 3) {
        switch (A0.weapon) {
        case C.INV_CHAIN:
          if (A0.kicking) {
            A0.act[2].state = 108;
            B.state = 110;
          } else {
            this.smlayer_setActorFacing(1, 2, 20, 180);
            B.state = 20;
          }
          break;
        case C.INV_CHAINSAW:
          if (A0.kicking || A0.field_44)
            B.state = 106;
          else {
            this.smlayer_setActorFacing(1, 2, 20, 180);
            B.state = 20;
          }
          break;
        case C.INV_BOOT:
        case C.INV_DUST:
          this.smlayer_setActorFacing(1, 2, 20, 180);
          B.state = 20;
          break;
        default:
          if (this.weaponEnemyIsEffective()) {
            this.smlayer_setActorFacing(1, 2, 22, 180);
            B.state = 77;
          } else {
            this.smlayer_setActorFacing(1, 2, 20, 180);
            B.state = 20;
          }
          break;
        }
      }
      A1.kicking = true;
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 20:
      this.smlayer_setActorLayer(1, 2, 4);
      A1.weaponClass = 1;
      A1.kicking = true;
      if (B.frame >= 1) {
        switch (A1.weapon) {
        case C.INV_CHAINSAW:
        case C.INV_MACE:
        case C.INV_2X4:
        case C.INV_BOOT:
          tmp = this.calcBenDamage(1, 1);
          if (tmp == 1)
            this.smlayer_startSfx(67);
          else if (tmp == 1000)
            this.smlayer_startSfx(68);
          break;
        default:
          this.calcBenDamage(1, 0);
          break;
        }
        this.smlayer_setActorFacing(1, 2, 21, 180);
        B.state = 21;
      }
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 21:
      this.smlayer_setActorLayer(1, 2, 5);
      A1.weaponClass = 1;
      A1.kicking = false;
      if (B.frame >= 5) {
        this.smlayer_setActorFacing(1, 2, 25, 180);
        this.smlayer_setActorLayer(1, 2, 5);
        B.state = 65;
      }
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 22:
      this.smlayer_setActorLayer(1, 2, 4);
      A1.weaponClass = 0;
      A1.kicking = true;
      this.smlayer_setActorFacing(1, 2, 19, 180);
      B.state = 23;
      B.tilt = this.calcTilt(A1.tilt);
      this.smlayer_startSfx(81);
      break;
    case 23:
      this.smlayer_setActorLayer(1, 2, 4);
      A1.weaponClass = 0;
      A1.kicking = true;
      if (B.frame >= 3) {
        if (this.weaponEnemyIsEffective()) {
          this.smlayer_setActorFacing(1, 2, 22, 180);
          B.state = 83;
        } else {
          this.smlayer_setActorFacing(1, 2, 20, 180);
          B.state = 24;

          if (!A1.field_54)
            this.smlayer_startSfx(246);
        }
      }
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 24:
      this.smlayer_setActorLayer(1, 2, 4);
      A1.weaponClass = 0;
      A1.kicking = true;
      if (B.frame >= 1) {
        tmp = this.calcBenDamage(1, 1);

        if (tmp == 1)
          this.smlayer_startSfx(79);

        if (tmp == 1000)
          this.smlayer_startSfx(80);

        this.smlayer_setActorFacing(1, 2, 21, 180);
        B.state = 25;
      }
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 25:
      this.smlayer_setActorLayer(1, 2, 5);
      A1.weaponClass = 0;
      A1.kicking = false;
      if (B.frame >= 3) {
        this.smlayer_setActorFacing(1, 2, 25, 180);
        B.state = 66;
        A1.weaponClass = 1;
      }
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 26:
      this.smlayer_setActorLayer(1, 2, 4);
      A1.weaponClass = 1;
      A1.kicking = true;
      this.smlayer_setActorFacing(1, 2, 19, 180);
      B.state = 27;
      B.tilt = this.calcTilt(A1.tilt);
      this.smlayer_startSfx(72);
      break;
    case 27:
      this.smlayer_setActorLayer(1, 2, 4);
      A1.weaponClass = 1;
      A1.kicking = true;
      if (B.frame >= 1) {
        if (this.weaponEnemyIsEffective()) {
          this.smlayer_setActorFacing(1, 2, 22, 180);
          B.state = 75;
        } else {
          this.smlayer_setActorFacing(1, 2, 20, 180);
          B.state = 28;
        }
      }
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 28:
      this.smlayer_setActorLayer(1, 2, 4);
      A1.weaponClass = 1;
      A1.kicking = true;
      if (B.frame >= 3) {
        tmp = this.calcBenDamage(1, 1);
        if (tmp == 1)
          this.smlayer_startSfx(70);
        else if (tmp == 1000)
          this.smlayer_startSfx(71);

        this.smlayer_setActorFacing(1, 2, 21, 180);
        B.state = 29;
      }
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 29:
      this.smlayer_setActorLayer(1, 2, 5);
      A1.weaponClass = 1;
      A1.kicking = false;
      if (B.frame >= 6) {
        this.smlayer_setActorFacing(1, 2, 25, 180);
        B.state = 62;
        A1.kicking = false;
      }
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 34:
      this.smlayer_setActorLayer(1, 2, 5);
      A1.kicking = false;

      if (!this.smlayer_actorNeedRedraw(1, 2)) {
        this.setEnemyState();
        B.tilt = 0;
        // no break in the original, so tilt gets overridden on next line
      }
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 35:
      this.smlayer_setActorLayer(1, 2, 5);
      A1.kicking = false;

      if (!this.smlayer_actorNeedRedraw(1, 2))
        this.switchEnemyWeapon();
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 36:
      A1.lost = true;
      A1.field_54 = 1;
      A1.cursorX = 0;
      A1.kicking = false;
      this.smlayer_setActorCostume(1, 2, this.readArray(E.costumevar));
      this.smlayer_setActorFacing(1, 2, 6, 180);
      this.smlayer_setActorLayer(1, 2, 25);
      B.state = 37;

      this.smlayer_startSfx(96);
      switch (this._currEnemy) {
      case C.EN_ROTT1:
        this.smlayer_startVoice(212);
        break;
      case C.EN_ROTT2:
        this.smlayer_startVoice(259);
        break;
      case C.EN_ROTT3:
        this.smlayer_startVoice(232);
        break;
      case C.EN_VULTF1:
        this.smlayer_startVoice(281);
        break;
      case C.EN_VULTF2:
        this.smlayer_startVoice(276);
        break;
      default:
        break;
      }
      break;
    case 37:
      A1.cursorX = 0;
      A1.kicking = false;

      if (B.frame < E.maxframe) {
        if (A1.x >= 50 && A1.x <= 270)
          break;

        if (B.frame < ((E.maxframe / 2) | 0))
          break;
      }
      if (this._currSceneId == 21) {
        this.queueSceneSwitch(22, 0, "rottflip.san", 64, 0, 0, 0);
        B.state = 38;
      } else {
        this.queueSceneSwitch(11, 0, E.filename, 64, 0, 0, 0);
        B.state = 38;
      }
      break;
    case 38:
      this.smlayer_setActorLayer(1, 2, 25);
      A1.kicking = false;

      if (B.frame < E.maxframe + 20)
        break;

      B.frame = 0;

      if (this._currSceneId == 21) {
        this.queueSceneSwitch(22, 0, "rottflip.san", 64, 0, 0, 0);
        B.state = 38;
      } else {
        this.queueSceneSwitch(11, 0, E.filename, 64, 0, 0, 0);
        B.state = 38;
      }
      break;
    case 63:
      this.smlayer_setActorLayer(1, 2, 5);
      if (B.animTilt) {
        this.smlayer_setActorFacing(1, 2, 25, 180);
        B.animTilt = 0;
      }
      A1.weaponClass = 1;
      A1.kicking = false;
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 64:
      this.smlayer_setActorLayer(1, 2, 5);
      if (B.animTilt) {
        this.smlayer_setActorFacing(1, 2, 26, 180);
        B.animTilt = 0;
      }
      A1.weaponClass = 1;
      A1.kicking = false;
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 62:
    case 65:
    case 66:
      this.smlayer_setActorLayer(1, 2, 5);
      if (B.animTilt) {
        this.smlayer_setActorFacing(1, 2, 25, 180);
        B.animTilt = 0;
      }
      A1.weaponClass = 1;
      A1.kicking = false;
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 73:
      this.smlayer_setActorLayer(1, 2, 6);
      A1.weaponClass = 1;
      A1.kicking = false;
      A1.field_44 = true;
      if (B.frame >= 2 && !this._kickEnemyProgress) {
        this.smlayer_setActorFacing(1, 2, 19, 180);
        B.state = 74;
      }
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 74:
      this.smlayer_setActorLayer(1, 2, 6);
      A1.weaponClass = 1;
      A1.kicking = false;
      A1.field_44 = false;
      if (B.frame >= 2) {
        this.smlayer_setActorFacing(1, 2, 9, 180);
        B.state = 1;
        A1.weaponClass = 2;
      }
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 75:
      this.smlayer_setActorLayer(1, 2, 6);
      A1.weaponClass = 1;
      A1.kicking = false;
      A1.field_44 = true;
      if (B.frame >= 4 && !this._kickEnemyProgress) {
        this.smlayer_setActorFacing(1, 2, 23, 180);
        B.state = 76;
      }
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 76:
      this.smlayer_setActorLayer(1, 2, 6);
      A1.weaponClass = 1;
      A1.kicking = false;
      A1.field_44 = false;
      if (B.frame >= 4) {
        this.smlayer_setActorFacing(1, 2, 25, 180);
        B.state = 62;
      }
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 77:
      this.smlayer_setActorLayer(1, 2, 6);
      A1.weaponClass = 1;
      A1.kicking = false;
      A1.field_44 = true;
      if (B.frame >= 1 && !this._kickEnemyProgress) {
        this.smlayer_setActorFacing(1, 2, 23, 180);
        B.state = 78;
      }
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 78:
      this.smlayer_setActorLayer(1, 2, 6);
      A1.weaponClass = 1;
      A1.kicking = false;
      A1.field_44 = false;
      if (B.frame >= 5) {
        this.smlayer_setActorFacing(1, 2, 25, 180);
        B.state = 65;
      }
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 79:
      this.smlayer_setActorLayer(1, 2, 6);
      A1.weaponClass = 1;
      A1.kicking = false;
      A1.field_44 = true;
      if (B.frame >= 1 && !this._kickEnemyProgress) {
        this.smlayer_setActorFacing(1, 2, 23, 180);
        B.state = 80;
      }
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 80:
      this.smlayer_setActorLayer(1, 2, 6);
      A1.weaponClass = 1;
      A1.kicking = false;
      A1.field_44 = false;
      if (B.frame >= 6) {
        this.smlayer_setActorFacing(1, 2, 25, 180);
        B.state = 63;
      }
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 81:
      this.smlayer_setActorLayer(1, 2, 6);
      A1.weaponClass = 1;
      A1.kicking = false;
      A1.field_44 = true;
      if (B.frame >= 2 && !this._kickEnemyProgress) {
        this.smlayer_setActorFacing(1, 2, 23, 180);
        B.state = 82;
      }
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 82:
      this.smlayer_setActorLayer(1, 2, 6);
      A1.weaponClass = 1;
      A1.kicking = false;
      A1.field_44 = false;
      if (B.frame >= 3) {
        this.smlayer_setActorFacing(1, 2, 26, 180);
        B.state = 64;
      }
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 83:
      this.smlayer_setActorLayer(1, 2, 6);
      A1.weaponClass = 0;
      A1.kicking = false;
      A1.field_44 = true;
      if (B.frame >= 2 && !this._kickEnemyProgress) {
        this.smlayer_setActorFacing(1, 2, 23, 180);
        B.state = 84;
      }
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 84:
      this.smlayer_setActorLayer(1, 2, 6);
      A1.weaponClass = 0;
      A1.kicking = false;
      A1.field_44 = false;
      if (B.frame >= 5) {
        this.smlayer_setActorFacing(1, 2, 25, 180);
        B.state = 66;
      }
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 89:
      this.smlayer_setActorLayer(1, 2, 26);
      A1.weaponClass = 1;
      A1.kicking = false;
      if (this._roadBumps)
        this.smlayer_setActorFacing(1, 2, 13, 180);
      else
        this.smlayer_setActorFacing(1, 2, 12, 180);

      this.smlayer_startSfx(100);
      B.state = 90;
      B.tilt = this.calcTilt(A1.tilt);
      this.smlayer_setActorLayer(1, 2, 26);
      break;
    case 90:
      this.smlayer_setActorLayer(1, 2, 26);
      A1.weaponClass = 2;
      A1.kicking = false;
      if (B.frame >= 5)
        if (A1.x - A0.x <= 125)
          A0.damage += 90;

      if (B.frame >= 12) {
        A1.kicking = false;
        this.setEnemyState();
        this.smlayer_setActorLayer(1, 2, 5);
      }
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 91:
      this.smlayer_setActorLayer(1, 2, 26);
      A1.kicking = false;
      break;
    case 92:
    case 96:
      this.smlayer_setActorLayer(1, 2, 5);
      A1.kicking = false;
      break;
    case 93:
      this.smlayer_setActorLayer(1, 2, 4);
      A1.weaponClass = 1;
      A1.kicking = false;
      this.smlayer_setActorFacing(1, 2, 18, 180);
      B.state = 94;
      B.tilt = this.calcTilt(A1.tilt);
      this.smlayer_startSfx(102);
      break;
    case 94:
      this.smlayer_setActorLayer(1, 2, 4);
      A1.weaponClass = 1;
      A1.kicking = false;
      if (B.frame >= 15) {
        this.smlayer_setActorCostume(1, 2, this.readArray(44));
        this.smlayer_setActorFacing(1, 2, 6, 180);
        B.state = 95;
        A1.act[0].room = 0;
        A1.act[1].room = 0;
      }
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 95:
      this.smlayer_setActorLayer(1, 2, 4);
      A1.kicking = false;
      if (B.frame >= 19) {
        this.queueSceneSwitch(1, this._smush_minedrivFlu, "minedriv.san", 64, 0,
                              this._continueFrame1, 1300);
        B.state = 96;
      }
      break;
    case 97:
      this.smlayer_setActorLayer(1, 2, 25);
      A1.lost = true;
      if (B.frame >= 18) {
        this.writeArray(7, 1);
        this._enemy[C.EN_VULTM2].isEmpty = 1;
        this.queueSceneSwitch(12, 0, "getnitro.san", 0, 0, 0, 0);
      }
      break;
    case 98:
      this.smlayer_setActorLayer(1, 2, 5);
      if (B.animTilt) {
        this.smlayer_setActorFacing(1, 2, 6, 180);
        B.animTilt = 0;
      }
      if (this._roadBumps) {
        this.smlayer_setActorFacing(1, 2, 7, 180);
        B.state = 100;
      }
      A1.kicking = false;
      break;
    case 99:
      this.smlayer_setActorLayer(1, 2, 5);
      if (B.animTilt) {
        this.smlayer_setActorFacing(1, 2, 9, 180);
        B.animTilt = 0;
      }
      if (!this._roadBumps) {
        this.smlayer_setActorFacing(1, 2, 8, 180);
        B.state = 101;
      }
      A1.kicking = false;
      break;
    case 100:
      this.smlayer_setActorLayer(1, 2, 5);
      if (B.frame >= 4) {
        this.smlayer_setActorFacing(1, 2, 9, 180);
        B.state = 99;
      }
      A1.kicking = false;
      break;
    case 101:
      this.smlayer_setActorLayer(1, 2, 5);
      if (B.frame >= 4) {
        this.smlayer_setActorFacing(1, 2, 6, 180);
        B.state = 98;
      }
      A1.kicking = false;
      break;
    case 102:
      A1.lost = true;
      A1.cursorX = 0;
      A1.kicking = false;
      this.smlayer_setActorCostume(1, 2, this.readArray(40));
      this.smlayer_setActorFacing(1, 2, 6, 180);
      this.smlayer_setActorLayer(1, 2, 25);
      B.state = 103;
      break;
    case 103:
      A1.kicking = false;

      if (B.frame >= 18 || ((A1.x < 50 || A1.x > 270) &&
                            B.frame >= 9)) {
        this._enemy[C.EN_CAVEFISH].isEmpty = 1;
        this.queueSceneSwitch(20, 0, "wr2_cvko.san", 64, 0, 0, 0);
        B.state = 38;
      }
      break;
    case 106:
      this.smlayer_setActorLayer(1, 2, 5);
      A1.weaponClass = 1;
      A1.kicking = false;
      this.smlayer_setActorFacing(1, 2, 29, 180);
      B.state = 107;
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 107:
      this.smlayer_setActorLayer(1, 2, 5);
      A1.weaponClass = 1;
      A1.kicking = false;
      if (B.frame >= 8)
        A1.damage = A1.maxdamage + 10;

      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 108:
      this.smlayer_setActorLayer(1, 2, 5);
      A1.weaponClass = 1;
      A1.kicking = false;
      this.smlayer_setActorFacing(1, 2, 28, 180);
      B.state = 109;
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 109:
      this.smlayer_setActorLayer(1, 2, 5);
      A1.weaponClass = 1;
      A1.kicking = false;
      if (B.frame >= 6)
        A1.damage = A1.maxdamage + 10;

      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 110:
      this.smlayer_setActorLayer(1, 2, 4);
      A1.weaponClass = 1;
      A1.kicking = false;
      this.smlayer_setActorFacing(1, 2, 30, 180);
      B.state = 111;
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 111:
      this.smlayer_setActorLayer(1, 2, 4);
      A1.weaponClass = 1;
      A1.kicking = false;
      if (B.frame >= 7) {
        this.smlayer_setActorFacing(1, 2, 25, 180);
        B.state = 65;
        this.smlayer_setActorLayer(1, 2, 5);
      }
      B.tilt = this.calcTilt(A1.tilt);
      break;
    case 113:
      A1.lost = true;
      A1.kicking = false;
      this.smlayer_setActorCostume(1, 2, this.readArray(46));
      this.smlayer_setActorFacing(1, 2, 6, 180);
      this.smlayer_setActorLayer(1, 2, 25);
      A1.act[1].room = 0;
      A1.act[0].room = 0;
      A1.cursorX = 0;
      B.state = 114;
      this._enemy[C.EN_VULTF2].isEmpty = 1;
      this.smlayer_startVoice(275);
      break;
    case 114:
      this.smlayer_setActorLayer(1, 2, 25);
      A1.kicking = false;

      if (B.frame >= 16 || ((A1.x < 50 || A1.x > 270) &&
                            (B.frame >= 8))) {
        this.queueSceneSwitch(11, 0, E.filename, 64, 0, 0, 0);
        B.state = 38;
      }
      break;
    case 115:
      A1.lost = true;
      A1.kicking = false;
      this.smlayer_setActorCostume(1, 2, this.readArray(47));
      this.smlayer_setActorFacing(1, 2, 6, 180);
      this.smlayer_setActorLayer(1, 2, 25);
      A1.act[1].room = 0;
      A1.act[0].room = 0;
      A1.cursorX = 0;
      B.state = 116;
      break;
    case 116:
      this.smlayer_setActorLayer(1, 2, 25);
      A1.kicking = false;

      if (B.frame >= 17 || ((A1.x < 50 || A1.x > 270) &&
                            B.frame >= 8)) {
        this.queueSceneSwitch(11, 0, E.filename, 64, 0, 0, 0);
        B.state = 38;
      }
      break;
    default:
      break;
    }
    tmp = A1.x + B.tilt - 17;
    tmp2 = A1.y + A1.y1 - 98;

    if (B.room)
      this.smlayer_putActor(1, 2, tmp, tmp2, this._smlayer_room2);
    else
      this.smlayer_putActor(1, 2, tmp, tmp2, this._smlayer_room);
  };

  P.calcEnemyDamage = function(arg_0, arg_4) {
    if ((this._actor[1].x - this._actor[0].x > this.weaponMaxRange(0)) ||
        (this._actor[1].x - this._actor[0].x < this.weaponMinRange(0)))
      return 0;

    if (this._actor[1].field_44 && arg_4)
      return 1000;

    if (!this.actor1StateFlags(this._actor[1].act[2].state))
      return 0;

    if (arg_0) {
      this.ouchSoundEnemy();
      this._actor[1].damage += this.weaponDamage(0);
    }

    return 1;
  };

  P.weaponEnemyIsEffective = function() {
    if ((this._actor[1].x - this._actor[0].x > this.weaponMaxRange(1)) ||
        (this._actor[1].x - this._actor[0].x < this.weaponMinRange(1)) ||
        !this._actor[0].kicking)
      return false;

    return true;
  };

  P.actor13Reaction = function(buttons) {
    var tmp;
    var A1 = this._actor[1], B = A1.act[3];

    switch (B.state) {
    case 1:
    case 54:
      A1.field_54 = 0;
      break;
    case 52:
      if (A1.runningSound)
        this.smlayer_stopSound(A1.runningSound);

      if (this._currScenePropIdx)
        this.shutCurrentScene();

      A1.runningSound = 0;
      A1.defunct = 0;
      A1.field_54 = 0;
      this.smlayer_setActorFacing(1, 3, 15, 180);
      B.state = 53;
      break;
    case 53:
      A1.field_54 = 0;
      if (B.frame >= 2) {
        this.smlayer_setActorFacing(1, 3, 16, 180);
        B.state = 54;
      }
      break;
    case 69:
      if (B.frame >= 2)
        B.state = 70;
      break;
    case 70:
      if (A1.scenePropSubIdx) {
        this.smlayer_setActorFacing(1, 3, 4, 180);
        tmp = this._currScenePropIdx + A1.scenePropSubIdx;
        if (!this.smlayer_startVoice(this._sceneProp[tmp].sound))
          A1.runningSound = 0;
        else
          A1.runningSound = this._sceneProp[tmp].sound;
        B.state = 72;
      } else {
        B.state = 118;
      }
      break;
    case 71:
      A1.field_54 = 0;
      if (B.frame >= 2)
        B.state = 1;
      break;
    case 72:
      if (A1.runningSound) {
        if (!this.smlayer_isSoundRunning(A1.runningSound)) {
          this.smlayer_setActorFacing(1, 3, 5, 180);
          B.state = 70;
          A1.scenePropSubIdx = 0;
        }
      } else {
        tmp = this._currScenePropIdx + A1.scenePropSubIdx;
        if (this._sceneProp[tmp].counter >= this._sceneProp[tmp].maxCounter) {
          this.smlayer_setActorFacing(1, 3, 5, 180);
          B.state = 70;
          A1.scenePropSubIdx = 0;
          A1.runningSound = 0;
        }
      }
      break;
    case 117:
      this.smlayer_setActorFacing(1, 3, 13, 180);
      A1.field_54 = 1;
      B.state = 69;
      break;
    case 118:
      this.smlayer_setActorFacing(1, 3, 14, 180);
      B.state = 71;
      break;
    default:
      break;
    }
  };

  // FIXME: this is exact actor00Reaction. Combine
  P.actor10Reaction = function(buttons) {
    var tmpx, tmpy;
    var A1 = this._actor[1], B = A1.act[0];

    switch (A1.tilt) {
    case -3:
      if (B.state != 41) {
        this.smlayer_setActorFacing(1, 0, 6, 180);
        B.state = 41;
      }
      break;
    case -2:
      if (B.state != 40) {
        this.smlayer_setActorFacing(1, 0, 7, 180);
        B.state = 40;
      }
      break;
    case -1:
      if (B.state != 39) {
        this.smlayer_setActorFacing(1, 0, 8, 180);
        B.state = 39;
      }
      break;
    case 0:
      if (B.state != 1) {
        this.smlayer_setActorFacing(1, 0, 9, 180);
        B.state = 1;
      }
      break;
    case 1:
      if (B.state != 55) {
        this.smlayer_setActorFacing(1, 0, 10, 180);
        B.state = 55;
      }
      break;
    case 2:
      if (B.state != 56) {
        this.smlayer_setActorFacing(1, 0, 11, 180);
        B.state = 56;
      }
      break;
    case 3:
      if (B.state != 57) {
        this.smlayer_setActorFacing(1, 0, 12, 180);
        B.state = 57;
      }
      break;
    default:
      break;
    }
    tmpx = A1.x + A1.x1;
    tmpy = A1.y + A1.y1;

    if (B.room)
      this.smlayer_putActor(1, 0, tmpx, tmpy, this._smlayer_room2);
    else
      this.smlayer_putActor(1, 0, tmpx, tmpy, this._smlayer_room);
  };

  P.actionEnemy = function() {
    var buttons;
    var A1 = this._actor[1];

    if (A1.enemyHandler != -1)
      buttons = this.enemyHandler(A1.enemyHandler, 1, 0, A1.probability);
    else
      buttons = this.enemyHandler(C.EN_TORQUE, 1, 0, A1.probability);

    if (A1.tilt) {
      A1.speed += (A1.cursorX / 40) | 0;
    } else {
      if (A1.speed < 0)
        A1.speed++;
      else
        A1.speed--;
    }

    if (A1.speed > 8)
      A1.speed = 8;

    if (A1.speed < -8)
      A1.speed = -8;

    A1.x += this._actor[0].speed;

    if (A1.x > 250)
      A1.x--;
    else if (A1.x < 250)
      A1.x++;

    if (A1.x > 320) {
      A1.x = 320;
      A1.damage++;
      A1.x1 = -A1.x1;
      A1.damage++;

      return buttons;
    }

    if (!A1.lost) {
      if (this._actor[0].x + 90 > A1.x)
        A1.x = this._actor[0].x + 90;
    }

    if (A1.x < 0) {
      A1.x = 0;
      A1.x1 = -A1.x1;
      A1.damage++;
    } else if (A1.x > 310) {
      A1.x1 = -A1.x1;
      A1.damage++;
    }

    return buttons;
  };
})();
