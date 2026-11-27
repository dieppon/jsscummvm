/*
 * iMUSE Digital (ScummVM engines/scumm/imuse_digi/dimuse_tables.h/.cpp):
 * the music state/sequence tables of The Dig, The Curse of Monkey Island
 * (and its demo) and Full Throttle, which the script module
 * (dimuse_scripts.js) looks songs up in. Each row is a plain object with
 * the C++ struct's field names; char arrays are strings. Exported as
 * s.DiMUSETables under the C++ variable names.
 *
 * struct imuseRoomMap      {roomId, stateIndex1, offset, stateIndex2, attribPos, stateIndex3}
 * struct imuseDigTable     {transitionType, soundId, name, attribPos, hookId, filename}
 * struct imuseComiTable    {transitionType, soundId, name, attribPos, hookId, fadeOutDelay, filename}
 * struct imuseFtNames      {name}
 * struct imuseFtStateTable {audioName, transitionType, volume, name}
 * struct imuseFtSeqTable   {audioName, transitionType, volume}
 */
(function() {
  "use strict";

  var s = ScummVM.engines.SCUMM;
  var T = s.DiMUSETables = {};

  // imuseRoomMap _digStateMusicMap[]
  T._digStateMusicMap = [
    {roomId: 0, stateIndex1: 0, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 1, stateIndex1: 0, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 2, stateIndex1: 2, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 4, stateIndex1: 3, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 5, stateIndex1: 3, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 6, stateIndex1: 3, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 7, stateIndex1: 3, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 8, stateIndex1: 4, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 9, stateIndex1: 5, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 10, stateIndex1: 4, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 12, stateIndex1: 5, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 14, stateIndex1: 5, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 15, stateIndex1: 6, offset: 29, stateIndex2: 7, attribPos: 0, stateIndex3: 0},
    {roomId: 16, stateIndex1: 8, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 17, stateIndex1: 1, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 18, stateIndex1: 9, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 19, stateIndex1: 9, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 20, stateIndex1: 6, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 21, stateIndex1: 6, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 22, stateIndex1: 44, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 23, stateIndex1: 10, offset: 7, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 24, stateIndex1: 26, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 25, stateIndex1: 17, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 26, stateIndex1: 17, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 27, stateIndex1: 18, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 28, stateIndex1: 1, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 29, stateIndex1: 20, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 30, stateIndex1: 22, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 31, stateIndex1: 23, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 32, stateIndex1: 22, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 33, stateIndex1: 26, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 34, stateIndex1: 24, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 35, stateIndex1: 1, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 36, stateIndex1: 1, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 37, stateIndex1: 42, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 38, stateIndex1: 43, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 39, stateIndex1: 44, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 40, stateIndex1: 1, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 41, stateIndex1: 43, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 42, stateIndex1: 44, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 43, stateIndex1: 43, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 44, stateIndex1: 45, offset: 117, stateIndex2: 45, attribPos: 114, stateIndex3: 46},
    {roomId: 47, stateIndex1: 1, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 48, stateIndex1: 43, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 49, stateIndex1: 44, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 51, stateIndex1: 1, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 53, stateIndex1: 28, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 54, stateIndex1: 28, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 55, stateIndex1: 29, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 56, stateIndex1: 29, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 57, stateIndex1: 29, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 58, stateIndex1: 31, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 59, stateIndex1: 1, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 60, stateIndex1: 37, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 61, stateIndex1: 39, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 62, stateIndex1: 38, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 63, stateIndex1: 39, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 64, stateIndex1: 39, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 65, stateIndex1: 40, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 67, stateIndex1: 40, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 68, stateIndex1: 39, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 69, stateIndex1: 1, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 70, stateIndex1: 49, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 73, stateIndex1: 50, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 75, stateIndex1: 51, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 76, stateIndex1: 1, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 77, stateIndex1: 52, offset: 7, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 78, stateIndex1: 63, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 79, stateIndex1: 1, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 82, stateIndex1: 21, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 85, stateIndex1: 1, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 86, stateIndex1: 0, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 89, stateIndex1: 33, offset: 6, stateIndex2: 35, attribPos: 5, stateIndex3: 34},
    {roomId: 90, stateIndex1: 16, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 91, stateIndex1: 57, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 88, stateIndex1: 32, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 92, stateIndex1: 25, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 93, stateIndex1: 0, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 95, stateIndex1: 19, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 80, stateIndex1: 41, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 81, stateIndex1: 48, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 83, stateIndex1: 27, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 94, stateIndex1: 36, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 40, stateIndex1: 1, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 96, stateIndex1: 13, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 97, stateIndex1: 14, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 98, stateIndex1: 11, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 99, stateIndex1: 15, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 100, stateIndex1: 17, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 101, stateIndex1: 38, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 103, stateIndex1: 0, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 104, stateIndex1: 0, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 11, stateIndex1: 44, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 3, stateIndex1: 47, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 105, stateIndex1: 30, offset: 128, stateIndex2: 29, attribPos: 0, stateIndex3: 0},
    {roomId: 106, stateIndex1: 0, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 107, stateIndex1: 1, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 108, stateIndex1: 1, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 47, stateIndex1: 1, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 50, stateIndex1: 1, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 52, stateIndex1: 0, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 71, stateIndex1: 1, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 13, stateIndex1: 1, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 72, stateIndex1: 1, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 46, stateIndex1: 33, offset: 6, stateIndex2: 35, attribPos: 5, stateIndex3: 34},
    {roomId: 74, stateIndex1: 1, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 84, stateIndex1: 1, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 66, stateIndex1: 1, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 102, stateIndex1: 1, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 109, stateIndex1: 1, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 110, stateIndex1: 2, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 45, stateIndex1: 1, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 87, stateIndex1: 1, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: 111, stateIndex1: 1, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0},
    {roomId: -1, stateIndex1: 1, offset: 0, stateIndex2: 0, attribPos: 0, stateIndex3: 0}
  ];

  // imuseDigTable _digStateMusicTable[]
  T._digStateMusicTable = [
    {transitionType: 0, soundId: 1000, name: "STATE_NULL", attribPos: 0, hookId: 0, filename: ""}, // 00
    {transitionType: 0, soundId: 1001, name: "stateNoChange", attribPos: 0, hookId: 0, filename: ""}, // 01
    {transitionType: 3, soundId: 1100, name: "stateAstShip", attribPos: 2, hookId: 0, filename: "ASTERO~1.IMU"}, // 02
    {transitionType: 3, soundId: 1120, name: "stateAstClose", attribPos: 2, hookId: 0, filename: "ASTERO~2.IMU"}, // 03
    {transitionType: 3, soundId: 1140, name: "stateAstInside", attribPos: 0, hookId: 0, filename: "ASTERO~3.IMU"}, // 04
    {transitionType: 3, soundId: 1150, name: "stateAstCore", attribPos: 0, hookId: 2, filename: "ASTERO~4.IMU"}, // 05
    {transitionType: 3, soundId: 1200, name: "stateCanyonClose", attribPos: 0, hookId: 1, filename: "CANYON~1.IMU"}, // 06
    {transitionType: 3, soundId: 1205, name: "stateCanyonClose_m", attribPos: 0, hookId: 0, filename: "CANYON~2.IMU"}, // 07
    {transitionType: 3, soundId: 1210, name: "stateCanyonOver", attribPos: 0, hookId: 1, filename: "CANYON~3.IMU"}, // 08
    {transitionType: 3, soundId: 1220, name: "stateCanyonWreck", attribPos: 0, hookId: 1, filename: "CANYON~4.IMU"}, // 09
    {transitionType: 3, soundId: 1300, name: "stateNexusCanyon", attribPos: 10, hookId: 0, filename: "NEXUS(~1.IMU"}, // 10
    {transitionType: 3, soundId: 1310, name: "stateNexusPlan", attribPos: 10, hookId: 0, filename: "NEXUS(~1.IMU"}, // 11
    {transitionType: 3, soundId: 1320, name: "stateNexusRamp", attribPos: 10, hookId: 0, filename: "NEXUS(~2.IMU"}, // 12
    {transitionType: 3, soundId: 1330, name: "stateNexusMuseum", attribPos: 10, hookId: 0, filename: "NEXUS(~3.IMU"}, // 13
    {transitionType: 3, soundId: 1340, name: "stateNexusMap", attribPos: 10, hookId: 0, filename: "NEXUS(~4.IMU"}, // 14
    {transitionType: 3, soundId: 1350, name: "stateNexusTomb", attribPos: 10, hookId: 0, filename: "NE3706~5.IMU"}, // 15
    {transitionType: 3, soundId: 1360, name: "stateNexusCath", attribPos: 10, hookId: 0, filename: "NE3305~5.IMU"}, // 16
    {transitionType: 3, soundId: 1370, name: "stateNexusAirlock", attribPos: 0, hookId: 0, filename: "NE2D3A~5.IMU"}, // 17
    {transitionType: 3, soundId: 1380, name: "stateNexusPowerOff", attribPos: 0, hookId: 1, filename: "NE8522~5.IMU"}, // 18
    {transitionType: 3, soundId: 1400, name: "stateMuseumTramNear", attribPos: 0, hookId: 1, filename: "TRAM(M~1.IMU"}, // 19
    {transitionType: 3, soundId: 1410, name: "stateMuseumTramFar", attribPos: 0, hookId: 0, filename: "TRAM(M~2.IMU"}, // 20
    {transitionType: 3, soundId: 1420, name: "stateMuseumLockup", attribPos: 0, hookId: 0, filename: "MUSEUM~1.IMU"}, // 21
    {transitionType: 3, soundId: 1433, name: "stateMuseumPool", attribPos: 22, hookId: 1, filename: "MUSEUM~2.IMU"}, // 22
    {transitionType: 3, soundId: 1436, name: "stateMuseumSpire", attribPos: 22, hookId: 2, filename: "MUSEUM~3.IMU"}, // 23
    {transitionType: 3, soundId: 1440, name: "stateMuseumMuseum", attribPos: 22, hookId: 2, filename: "MUSEUM~4.IMU"}, // 24
    {transitionType: 3, soundId: 1450, name: "stateMuseumLibrary", attribPos: 0, hookId: 0, filename: "MUB575~5.IMU"}, // 25
    {transitionType: 3, soundId: 1460, name: "stateMuseumCavern", attribPos: 0, hookId: 0, filename: "MUF9BE~5.IMU"}, // 26
    {transitionType: 3, soundId: 1500, name: "stateTombTramNear", attribPos: 0, hookId: 1, filename: "TRAM(T~1.IMU"}, // 27
    {transitionType: 3, soundId: 1510, name: "stateTombBase", attribPos: 28, hookId: 2, filename: "TOMB(A~1.IMU"}, // 28
    {transitionType: 3, soundId: 1520, name: "stateTombSpire", attribPos: 28, hookId: 2, filename: "TOMB(A~2.IMU"}, // 29
    {transitionType: 3, soundId: 1530, name: "stateTombCave", attribPos: 28, hookId: 2, filename: "TOMB(A~3.IMU"}, // 30
    {transitionType: 3, soundId: 1540, name: "stateTombCrypt", attribPos: 31, hookId: 1, filename: "TOMB(C~1.IMU"}, // 31
    {transitionType: 3, soundId: 1550, name: "stateTombGuards", attribPos: 31, hookId: 1, filename: "TOMB(C~2.IMU"}, // 32
    {transitionType: 3, soundId: 1560, name: "stateTombInner", attribPos: 0, hookId: 1, filename: "TOMB(I~1.IMU"}, // 33
    {transitionType: 3, soundId: 1570, name: "stateTombCreator1", attribPos: 0, hookId: 0, filename: "TOMB(C~3.IMU"}, // 34
    {transitionType: 3, soundId: 1580, name: "stateTombCreator2", attribPos: 0, hookId: 0, filename: "TOMB(C~4.IMU"}, // 35
    {transitionType: 3, soundId: 1600, name: "statePlanTramNear", attribPos: 0, hookId: 1, filename: "TRAM(P~1.IMU"}, // 36
    {transitionType: 3, soundId: 1610, name: "statePlanTramFar", attribPos: 0, hookId: 0, filename: "TRAM(P~2.IMU"}, // 37
    {transitionType: 3, soundId: 1620, name: "statePlanBase", attribPos: 38, hookId: 2, filename: "PLAN(A~1.IMU"}, // 38
    {transitionType: 3, soundId: 1630, name: "statePlanSpire", attribPos: 38, hookId: 2, filename: "PLAN(A~2.IMU"}, // 39
    {transitionType: 3, soundId: 1650, name: "statePlanDome", attribPos: 0, hookId: 0, filename: "PLAN(D~1.IMU"}, // 40
    {transitionType: 3, soundId: 1700, name: "stateMapTramNear", attribPos: 0, hookId: 1, filename: "TRAM(M~3.IMU"}, // 41
    {transitionType: 3, soundId: 1710, name: "stateMapTramFar", attribPos: 0, hookId: 0, filename: "TRAM(M~4.IMU"}, // 42
    {transitionType: 3, soundId: 1720, name: "stateMapCanyon", attribPos: 43, hookId: 2, filename: "MAP(AM~1.IMU"}, // 43
    {transitionType: 3, soundId: 1730, name: "stateMapExposed", attribPos: 43, hookId: 2, filename: "MAP(AM~2.IMU"}, // 44
    {transitionType: 3, soundId: 1750, name: "stateMapNestEmpty", attribPos: 43, hookId: 2, filename: "MAP(AM~4.IMU"}, // 45
    {transitionType: 3, soundId: 1760, name: "stateMapNestMonster", attribPos: 0, hookId: 0, filename: "MAP(MO~1.IMU"}, // 46
    {transitionType: 3, soundId: 1770, name: "stateMapKlein", attribPos: 0, hookId: 0, filename: "MAP(KL~1.IMU"}, // 47
    {transitionType: 3, soundId: 1800, name: "stateCathTramNear", attribPos: 0, hookId: 1, filename: "TRAM(C~1.IMU"}, // 48
    {transitionType: 3, soundId: 1810, name: "stateCathTramFar", attribPos: 0, hookId: 0, filename: "TRAM(C~2.IMU"}, // 49
    {transitionType: 3, soundId: 1820, name: "stateCathLab", attribPos: 50, hookId: 1, filename: "CATH(A~1.IMU"}, // 50
    {transitionType: 3, soundId: 1830, name: "stateCathOutside", attribPos: 50, hookId: 1, filename: "CATH(A~2.IMU"}, // 51
    {transitionType: 3, soundId: 1900, name: "stateWorldMuseum", attribPos: 52, hookId: 0, filename: "WORLD(~1.IMU"}, // 52
    {transitionType: 3, soundId: 1901, name: "stateWorldPlan", attribPos: 52, hookId: 0, filename: "WORLD(~2.IMU"}, // 53
    {transitionType: 3, soundId: 1902, name: "stateWorldTomb", attribPos: 52, hookId: 0, filename: "WORLD(~3.IMU"}, // 54
    {transitionType: 3, soundId: 1903, name: "stateWorldMap", attribPos: 52, hookId: 0, filename: "WORLD(~4.IMU"}, // 55
    {transitionType: 3, soundId: 1904, name: "stateWorldCath", attribPos: 52, hookId: 0, filename: "WO3227~5.IMU"}, // 56
    {transitionType: 3, soundId: 1910, name: "stateEye1", attribPos: 0, hookId: 0, filename: "EYE1~1.IMU"}, // 57
    {transitionType: 3, soundId: 1911, name: "stateEye2", attribPos: 0, hookId: 0, filename: "EYE2~1.IMU"}, // 58
    {transitionType: 3, soundId: 1912, name: "stateEye3", attribPos: 0, hookId: 0, filename: "EYE3~1.IMU"}, // 59
    {transitionType: 3, soundId: 1913, name: "stateEye4", attribPos: 0, hookId: 0, filename: "EYE4~1.IMU"}, // 60
    {transitionType: 3, soundId: 1914, name: "stateEye5", attribPos: 0, hookId: 0, filename: "EYE5~1.IMU"}, // 61
    {transitionType: 3, soundId: 1915, name: "stateEye6", attribPos: 0, hookId: 0, filename: "EYE6~1.IMU"}, // 62
    {transitionType: 3, soundId: 1916, name: "stateEye7", attribPos: 0, hookId: 0, filename: "EYE7~1.IMU"}, // 63
    {transitionType: 0, soundId: -1, name: "", attribPos: 0, hookId: 0, filename: ""}
  ];

  // imuseDigTable _digSeqMusicTable[]
  T._digSeqMusicTable = [
    {transitionType: 0, soundId: 2000, name: "SEQ_NULL", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 0, soundId: 2005, name: "seqLogo", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 0, soundId: 2010, name: "seqIntro", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 6, soundId: 2020, name: "seqExplosion1b", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 3, soundId: 2030, name: "seqAstTunnel1a", attribPos: 0, hookId: 0, filename: "SEQ(AS~1.IMU"},
    {transitionType: 6, soundId: 2031, name: "seqAstTunnel2b", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 4, soundId: 2032, name: "seqAstTunnel3a", attribPos: 0, hookId: 0, filename: "SEQ(AS~2.IMU"},
    {transitionType: 5, soundId: 2040, name: "seqToPlanet1b", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 4, soundId: 2045, name: "seqArgBegin", attribPos: 0, hookId: 0, filename: "SEQ(AR~1.IMU"},
    {transitionType: 4, soundId: 2046, name: "seqArgEnd", attribPos: 0, hookId: 0, filename: "SEQ(AR~2.IMU"},
    {transitionType: 4, soundId: 2050, name: "seqWreckGhost", attribPos: 0, hookId: 0, filename: "SEQ(GH~1.IMU"},
    {transitionType: 4, soundId: 2060, name: "seqCanyonGhost", attribPos: 0, hookId: 0, filename: "SEQ(GH~2.IMU"},
    {transitionType: 0, soundId: 2070, name: "seqBrinkFall", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 4, soundId: 2080, name: "seqPanUpCanyon", attribPos: 0, hookId: 0, filename: "SEQ(PA~1.IMU"},
    {transitionType: 6, soundId: 2091, name: "seqAirlockTunnel1b", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 6, soundId: 2100, name: "seqTramToMu", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 6, soundId: 2101, name: "seqTramFromMu", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 6, soundId: 2102, name: "seqTramToTomb", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 6, soundId: 2103, name: "seqTramFromTomb", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 6, soundId: 2104, name: "seqTramToPlan", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 6, soundId: 2105, name: "seqTramFromPlan", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 6, soundId: 2106, name: "seqTramToMap", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 6, soundId: 2107, name: "seqTramFromMap", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 6, soundId: 2108, name: "seqTramToCath", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 6, soundId: 2109, name: "seqTramFromCath", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 0, soundId: 2110, name: "seqMuseumGhost", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 0, soundId: 2120, name: "seqSerpentAppears", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 0, soundId: 2130, name: "seqSerpentEats", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 6, soundId: 2140, name: "seqBrinkRes1b", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 4, soundId: 2141, name: "seqBrinkRes2a", attribPos: 0, hookId: 0, filename: "SEQ(BR~1.IMU"},
    {transitionType: 3, soundId: 2150, name: "seqLockupEntry", attribPos: 0, hookId: 0, filename: "SEQ(BR~1.IMU"},
    {transitionType: 0, soundId: 2160, name: "seqSerpentExplodes", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 4, soundId: 2170, name: "seqSwimUnderwater", attribPos: 0, hookId: 0, filename: "SEQ(DE~1.IMU"},
    {transitionType: 4, soundId: 2175, name: "seqWavesPlunge", attribPos: 0, hookId: 0, filename: "SEQ(PL~1.IMU"},
    {transitionType: 0, soundId: 2180, name: "seqCryptOpens", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 0, soundId: 2190, name: "seqGuardsFight", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 3, soundId: 2200, name: "seqCreatorRes1.1a", attribPos: 0, hookId: 0, filename: "SEQ(CR~1.IMU"},
    {transitionType: 6, soundId: 2201, name: "seqCreatorRes1.2b", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 6, soundId: 2210, name: "seqMaggieCapture1b", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 3, soundId: 2220, name: "seqStealCrystals", attribPos: 0, hookId: 0, filename: "SEQ(BR~1.IMU"},
    {transitionType: 0, soundId: 2230, name: "seqGetByMonster", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 6, soundId: 2240, name: "seqKillMonster1b", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 3, soundId: 2250, name: "seqCreatorRes2.1a", attribPos: 0, hookId: 0, filename: "SEQ(CR~2.IMU"},
    {transitionType: 6, soundId: 2251, name: "seqCreatorRes2.2b", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 4, soundId: 2252, name: "seqCreatorRes2.3a", attribPos: 0, hookId: 0, filename: "SEQ(CR~3.IMU"},
    {transitionType: 0, soundId: 2260, name: "seqMaggieInsists", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 0, soundId: 2270, name: "seqBrinkHelpCall", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 3, soundId: 2280, name: "seqBrinkCrevice1a", attribPos: 0, hookId: 0, filename: "SEQ(BR~2.IMU"},
    {transitionType: 3, soundId: 2281, name: "seqBrinkCrevice2a", attribPos: 0, hookId: 0, filename: "SEQ(BR~3.IMU"},
    {transitionType: 6, soundId: 2290, name: "seqCathAccess1b", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 4, soundId: 2291, name: "seqCathAccess2a", attribPos: 0, hookId: 0, filename: "SEQ(CA~1.IMU"},
    {transitionType: 3, soundId: 2300, name: "seqBrinkAtGenerator", attribPos: 0, hookId: 0, filename: "SEQ(BR~1.IMU"},
    {transitionType: 6, soundId: 2320, name: "seqFightBrink1b", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 6, soundId: 2340, name: "seqMaggieDies1b", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 6, soundId: 2346, name: "seqMaggieRes1b", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 4, soundId: 2347, name: "seqMaggieRes2a", attribPos: 0, hookId: 0, filename: "SEQ(MA~1.IMU"},
    {transitionType: 0, soundId: 2350, name: "seqCreatureFalls", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 5, soundId: 2360, name: "seqFinale1b", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 3, soundId: 2370, name: "seqFinale2a", attribPos: 0, hookId: 0, filename: "SEQ(FI~1.IMU"},
    {transitionType: 6, soundId: 2380, name: "seqFinale3b1", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 6, soundId: 2390, name: "seqFinale3b2", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 3, soundId: 2400, name: "seqFinale4a", attribPos: 0, hookId: 0, filename: "SEQ(FI~2.IMU"},
    {transitionType: 3, soundId: 2410, name: "seqFinale5a", attribPos: 0, hookId: 0, filename: "SEQ(FI~3.IMU"},
    {transitionType: 3, soundId: 2420, name: "seqFinale6a", attribPos: 0, hookId: 0, filename: "SEQ(FI~4.IMU"},
    {transitionType: 3, soundId: 2430, name: "seqFinale7a", attribPos: 0, hookId: 0, filename: "SE3D2B~5.IMU"},
    {transitionType: 6, soundId: 2440, name: "seqFinale8b", attribPos: 0, hookId: 0, filename: ""},
    {transitionType: 4, soundId: 2450, name: "seqFinale9a", attribPos: 0, hookId: 0, filename: "SE313B~5.IMU"},
    {transitionType: 0, soundId: -1, name: "", attribPos: 0, hookId: 0, filename: ""}
  ];

  // imuseComiTable _comiStateMusicTable[]
  T._comiStateMusicTable = [
    {transitionType: 0, soundId: 1000, name: "STATE_NULL", attribPos: 0, hookId: 0, fadeOutDelay: 0, filename: ""}, // 00
    {transitionType: 0, soundId: 1001, name: "stateNoChange", attribPos: 0, hookId: 0, fadeOutDelay: 0, filename: ""}, // 01
    {transitionType: 3, soundId: 1098, name: "stateCredits1", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1098-C~1.IMX"}, // 02
    {transitionType: 3, soundId: 1099, name: "stateMenu", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1099-M~1.IMX"}, // 03
    {transitionType: 3, soundId: 1100, name: "stateHold1", attribPos: 4, hookId: 0, fadeOutDelay: 60, filename: "1100-H~1.IMX"}, // 04
    {transitionType: 3, soundId: 1101, name: "stateWaterline1", attribPos: 4, hookId: 0, fadeOutDelay: 60, filename: "1101-W~1.IMX"}, // 05
    {transitionType: 3, soundId: 1102, name: "stateHold2", attribPos: 6, hookId: 1, fadeOutDelay: 60, filename: "1102-H~1.IMX"}, // 06
    {transitionType: 3, soundId: 1103, name: "stateWaterline2", attribPos: 6, hookId: 0, fadeOutDelay: 60, filename: "1103-W~1.IMX"}, // 07
    {transitionType: 3, soundId: 1104, name: "stateCannon", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1104-C~1.IMX"}, // 08
    {transitionType: 3, soundId: 1105, name: "stateTreasure", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1105-T~1.IMX"}, // 09
    {transitionType: 3, soundId: 1200, name: "stateFortBase", attribPos: 10, hookId: 1, fadeOutDelay: 60, filename: "1200-F~1.IMX"}, // 10
    {transitionType: 3, soundId: 1201, name: "statePreFort", attribPos: 10, hookId: 1, fadeOutDelay: 60, filename: "1201-P~1.IMX"}, // 11
    {transitionType: 3, soundId: 1202, name: "statePreVooOut", attribPos: 12, hookId: 0, fadeOutDelay: 60, filename: "1202-P~1.IMX"}, // 12
    {transitionType: 3, soundId: 1203, name: "statePreVooIn", attribPos: 12, hookId: 0, fadeOutDelay: 60, filename: "1203-P~1.IMX"}, // 13
    {transitionType: 3, soundId: 1204, name: "statePreVooLady", attribPos: 12, hookId: 0, fadeOutDelay: 60, filename: "1204-P~1.IMX"}, // 14
    {transitionType: 3, soundId: 1205, name: "stateVoodooOut", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1205-V~1.IMX"}, // 15
    {transitionType: 3, soundId: 1210, name: "stateVoodooIn", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1210-V~1.IMX"}, // 16
    {transitionType: 12, soundId: 1212, name: "stateVoodooInAlt", attribPos: 0, hookId: 1, fadeOutDelay: 42, filename: "1210-V~1.IMX"}, // 17
    {transitionType: 3, soundId: 1215, name: "stateVoodooLady", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1215-V~1.IMX"}, // 18
    {transitionType: 3, soundId: 1219, name: "statePrePlundermap", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1219-P~1.IMX"}, // 19
    {transitionType: 3, soundId: 1220, name: "statePlundermap", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1220-P~1.IMX"}, // 20
    {transitionType: 3, soundId: 1222, name: "statePreCabana", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1222-P~1.IMX"}, // 21
    {transitionType: 3, soundId: 1223, name: "stateCabana", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1223-C~1.IMX"}, // 22
    {transitionType: 3, soundId: 1224, name: "statePostCabana", attribPos: 23, hookId: 0, fadeOutDelay: 60, filename: "1224-P~1.IMX"}, // 23
    {transitionType: 3, soundId: 1225, name: "stateBeachClub", attribPos: 23, hookId: 0, fadeOutDelay: 60, filename: "1225-B~1.IMX"}, // 24
    {transitionType: 3, soundId: 1230, name: "stateCliff", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1230-C~1.IMX"}, // 25
    {transitionType: 3, soundId: 1232, name: "stateBelly", attribPos: 0, hookId: 0, fadeOutDelay: 48, filename: "1232-B~1.IMX"}, // 26
    {transitionType: 3, soundId: 1235, name: "stateQuicksand", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1235-Q~1.IMX"}, // 27
    {transitionType: 3, soundId: 1240, name: "stateDangerBeach", attribPos: 0, hookId: 0, fadeOutDelay: 48, filename: "1240-D~1.IMX"}, // 28
    {transitionType: 12, soundId: 1241, name: "stateDangerBeachAlt", attribPos: 0, hookId: 2, fadeOutDelay: 48, filename: "1240-D~1.IMX"}, // 29
    {transitionType: 3, soundId: 1245, name: "stateRowBoat", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1245-R~1.IMX"}, // 30
    {transitionType: 3, soundId: 1247, name: "stateAlongside", attribPos: 0, hookId: 0, fadeOutDelay: 48, filename: "1247-A~1.IMX"}, // 31
    {transitionType: 12, soundId: 1248, name: "stateAlongsideAlt", attribPos: 0, hookId: 1, fadeOutDelay: 48, filename: "1247-A~1.IMX"}, // 32
    {transitionType: 3, soundId: 1250, name: "stateChimpBoat", attribPos: 0, hookId: 0, fadeOutDelay: 30, filename: "1250-C~1.IMX"}, // 33
    {transitionType: 3, soundId: 1255, name: "stateMrFossey", attribPos: 0, hookId: 0, fadeOutDelay: 48, filename: "1255-M~1.IMX"}, // 34
    {transitionType: 3, soundId: 1259, name: "statePreTown", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1259-P~1.IMX"}, // 35
    {transitionType: 3, soundId: 1260, name: "stateTown", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1260-T~1.IMX"}, // 36
    {transitionType: 3, soundId: 1264, name: "statePreMeadow", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1264-P~1.IMX"}, // 37
    {transitionType: 3, soundId: 1265, name: "stateMeadow", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1265-M~1.IMX"}, // 38
    {transitionType: 3, soundId: 1266, name: "stateMeadowAmb", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1266-M~1.IMX"}, // 39
    {transitionType: 3, soundId: 1270, name: "stateWardrobePre", attribPos: 40, hookId: 0, fadeOutDelay: 60, filename: "1270-W~1.IMX"}, // 40
    {transitionType: 3, soundId: 1272, name: "statePreShow", attribPos: 40, hookId: 0, fadeOutDelay: 60, filename: "1272-P~1.IMX"}, // 41
    {transitionType: 3, soundId: 1274, name: "stateWardrobeShow", attribPos: 42, hookId: 0, fadeOutDelay: 60, filename: "1274-W~1.IMX"}, // 42
    {transitionType: 3, soundId: 1276, name: "stateShow", attribPos: 42, hookId: 0, fadeOutDelay: 60, filename: "1276-S~1.IMX"}, // 43
    {transitionType: 3, soundId: 1277, name: "stateWardrobeJug", attribPos: 44, hookId: 0, fadeOutDelay: 60, filename: "1277-W~1.IMX"}, // 44
    {transitionType: 3, soundId: 1278, name: "stateJuggling", attribPos: 44, hookId: 0, fadeOutDelay: 60, filename: "1278-J~1.IMX"}, // 45
    {transitionType: 3, soundId: 1279, name: "statePostShow", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1279-P~1.IMX"}, // 46
    {transitionType: 3, soundId: 1280, name: "stateChickenShop", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1280-C~1.IMX"}, // 47
    {transitionType: 3, soundId: 1285, name: "stateBarberShop", attribPos: 48, hookId: 0, fadeOutDelay: 60, filename: "1285-B~1.IMX"}, // 48
    {transitionType: 3, soundId: 1286, name: "stateVanHelgen", attribPos: 48, hookId: 0, fadeOutDelay: 60, filename: "1286-V~1.IMX"}, // 49
    {transitionType: 3, soundId: 1287, name: "stateBill", attribPos: 48, hookId: 0, fadeOutDelay: 60, filename: "1287-B~1.IMX"}, // 50
    {transitionType: 3, soundId: 1288, name: "stateHaggis", attribPos: 48, hookId: 0, fadeOutDelay: 60, filename: "1288-H~1.IMX"}, // 51
    {transitionType: 3, soundId: 1289, name: "stateRottingham", attribPos: 48, hookId: 0, fadeOutDelay: 60, filename: "1289-R~1.IMX"}, // 52
    {transitionType: 3, soundId: 1305, name: "stateDeck", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1305-D~1.IMX"}, // 53
    {transitionType: 3, soundId: 1310, name: "stateCombatMap", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1310-C~1.IMX"}, // 54
    {transitionType: 3, soundId: 1320, name: "stateShipCombat", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1320-S~1.IMX"}, // 55
    {transitionType: 3, soundId: 1325, name: "stateSwordfight", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1325-S~1.IMX"}, // 56
    {transitionType: 3, soundId: 1327, name: "stateSwordRott", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1327-S~1.IMX"}, // 57
    {transitionType: 3, soundId: 1330, name: "stateTownEdge", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1330-T~1.IMX"}, // 58
    {transitionType: 3, soundId: 1335, name: "stateSwordLose", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1335-S~1.IMX"}, // 59
    {transitionType: 3, soundId: 1340, name: "stateSwordWin", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1340-S~1.IMX"}, // 60
    {transitionType: 3, soundId: 1345, name: "stateGetMap", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1345-G~1.IMX"}, // 61
    {transitionType: 3, soundId: 1400, name: "stateWreckBeach", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1400-W~1.IMX"}, // 62
    {transitionType: 3, soundId: 1405, name: "stateBloodMap", attribPos: 63, hookId: 0, fadeOutDelay: 60, filename: "1405-B~1.IMX"}, // 63
    {transitionType: 3, soundId: 1410, name: "stateClearing", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1410-C~1.IMX"}, // 64
    {transitionType: 3, soundId: 1415, name: "stateLighthouse", attribPos: 63, hookId: 0, fadeOutDelay: 60, filename: "1415-L~1.IMX"}, // 65
    {transitionType: 3, soundId: 1420, name: "stateVillage", attribPos: 66, hookId: 0, fadeOutDelay: 60, filename: "1420-V~1.IMX"}, // 66
    {transitionType: 3, soundId: 1423, name: "stateVolcano", attribPos: 66, hookId: 0, fadeOutDelay: 60, filename: "1423-V~1.IMX"}, // 67
    {transitionType: 3, soundId: 1425, name: "stateAltar", attribPos: 66, hookId: 0, fadeOutDelay: 60, filename: "1425-A~1.IMX"}, // 68
    {transitionType: 3, soundId: 1430, name: "stateHotelOut", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1430-H~1.IMX"}, // 69
    {transitionType: 3, soundId: 1435, name: "stateHotelBar", attribPos: 70, hookId: 0, fadeOutDelay: 60, filename: "1435-H~1.IMX"}, // 70
    {transitionType: 3, soundId: 1440, name: "stateHotelIn", attribPos: 70, hookId: 0, fadeOutDelay: 60, filename: "1440-H~1.IMX"}, // 71
    {transitionType: 3, soundId: 1445, name: "stateTarotLady", attribPos: 70, hookId: 0, fadeOutDelay: 60, filename: "1445-T~1.IMX"}, // 72
    {transitionType: 3, soundId: 1447, name: "stateGoodsoup", attribPos: 70, hookId: 0, fadeOutDelay: 60, filename: "1447-G~1.IMX"}, // 73
    {transitionType: 3, soundId: 1448, name: "stateGuestRoom", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1448-G~1.IMX"}, // 74
    {transitionType: 3, soundId: 1450, name: "stateWindmill", attribPos: 63, hookId: 0, fadeOutDelay: 60, filename: "1450-W~1.IMX"}, // 75
    {transitionType: 3, soundId: 1455, name: "stateCemetary", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1455-C~1.IMX"}, // 76
    {transitionType: 3, soundId: 1460, name: "stateCrypt", attribPos: 77, hookId: 0, fadeOutDelay: 60, filename: "1460-C~1.IMX"}, // 77
    {transitionType: 3, soundId: 1463, name: "stateGraveDigger", attribPos: 77, hookId: 0, fadeOutDelay: 60, filename: "1463-G~1.IMX"}, // 78
    {transitionType: 3, soundId: 1465, name: "stateMonkey1", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1465-M~1.IMX"}, // 79
    {transitionType: 3, soundId: 1475, name: "stateStanDark", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1475-S~1.IMX"}, // 80
    {transitionType: 3, soundId: 1477, name: "stateStanLight", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1477-S~1.IMX"}, // 81
    {transitionType: 3, soundId: 1480, name: "stateEggBeach", attribPos: 63, hookId: 0, fadeOutDelay: 60, filename: "1480-E~1.IMX"}, // 82
    {transitionType: 3, soundId: 1485, name: "stateSkullIsland", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1485-S~1.IMX"}, // 83
    {transitionType: 3, soundId: 1490, name: "stateSmugglersCave", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1490-S~1.IMX"}, // 84
    {transitionType: 3, soundId: 1500, name: "stateLeChuckTalk", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1500-L~1.IMX"}, // 85
    {transitionType: 3, soundId: 1505, name: "stateCarnival", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1505-C~1.IMX"}, // 86
    {transitionType: 3, soundId: 1511, name: "stateHang", attribPos: 87, hookId: 0, fadeOutDelay: 60, filename: "1511-H~1.IMX"}, // 87
    {transitionType: 3, soundId: 1512, name: "stateRum", attribPos: 87, hookId: 0, fadeOutDelay: 60, filename: "1512-RUM.IMX"}, // 88
    {transitionType: 3, soundId: 1513, name: "stateTorture", attribPos: 87, hookId: 0, fadeOutDelay: 60, filename: "1513-T~1.IMX"}, // 89
    {transitionType: 3, soundId: 1514, name: "stateSnow", attribPos: 87, hookId: 0, fadeOutDelay: 60, filename: "1514-S~1.IMX"}, // 90
    {transitionType: 3, soundId: 1515, name: "stateCredits", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1515-C~1.IMX"}, // 91
    {transitionType: 3, soundId: 1520, name: "stateCarnAmb", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1520-C~1.IMX"}, // 92
    {transitionType: 0, soundId: -1, name: "", attribPos: 0, hookId: 0, fadeOutDelay: 0, filename: ""}
  ];

  // imuseComiTable _comiSeqMusicTable[]
  T._comiSeqMusicTable = [
    {transitionType: 0, soundId: 2000, name: "SEQ_NULL", attribPos: 0, hookId: 0, fadeOutDelay: 0, filename: ""},
    {transitionType: 0, soundId: 2100, name: "seqINTRO", attribPos: 0, hookId: 0, fadeOutDelay: 0, filename: ""},
    {transitionType: 3, soundId: 2105, name: "seqInterlude1", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2105-I~1.IMX"},
    {transitionType: 8, soundId: 2110, name: "seqLastBoat", attribPos: 0, hookId: 1, fadeOutDelay: 0, filename: ""},
    {transitionType: 0, soundId: 2115, name: "seqSINK_SHIP", attribPos: 0, hookId: 0, fadeOutDelay: 0, filename: ""},
    {transitionType: 0, soundId: 2120, name: "seqCURSED_RING", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: ""},
    {transitionType: 3, soundId: 2200, name: "seqInterlude2", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2200-I~1.IMX"},
    {transitionType: 3, soundId: 2210, name: "seqKidnapped", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2210-K~1.IMX"},
    {transitionType: 8, soundId: 2220, name: "seqSnakeVomits", attribPos: 0, hookId: 1, fadeOutDelay: 0, filename: ""},
    {transitionType: 8, soundId: 2222, name: "seqPopBalloon", attribPos: 0, hookId: 1, fadeOutDelay: 0, filename: ""},
    {transitionType: 3, soundId: 2225, name: "seqDropBalls", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2225-D~1.IMX"},
    {transitionType: 4, soundId: 2232, name: "seqArriveBarber", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2232-A~1.IMX"},
    {transitionType: 3, soundId: 2233, name: "seqAtonal", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2233-A~1.IMX"},
    {transitionType: 3, soundId: 2235, name: "seqShaveHead1", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2235-S~1.IMX"},
    {transitionType: 2, soundId: 2236, name: "seqShaveHead2", attribPos: 0, hookId: 2, fadeOutDelay: 60, filename: "2235-S~1.IMX"},
    {transitionType: 3, soundId: 2245, name: "seqCaberLose", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2245-C~1.IMX"},
    {transitionType: 3, soundId: 2250, name: "seqCaberWin", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2250-C~1.IMX"},
    {transitionType: 3, soundId: 2255, name: "seqDuel1", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2255-D~1.IMX"},
    {transitionType: 2, soundId: 2256, name: "seqDuel2", attribPos: 0, hookId: 2, fadeOutDelay: 60, filename: "2255-D~1.IMX"},
    {transitionType: 2, soundId: 2257, name: "seqDuel3", attribPos: 0, hookId: 3, fadeOutDelay: 60, filename: "2255-D~1.IMX"},
    {transitionType: 3, soundId: 2260, name: "seqBlowUpTree1", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2260-B~1.IMX"},
    {transitionType: 2, soundId: 2261, name: "seqBlowUpTree2", attribPos: 0, hookId: 2, fadeOutDelay: 60, filename: "2260-B~1.IMX"},
    {transitionType: 3, soundId: 2275, name: "seqMonkeys", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2275-M~1.IMX"},
    {transitionType: 9, soundId: 2277, name: "seqAttack", attribPos: 0, hookId: 1, fadeOutDelay: 0, filename: ""},
    {transitionType: 3, soundId: 2285, name: "seqSharks", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2285-S~1.IMX"},
    {transitionType: 3, soundId: 2287, name: "seqTowelWalk", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2287-T~1.IMX"},
    {transitionType: 0, soundId: 2293, name: "seqNICE_BOOTS", attribPos: 0, hookId: 0, fadeOutDelay: 0, filename: ""},
    {transitionType: 0, soundId: 2295, name: "seqBIG_BONED", attribPos: 0, hookId: 0, fadeOutDelay: 0, filename: ""},
    {transitionType: 3, soundId: 2300, name: "seqToBlood", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2300-T~1.IMX"},
    {transitionType: 3, soundId: 2301, name: "seqInterlude3", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2301-I~1.IMX"},
    {transitionType: 3, soundId: 2302, name: "seqRott1", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2302-R~1.IMX"},
    {transitionType: 2, soundId: 2304, name: "seqRott2", attribPos: 0, hookId: 2, fadeOutDelay: 60, filename: "2302-R~1.IMX"},
    {transitionType: 2, soundId: 2305, name: "seqRott2b", attribPos: 0, hookId: 21, fadeOutDelay: 60, filename: "2302-R~1.IMX"},
    {transitionType: 2, soundId: 2306, name: "seqRott3", attribPos: 0, hookId: 3, fadeOutDelay: 60, filename: "2302-R~1.IMX"},
    {transitionType: 2, soundId: 2308, name: "seqRott4", attribPos: 0, hookId: 4, fadeOutDelay: 60, filename: "2302-R~1.IMX"},
    {transitionType: 2, soundId: 2309, name: "seqRott5", attribPos: 0, hookId: 5, fadeOutDelay: 60, filename: "2302-R~1.IMX"},
    {transitionType: 3, soundId: 2311, name: "seqVerse1", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2311-S~1.IMX"},
    {transitionType: 2, soundId: 2312, name: "seqVerse2", attribPos: 0, hookId: 2, fadeOutDelay: 60, filename: "2311-S~1.IMX"},
    {transitionType: 2, soundId: 2313, name: "seqVerse3", attribPos: 0, hookId: 3, fadeOutDelay: 60, filename: "2311-S~1.IMX"},
    {transitionType: 2, soundId: 2314, name: "seqVerse4", attribPos: 0, hookId: 4, fadeOutDelay: 60, filename: "2311-S~1.IMX"},
    {transitionType: 2, soundId: 2315, name: "seqVerse5", attribPos: 0, hookId: 5, fadeOutDelay: 60, filename: "2311-S~1.IMX"},
    {transitionType: 2, soundId: 2316, name: "seqVerse6", attribPos: 0, hookId: 6, fadeOutDelay: 60, filename: "2311-S~1.IMX"},
    {transitionType: 2, soundId: 2317, name: "seqVerse7", attribPos: 0, hookId: 7, fadeOutDelay: 60, filename: "2311-S~1.IMX"},
    {transitionType: 2, soundId: 2318, name: "seqVerse8", attribPos: 0, hookId: 8, fadeOutDelay: 60, filename: "2311-S~1.IMX"},
    {transitionType: 2, soundId: 2319, name: "seqSongEnd", attribPos: 0, hookId: 9, fadeOutDelay: 60, filename: "2311-S~1.IMX"},
    {transitionType: 2, soundId: 2336, name: "seqRiposteLose", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2336-R~1.IMX"},
    {transitionType: 2, soundId: 2337, name: "seqRiposteWin", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2337-R~1.IMX"},
    {transitionType: 2, soundId: 2338, name: "seqInsultLose", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2338-I~1.IMX"},
    {transitionType: 2, soundId: 2339, name: "seqInsultWin", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2339-I~1.IMX"},
    {transitionType: 3, soundId: 2340, name: "seqSwordLose", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1335-S~1.IMX"},
    {transitionType: 3, soundId: 2345, name: "seqSwordWin", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1340-S~1.IMX"},
    {transitionType: 3, soundId: 2347, name: "seqGetMap", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "1345-G~1.IMX"},
    {transitionType: 3, soundId: 2400, name: "seqInterlude4", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2400-I~1.IMX"},
    {transitionType: 0, soundId: 2405, name: "seqSHIPWRECK", attribPos: 0, hookId: 0, fadeOutDelay: 0, filename: ""},
    {transitionType: 3, soundId: 2408, name: "seqFakeCredits", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2408-F~1.IMX"},
    {transitionType: 3, soundId: 2410, name: "seqPassOut", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2410-P~1.IMX"},
    {transitionType: 3, soundId: 2414, name: "seqGhostTalk", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2414-G~1.IMX"},
    {transitionType: 2, soundId: 2415, name: "seqGhostWedding", attribPos: 0, hookId: 1, fadeOutDelay: 60, filename: "2414-G~1.IMX"},
    {transitionType: 3, soundId: 2420, name: "seqEruption", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2420-E~1.IMX"},
    {transitionType: 3, soundId: 2425, name: "seqSacrifice", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2425-S~1.IMX"},
    {transitionType: 2, soundId: 2426, name: "seqSacrificeEnd", attribPos: 0, hookId: 1, fadeOutDelay: 60, filename: "2425-S~1.IMX"},
    {transitionType: 3, soundId: 2430, name: "seqScareDigger", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2430-S~1.IMX"},
    {transitionType: 3, soundId: 2445, name: "seqSkullArrive", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2445-S~1.IMX"},
    {transitionType: 3, soundId: 2450, name: "seqFloat", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2450-C~1.IMX"},
    {transitionType: 2, soundId: 2451, name: "seqFall", attribPos: 0, hookId: 1, fadeOutDelay: 60, filename: "2450-C~1.IMX"},
    {transitionType: 2, soundId: 2452, name: "seqUmbrella", attribPos: 0, hookId: 2, fadeOutDelay: 60, filename: "2450-C~1.IMX"},
    {transitionType: 3, soundId: 2460, name: "seqFight", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2460-F~1.IMX"},
    {transitionType: 0, soundId: 2465, name: "seqLAVE_RIDE", attribPos: 0, hookId: 0, fadeOutDelay: 0, filename: ""},
    {transitionType: 0, soundId: 2470, name: "seqMORE_SLAW", attribPos: 0, hookId: 0, fadeOutDelay: 0, filename: ""},
    {transitionType: 0, soundId: 2475, name: "seqLIFT_CURSE", attribPos: 0, hookId: 0, fadeOutDelay: 0, filename: ""},
    {transitionType: 3, soundId: 2500, name: "seqInterlude5", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2500-I~1.IMX"},
    {transitionType: 3, soundId: 2502, name: "seqExitSkycar", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2502-E~1.IMX"},
    {transitionType: 3, soundId: 2504, name: "seqGrow1", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2504-G~1.IMX"},
    {transitionType: 2, soundId: 2505, name: "seqGrow2", attribPos: 0, hookId: 1, fadeOutDelay: 60, filename: "2504-G~1.IMX"},
    {transitionType: 3, soundId: 2508, name: "seqInterlude6", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2508-I~1.IMX"},
    {transitionType: 0, soundId: 2515, name: "seqFINALE", attribPos: 0, hookId: 0, fadeOutDelay: 0, filename: ""},
    {transitionType: 3, soundId: 2520, name: "seqOut", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2520-OUT.IMX"},
    {transitionType: 3, soundId: 2530, name: "seqZap1a", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2530-Z~1.IMX"},
    {transitionType: 2, soundId: 2531, name: "seqZap1b", attribPos: 0, hookId: 1, fadeOutDelay: 60, filename: "2530-Z~1.IMX"},
    {transitionType: 2, soundId: 2532, name: "seqZap1c", attribPos: 0, hookId: 2, fadeOutDelay: 60, filename: "2530-Z~1.IMX"},
    {transitionType: 2, soundId: 2540, name: "seqZap2a", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2540-Z~1.IMX"},
    {transitionType: 2, soundId: 2541, name: "seqZap2b", attribPos: 0, hookId: 1, fadeOutDelay: 60, filename: "2540-Z~1.IMX"},
    {transitionType: 2, soundId: 2542, name: "seqZap2c", attribPos: 0, hookId: 2, fadeOutDelay: 60, filename: "2540-Z~1.IMX"},
    {transitionType: 3, soundId: 2550, name: "seqZap3a", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2550-Z~1.IMX"},
    {transitionType: 2, soundId: 2551, name: "seqZap3b", attribPos: 0, hookId: 1, fadeOutDelay: 60, filename: "2550-Z~1.IMX"},
    {transitionType: 2, soundId: 2552, name: "seqZap3c", attribPos: 0, hookId: 2, fadeOutDelay: 60, filename: "2550-Z~1.IMX"},
    {transitionType: 3, soundId: 2560, name: "seqZap4a", attribPos: 0, hookId: 0, fadeOutDelay: 60, filename: "2560-Z~1.IMX"},
    {transitionType: 2, soundId: 2561, name: "seqZap4b", attribPos: 0, hookId: 1, fadeOutDelay: 60, filename: "2560-Z~1.IMX"},
    {transitionType: 2, soundId: 2562, name: "seqZap4c", attribPos: 0, hookId: 2, fadeOutDelay: 60, filename: "2560-Z~1.IMX"},
    {transitionType: 0, soundId: -1, name: "", attribPos: 0, hookId: 0, fadeOutDelay: 0, filename: ""}
  ];

  // imuseComiTable _comiDemoStateMusicTable[]
  T._comiDemoStateMusicTable = [
    {transitionType: 0, soundId: 1000, name: "STATE_NULL", attribPos: 0, hookId: 0, fadeOutDelay: 0, filename: ""}, // 00
    {transitionType: 0, soundId: 1001, name: "stateNoChange", attribPos: 0, hookId: 0, fadeOutDelay: 0, filename: ""}, // 01
    {transitionType: 3, soundId: 1100, name: "stateHold1", attribPos: 2, hookId: 0, fadeOutDelay: 60, filename: "in1.imx"}, // 02
    {transitionType: 0, soundId: 1001, name: "empty", attribPos: 0, hookId: 0, fadeOutDelay: 0, filename: ""}, // 03
    {transitionType: 3, soundId: 1120, name: "stateHold2", attribPos: 4, hookId: 0, fadeOutDelay: 60, filename: "in2.imx"}, // 04
    {transitionType: 0, soundId: 1001, name: "empty", attribPos: 0, hookId: 0, fadeOutDelay: 0, filename: ""}, // 05
    {transitionType: 0, soundId: 1001, name: "empty", attribPos: 0, hookId: 0, fadeOutDelay: 0, filename: ""}, // 06
    {transitionType: 0, soundId: 1001, name: "empty", attribPos: 0, hookId: 0, fadeOutDelay: 0, filename: ""}, // 07
    {transitionType: 3, soundId: 1140, name: "stateWaterline1", attribPos: 2, hookId: 0, fadeOutDelay: 60, filename: "out1.imx"}, // 08
    {transitionType: 3, soundId: 1150, name: "stateWaterline2", attribPos: 4, hookId: 0, fadeOutDelay: 60, filename: "out2.imx"}, // 09
    {transitionType: 0, soundId: 1001, name: "empty", attribPos: 0, hookId: 0, fadeOutDelay: 0, filename: ""}, // 10
    {transitionType: 0, soundId: 1001, name: "empty", attribPos: 0, hookId: 0, fadeOutDelay: 0, filename: ""}, // 11
    {transitionType: 0, soundId: 1001, name: "empty", attribPos: 0, hookId: 0, fadeOutDelay: 0, filename: ""}, // 12
    {transitionType: 0, soundId: 1001, name: "empty", attribPos: 0, hookId: 0, fadeOutDelay: 0, filename: ""}, // 13
    {transitionType: 0, soundId: 1001, name: "empty", attribPos: 0, hookId: 0, fadeOutDelay: 0, filename: ""}, // 14
    {transitionType: 0, soundId: 1001, name: "empty", attribPos: 0, hookId: 0, fadeOutDelay: 0, filename: ""}, // 15
    {transitionType: 3, soundId: 1210, name: "stateCannon", attribPos: 4, hookId: 0, fadeOutDelay: 60, filename: "gun.imx"}, // 16
    {transitionType: 0, soundId: -1, name: "", attribPos: 0, hookId: 0, fadeOutDelay: 0, filename: ""}
  ];

  // imuseFtStateTable _ftStateMusicTable[]
  T._ftStateMusicTable = [
    {audioName: "", transitionType: 0, volume: 0, name: "STATE_NULL"},
    {audioName: "", transitionType: 4, volume: 127, name: "stateKstandOutside"},
    {audioName: "kinside", transitionType: 2, volume: 127, name: "stateKstandInside"},
    {audioName: "moshop", transitionType: 3, volume: 64, name: "stateMoesInside"},
    {audioName: "melcut", transitionType: 2, volume: 127, name: "stateMoesOutside"},
    {audioName: "mellover", transitionType: 2, volume: 127, name: "stateMellonAbove"},
    {audioName: "radloop", transitionType: 3, volume: 28, name: "stateTrailerOutside"},
    {audioName: "radloop", transitionType: 3, volume: 58, name: "stateTrailerInside"},
    {audioName: "radloop", transitionType: 3, volume: 127, name: "stateTodShop"},
    {audioName: "junkgate", transitionType: 2, volume: 127, name: "stateJunkGate"},
    {audioName: "junkover", transitionType: 3, volume: 127, name: "stateJunkAbove"},
    {audioName: "gastower", transitionType: 2, volume: 127, name: "stateGasTower"},
    {audioName: "", transitionType: 4, volume: 0, name: "stateTowerAlarm"},
    {audioName: "melcut", transitionType: 2, volume: 127, name: "stateCopsOnGround"},
    {audioName: "melcut", transitionType: 2, volume: 127, name: "stateCopsAround"},
    {audioName: "melcut", transitionType: 2, volume: 127, name: "stateMoesRuins"},
    {audioName: "melcut", transitionType: 2, volume: 127, name: "stateKstandNight"},
    {audioName: "trukblu2", transitionType: 2, volume: 127, name: "stateTruckerTalk"},
    {audioName: "stretch", transitionType: 2, volume: 127, name: "stateMumblyPeg"},
    {audioName: "kstand", transitionType: 2, volume: 100, name: "stateRanchOutside"},
    {audioName: "kinside", transitionType: 2, volume: 127, name: "stateRanchInside"},
    {audioName: "desert", transitionType: 2, volume: 127, name: "stateWreckedTruck"},
    {audioName: "opening", transitionType: 2, volume: 100, name: "stateGorgeVista"},
    {audioName: "caveopen", transitionType: 2, volume: 127, name: "stateCaveOpen"},
    {audioName: "cavecut1", transitionType: 2, volume: 127, name: "stateCaveOuter"},
    {audioName: "cavecut1", transitionType: 1, volume: 127, name: "stateCaveMiddle"},
    {audioName: "cave", transitionType: 2, volume: 127, name: "stateCaveInner"},
    {audioName: "corville", transitionType: 2, volume: 127, name: "stateCorvilleFront"},
    {audioName: "mines", transitionType: 2, volume: 127, name: "stateMineField"},
    {audioName: "bunyman3", transitionType: 2, volume: 127, name: "stateBunnyStore"},
    {audioName: "stretch", transitionType: 2, volume: 127, name: "stateStretchBen"},
    {audioName: "saveme", transitionType: 2, volume: 127, name: "stateBenPleas"},
    {audioName: "", transitionType: 4, volume: 0, name: "stateBenConvinces"},
    {audioName: "derby", transitionType: 3, volume: 127, name: "stateDemoDerby"},
    {audioName: "fire", transitionType: 3, volume: 127, name: "stateLightMyFire"},
    {audioName: "derby", transitionType: 3, volume: 127, name: "stateDerbyChase"},
    {audioName: "carparts", transitionType: 2, volume: 127, name: "stateVultureCarParts"},
    {audioName: "cavecut1", transitionType: 2, volume: 127, name: "stateVulturesInside"},
    {audioName: "mines", transitionType: 2, volume: 127, name: "stateFactoryRear"},
    {audioName: "croffice", transitionType: 2, volume: 127, name: "stateCorleyOffice"},
    {audioName: "melcut", transitionType: 2, volume: 127, name: "stateCorleyHall"},
    {audioName: "", transitionType: 4, volume: 0, name: "stateProjRoom"},
    {audioName: "", transitionType: 4, volume: 0, name: "stateMMRoom"},
    {audioName: "bumper", transitionType: 2, volume: 127, name: "stateBenOnBumper"},
    {audioName: "benump", transitionType: 2, volume: 127, name: "stateBenOnBack"},
    {audioName: "plane", transitionType: 2, volume: 127, name: "stateInCargoPlane"},
    {audioName: "saveme", transitionType: 2, volume: 127, name: "statePlaneControls"},
    {audioName: "", transitionType: 4, volume: 0, name: "stateCliffHanger1"},
    {audioName: "", transitionType: 4, volume: 0, name: "stateCliffHanger2"},
    {audioName: "", transitionType: 0, volume: 0, name: ""}
  ];

  // imuseFtNames _ftSeqNames[]
  T._ftSeqNames = [
    {name: "SEQ_NULL"},
    {name: "seqLogo"},
    {name: "seqOpenFlick"},
    {name: "seqBartender"},
    {name: "seqBenWakes"},
    {name: "seqPhotoScram"},
    {name: "seqClimbChain"},
    {name: "seqDogChase"},
    {name: "seqDogSquish"},
    {name: "seqDogHoist"},
    {name: "seqCopsArrive"},
    {name: "seqCopsLand"},
    {name: "seqCopsLeave"},
    {name: "seqCopterFlyby"},
    {name: "seqCopterCrash"},
    {name: "seqMoGetsParts"},
    {name: "seqMoFixesBike"},
    {name: "seqFirstGoodbye"},
    {name: "seqCopRoadblock"},
    {name: "seqDivertCops"},
    {name: "seqMurder"},
    {name: "seqCorleyDies"},
    {name: "seqTooLateAtMoes"},
    {name: "seqPicture"},
    {name: "seqNewsReel"},
    {name: "seqCopsInspect"},
    {name: "seqHijack"},
    {name: "seqNestolusAtRanch"},
    {name: "seqRipLimo"},
    {name: "seqGorgeTurn"},
    {name: "seqStealRamp"},
    {name: "seqCavefishTalk"},
    {name: "seqArriveCorville"},
    {name: "seqSingleBunny"},
    {name: "seqBunnyArmy"},
    {name: "seqArriveAtMines"},
    {name: "seqArriveAtVultures"},
    {name: "seqMakePlan"},
    {name: "seqShowPlan"},
    {name: "seqDerbyStart"},
    {name: "seqLightBales"},
    {name: "seqNestolusBBQ"},
    {name: "seqCallSecurity"},
    {name: "seqFilmFail"},
    {name: "seqFilmBurn"},
    {name: "seqRipSpeech"},
    {name: "seqExposeRip"},
    {name: "seqRipEscape"},
    {name: "seqRareMoment"},
    {name: "seqFanBunnies"},
    {name: "seqRipDead"},
    {name: "seqFuneral"},
    {name: "seqCredits"},
    {name: ""}
  ];

  // imuseFtSeqTable _ftSeqMusicTable[]
  T._ftSeqMusicTable = [
    {audioName: "", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "opening", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "barbeat", transitionType: 2, volume: 127},
    {audioName: "barwarn", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "benwakes", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "barwarn", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "swatben", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "dogattak", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "", transitionType: 4, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "", transitionType: 4, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "cops2", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "cops2", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "cops2", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "bunymrch", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "", transitionType: 4, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "melcut", transitionType: 2, volume: 127},
    {audioName: "tada", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "", transitionType: 4, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "trucker", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "cops2", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "barwarn", transitionType: 2, volume: 127},
    {audioName: "murder", transitionType: 2, volume: 127},
    {audioName: "murder2", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "corldie", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "barwarn", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "picture", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "ripintro", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "trucker", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "hosed", transitionType: 2, volume: 127},

    {audioName: "ripdead", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "nesranch", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "scolding", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "desert", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "cavecut1", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "caveamb", transitionType: 2, volume: 80},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "castle", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "bunymrch", transitionType: 2, volume: 105},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "valkyrs", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "melcut", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "vultures", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "sorry", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "makeplan", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "castle", transitionType: 2, volume: 127},
    {audioName: "derby", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "fire", transitionType: 3, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "saveme", transitionType: 3, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "scolding", transitionType: 2, volume: 127},

    {audioName: "cops2", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "sorry", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "sorry", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "caveamb", transitionType: 2, volume: 85},
    {audioName: "tada", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "expose", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 4, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "mocoup", transitionType: 2, volume: 127},

    {audioName: "ripscram", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "valkyrs", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "ripdead", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "funeral", transitionType: 2, volume: 127},
    {audioName: "", transitionType: 0, volume: 0},
    {audioName: "moshop", transitionType: 3, volume: 64},
    {audioName: "", transitionType: 0, volume: 0},

    {audioName: "bornbad", transitionType: 2, volume: 127},
    {audioName: "hammvox", transitionType: 2, volume: 127},
    {audioName: "legavox", transitionType: 2, volume: 127},
    {audioName: "chances", transitionType: 2, volume: 90}
  ];
})();
