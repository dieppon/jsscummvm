// Full Throttle "INSANE" (bike fight scenes): shared state, setup and iact handling.
// Port of ScummVM's engines/scumm/insane/insane.h, insane.cpp and insane_iact.cpp.
(function() {
	"use strict";

	var s = ScummVM.engines.SCUMM;

	var C = s.InsaneConst = {
		INV_CHAIN: 0,
		INV_CHAINSAW: 1,
		INV_MACE: 2,
		INV_2X4: 3,
		INV_WRENCH: 4,
		INV_BOOT: 5,
		INV_HAND: 6,
		INV_DUST: 7,

		EN_ROTT1: 0,
		EN_ROTT2: 1,
		EN_ROTT3: 2,
		EN_VULTF1: 3,
		EN_VULTM1: 4,
		EN_VULTF2: 5,
		EN_VULTM2: 6,
		EN_CAVEFISH: 7,
		EN_TORQUE: 8,
		EN_BEN: 9,

		// TextStyleFlags (smush_font.h)
		kStyleAlignLeft: 0,
		kStyleAlignCenter: 1,
		kStyleAlignRight: 2,
		kStyleWordWrap: 4
	};

	var actorAnimationData = [20, 21, 22, 23, 24, 25, 26, 13, 14, 15, 16, 17,
		18, 19, 6, 7, 8, 9, 10, 11, 12];

	function le32(buf, o) {
		return (buf[o] | (buf[o + 1] << 8) | (buf[o + 2] << 16) | (buf[o + 3] << 24)) >>> 0;
	}

	function be32(buf, o) {
		return ((buf[o] << 24) | (buf[o + 1] << 16) | (buf[o + 2] << 8) | buf[o + 3]) >>> 0;
	}

	function log(msg) {
		if (typeof console !== "undefined")
			console.log(msg);
	}

	// vm is null for the Rebel Assault subclasses; _player is set later by setSmushPlayer().
	function Insane(vm) {
		this._vm = vm || null;
		this._player = null;

		this._smush_roadrashRip = null;
		this._smush_roadrsh2Rip = null;
		this._smush_roadrsh3Rip = null;
		this._smush_goglpaltRip = null;
		this._smush_tovista1Flu = null;
		this._smush_tovista2Flu = null;
		this._smush_toranchFlu = null;
		this._smush_minedrivFlu = null;
		this._smush_minefiteFlu = null;
		this._smush_bencutNut = null;
		this._smush_bensgoggNut = null;
		this._smush_iconsNut = null;
		this._smush_icons2Nut = null;

		this.initvars();

		if (this._vm) {
			this.readFileToMem("roadrash.rip", "_smush_roadrashRip");
			this.readFileToMem("roadrsh2.rip", "_smush_roadrsh2Rip");
			this.readFileToMem("roadrsh3.rip", "_smush_roadrsh3Rip");
			this.readFileToMem("goglpalt.rip", "_smush_goglpaltRip");
			this.readFileToMem("tovista1.flu", "_smush_tovista1Flu");
			this.readFileToMem("tovista2.flu", "_smush_tovista2Flu");
			this.readFileToMem("toranch.flu", "_smush_toranchFlu");
			this.readFileToMem("minedriv.flu", "_smush_minedrivFlu");
			this.readFileToMem("minefite.flu", "_smush_minefiteFlu");
			this._smush_bensgoggNut = this._vm.loadNut("bensgogg.nut");
			this._smush_bencutNut = this._vm.loadNut("bencut.nut");
			this._smush_iconsNut = this._vm.loadNut("icons.nut");
			this._smush_icons2Nut = this._vm.loadNut("icons2.nut");
		}
	}
	s.Insane = Insane;

	Insane.prototype.setSmushParams = function(speed) {
		this._speed = speed;
	};

	Insane.prototype.setSmushPlayer = function(player) {
		this._player = player;
	};

	// Note: _fluConf[n].fluPtr holds the NAME of the member that holds the flu data
	// (e.g. "_smush_minedrivFlu"); the data itself is this[flu.fluPtr].
	Insane.prototype.initvars = function() {
		var i, j;

		this._speed = 12;
		this._insaneIsRunning = false;

		this._numberArray = 0;
		this._emulTimerId = 0;
		this._emulateInterrupt = 0;
		this._flag1d = 0;
		this._mainTimerId = 0;
		this._objArray1Idx = 0;
		this._objArray1Idx2 = 0;
		this._objArray1 = [];
		for (i = 0; i < 101; i++)
			this._objArray1[i] = 0;
		this._objArray2Idx = 0;
		this._objArray2Idx2 = 0;
		this._objArray2 = [];
		for (i = 0; i < 101; i++)
			this._objArray2[i] = 0;
		this._currSceneId = 1;
		this._timer1Flag = 0;
		this._timer3Id = 0;
		this._timer4Id = 0;
		this._timer6Id = 0;
		this._timer7Id = 0;
		this._timerSpriteId = 0;
		this._temp2SceneId = 0;
		this._tempSceneId = 0;
		this._currEnemy = -1;
		this._currScenePropIdx = 0;
		this._currScenePropSubIdx = 0;
		this._currTrsMsg = null;
		this._sceneData2Loaded = 0;
		this._sceneData1Loaded = 0;
		this._keyboardDisable = 0;
		this._needSceneSwitch = false;
		this._idx2Exceeded = 0;
		this._beenCheated = false;
		this._tiresRustle = false;
		this._keybOldDx = 0;
		this._keybOldDy = 0;
		this._velocityX = 0;
		this._velocityY = 0;
		this._keybX = 0;
		this._keybY = 0;
		this._firstBattle = 0;
		this._battleScene = 1;
		this._kickBenProgress = false;
		this._weaponBenJustSwitched = false;
		this._kickEnemyProgress = false;
		this._weaponEnemyJustSwitched = false;
		this._posBrokenTruck = 0;
		this._posBrokenCar = 0;
		this._posFatherTorque = 0;
		this._posCave = 0;
		this._posVista = 0;
		this._mainRoadPos = 0;
		this._roadBranch = false;
		this._roadStop = false;
		this._carIsBroken = false;
		this._benHasGoggles = false;
		this._mineCaveIsNear = false;
		this._objectDetected = false;
		this._approachAnim = -1;
		this._val54d = 0;
		this._val57d = 0;
		this._val115_ = false;
		this._roadBumps = false;
		this._val211d = 0;
		this._val213d = 0;
		this._metEnemiesListTail = 0;
		this._smlayer_room = 0;
		this._smlayer_room2 = 0;
		this._isBenCut = 0;
		this._continueFrame = 0;
		this._continueFrame1 = 0;
		this._counter1 = 0;
		this._iactSceneId = 0;
		this._iactSceneId2 = 0;

		this._smush_isSanFileSetup = false;
		this._smush_smushState = 0;
		this._smush_setupsan17 = 0;
		this._smush_setupsan1 = 0;
		this._smush_curSanFlags = 0;
		this._smush_setupsan4 = 0;
		this._smush_frameStep = 0;
		this._smush_curFrame = 0;
		this._smush_frameNum1 = 0;
		this._smush_frameNum2 = 0;
		this._smush_earlyFluContents = new Uint8Array(0x31a);

		this._metEnemiesList = [];
		for (i = 0; i < 12; i++)
			this._metEnemiesList[i] = 0;

		this._enHdlVar = [];
		for (i = 0; i < 9; i++) {
			this._enHdlVar[i] = [];
			for (j = 0; j < 9; j++)
				this._enHdlVar[i][j] = 0;
		}

		this._iactBits = new Uint8Array(0x401);

		this._enemy = [];
		for (i = 0; i < 9; i++)
			this._enemy[i] = { handler: 0, initializer: 0, occurrences: 0, maxdamage: 0, isEmpty: 0,
				weapon: 0, sound: 0, filename: "", costume4: 0, costume6: 0, costume5: 0,
				costumevar: 0, maxframe: 0, apprAnim: 0 };

		this._fluConf = [];
		for (i = 0; i < 21; i++)
			this._fluConf[i] = { sceneId: 0, fluPtr: null, filenamePtr: null, startFrame: 0, numFrames: 0 };

		this._sceneProp = [];
		for (i = 0; i < 139; i++)
			this._sceneProp[i] = { actor: 0, sound: 0, trsId: 0, r: 0, g: 0, b: 0,
				counter: 0, maxCounter: 0, index: 0 };

		this._actor = [];
		for (i = 0; i < 2; i++) {
			var act = [];
			for (j = 0; j < 4; j++)
				act[j] = { actor: 0, state: 0, room: 0, animTilt: 0, tilt: 0, frame: 0 };
			this._actor[i] = { damage: 0, maxdamage: 0, field_8: 0, frame: 0, tilt: 0, cursorX: 0,
				speed: 0, x: 0, y: 0, y1: 0, x1: 0, weaponClass: 0, animWeaponClass: 0,
				newFacingFlag: 0, curFacingFlag: 0, lost: false, kicking: false, field_44: false,
				field_48: false, defunct: false, scenePropSubIdx: 0, field_54: 0, runningSound: 0,
				weapon: 0, inventory: [0, 0, 0, 0, 0, 0, 0, 0], probability: 0, enemyHandler: 0,
				act: act };
		}

		this._enemyState = [];
		for (i = 0; i < 10; i++) {
			this._enemyState[i] = [];
			for (j = 0; j < 10; j++)
				this._enemyState[i][j] = 0;
		}

		this.init_enemyStruct(C.EN_ROTT1, C.EN_ROTT1, 0, 0, 160, 0, C.INV_MACE, 90, "wr2_rott.san",
						 26, 16, 17, 27, 11, 3);
		this.init_enemyStruct(C.EN_ROTT2, C.EN_ROTT2, 1, 0, 250, 0, C.INV_2X4, 90, "wr2_rott.san",
						 28, 16, 17, 42, 11, 3);
		this.init_enemyStruct(C.EN_ROTT3, C.EN_ROTT3, 2, 0, 120, 0, C.INV_HAND, 90, "wr2_rott.san",
						 15, 16, 17, 43, 11, 3);
		this.init_enemyStruct(C.EN_VULTF1, C.EN_VULTF1, 3, 0, 60, 0, C.INV_HAND, 91, "wr2_vltp.san",
						 29, 33, 32, 37, 12, 4);
		this.init_enemyStruct(C.EN_VULTM1, C.EN_VULTM1, 4, 0, 100, 0, C.INV_CHAIN, 91, "wr2_vltc.san",
						 30, 33, 32, 36, 12, 4);
		this.init_enemyStruct(C.EN_VULTF2, C.EN_VULTF2, 5, 0, 250, 0, C.INV_CHAINSAW, 91, "wr2_vlts.san",
						 31, 33, 32, 35, 12, 4);
		this.init_enemyStruct(C.EN_VULTM2, C.EN_VULTM2, 6, 0, 900, 0, C.INV_BOOT, 91, "wr2_rott.san",
						 34, 33, 32, 45, 16, 4);
		this.init_enemyStruct(C.EN_CAVEFISH, C.EN_CAVEFISH, 7, 0, 60, 0, C.INV_DUST, 92, "wr2_cave.san",
						 39, 0, 0, 41, 13, 2);
		this.init_enemyStruct(C.EN_TORQUE, C.EN_TORQUE, 8, 0, 900, 0, C.INV_HAND, 93, "wr2_vltp.san",
						 57, 0, 0, 37, 12, 1);

	this.init_fluConfStruct(1, 1, "_smush_minedrivFlu", "minedriv.san", 235, 1300);
	this.init_fluConfStruct(2, 1, "_smush_minedrivFlu", "minedriv.san", 355, 1300);
	this.init_fluConfStruct(3, 1, "_smush_minedrivFlu", "minedriv.san", 1255, 1300);
	this.init_fluConfStruct(4, 1, "_smush_minedrivFlu", "minedriv.san", 565, 1300);
	this.init_fluConfStruct(5, 1, "_smush_minedrivFlu", "minedriv.san", 1040, 1300);
	this.init_fluConfStruct(8, 1, "_smush_minedrivFlu", "minedriv.san", 1040, 1300);
	this.init_fluConfStruct(9, 1, "_smush_minedrivFlu", "minedriv.san", 655, 1300);
	this.init_fluConfStruct(10, 1, "_smush_minedrivFlu", "minedriv.san", 115, 1300);
	this.init_fluConfStruct(11, 1, "_smush_minedrivFlu", "minedriv.san", 315, 1300);
	this.init_fluConfStruct(12, 1, "_smush_minedrivFlu", "minedriv.san", 235, 1300);
	this.init_fluConfStruct(15, 6, "_smush_toranchFlu", "toranch.san", 115, 530);
	this.init_fluConfStruct(16, 5, "_smush_tovista2Flu", "tovista2.san", 235, 290);
	this.init_fluConfStruct(17, 4, "_smush_tovista1Flu", "tovista1.san", 175, 230);
	this.init_fluConfStruct(18, 4, "_smush_tovista1Flu", "tovista1.san", 175, 230);
	this.init_fluConfStruct(19, 6, "_smush_toranchFlu", "toranch.san", 115, 530);
	this.init_fluConfStruct(20, 6, "_smush_toranchFlu", "toranch.san", 115, 530);

	this.init_scenePropStruct(  0,  0, 0, 0, 0, 0, 0, 0, 0, 0, 1);
	this.init_scenePropStruct(  1,  0, 1, 128, 2001, 0, 0, 0, 0, 56, 2);
	this.init_scenePropStruct(  2,  0, 0, 125, 1002, 0, 0, 0, 0, 35, 3);
	this.init_scenePropStruct(  3,  0, 1, 129, 2002, 0, 0, 0, 0, 23, 4);
	this.init_scenePropStruct(  4,  0, 1, 130, 2003, 0, 0, 0, 0, 40, 5);
	this.init_scenePropStruct(  5,  0, 0, 126, 1005, 0, 0, 0, 0, 46, 6);
	this.init_scenePropStruct(  6,  0, 1, 131, 2004, 0, 0, 0, 0, 39, 7);
	this.init_scenePropStruct(  7,  0, 1, 132, 2005, 0, 0, 0, 0, 45, 8);
	this.init_scenePropStruct(  8,  0, 1, 133, 2006, 0, 0, 0, 0, 14, 9);
	this.init_scenePropStruct(  9,  0, 0, 127, 1009, 0, 0, 0, 0, 15, 10);
	this.init_scenePropStruct( 10,  0, 1, 134, 501, 0, 0, 0, 0, 25, 11);
	this.init_scenePropStruct( 11,  0, 1, 135, 502, 0, 0, 0, 0, 15, 0);
	this.init_scenePropStruct( 12,  1, -1, 0, 0, 0xFF, 0xFF, 0xFF, 0, 0, 1);
	this.init_scenePropStruct( 13,  1, 0, 291, 135, 0xFF, 0xFF, 0xFF, 0, 25, 0);
	this.init_scenePropStruct( 14,  2, -1, 0, 0, 0xFC, 0, 0xFC, 0, 0, 1);
	this.init_scenePropStruct( 15,  2, 1, 277, 17, 0xFC, 0, 0xFC, 0, 56, 2);
	this.init_scenePropStruct( 16,  2, 0, 288, 18, 0xFF, 0xFF, 0xFF, 0, 56, 3);
	this.init_scenePropStruct( 17,  2, 1, 278, 19, 0xFC, 0, 0xFC, 0, 56, 0);
	this.init_scenePropStruct( 18,  3, -1, 0, 0, 0xFC, 0, 0xFC, 0, 0, 1);
	this.init_scenePropStruct( 19,  3, 1, 282, 23, 0xFC, 0, 0xFC, 0, 56, 0);
	this.init_scenePropStruct( 20,  4, -1, 0, 0, 0xFC, 0, 0xFC, 0, 0, 1);
	this.init_scenePropStruct( 21,  4, 1, 283, 24, 0xFC, 0, 0xFC, 0, 56, 0);
	this.init_scenePropStruct( 22,  5, -1, 0, 0, 0xFC, 0, 0xFC, 0, 0, 1);
	this.init_scenePropStruct( 23,  5, 1, 284, 25, 0xFC, 0, 0xFC, 0, 56, 0);
	this.init_scenePropStruct( 24,  6, -1, 0, 0, 0xFC, 0, 0xFC, 0, 0, 1);
	this.init_scenePropStruct( 25,  6, 1, 285, 26, 0xFC, 0, 0xFC, 0, 56, 0);
	this.init_scenePropStruct( 26,  7, -1, 0, 0, 0xFC, 0, 0xFC, 0, 0, 1);
	this.init_scenePropStruct( 27,  7, 1, 286, 27, 0xFC, 0, 0xFC, 0, 56, 0);
	this.init_scenePropStruct( 28,  8, -1, 0, 0, 0xFC, 0, 0xFC, 0, 0, 1);
	this.init_scenePropStruct( 29,  8, 1, 287, 28, 0xFC, 0, 0xFC, 0, 56, 0);
	this.init_scenePropStruct( 30,  9, -1, 0, 0, 0xFC, 0, 0, 0, 0, 1);
	this.init_scenePropStruct( 31,  9, 1, 261, 1, 0xFC, 0, 0, 0, 40, 2);
	this.init_scenePropStruct( 32,  9, 1, 262, 2, 0xFC, 0, 0, 0, 40, 3);
	this.init_scenePropStruct( 33,  9, 1, 263, 3, 0xFC, 0, 0, 0, 40, 0);
	this.init_scenePropStruct( 34, 10, -1, 0, 0, 0xFC, 0, 0, 0, 0, 1);
	this.init_scenePropStruct( 35, 10, 1, 263, 3, 0xFC, 0, 0, 0, 30, 0);
	this.init_scenePropStruct( 36, 11, -1, 0, 0, 0xFC, 0, 0, 0, 0, 1);
	this.init_scenePropStruct( 37, 11, 1, 264, 4, 0xFC, 0, 0, 0, 30, 0);
	this.init_scenePropStruct( 38, 12, -1, 0, 0, 0xFC, 0, 0, 0, 0, 1);
	this.init_scenePropStruct( 39, 12, 1, 265, 5, 0xFC, 0, 0, 0, 30, 0);
	this.init_scenePropStruct( 40, 13, -1, 0, 0, 0xFC, 0, 0, 0, 0, 1);
	this.init_scenePropStruct( 41, 13, 1, 266, 6, 0xFC, 0, 0, 0, 30, 0);
	this.init_scenePropStruct( 42, 14, -1, 0, 0, 0xFC, 0, 0, 0, 0, 1);
	this.init_scenePropStruct( 43, 14, 1, 267, 7, 0xFC, 0, 0, 0, 30, 0);
	this.init_scenePropStruct( 44, 15, -1, 0, 0, 0xFC, 0, 0, 0, 0, 1);
	this.init_scenePropStruct( 45, 15, 1, 268, 8, 0xFC, 0, 0, 0, 30, 0);
	this.init_scenePropStruct( 46, 16, -1, 0, 0, 0xFC, 0, 0, 0, 0, 1);
	this.init_scenePropStruct( 47, 16, 1, 274, 14, 0xFC, 0, 0, 0, 30, 0);
	this.init_scenePropStruct( 48, 17, -1, 0, 0, 0xFC, 0, 0, 0, 0, 1);
	this.init_scenePropStruct( 49, 17, 1, 270, 10, 0xFC, 0, 0, 0, 30, 0);
	this.init_scenePropStruct( 50, 18, -1, 0, 0, 0xFC, 0xFC, 0x54, 0, 0, 1);
	this.init_scenePropStruct( 51, 18, 0, 289, 45, 0xFF, 0xFF, 0xFF, 0, 40, 2);
	this.init_scenePropStruct( 52, 18, 1, 177, 49, 0xFC, 0xFC, 0x54, 0, 40, 3);
	this.init_scenePropStruct( 53, 18, 1, 178, 50, 0xFC, 0xFC, 0x54, 0, 40, 4);
	this.init_scenePropStruct( 54, 18, 0, 290, 47, 0xFF, 0xFF, 0xFF, 0, 40, 0);
	this.init_scenePropStruct( 55, 19, -1, 0, 0, 0xFC, 0xFC, 0x54, 0, 0, 1);
	this.init_scenePropStruct( 56, 19, 1, 179, 51, 0xFC, 0xFC, 0x54, 0, 40, 0);
	this.init_scenePropStruct( 57, 20, -1, 0, 0, 0xFC, 0xFC, 0x54, 0, 0, 1);
	this.init_scenePropStruct( 58, 20, 1, 183, 55, 0xFC, 0xFC, 0x54, 0, 40, 0);
	this.init_scenePropStruct( 59, 21, -1, 0, 0, 0xFC, 0xFC, 0x54, 0, 0, 1);
	this.init_scenePropStruct( 60, 21, 1, 184, 56, 0xFC, 0xFC, 0x54, 0, 40, 0);
	this.init_scenePropStruct( 61, 22, -1, 0, 0, 0xFC, 0xFC, 0x54, 0, 0, 1);
	this.init_scenePropStruct( 62, 22, 1, 186, 58, 0xFC, 0xFC, 0x54, 0, 40, 0);
	this.init_scenePropStruct( 63, 23, -1, 0, 0, 0xFC, 0xFC, 0x54, 0, 0, 1);
	this.init_scenePropStruct( 64, 23, 1, 191, 63, 0xFC, 0xFC, 0x54, 0, 40, 0);
	this.init_scenePropStruct( 65, 24, -1, 0, 0, 0xFC, 0xFC, 0x54, 0, 0, 1);
	this.init_scenePropStruct( 66, 24, 1, 192, 64, 0xFC, 0xFC, 0x54, 0, 40, 0);
	this.init_scenePropStruct( 67, 25, -1, 0, 0, 0xBC, 0x78, 0x48, 0, 0, 1);
	this.init_scenePropStruct( 68, 25, 1, 220, 93, 0xBC, 0x78, 0x48, 0, 40, 2);
	this.init_scenePropStruct( 69, 25, 1, 221, 94, 0xBC, 0x78, 0x48, 0, 40, 3);
	this.init_scenePropStruct( 70, 25, 1, 222, 95, 0xBC, 0x78, 0x48, 0, 40, 0);
	this.init_scenePropStruct( 71, 26, -1, 0, 0, 0xBC, 0x78, 0x48, 0, 0, 1);
	this.init_scenePropStruct( 72, 26, 1, 223, 96, 0xBC, 0x78, 0x48, 0, 40, 0);
	this.init_scenePropStruct( 73, 27, -1, 0, 0, 0xBC, 0x78, 0x48, 0, 0, 1);
	this.init_scenePropStruct( 74, 27, 1, 224, 97, 0xBC, 0x78, 0x48, 0, 40, 0);
	this.init_scenePropStruct( 75, 28, -1, 0, 0, 0xBC, 0x78, 0x48, 0, 0, 1);
	this.init_scenePropStruct( 76, 28, 1, 225, 98, 0xBC, 0x78, 0x48, 0, 40, 0);
	this.init_scenePropStruct( 77, 29, -1, 0, 0, 0xBC, 0x78, 0x48, 0, 0, 1);
	this.init_scenePropStruct( 78, 29, 1, 226, 99, 0xBC, 0x78, 0x48, 0, 40, 0);
	this.init_scenePropStruct( 79, 30, -1, 0, 0, 0xBC, 0x78, 0x48, 0, 0, 1);
	this.init_scenePropStruct( 80, 30, 1, 228, 101, 0xBC, 0x78, 0x48, 0, 40, 0);
	this.init_scenePropStruct( 81, 31, -1, 0, 0, 0xBC, 0x78, 0x48, 0, 0, 1);
	this.init_scenePropStruct( 82, 31, 1, 229, 102, 0xBC, 0x78, 0x48, 0, 40, 0);
	this.init_scenePropStruct( 83, 32, -1, 0, 0, 0xA8, 0xA8, 0xA8, 0, 0, 1);
	this.init_scenePropStruct( 84, 32, 1, 233, 106, 0xA8, 0xA8, 0xA8, 0, 40, 2);
	this.init_scenePropStruct( 85, 32, 1, 234, 107, 0xA8, 0xA8, 0xA8, 0, 40, 0);
	this.init_scenePropStruct( 86, 33, -1, 0, 0, 0xA8, 0xA8, 0xA8, 0, 0, 1);
	this.init_scenePropStruct( 87, 33, 1, 241, 114, 0xA8, 0xA8, 0xA8, 0, 40, 2);
	this.init_scenePropStruct( 88, 33, 1, 242, 115, 0xA8, 0xA8, 0xA8, 0, 40, 0);
	this.init_scenePropStruct( 89, 34, -1, 0, 0, 0xA8, 0xA8, 0xA8, 0, 0, 1);
	this.init_scenePropStruct( 90, 34, 1, 237, 110, 0xA8, 0xA8, 0xA8, 0, 40, 2);
	this.init_scenePropStruct( 91, 34, 1, 238, 111, 0xA8, 0xA8, 0xA8, 0, 40, 3);
	this.init_scenePropStruct( 92, 34, 1, 239, 112, 0xA8, 0xA8, 0xA8, 0, 40, 0);
	this.init_scenePropStruct( 93, 35, -1, 0, 0, 0xA8, 0xA8, 0xA8, 0, 0, 1);
	this.init_scenePropStruct( 94, 35, 1, 258, 131, 0xA8, 0xA8, 0xA8, 0, 40, 0);
	this.init_scenePropStruct( 95, 36, -1, 0, 0, 0xA8, 0xA8, 0xA8, 0, 0, 1);
	this.init_scenePropStruct( 96, 36, 1, 260, 133, 0xA8, 0xA8, 0xA8, 0, 40, 0);
	this.init_scenePropStruct( 97, 37, -1, 0, 0, 0xA8, 0xA8, 0xA8, 0, 0, 1);
	this.init_scenePropStruct( 98, 37, 1, 252, 125, 0xA8, 0xA8, 0xA8, 0, 40, 0);
	this.init_scenePropStruct( 99, 38, -1, 0, 0, 0xA8, 0xA8, 0xA8, 0, 0, 1);
	this.init_scenePropStruct(100, 38, 1, 254, 127, 0xA8, 0xA8, 0xA8, 0, 40, 0);
	this.init_scenePropStruct(101, 39, -1, 0, 0, 0xA8, 0xA8, 0xA8, 0, 0, 1);
	this.init_scenePropStruct(102, 39, 1, 236, 109, 0xA8, 0xA8, 0xA8, 0, 40, 0);
	this.init_scenePropStruct(103, 40, -1, 0, 0, 4, 0xBC, 0, 0, 0, 1);
	this.init_scenePropStruct(104, 40, 1, 174, 42, 4, 0xBC, 0, 0, 40, 0);
	this.init_scenePropStruct(105, 41, -1, 0, 0, 4, 0xBC, 0, 0, 0, 1);
	this.init_scenePropStruct(106, 41, 1, 167, 36, 4, 0xBC, 0, 0, 40, 0);
	this.init_scenePropStruct(107, 42, -1, 0, 0, 4, 0xBC, 0, 0, 0, 1);
	this.init_scenePropStruct(108, 42, 1, 160, 29, 4, 0xBC, 0, 0, 40, 0);
	this.init_scenePropStruct(109, 43, -1, 0, 0, 4, 0xBC, 0, 0, 0, 1);
	this.init_scenePropStruct(110, 43, 1, 161, 30, 4, 0xBC, 0, 0, 40, 0);
	this.init_scenePropStruct(111, 44, -1, 0, 0, 4, 0xBC, 0, 0, 0, 1);
	this.init_scenePropStruct(112, 44, 1, 163, 32, 4, 0xBC, 0, 0, 40, 0);
	this.init_scenePropStruct(113, 45, -1, 0, 0, 4, 0xBC, 0, 0, 0, 1);
	this.init_scenePropStruct(114, 45, 1, 164, 33, 4, 0xBC, 0, 0, 40, 0);
	this.init_scenePropStruct(115, 46, -1, 0, 0, 4, 0xBC, 0, 0, 0, 1);
	this.init_scenePropStruct(116, 46, 1, 170, 39, 4, 0xBC, 0, 0, 40, 0);
	this.init_scenePropStruct(117, 47, -1, 0, 0, 4, 0xBC, 0, 0, 0, 1);
	this.init_scenePropStruct(118, 47, 1, 166, 35, 4, 0xBC, 0, 0, 40, 0);
	this.init_scenePropStruct(119, 48, -1, 0, 0, 4, 0xBC, 0, 0, 0, 1);
	this.init_scenePropStruct(120, 48, 1, 175, 43, 4, 0xBC, 0, 0, 40, 0);
	this.init_scenePropStruct(121, 49, -1, 0, 0, 0x40, 0x40, 0xFC, 0, 0, 1);
	this.init_scenePropStruct(122, 49, 1, 203, 75, 0x40, 0x40, 0xFC, 0, 40, 0);
	this.init_scenePropStruct(123, 50, -1, 0, 0, 0x40, 0x40, 0xFC, 0, 0, 1);
	this.init_scenePropStruct(124, 50, 1, 194, 66, 0x40, 0x40, 0xFC, 0, 40, 0);
	this.init_scenePropStruct(125, 51, -1, 0, 0, 0x40, 0x40, 0xFC, 0, 0, 1);
	this.init_scenePropStruct(126, 51, 1, 195, 67, 0x40, 0x40, 0xFC, 0, 40, 0);
	this.init_scenePropStruct(127, 52, -1, 0, 0, 0x40, 0x40, 0xFC, 0, 0, 1);
	this.init_scenePropStruct(128, 52, 1, 199, 71, 0x40, 0x40, 0xFC, 0, 40, 0);
	this.init_scenePropStruct(129, 53, -1, 0, 0, 0x40, 0x40, 0xFC, 0, 0, 1);
	this.init_scenePropStruct(130, 53, 1, 205, 77, 0x40, 0x40, 0xFC, 0, 40, 0);
	this.init_scenePropStruct(131, 54, -1, 0, 0, 0x40, 0x40, 0xFC, 0, 0, 1);
	this.init_scenePropStruct(132, 54, 1, 212, 85, 0x40, 0x40, 0xFC, 0, 40, 0);
	this.init_scenePropStruct(133, 55, -1, 0, 0, 0x40, 0x40, 0xFC, 0, 0, 1);
	this.init_scenePropStruct(134, 55, 1, 201, 73, 0x40, 0x40, 0xFC, 0, 40, 0);
	this.init_scenePropStruct(135, 56, -1, 0, 0, 0x40, 0x40, 0xFC, 0, 0, 1);
	this.init_scenePropStruct(136, 56, 1, 198, 70, 0x40, 0x40, 0xFC, 0, 40, 0);
	this.init_scenePropStruct(137, 57, -1, 0, 0, 0x40, 0x40, 0xFC, 0, 0, 1);
	this.init_scenePropStruct(138, 57, 0, 59, 134, 0xFF, 0xFF, 0xFF, 0, 30, 0);

		this._actor[0].damage = 0;
		this._actor[0].maxdamage = 80;
		this._actor[0].field_8 = 1;
		this._actor[0].frame = 0;
		this._actor[0].tilt = 0;
		this._actor[0].cursorX = 0;
		this._actor[0].speed = 0;
		this._actor[0].x = 160;
		this._actor[0].y = 0;
		this._actor[0].y1 = -1;
		this._actor[0].x1 = -1;
		this._actor[0].weaponClass = 2;
		this._actor[0].animWeaponClass = 0;
		this._actor[0].newFacingFlag = 2;
		this._actor[0].curFacingFlag = 0;
		this._actor[0].lost = false;
		this._actor[0].kicking = false;
		this._actor[0].field_44 = false;
		this._actor[0].field_48 = false;
		this._actor[0].defunct = false;
		this._actor[0].scenePropSubIdx = 0;
		this._actor[0].field_54 = 0;
		this._actor[0].runningSound = 0;
		this._actor[0].weapon = C.INV_HAND;
		this._actor[0].inventory[C.INV_CHAIN] = 0;
		this._actor[0].inventory[C.INV_CHAINSAW] = 0;
		this._actor[0].inventory[C.INV_MACE] = 0;
		this._actor[0].inventory[C.INV_2X4] = 0;
		this._actor[0].inventory[C.INV_WRENCH] = 1;
		this._actor[0].inventory[C.INV_BOOT] = 1;
		this._actor[0].inventory[C.INV_HAND] = 1;
		this._actor[0].inventory[C.INV_DUST] = 0;
		this._actor[0].probability = 5;
		this._actor[0].enemyHandler = C.EN_BEN;
		this.init_actStruct(0, 0, 11, 1, 1, 0, 0, 0);
		this.init_actStruct(0, 1, 12, 1, 1, 0, 0, 0);
		this.init_actStruct(0, 2, 1,  1, 1, 0, 0, 0);
		this.init_actStruct(0, 3, 1,  1, 1, 0, 0, 0);

		this._actor[1].damage = 0;
		this._actor[1].maxdamage = -1;
		this._actor[1].field_8 = 1;
		this._actor[1].frame = 0;
		this._actor[1].tilt = 0;
		this._actor[1].cursorX = 0;
		this._actor[1].speed = 0;
		this._actor[1].x = 160;
		this._actor[1].y = 0;
		this._actor[1].y1 = -1;
		this._actor[1].x1 = -1;
		this._actor[1].weaponClass = 2;
		this._actor[1].animWeaponClass = 0;
		this._actor[1].newFacingFlag = 0;
		this._actor[1].curFacingFlag = 0;
		this._actor[1].lost = false;
		this._actor[1].kicking = false;
		this._actor[1].field_44 = false;
		this._actor[1].field_48 = false;
		this._actor[1].defunct = false;
		this._actor[1].scenePropSubIdx = 0;
		this._actor[1].field_54 = 0;
		this._actor[1].runningSound = 0;
		this._actor[1].weapon = C.INV_HAND;
		this._actor[1].inventory[C.INV_CHAIN] = 0;
		this._actor[1].inventory[C.INV_CHAINSAW] = 0;
		this._actor[1].inventory[C.INV_MACE] = 1;
		this._actor[1].inventory[C.INV_2X4] = 0;
		this._actor[1].inventory[C.INV_WRENCH] = 0;
		this._actor[1].inventory[C.INV_BOOT] = 0;
		this._actor[1].inventory[C.INV_HAND] = 0;
		this._actor[1].inventory[C.INV_DUST] = 0;
		this._actor[1].probability = 5;
		this._actor[1].enemyHandler = -1;

		this.init_actStruct(1, 0, 14, 1, 1, 0, 0, 0);
		this.init_actStruct(1, 1, 15, 1, 1, 0, 0, 0);
		this.init_actStruct(1, 2, 13, 1, 1, 0, 0, 0);
		this.init_actStruct(1, 3, 13, 1, 1, 0, 0, 0);
	};

	Insane.prototype.init_actStruct = function(actornum, actnum, actorval, state,
									  room, animTilt, tilt, frame) {
		var a = this._actor[actornum].act[actnum];
		a.actor = actorval;
		a.state = state & 0xFF;
		a.room = room;
		a.animTilt = animTilt;
		a.tilt = tilt;
		a.frame = frame;
	};

	Insane.prototype.init_enemyStruct = function(n, handler, initializer,
									   occurrences, maxdamage, isEmpty,
									   weapon, sound, filename,
									   costume4, costume6, costume5,
									   costumevar, maxframe, apprAnim) {
		var e = this._enemy[n];
		e.handler = handler;
		e.initializer = initializer;
		e.occurrences = occurrences;
		e.maxdamage = maxdamage;
		e.isEmpty = isEmpty;
		e.weapon = weapon;
		e.sound = sound;
		e.filename = filename;
		e.costume4 = costume4;
		e.costume6 = costume6;
		e.costume5 = costume5;
		e.costumevar = costumevar;
		e.maxframe = maxframe;
		e.apprAnim = apprAnim;
	};

	Insane.prototype.init_fluConfStruct = function(n, sceneId, fluPtr, filenamePtr, startFrame, numFrames) {
		var f = this._fluConf[n];
		f.sceneId = sceneId;
		f.fluPtr = fluPtr;
		f.filenamePtr = filenamePtr;
		f.startFrame = startFrame;
		f.numFrames = numFrames;
	};

	Insane.prototype.init_scenePropStruct = function(n, n1, actornum, sound, trsId,
						  r, g, b, counter, maxCounter, index) {
		var p = this._sceneProp[n];
		p.actor = actornum; // main actor number, -1 if not applicable
		p.sound = sound;
		p.trsId = trsId;
		p.r = r & 0xFF;
		p.g = g & 0xFF;
		p.b = b & 0xFF;
		p.counter = counter;
		p.maxCounter = maxCounter;
		p.index = index;
	};

	Insane.prototype.setBenAnimation = function(actornum, anim) {
		if (anim <= 12)
			this.smlayer_setActorFacing(actornum, 1,
				  actorAnimationData[this._actor[actornum].weaponClass * 7 + anim - 6], 180);
	};

	Insane.prototype.setEnemyAnimation = function(actornum, anim) {
		var d = 0;

		if (this._currEnemy === C.EN_VULTM1)
			d = 14;

		if (anim <= 12)
			this.smlayer_setActorFacing(actornum, 1,
				  actorAnimationData[this._actor[actornum].weaponClass * 7 + anim - 6] + d, 180);
	};

	Insane.prototype.processMouse = function() {
		var buttons = 0;

		this._enemyState[C.EN_BEN][0] = this._vm._mouse.x;
		this._enemyState[C.EN_BEN][1] = this._vm._mouse.y;

		buttons = this._vm.scummVar("leftbtn_hold") ? 1 : 0;
		buttons |= this._vm.scummVar("rightbtn_hold") ? 2 : 0;

		return buttons;
	};

	Insane.prototype.processKeyboard = function() {
		var retval = 0;
		var dx = 0, dy = 0;
		var tmpx, tmpy;
		var st = this._vm;

		if (st.getActionState("kScummActionInsaneLeft") ||
		    st.getActionState("kScummActionInsaneUpLeft") ||
		    st.getActionState("kScummActionInsaneDownLeft"))
			dx--;

		if (st.getActionState("kScummActionInsaneRight") ||
		    st.getActionState("kScummActionInsaneUpRight") ||
		    st.getActionState("kScummActionInsaneDownRight"))
			dx++;

		if (st.getActionState("kScummActionInsaneUp") ||
		    st.getActionState("kScummActionInsaneUpLeft") ||
		    st.getActionState("kScummActionInsaneUpRight"))
			dy--;

		if (st.getActionState("kScummActionInsaneDown") ||
		    st.getActionState("kScummActionInsaneDownLeft") ||
		    st.getActionState("kScummActionInsaneDownRight"))
			dy++;

		if (dx === this._keybOldDx)
			this._velocityX += 4;
		else
			this._velocityX = 3;

		if (dy === this._keybOldDy)
			this._velocityY += 4;
		else
			this._velocityY = 2;

		this._keybOldDx = dx;
		this._keybOldDy = dy;

		if (this._velocityX > 48)
			this._velocityX = 48;

		if (this._velocityY > 32)
			this._velocityY = 32;

		this._keybX += dx * this._velocityX;
		this._keybY += dy * this._velocityY;

		tmpx = (this._keybX / 4) | 0;
		tmpy = (this._keybY / 4) | 0;

		this._keybX -= tmpx * 4;
		this._keybY -= tmpy * 4;

		if (tmpx || tmpy) {
			this._enemyState[C.EN_BEN][0] += tmpx;
			this._enemyState[C.EN_BEN][1] += tmpy;
		}

		if (st.getActionState("kScummActionInsaneAttack"))
			retval |= 1;

		if (st.getActionState("kScummActionInsaneSwitch"))
			retval |= 2;

		return retval;
	};

	// Loads a file into the member named by memberName (null if it cannot be read).
	Insane.prototype.readFileToMem = function(name, memberName) {
		this[memberName] = this._vm.readSmushFile(name);
	};

	// Extra last parameter `done` is called when the movie ends.
	Insane.prototype.startVideo = function(filename, num, argC, frameRate,
							 doMainLoop, fluPtr, startFrame, done) {
		var offset = 0;
		startFrame = startFrame || 0;

		this._smush_curFrame = 0;
		this._smush_isSanFileSetup = false;
		this._smush_setupsan4 = 0;
		this._smush_smushState = 0;
		this._smush_setupsan1 = 0;
		this._smush_setupsan17 = 0;

		if (fluPtr) {
			offset = this.smush_setupSanWithFlu(filename, 0, -1, -1, 0, fluPtr, startFrame);
		} else {
			this.smush_setupSanFromStart(filename, 0, -1, -1, 0);
		}

		this._player.play(filename, frameRate, offset, startFrame, done);
	};

	Insane.prototype.smush_warpMouse = function(x, y, buttons) {
		this._player.warpMouse(x, y, buttons);
	};

	Insane.prototype.putActors = function() {
		this.smlayer_putActor(0, 2, this._actor[0].x, this._actor[0].y1, this._smlayer_room);
		this.smlayer_putActor(0, 0, this._actor[0].x, this._actor[0].y1, this._smlayer_room);
		this.smlayer_putActor(0, 1, this._actor[0].x, this._actor[0].y1, this._smlayer_room);
		this.smlayer_putActor(1, 2, this._actor[0].x, this._actor[0].y1, this._smlayer_room);
		this.smlayer_putActor(1, 0, this._actor[0].x, this._actor[0].y1, this._smlayer_room);
		this.smlayer_putActor(1, 1, this._actor[0].x, this._actor[0].y1, this._smlayer_room);
	};

	Insane.prototype.readState = function() { // PATCH
		this._actor[0].inventory[C.INV_CHAIN] = this.readArray(50) != 0 ? 1 : 0;
		this._actor[0].inventory[C.INV_CHAINSAW] = this.readArray(51) != 0 ? 1 : 0;
		this._actor[0].inventory[C.INV_MACE] = this.readArray(52) != 0 ? 1 : 0;
		this._actor[0].inventory[C.INV_2X4] = this.readArray(53) != 0 ? 1 : 0;
		this._actor[0].inventory[C.INV_WRENCH] = this.readArray(54) != 0 ? 1 : 0;
		this._actor[0].inventory[C.INV_DUST] = this.readArray(55) != 0 ? 1 : 0;
		this._actor[0].inventory[C.INV_HAND] = 1;
		this._actor[0].inventory[C.INV_BOOT] = 1;
		this._smlayer_room = this.readArray(320);
		this._smlayer_room2 = this.readArray(321);
		this._posBrokenTruck = this.readArray(322);
		this._posVista = this.readArray(323);
		this._val57d = this.readArray(324);
		this._posCave = this.readArray(325);
		this._posBrokenCar = this.readArray(326);
		this._val54d = this.readArray(327);
		this._posFatherTorque = this.readArray(328);
		this._enemy[C.EN_TORQUE].occurrences = this.readArray(337);
		this._enemy[C.EN_ROTT1].occurrences = this.readArray(329);
		this._enemy[C.EN_ROTT2].occurrences = this.readArray(330);
		this._enemy[C.EN_ROTT3].occurrences = this.readArray(331);
		this._enemy[C.EN_VULTF1].occurrences = this.readArray(332);
		this._enemy[C.EN_VULTM1].occurrences = this.readArray(333);
		this._enemy[C.EN_VULTF2].occurrences = this.readArray(334);
		this._enemy[C.EN_VULTM2].occurrences = this.readArray(335);
		this._enemy[C.EN_CAVEFISH].occurrences = this.readArray(336);
		this._enemy[C.EN_VULTM2].isEmpty = this.readArray(340);
		this._enemy[C.EN_VULTF2].isEmpty = this.readArray(339);
		this._enemy[C.EN_CAVEFISH].isEmpty = this.readArray(56);

		// Some sanity checks. There were submitted savefiles where these values were wrong
		if (this._enemy[C.EN_VULTM2].isEmpty != this.readArray(7)) {
			log("INSANE: Wrong INSANE parameters for EN_VULTM2 (" +
				this._enemy[C.EN_VULTM2].isEmpty + " " + this.readArray(7) + ")");
			this._enemy[C.EN_VULTM2].isEmpty = this.readArray(7);
		}

		var chainsaw = this._actor[0].inventory[C.INV_CHAINSAW] != 0 ? 1 : 0;
		if (this._enemy[C.EN_VULTF2].isEmpty != chainsaw) {
			log("INSANE: Wrong INSANE parameters for EN_VULTF2 (" +
				this._enemy[C.EN_VULTF2].isEmpty + " " + this._actor[0].inventory[C.INV_CHAINSAW] + ")");
			this._enemy[C.EN_VULTF2].isEmpty = chainsaw;
		}
	};

	Insane.prototype.setupValues = function() {
		this._actor[0].x = 160;
		this._actor[0].y = 200;
		this._actor[0].tilt = 0;
		this._actor[0].field_8 = 1;
		this._actor[0].frame = 0;
		this._actor[0].act[2].state = 1;
		this._actor[0].act[0].state = 1;
		this._actor[0].act[1].state = 0;
		this._actor[0].act[2].room = 1;
		this._actor[0].act[1].room = 0;
		this._actor[0].act[0].room = 0;
		this._actor[0].cursorX = 0;
		this._actor[0].lost = false;
		this._currEnemy = -1;
		this._approachAnim = -1;
		this.smush_warpMouse(160, 100, -1);
	};

	Insane.prototype.idx1Compare = function() {
		return this._objArray1Idx === this._objArray1Idx2;
	};

	Insane.prototype.idx2Compare = function() {
		return this._objArray2Idx === this._objArray2Idx2;
	};

	Insane.prototype.idx1Tweak = function() {
		this._objArray1Idx++;
		if (this._objArray1Idx >= 100)
			this._objArray1Idx = 0;

		return this._objArray1[this._objArray1Idx];
	};

	Insane.prototype.idx2Tweak = function() {
		if (!this._idx2Exceeded)
			if (this._objArray2Idx >= this._objArray2Idx2)
				return 0;

		this._objArray2Idx++;
		if (this._objArray2Idx >= 100) {
			this._idx2Exceeded = 0;
			this._objArray2Idx = 0;
		}
		return this._objArray2[this._objArray2Idx];
	};

	Insane.prototype.smush_setToFinish = function() {
		this._vm._smushVideoShouldFinish = true;
		this._player.resetAudioTracks();
	};

	// smlayer_stopSound
	Insane.prototype.smlayer_stopSound = function(idx) {
		this._vm._imuseDigital.stopSound(this.readArray(idx));
	};

	Insane.prototype.switchSceneIfNeeded = function() {
		if (this._needSceneSwitch && !this._smush_isSanFileSetup) {
			this.putActors();
			this.stopSceneSounds(this._currSceneId);
			this._tempSceneId = this._currSceneId;
			this._currSceneId = this._temp2SceneId;
			this._needSceneSwitch = false;
			this.loadSceneData(this._temp2SceneId, 0, 1);

			if (this.loadSceneData(this._temp2SceneId, 0, 2)) {
				this.setSceneCostumes(this._temp2SceneId);
				this._sceneData2Loaded = 0;
				this._sceneData1Loaded = 0;
				return;
			}

			this._sceneData2Loaded = 1;
			if (this._temp2SceneId === 13 || this._temp2SceneId === 3)
				this._isBenCut = 1;
		}

		if (this._sceneData2Loaded && !this._sceneData1Loaded) {
			this.setSceneCostumes(this._currSceneId);
			this._sceneData2Loaded = 0;
		}
	};

	var scenePropIdx = [0,  12,  14,  18,  20,  22,  24,  26,  28,  30,  34,
		 36,  38,  40,  42,  44,  46,  48,  50,  55,  57,  59,  61,  63,  65,  67,  71,
		 73,  75,  77,  79,  81,  83,  85,  89,  93,  95,  97,  99, 101, 103, 105, 107,
		 109, 111, 113, 115, 117, 119, 121, 123, 125, 127, 129, 131, 133, 135, 137];

	Insane.prototype.prepareScenePropScene = function(scenePropNum, arg_4, arg_8) {
		var tmp, idx = scenePropIdx[scenePropNum];

		if (!this.loadScenePropSounds(idx))
			return;

		this._actor[0].defunct = arg_4;
		this._actor[1].defunct = arg_8;
		this._currScenePropIdx = idx;
		this._sceneProp[idx + 1].counter = 0;
		this._currScenePropSubIdx = 1;
		if (this._sceneProp[idx + 1].trsId)
			this._currTrsMsg = this.handleTrsTag(this._sceneProp[idx + 1].trsId);
		else
			this._currTrsMsg = null;

		tmp = this._sceneProp[idx + 1].actor;
		if (tmp !== -1) {
			this._actor[tmp].field_54 = 1;
			this._actor[tmp].act[3].state = 117;
			this._actor[tmp].scenePropSubIdx = this._currScenePropSubIdx;
		}
	};

	Insane.prototype.smush_changeState = function(state) {
		if (state === 2) {
			if (this._smush_smushState === 0)
				this._smush_smushState = 1;
			else
				this._smush_smushState = 0;
		} else if (state === 4) {
			if (this._smush_smushState)
				this._smush_smushState = 3;
		} else if (state !== 5) {
			this._smush_smushState = state;
		}
		return this._smush_smushState;
	};

	Insane.prototype.queueSceneSwitch = function(sceneId, fluPtr, filename,
								  videoFlags, arg_10, startFrame, numFrames) {
		var tmp;

		if (this._needSceneSwitch || this._sceneData1Loaded)
			return;

		if (fluPtr) {
			tmp = (((startFrame / 30) | 0) + 1) * 30;
			if (tmp >= numFrames)
				tmp = 0;

			this.smush_setupSanWithFlu(filename, videoFlags | 32, -1, -1, 0, fluPtr, tmp);
		} else {
			this.smush_setupSanFromStart(filename, videoFlags | 32, -1, -1, 0);
		}
		this._needSceneSwitch = true;
		this._temp2SceneId = sceneId;
	};

	Insane.prototype.smush_rewindCurrentSan = function(arg_0, arg_4, arg_8) {
		this._smush_curSanFlags = arg_0;
		this.syncCurrentSanFlags();

		this.smush_setupSanFile(null, 0, 0);
		this._smush_isSanFileSetup = true;
		this.smush_setFrameSteps(arg_4, arg_8);

		this._smush_curFrame = 0; // HACK
	};

	Insane.prototype.weaponMaxRange = function(actornum) {
		var map = [135, 125, 130, 125, 120, 104, 104, 104];

		if (this._actor[actornum].weapon === -1)
			return 104;

		return map[this._actor[actornum].weapon];
	};

	Insane.prototype.weaponMinRange = function(actornum) {
		var map = [80, 40, 80, 40, 80, 80, 40, 50];

		if (this._actor[actornum].weapon === -1)
			return 40;

		return map[this._actor[actornum].weapon];
	};

	Insane.prototype.weaponDamage = function(actornum) {
		var map = [20, 300, 25, 40, 15, 10, 10, 5];

		if (this._actor[actornum].weapon === -1)
			return 10;

		return map[this._actor[actornum].weapon];
	};

	Insane.prototype.reinitActors = function() {
		this.smlayer_setActorCostume(0, 2, this.readArray(12));
		this.smlayer_setActorCostume(0, 0, this.readArray(14));
		this.smlayer_setActorCostume(0, 1, this.readArray(13));
		this.smlayer_setActorLayer(0, 1, 1);
		this.smlayer_setActorLayer(0, 2, 5);
		this.smlayer_setActorLayer(0, 0, 10);
		this._actor[0].weapon = C.INV_HAND;
		this._actor[0].weaponClass = 2;
		this._actor[0].animWeaponClass = 0;
		this._actor[0].newFacingFlag = 2;
		this._actor[0].curFacingFlag = 0;
		this._actor[0].tilt = 0;
		this._actor[0].field_8 = 1;
		this._actor[0].act[2].state = 1;
		this._actor[0].act[2].animTilt = 1;
		this._actor[0].act[0].state = 0;
		this._actor[0].act[1].state = 1;
		this._actor[0].act[2].room = 1;
		this._actor[0].act[1].room = 1;
		this._actor[0].act[0].room = 1;
		this._actor[0].cursorX = 0;
	};

	Insane.prototype.calcTilt = function(speed) {
		var tilt = [-5, -4, -2, 0, 2, 4, 5];
		if (speed + 3 > 6)
			return 0;

		return tilt[speed + 3];
	};

	Insane.prototype.actor1StateFlags = function(state) {
		// This is compressed table. It contains indexes where state
		// changes. I.e. 0-33: true, 34-38: false 39-72: true, etc.
		var spans = [0, 34, 39, 73, 89, 90, 92, 93, 99, 100, 117];
		var retvalue = false;
		var i;

		for (i = 0; i < spans.length; i++) {
			retvalue = !retvalue;
			if (spans[i] <= state)
				break;
		}
		return retvalue;
	};

	Insane.prototype.escapeKeyHandler = function() {
		var flu;

		if (!this._insaneIsRunning) {
			this.smush_setToFinish();
			return;
		}

		if (this._needSceneSwitch || this._keyboardDisable)
			return;

		switch (this._currSceneId) {
		case 1:
			this.queueSceneSwitch(1, this._smush_minedrivFlu, "minedriv.san", 64, 0, this._continueFrame1, 1300);
			this.writeArray(9, 0);
			break;
		case 18:
			this.queueSceneSwitch(17, this._smush_minedrivFlu, "minedriv.san", 64, 0, this._continueFrame1, 1300);
			this.writeArray(9, 1);
			break;
		case 2:
			flu = this._fluConf[14 + this._iactSceneId2];
			this.queueSceneSwitch(flu.sceneId, this[flu.fluPtr], flu.filenamePtr, 64, 0,
							 flu.startFrame, flu.numFrames);
			break;
		case 3:
			this.queueSceneSwitch(1, this._smush_minedrivFlu, "minedriv.san", 64, 0, this._continueFrame, 1300);
			break;
		case 4:
			if (this._needSceneSwitch)
				return;

			if (this.readArray(6)) {
				if (this.readArray(4)) {
					this.queueSceneSwitch(14, null, "hitdust2.san", 64, 0, 0, 0);
				} else {
					this.queueSceneSwitch(14, null, "hitdust4.san", 64, 0, 0, 0);
				}
			} else {
				if (this.readArray(4)) {
					this.queueSceneSwitch(14, null, "hitdust1.san", 64, 0, 0, 0);
				} else {
					this.queueSceneSwitch(14, null, "hitdust3.san", 64, 0, 0, 0);
				}
			}
			break;
		case 5:
			if (this.readArray(4)) {
				if (this._needSceneSwitch)
					return;
				this.queueSceneSwitch(15, null, "vistthru.san", 64, 0, 0, 0);
			} else {
				this.writeArray(1, this._posVista);
				this.smush_setToFinish();
			}
			break;
		case 6:
			if (this.readArray(4)) {
				if (this._needSceneSwitch)
					return;
				this.queueSceneSwitch(15, null, "chasthru.san", 64, 0, 0, 0);
			} else {
				if (this.readArray(5)) {
					this.writeArray(1, this._val57d);
					this.smush_setToFinish();
				} else {
					this.writeArray(4, 1);
					this.queueSceneSwitch(15, null, "chasout.san", 64, 0, 0, 0);
				}
			}
			break;
		case 8:
			flu = this._fluConf[7 + this._iactSceneId2];
			this.queueSceneSwitch(flu.sceneId, this[flu.fluPtr], flu.filenamePtr, 64, 0,
						 flu.startFrame, flu.numFrames);
			break;
		case 7:
			flu = this._fluConf[0 + this._iactSceneId2];
			this.queueSceneSwitch(flu.sceneId, this[flu.fluPtr], flu.filenamePtr, 64, 0,
						 flu.startFrame, flu.numFrames);
			break;
		case 23:
			this._actor[0].damage = 0;
			this.queueSceneSwitch(21, null, "rottfite.san", 64, 0, 0, 0);
			break;
		case 9:
			this._actor[0].damage = 0;
			this.queueSceneSwitch(1, this._smush_minedrivFlu, "minedriv.san", 64, 0, this._continueFrame, 1300);
			break;
		case 10:
			this._actor[0].damage = 0;
			this.queueSceneSwitch(1, this._smush_minedrivFlu, "minedriv.san", 64, 0, this._continueFrame1, 1300);
			break;
		case 13:
			this.queueSceneSwitch(1, this._smush_minedrivFlu, "minedriv.san", 64, 0, this._continueFrame, 1300);
			break;
		case 24:
			this.queueSceneSwitch(21, null, "rottfite.san", 64, 0, 0, 0);
			break;
		case 16:
			this.writeArray(4, 0);
			this.writeArray(5, 1);
			this.writeArray(1, this._posBrokenCar);
			this.writeArray(3, this._posBrokenTruck);
			this.smush_setToFinish();
			break;
		case 15:
			switch (this._tempSceneId) {
			case 5:
				this.queueSceneSwitch(6, null, "toranch.san", 64, 0, 0, 530);
				break;
			case 6:
				this.queueSceneSwitch(4, null, "tovista1.san", 64, 0, 0, 230);
				break;
			default:
				break;
			}
			break;
		default:
			break;
		}
	};

	Insane.prototype.actor0StateFlags1 = function(state) {
		var spans = [0, 2, 34, 35, 39, 69, 98, 100, 117];
		var retvalue = true;
		var i;

		for (i = 0; i < spans.length; i++) {
			retvalue = !retvalue;
			if (spans[i] >= state)
				break;
		}
		return retvalue;
	};

	Insane.prototype.actor0StateFlags2 = function(state) {
		var spans = [0, 10, 14, 34, 39, 73, 75, 79, 81, 90, 93, 94,
			 98, 100, 117, 133, 136, 153, 158, 200, 202, 209, 212, 213, 217,
			 219, 236, 256, 259, 272, 277, 311, 312, 315, 317, 328, 331, 332,
			 336, 338, 355, 379, 382, 391, 396, 440, 441, 447, 450, 451, 455,
			 457, 474, 502, 505, 510, 515, 549, 553, 566, 569, 570, 574, 576,
			 593, 601, 604, 629, 634, 680, 682, 685, 688, 689, 693, 695, 712,
			 716, 718, 748, 753, 787, 788, 804, 807, 808, 812, 814, 831, 863,
			 866, 867, 872, 920, 922, 923, 926, 927, 931, 933, 950];
		var retvalue = true;
		var i;

		for (i = 0; i < spans.length; i++) {
			retvalue = !retvalue;
			if (spans[i] >= state)
				break;
		}
		return retvalue;
	};

	// smlayer_loadSound1 && smlayer_loadSound2
	Insane.prototype.smlayer_loadSound = function(id, flag, phase) {
		var resid;

		if (phase === 1) {
			if (this._idx2Exceeded !== 0)
				if (this._objArray2Idx >= this._objArray2Idx2)
					return 0;
		}
		resid = this.readArray(id);

		if (!resid && phase === 2)
			return 0;

		if (phase === 2)
			this._vm.ensureResourceLoaded("sound", resid);

		this._vm.setResourceCounter("sound", resid, 1);

		if (phase === 1) {
			this._objArray2Idx2++;
			this._objArray2[this._objArray2Idx2] = id;
			if (this._objArray2Idx2 >= 100) {
				this._idx2Exceeded = 1;
				this._objArray2Idx2 = 0;
			}
		}
		return resid;
	};

	// smlayer_loadCostume1 && smlayer_loadCostume2
	Insane.prototype.smlayer_loadCostume = function(id, phase) {
		var resid;
		resid = this.readArray(id);

		if (!resid)
			return 0;

		this._vm.ensureResourceLoaded("costume", resid);
		this._vm.setResourceCounter("costume", resid, 1);

		if (phase === 1) {
			this._objArray1Idx2++;
			this._objArray1[this._objArray1Idx2] = id;
			if (this._objArray1Idx2 === 100)
				this._objArray1Idx2 = 0;
		}

		return resid;
	};

	Insane.prototype.smlayer_setActorCostume = function(actornum, actnum, costume) {
		var a = this._vm.derefActor(this._actor[actornum].act[actnum].actor, "smlayer_setActorCostume");
		a.setActorCostume(costume);
		a.setDirection(180);
		a.startAnimActor(1);
		this._actor[actornum].act[actnum].frame = 0;
	};

	Insane.prototype.smlayer_putActor = function(actornum, actnum, x, y, room) {
		var a = this._vm.derefActor(this._actor[actornum].act[actnum].actor, "smlayer_putActor");
		a.putActor(x, y, room & 0xFF);
	};

	Insane.prototype.smlayer_setActorLayer = function(actornum, actnum, layer) {
		var a = this._vm.derefActor(this._actor[actornum].act[actnum].actor, "smlayer_setActorLayer");
		a.layer = layer;
	};

	Insane.prototype.smlayer_setFluPalette = function(pal, shut_flag) {
		this._player.setPalette(pal);
	};

	Insane.prototype.smlayer_isSoundRunning = function(sound) {
		return this._vm._imuseDigital.isSoundRunning(this.readArray(sound)) != 0;
	};

	Insane.prototype.smlayer_startSfx = function(sound) {
		if (this.smlayer_loadSound(sound, 0, 2)) {
			this._vm._imuseDigital.startSfx(this.readArray(sound), 40);
			return true;
		} else
			return false;
	};

	Insane.prototype.smlayer_startVoice = function(sound) {
		if (this.smlayer_loadSound(sound, 0, 2)) {
			this._vm._imuseDigital.startSfx(this.readArray(sound), 126);
			return true;
		} else
			return false;
	};

	Insane.prototype.smlayer_soundSetPan = function(soundId, pan) {
		this._vm._imuseDigital.setPan(this.readArray(soundId), pan);
	};

	Insane.prototype.smlayer_soundSetPriority = function(soundId, priority) {
		this._vm._imuseDigital.setPriority(this.readArray(soundId), priority);
	};

	Insane.prototype.smlayer_drawSomething = function(renderBitmap, codecparam,
				   x, y, arg_10, nutfile,
				   c, arg_1C, arg_20) {
		nutfile.drawFrame(renderBitmap, c, x, y, codecparam); // codecparam appears to be pitch
	};

	Insane.prototype.smlayer_overrideDrawActorAt = function(arg_0, arg_4, arg_8) {
		// noop in current implementation
	};

	Insane.prototype.smlayer_showStatusMsg = function(arg_0, renderBitmap, codecparam,
					   pos_x, pos_y, arg_14, arg_18,
					   flags, formatString, strng) {
		var sf = this._player.getFont(0);
		var color = 1;
		var str, p = 0;

		strng = (strng === null || strng === undefined) ? "" : String(strng);
		while (strng.charAt(0) === "/")
			strng = strng.substring(1); // For text resources

		str = formatString.split("%s").join(strng);

		while (str.charAt(p) === "^") {
			switch (str.charAt(p + 1)) {
			case "f":
				sf = this._player.getFont(str.charCodeAt(p + 3) - 48);
				p += 4;
				break;
			case "c":
				color = str.charCodeAt(p + 4) - 48 + 10 * (str.charCodeAt(p + 3) - 48);
				p += 5;
				break;
			default:
				throw new Error("invalid escape code in text string");
			}
		}
		str = str.substring(p);

		var flg = flags & 7;
		if (flg & C.kStyleWordWrap) {
			var clipRect = { left: 0, top: 0, right: this._player._width, bottom: this._player._height };
			sf.drawStringWrap(str, renderBitmap, clipRect, pos_x, pos_y, color, flg);
		} else {
			var clipRect2 = { left: 10, top: 0, right: 310, bottom: this._player._height };
			sf.drawString(str, renderBitmap, clipRect2, pos_x, pos_y, color, flg);
		}
	};

	Insane.prototype.procSKIP = function(subSize, b) {
		var par1, par2;
		this._player._skipNext = false;

		par1 = b.readUint16LE();
		par2 = b.readUint16LE();

		if (!par2) {
			if (this.isBitSet(par1))
				this._player._skipNext = true;
		} else if (this.isBitSet(par1) != this.isBitSet(par2)) {
			this._player._skipNext = true;
		}
	};

	Insane.prototype.isBitSet = function(n) {
		return (this._iactBits[n] !== 0);
	};

	Insane.prototype.setBit = function(n) {
		this._iactBits[n] = 1;
	};

	Insane.prototype.clearBit = function(n) {
		this._iactBits[n] = 0;
	};

	Insane.prototype.smlayer_setActorFacing = function(actornum, actnum, frame, direction) {
		if (this._actor[actornum].act[actnum].room) {
			var a = this._vm.derefActor(this._actor[actornum].act[actnum].actor, "smlayer_setActorFacing");
			a.setDirection(direction);
			a.startAnimActor(frame);
			this._actor[actornum].act[actnum].frame = 0;
		}
	};

	Insane.prototype.handleTrsTag = function(trsId) {
		if (this._player !== null) {
			return this._player.getString(trsId);
		} else {
			log("INSANE: Couldn't load Trs block corresponding to id {" + trsId + "}, are you maybe missing a TRS subtitle file?");
			return null;
		}
	};

	Insane.prototype.smush_eitherNotStartNewFrame = function() {
		if (this._smush_setupsan17)
			return false;

		if (this._smush_isSanFileSetup) {
			if (this._smush_frameStep < 0)
				return false;

			if (this._smush_curFrame > this._smush_frameStep + this._smush_frameNum2)
				return true;
			else
				return false;
		} else {
			if (this._smush_frameNum1 < 0)
				return false;

			if (this._smush_curFrame >= this._smush_frameNum1) {
				this._smush_frameNum1 = -1;
				return false;
			} else
				return true;
		}
	};

	Insane.prototype.smlayer_actorNeedRedraw = function(actornum, actnum) {
		var a = this._vm.derefActor(this._actor[actornum].act[actnum].actor, "smlayer_actorNeedRedraw");

		return !!a.needRedraw;
	};

	Insane.prototype.readArray = function(item) {
		return this._vm.readArray(this._numberArray, 0, item);
	};

	Insane.prototype.writeArray = function(item, value) {
		this._vm.writeArray(this._numberArray, 0, item, value);
	};

	Insane.prototype.smush_setupSanWithFlu = function(filename, setupsan2, step1,
									   step2, setupsan1, fluPtr,
									   numFrames) {
		var t = 0;
		var offset;

		this._smush_setupsan1 = setupsan1;

		/* skip FLUP marker */
		if (be32(fluPtr, 0) === 0x464C5550) // 'FLUP'
			t += 8;

		this._smush_curSanFlags = setupsan2;
		this.syncCurrentSanFlags();

		if (fluPtr[t + 2] <= 1) {
			/* 0x300 -- palette, 0x8 -- header */
			offset = le32(fluPtr, t + 0x308 + numFrames * 4);
			this.smush_setupSanFile(filename, offset, numFrames);
			this._smush_earlyFluContents.set(fluPtr.subarray(t + 2, t + 2 + 0x306), 0);
			this._smush_earlyFluContents[0x30e] = 0;
			this._smush_earlyFluContents[0x30f] = 0;
			this._smush_earlyFluContents[0x310] = 0;
			this._smush_earlyFluContents[0x311] = 0;
			this._smush_earlyFluContents[0x306] = 0;
			this._smush_earlyFluContents[0x307] = 0;
		} else {
			offset = le32(fluPtr, t + 0x31c + numFrames * 4);
			this.smush_setupSanFile(filename, offset, numFrames);
			this._smush_earlyFluContents.set(fluPtr.subarray(t + 2, t + 2 + 0x31a), 0);
		}
		this._smush_isSanFileSetup = true;
		this._smush_setupsan4 = 1;
		this._smush_curFrame = numFrames;
		this.smush_setFrameSteps(step1, step2);
		this.smush_warpMouse(160, 100, -1);

		return offset;
	};

	Insane.prototype.smush_setupSanFromStart = function(filename, videoFlags, step1,
										 step2, setupsan1) {
		this._smush_setupsan1 = setupsan1;
		this._smush_curSanFlags = videoFlags;
		this.syncCurrentSanFlags();
		this.smush_setupSanFile(filename, 0, 0);
		this._smush_isSanFileSetup = true;
		this.smush_setFrameSteps(step1, step2);
		this.smush_warpMouse(160, 100, -1);
	};

	Insane.prototype.smush_setFrameSteps = function(step1, step2) {
		this._smush_frameNum2 = this._smush_curFrame;
		this._smush_frameNum1 = step2;
		this._smush_frameStep = step1;
	};

	Insane.prototype.smush_setupSanFile = function(filename, offset, contFrame) {
		this._player.seekSan(filename, offset, contFrame);
	};

	Insane.prototype.syncCurrentSanFlags = function() {
		this._player.setCurVideoFlags(this._smush_curSanFlags);
	};

	// Overridden by subclasses (Rebel Assault); nothing by default.
	Insane.prototype.loadEmbeddedSan = function(userId, animData, size, renderBitmap) {
	};

	// ---- insane_iact.cpp ----

	Insane.prototype.procIACT = function(renderBitmap, codecparam, setupsan12,
						  setupsan13, b, size, flags,
						  par1, par2, par3, par4) {
		if (this._keyboardDisable)
			return;

		switch (this._currSceneId) {
		case 1:
			this.iactScene1(renderBitmap, codecparam, setupsan12, setupsan13, b, size, flags, par1, par2, par3, par4);
			break;
		case 3:
		case 13:
			this.iactScene3(renderBitmap, codecparam, setupsan12, setupsan13, b, size, flags, par1, par2, par3, par4);
			break;
		case 4:
		case 5:
			this.iactScene4(renderBitmap, codecparam, setupsan12, setupsan13, b, size, flags, par1, par2, par3, par4);
			break;
		case 6:
			this.iactScene6(renderBitmap, codecparam, setupsan12, setupsan13, b, size, flags, par1, par2, par3, par4);
			break;
		case 17:
			this.iactScene17(renderBitmap, codecparam, setupsan12, setupsan13, b, size, flags, par1, par2, par3, par4);
			break;
		case 21:
			this.iactScene21(renderBitmap, codecparam, setupsan12, setupsan13, b, size, flags, par1, par2, par3, par4);
			break;
		default:
			break;
		}
	};

	Insane.prototype.iactScene1 = function(renderBitmap, codecparam, setupsan12,
						  setupsan13, b, size, flags,
						  par1, par2, par3, par4) {
		var par5, par6, par7, par9, par11, par13;

		switch (par1) {
		case 2: // PATCH
			if (par3 !== 1)
				break;

			par5 = b.readUint16LE(); // si
			if (this._actor[0].field_8 === 112) {
				this.setBit(par5);
				break;
			}

			if (this._approachAnim === -1) {
				this.chooseEnemy(); //PATCH
				this._approachAnim = this._enemy[this._currEnemy].apprAnim;
			}

			if (this._approachAnim === par4)
				this.clearBit(par5);
			else
				this.setBit(par5);
			break;
		case 3:
			if (par3 === 1) {
				this.setBit(b.readUint16LE());
				this._approachAnim = -1;
			}
			break;
		case 4:
			if (par3 === 1 && (this._approachAnim < 0 || this._approachAnim > 4))
				this.setBit(b.readUint16LE());
			break;
		case 5:
			if (par2 !== 13)
				break;

			b.readUint16LE();			// +8
			b.readUint16LE();			// +10
			par7 = (b.readUint16LE() << 16) >> 16;	// +12 dx
			b.readUint16LE();			// +14
			par9 = (b.readUint16LE() << 16) >> 16;	// +16 bx
			b.readUint16LE();			// +18
			par11 = (b.readUint16LE() << 16) >> 16;	// +20 cx
			b.readUint16LE();			// +22
			par13 = (b.readUint16LE() << 16) >> 16;	// +24 ax

			if (par13 > this._actor[0].x || par11 < this._actor[0].x) {
				this._tiresRustle = true;
				this._actor[0].x1 = -this._actor[0].x1;
				this._actor[0].damage++; // PATCH
			}

			if (par9 < this._actor[0].x || par7 > this._actor[0].x) {
				this._tiresRustle = true;
				this._actor[0].damage += 4; // PATCH
			}
			break;
		case 6:
			switch (par2) {
			case 38:
				this.smlayer_drawSomething(renderBitmap, codecparam, 50 - 19, 20 - 13, 3,
									  this._smush_iconsNut, 7, 0, 0);
				this._roadBranch = true;
				this._iactSceneId = par4;
				break;
			case 25:
				this._roadBumps = true;
				this._actor[0].y1 = -this._actor[0].y1;
				break;
			case 11:
				if (this._approachAnim >= 1 && this._approachAnim <= 4 && !this._needSceneSwitch)
					this.queueSceneSwitch(13, this._smush_minefiteFlu, "minefite.san", 64, 0,
									 this._continueFrame1, 1300);
				break;
			case 9:
				par5 = (b.readUint16LE() << 16) >> 16; // si
				par6 = (b.readUint16LE() << 16) >> 16; // bx
				this.smlayer_setFluPalette(this._smush_roadrsh3Rip, 0);
				if (par5 === par6 - 1)
					this.smlayer_setFluPalette(this._smush_roadrashRip, 0);
				break;
			default:
				break;
			}
			break;
		case 7:
			switch (par4) {
			case 1:
				this._actor[0].x -= ((b.readUint16LE() - 160) / 10) | 0;
				break;
			case 2:
				par5 = (b.readUint16LE() << 16) >> 16;

				if (par5 - 8 > this._actor[0].x || par5 + 8 < this._actor[0].x) {
					if (this.smlayer_isSoundRunning(86))
						this.smlayer_stopSound(86);
				} else {
					if (!this.smlayer_isSoundRunning(86))
						this.smlayer_startSfx(86);
				}
				break;
			default:
				break;
			}
			break;
		default:
			break;
		}

		if (this._approachAnim < 0 || this._approachAnim > 4)
			if (this.readArray(8)) {
				this.smlayer_drawSomething(renderBitmap, codecparam, 270 - 19, 20 - 18, 3,
									  this._smush_iconsNut, 20, 0, 0);
				this._benHasGoggles = true;
			}
	};

	Insane.prototype.chooseEnemy = function() {
		if (this.readArray(58) !== 0)
			this._enemy[C.EN_TORQUE].isEmpty = 1;

		if (this._enemy[C.EN_TORQUE].occurrences === 0) {
			this._currEnemy = C.EN_TORQUE;
			this._metEnemiesListTail++;
			this._metEnemiesList[this._metEnemiesListTail] = C.EN_TORQUE;
			return;
		}

		this.removeEmptyEnemies();

		var count, i, j, en, en2;
		var notfound;

		en = 0;
		for (i = 0; i < 9; i++)
			if (this._enemy[i].isEmpty === 0)
				++en;

		en -= 4;

		count = 0;
		while (1) {
			count++;
			if (count < 14) {
				en2 = this._vm._rnd.getRandomNumber(10);
				if (en2 === 9)
					en2 = 6;
				else if (en2 > 9)
					en2 = 7;

				notfound = true;

				if (this._enemy[en2].isEmpty !== 0)
					continue;

				if (0 < this._metEnemiesListTail) {
					i = 0;
					do {
						if (en2 === this._metEnemiesList[i + 1])
							notfound = false;
						i++;
					} while (i < this._metEnemiesListTail && notfound);
				}
				if (!notfound) {
					continue;
				}
			} else {
				j = 0;
				do {
					notfound = true;
					en2 = j;
					if (0 < this._metEnemiesListTail) {
						i = 0;
						do {
							if (en2 === this._metEnemiesList[i + 1])
								notfound = false;
							i++;
						} while (i < this._metEnemiesListTail && notfound);
					}
					j++;
				} while (j < 9 && !notfound);
				if (!notfound) {
					this._metEnemiesListTail = 0;
					count = 0;
					continue;
				}
			}

			++this._metEnemiesListTail;
			this._metEnemiesList[this._metEnemiesListTail] = en2;

			if (this._metEnemiesListTail >= en) {
				this.removeEnemyFromMetList(0);
			}

			if (notfound)
				break;
		}

		this._currEnemy = en2;
	};

	Insane.prototype.removeEmptyEnemies = function() {
		if (this._metEnemiesListTail > 0) {
			for (var i = 0; i < this._metEnemiesListTail; i++)
				if (this._enemy[i].isEmpty === 1)
					this.removeEnemyFromMetList(i);
		}
	};

	Insane.prototype.removeEnemyFromMetList = function(enemy1) {
		if (enemy1 >= this._metEnemiesListTail)
			return;

		var en = enemy1;
		do {
			++en;
			this._metEnemiesList[en] = this._metEnemiesList[en + 1];
		} while (en < this._metEnemiesListTail);
		this._metEnemiesListTail--;
	};

	Insane.prototype.iactScene3 = function(renderBitmap, codecparam, setupsan12,
						  setupsan13, b, size, flags,
						  command, par1, par2, par3) {
		var p2, p3;
		if (command === 6) {
			if (par1 === 9) {
				p2 = b.readUint16LE(); // ptr + 8
				p3 = b.readUint16LE(); // ptr + 10

				if (!p2)
					this.smlayer_setFluPalette(this._smush_roadrsh3Rip, 0);
				else {
					if (p2 === p3 - 1)
						this.smlayer_setFluPalette(this._smush_roadrashRip, 0);
				}
			} else if (par1 === 25) {
				this._roadBumps = true;
				this._actor[0].y1 = -this._actor[0].y1;
				this._actor[1].y1 = -this._actor[1].y1;
			}
		}
	};

	Insane.prototype.iactScene4 = function(renderBitmap, codecparam, setupsan12,
						  setupsan13, b, size, flags,
						  par1, par2, par3, par4) {
		var par5;

		switch (par1) {
		case 2:
		case 4:
			par5 = b.readUint16LE(); // si
			switch (par3) {
			case 1:
				if (par4 === 1) {
					if (this.readArray(6))
						this.setBit(par5);
					else
						this.clearBit(par5);
				} else {
					if (this.readArray(6))
						this.clearBit(par5);
					else
						this.setBit(par5);
				}
				break;
			case 2:
				if (this.readArray(5))
					this.clearBit(par5);
				else
					this.setBit(par5);
				break;
			default:
				break;
			}
			break;
		case 6:
			switch (par2) {
			case 38:
				this.smlayer_drawSomething(renderBitmap, codecparam, 270 - 19, 20 - 13, 3,
									  this._smush_icons2Nut, 10, 0, 0);
				this._roadBranch = true;
				this._iactSceneId = par4;
				break;
			case 7:
				if (this.readArray(4) !== 0)
					return;

				this.smlayer_drawSomething(renderBitmap, codecparam, 160 - 13, 20 - 10, 3, // QW
									  this._smush_icons2Nut, 8, 0, 0);
				this._roadStop = true;
				break;
			case 8:
				if (this.readArray(4) === 0 || this.readArray(6) === 0)
					return;

				this.writeArray(1, this._posBrokenTruck);
				this.writeArray(3, this._val57d);
				this.smush_setToFinish();

				break;
			case 25:
				if (this.readArray(5) === 0)
					return;

				this._carIsBroken = true;
				this.smlayer_drawSomething(renderBitmap, codecparam, 160 - 13, 20 - 10, 3, // QW
									  this._smush_icons2Nut, 8, 0, 0);
				break;
			case 11:
				this.smlayer_drawSomething(renderBitmap, codecparam, 50 - 19, 20 - 13, 3,
									  this._smush_icons2Nut, 9, 0, 0);
				this._roadBranch = true;
				this._iactSceneId = par4;
				break;
			default:
				break;
			}
			break;
		default:
			break;
		}
	};

	Insane.prototype.iactScene6 = function(renderBitmap, codecparam, setupsan12,
						  setupsan13, b, size, flags,
						  par1, par2, par3, par4) {
		var par5;

		switch (par1) {
		case 7:
			par5 = (b.readUint16LE() << 16) >> 16;
			if (par4 !== 3)
				break;

			if (par5 >= this._actor[0].x)
				break;

			this._actor[0].x = par5;
			break;
		case 2:
		case 4:
			par5 = b.readUint16LE();
			switch (par3) {
			case 1:
				if (par4 === 1) {
					if (this.readArray(6))
						this.setBit(par5);
					else
						this.clearBit(par5);
				} else {
					if (this.readArray(6))
						this.clearBit(par5);
					else
						this.setBit(par5);
				}
				break;
			case 2:
				if (this.readArray(5))
					this.clearBit(par5);
				else
					this.setBit(par5);
				break;
			default:
				break;
			}
			break;
		case 6:
			switch (par2) {
			case 38:
				this.smlayer_drawSomething(renderBitmap, codecparam, 270 - 19, 20 - 13, 3,
									  this._smush_icons2Nut, 10, 0, 0);
				this._roadBranch = true;
				this._iactSceneId = par4;
				break;
			case 7:
				if (this.readArray(4) !== 0)
					return;

				this._roadStop = true;
				this.smlayer_drawSomething(renderBitmap, codecparam, 160 - 13, 20 - 10, 3, //QW
									  this._smush_icons2Nut, 8, 0, 0);
				break;
			case 8:
				if (this.readArray(4) === 0 || this.readArray(6) === 0)
					return;

				this.writeArray(1, this._posBrokenTruck);
				this.writeArray(3, this._posVista);
				this.smush_setToFinish();

				break;
			case 25:
				if (this.readArray(5) === 0)
					return;

				this._carIsBroken = true;
				this.smlayer_drawSomething(renderBitmap, codecparam, 160 - 13, 20 - 10, 3, //QW
									  this._smush_icons2Nut, 8, 0, 0);
				break;
			case 11:
				this.smlayer_drawSomething(renderBitmap, codecparam, 50 - 19, 20 - 13, 3,
									  this._smush_icons2Nut, 9, 0, 0);
				this._roadBranch = true;
				this._iactSceneId = par4;
				break;
			default:
				break;
			}
			break;
		default:
			break;
		}
	};

	Insane.prototype.iactScene17 = function(renderBitmap, codecparam, setupsan12,
						  setupsan13, b, size, flags,
						  par1, par2, par3, par4) {
		switch (par1) {
		case 2:
		case 3:
		case 4:
			if (par3 === 1) {
				this.setBit(b.readUint16LE());
				this._approachAnim = -1;
			}
			break;
		case 6:
			switch (par2) {
			case 38:
				this.smlayer_drawSomething(renderBitmap, codecparam, 28, 48, 1,
									  this._smush_iconsNut, 6, 0, 0);
				this._roadBranch = true;
				this._iactSceneId = par4;
				if (this._counter1 <= 4) {
					if (this._counter1 === 4)
						this.smlayer_startSfx(94);

					this.smlayer_showStatusMsg(-1, renderBitmap, codecparam, 24, 167, 1,
										  2, 0, "%s", this.handleTrsTag(5000));
				}
				this._objectDetected = true;
				break;
			case 10:
				this.smlayer_drawSomething(renderBitmap, codecparam, 28, 48, 1,
									  this._smush_iconsNut, 6, 0, 0);
				if (this._counter1 <= 4) {
					if (this._counter1 === 4)
						this.smlayer_startSfx(94);

					this.smlayer_showStatusMsg(-1, renderBitmap, codecparam, 24, 167, 1,
										  2, 0, "%s", this.handleTrsTag(5001));
				}
				this._objectDetected = true;
				this._mineCaveIsNear = true;
				break;
			default:
				break;
			}
			break;
		default:
			break;
		}
	};

	Insane.prototype.iactScene21 = function(renderBitmap, codecparam, setupsan12,
						  setupsan13, b, size, flags,
						  par1, par2, par3, par4) {
		// void implementation
	};
})();
