(function() {
	"use strict";
	var s = ScummVM.engines.SCUMM, C = s.InsaneConst, P = s.Insane.prototype;

	// fluConf.fluPtr is a byte** in C++; accept an accessor function, a member
	// name on the Insane object, or a plain value.
	function derefFlu(self, p) {
		if (typeof p === "function")
			return p.call(self);
		if (typeof p === "string")
			return self[p];
		return p;
	}

	function pad(n, width, radix, ch) {
		var str = (n >>> 0).toString(radix);
		while (str.length < width)
			str = ch + str;
		return str;
	}

	P.runScene = function(arraynum, done) {
		var self = this;
		this._insaneIsRunning = true;
		this._player.insanity(true);

		this._numberArray = arraynum;

		// zeroValues1()
		this._objArray2Idx = 0;
		this._objArray2Idx2 = 0;
		// zeroValues2()
		this._objArray1Idx = 0;
		this._objArray1Idx2 = 0;
		// zeroValues3()
		this._currScenePropIdx = 0;
		this._currScenePropSubIdx = 0;
		this._currTrsMsg = 0;

		this._vm.setInsaneKeymapEnabled(true);
		this.smush_warpMouse(160, 100, -1);
		this.putActors();
		this.readState();

		var finish = function() {
			self._vm.setInsaneKeymapEnabled(false);
			self._player.resetAudioTracks();
			self.putActors();
			self._enemy[C.EN_ROTT3].maxdamage = 120;

			self._insaneIsRunning = false;
			self._player.insanity(false);

			self.writeArray(50, self._actor[0].inventory[C.INV_CHAIN]);
			self.writeArray(51, self._actor[0].inventory[C.INV_CHAINSAW]);
			self.writeArray(52, self._actor[0].inventory[C.INV_MACE]);
			self.writeArray(53, self._actor[0].inventory[C.INV_2X4]);
			self.writeArray(54, self._actor[0].inventory[C.INV_WRENCH]);
			self.writeArray(55, self._actor[0].inventory[C.INV_DUST]);
			self.writeArray(56, self._enemy[C.EN_CAVEFISH].isEmpty);
			self.writeArray(337, self._enemy[C.EN_TORQUE].occurrences);
			self.writeArray(329, self._enemy[C.EN_ROTT1].occurrences);
			self.writeArray(330, self._enemy[C.EN_ROTT2].occurrences);
			self.writeArray(331, self._enemy[C.EN_ROTT3].occurrences);
			self.writeArray(332, self._enemy[C.EN_VULTF1].occurrences);
			self.writeArray(333, self._enemy[C.EN_VULTM1].occurrences);
			self.writeArray(334, self._enemy[C.EN_VULTF2].occurrences);
			self.writeArray(335, self._enemy[C.EN_VULTM2].occurrences);
			self.writeArray(336, self._enemy[C.EN_CAVEFISH].occurrences);
			self.writeArray(339, self._enemy[C.EN_VULTF2].isEmpty);
			self.writeArray(340, self._enemy[C.EN_VULTM2].isEmpty);

			self._vm._sound.stopAllSounds(); // IMUSE_StopAllSounds();
			if (done)
				done();
		};

		switch (this.readArray(0)) {
		case 1:
			this.initScene(1);
			this.setupValues();
			this.smlayer_setActorCostume(0, 2, this.readArray(10));
			this.smlayer_putActor(0, 2, this._actor[0].x, this._actor[0].y1 + 190, this._smlayer_room2);
			this.startVideo("minedriv.san", 1, 32, 12, 0, null, 0, finish);
			break;
		case 2:
			this.setupValues();
			this.smlayer_setActorCostume(0, 2, this.readArray(11));
			this.smlayer_putActor(0, 2, this._actor[0].x, this._actor[0].y1 + 190, this._smlayer_room2);

			this._mainRoadPos = this.readArray(2);
			if (this._mainRoadPos == this._posBrokenTruck) {
				this.initScene(5);
				this.startVideo("tovista2.san", 1, 32, 12, 0, null, 0, finish);
			} else if (this._mainRoadPos == this._posBrokenCar) {
				this.initScene(5);
				this.startVideo("tovista2.san", 1, 32, 12, 0, this._smush_tovista2Flu, 60, finish);
			} else {
				this.initScene(4);
				this.startVideo("tovista1.san", 1, 32, 12, 0, null, 0, finish);
			}
			break;
		case 3:
			this.setupValues();
			this.smlayer_setActorCostume(0, 2, this.readArray(11));
			this.smlayer_putActor(0, 2, this._actor[0].x, this._actor[0].y1 + 190, this._smlayer_room2);
			this._mainRoadPos = this.readArray(2);
			if (this._mainRoadPos == this._posBrokenTruck) {
				this.initScene(6);
				this.startVideo("toranch.san", 1, 32, 12, 0, this._smush_toranchFlu, 300, finish);
			} else if (this._mainRoadPos == this._posBrokenCar) {
				this.initScene(6);
				this.startVideo("toranch.san", 1, 32, 12, 0, this._smush_toranchFlu, 240, finish);
			} else {
				this.initScene(6);
				this.startVideo("toranch.san", 1, 32, 12, 0, null, 0, finish);
			}
			break;
		case 4:
			this._firstBattle = true;
			this._currEnemy = C.EN_ROTT1;
			this.initScene(13);
			this.startVideo("minefite.san", 1, 32, 12, 0, null, 0, finish);
			break;
		case 5:
			this.writeArray(1, this._val54d);
			this.initScene(24);
			this.startVideo("rottopen.san", 1, 32, 12, 0, null, 0, finish);
			break;
		case 6:
			this.initScene(1);
			this.setupValues();
			this.smlayer_setFluPalette(this._smush_roadrashRip, 1);
			this.smlayer_setActorCostume(0, 2, this.readArray(10));
			this.smlayer_putActor(0, 2, this._actor[0].x, this._actor[0].y1 + 190, this._smlayer_room2);
			this.startVideo("minedriv.san", 1, 32, 12, 0, this._smush_minedrivFlu, 420, finish);
			break;
		case 7:
		case 8:
		case 9:
			finish();
			break;
		case 10:
			this.initScene(26);
			this.writeArray(1, this._val54d);
			this.startVideo("credits.san", 1, 32, 12, 0, null, 0, finish);
			break;
		default:
			throw new Error("Unknown FT_INSANE mode " + this.readArray(0));
		}
	};

	P.initScene = function(sceneId) {
		if (this._needSceneSwitch)
			return 1;

		this.stopSceneSounds(this._currSceneId); // do it for previous scene
		this.loadSceneData(sceneId, 0, 1);
		if (this.loadSceneData(sceneId, 0, 2)) {
			this.setSceneCostumes(sceneId);
			this._sceneData2Loaded = 0;
			this._sceneData1Loaded = 0;
		} else
			this._sceneData2Loaded = 1;

		this._currSceneId = sceneId;

		return 1;
	};

	P.stopSceneSounds = function(sceneId) {
		var flag = 0;

		switch (sceneId) {
		case 1:
			this.smlayer_stopSound(88);
			this.smlayer_stopSound(86);
			this.smlayer_stopSound(87);
			flag = 1;
			break;
		case 18:
		case 19:
			this.smlayer_stopSound(88);
			flag = 1;
			break;
		case 17:
			this.smlayer_stopSound(88);
			this.smlayer_stopSound(94);
			flag = 1;
			break;
		case 2:
		case 7:
		case 8:
			flag = 1;
			break;
		case 3:
		case 21:
			flag = 1;
			// fall through
		case 13:
			if (this._actor[0].runningSound != 0)
				this.smlayer_stopSound(this._actor[0].runningSound);
			this._actor[0].runningSound = 0;

			if (this._actor[1].runningSound != 0)
				this.smlayer_stopSound(this._actor[1].runningSound);
			this._actor[1].runningSound = 0;

			if (this._currScenePropIdx != 0)
				this.shutCurrentScene();

			this._currScenePropSubIdx = 0;
			this._currTrsMsg = 0;
			this._actor[0].defunct = 0;
			this._actor[0].scenePropSubIdx = 0;
			this._actor[0].field_54 = 0;
			this._actor[1].defunct = 0;
			this._actor[1].scenePropSubIdx = 0;
			this._actor[1].field_54 = 0;
			this.smlayer_stopSound(89);
			this.smlayer_stopSound(90);
			this.smlayer_stopSound(91);
			this.smlayer_stopSound(92);
			this.smlayer_stopSound(93);
			this.smlayer_stopSound(95);
			this.smlayer_stopSound(87);
			break;
		case 4:
		case 5:
		case 6:
			this.smlayer_stopSound(88);
			this.smlayer_stopSound(86);
			flag = 1;
			break;
		case 24:
			this.smlayer_stopSound(90);
			break;
		default:
			break;
		}

		this._player.resetAudioTracks();

		if (flag) {
			this.smlayer_setActorCostume(0, 2, 0);
			this.smlayer_setActorCostume(0, 0, 0);
			this.smlayer_setActorCostume(0, 1, 0);
			this.smlayer_setActorCostume(1, 2, 0);
			this.smlayer_setActorCostume(1, 0, 0);
			this.smlayer_setActorCostume(1, 1, 0);
		}
	};

	P.shutCurrentScene = function() {
		this._currScenePropIdx = 0;
		this._currTrsMsg = 0;
		this._currScenePropSubIdx = 0;
		this._actor[1].scenePropSubIdx = 0;
		this._actor[1].defunct = 0;

		if (this._actor[1].runningSound != 0) {
			this.smlayer_stopSound(this._actor[1].runningSound);
			this._actor[1].runningSound = 0;
		}

		this._actor[0].scenePropSubIdx = 0;
		this._actor[0].defunct = 0;

		if (this._actor[0].runningSound != 0) {
			this.smlayer_stopSound(this._actor[0].runningSound);
			this._actor[0].runningSound = 0;
		}

		this._battleScene = true;
	};

	// insane_loadSceneData1 & insane_loadSceneData2
	P.loadSceneData = function(scene, flag, phase) {
		var retvalue = 1;

	switch (scene) {
	case 1:
		this.smlayer_loadSound(88, flag, phase);
		this.smlayer_loadSound(86, flag, phase);
		this.smlayer_loadSound(87, flag, phase);
		this.smlayer_loadCostume(10, phase);
		break;
	case 4:
	case 5:
	case 6:
		this.smlayer_loadSound(88, flag, phase);
		this.smlayer_loadCostume(11, phase);
		break;
	case 3:
	case 13:
		switch (this._currEnemy) {
		case C.EN_TORQUE:
			this.smlayer_loadSound(59, flag, phase);
			this.smlayer_loadSound(93, flag, phase);
			this.smlayer_loadCostume(57, phase);
			this.smlayer_loadCostume(37, phase);
			break;
		case C.EN_ROTT1:
			this.smlayer_loadSound(201, flag, phase);
			this.smlayer_loadSound(194, flag, phase);
			this.smlayer_loadSound(195, flag, phase);
			this.smlayer_loadSound(199, flag, phase);
			this.smlayer_loadSound(205, flag, phase);
			this.smlayer_loadSound(212, flag, phase);
			this.smlayer_loadSound(198, flag, phase);
			this.smlayer_loadSound(203, flag, phase);
			this.smlayer_loadSound(213, flag, phase);
			this.smlayer_loadSound(215, flag, phase);
			this.smlayer_loadSound(216, flag, phase);
			this.smlayer_loadSound(217, flag, phase);
			this.smlayer_loadSound(218, flag, phase);
			this.smlayer_loadSound(90, flag, phase);
			this.smlayer_loadCostume(26, phase);
			this.smlayer_loadCostume(16, phase);
			this.smlayer_loadCostume(17, phase);
			this.smlayer_loadCostume(27, phase);
			break;
		case C.EN_ROTT2:
			this.smlayer_loadSound(242, flag, phase);
			this.smlayer_loadSound(244, flag, phase);
			this.smlayer_loadSound(236, flag, phase);
			this.smlayer_loadSound(238, flag, phase);
			this.smlayer_loadSound(239, flag, phase);
			this.smlayer_loadSound(240, flag, phase);
			this.smlayer_loadSound(258, flag, phase);
			this.smlayer_loadSound(259, flag, phase);
			this.smlayer_loadSound(260, flag, phase);
			this.smlayer_loadSound(243, flag, phase);
			this.smlayer_loadSound(244, flag, phase);
			this.smlayer_loadSound(245, flag, phase);
			this.smlayer_loadSound(246, flag, phase);
			this.smlayer_loadSound(233, flag, phase);
			this.smlayer_loadSound(234, flag, phase);
			this.smlayer_loadSound(241, flag, phase);
			this.smlayer_loadSound(242, flag, phase);
			this.smlayer_loadSound(90, flag, phase);
			this.smlayer_loadCostume(28, phase);
			this.smlayer_loadCostume(16, phase);
			this.smlayer_loadCostume(17, phase);
			this.smlayer_loadCostume(42, phase);
			break;
		case C.EN_ROTT3:
			this.smlayer_loadSound(223, flag, phase);
			this.smlayer_loadSound(224, flag, phase);
			this.smlayer_loadSound(225, flag, phase);
			this.smlayer_loadSound(226, flag, phase);
			this.smlayer_loadSound(228, flag, phase);
			this.smlayer_loadSound(229, flag, phase);
			this.smlayer_loadSound(230, flag, phase);
			this.smlayer_loadSound(232, flag, phase);
			this.smlayer_loadSound(220, flag, phase);
			this.smlayer_loadSound(221, flag, phase);
			this.smlayer_loadSound(222, flag, phase);
			this.smlayer_loadSound(90, flag, phase);
			this.smlayer_loadCostume(15, phase);
			this.smlayer_loadCostume(16, phase);
			this.smlayer_loadCostume(17, phase);
			this.smlayer_loadCostume(43, phase);
			this.smlayer_loadCostume(47, phase);
			break;
		case C.EN_VULTF1:
			this.smlayer_loadSound(282, flag, phase);
			this.smlayer_loadSound(283, flag, phase);
			this.smlayer_loadSound(284, flag, phase);
			this.smlayer_loadSound(285, flag, phase);
			this.smlayer_loadSound(286, flag, phase);
			this.smlayer_loadSound(287, flag, phase);
			this.smlayer_loadSound(279, flag, phase);
			this.smlayer_loadSound(280, flag, phase);
			this.smlayer_loadSound(281, flag, phase);
			this.smlayer_loadSound(277, flag, phase);
			this.smlayer_loadSound(288, flag, phase);
			this.smlayer_loadSound(278, flag, phase);
			this.smlayer_loadSound(91, flag, phase);
			this.smlayer_loadCostume(29, phase);
			this.smlayer_loadCostume(33, phase);
			this.smlayer_loadCostume(32, phase);
			this.smlayer_loadCostume(37, phase);
			break;
		case C.EN_VULTM1:
			this.smlayer_loadSound(160, flag, phase);
			this.smlayer_loadSound(161, flag, phase);
			this.smlayer_loadSound(174, flag, phase);
			this.smlayer_loadSound(167, flag, phase);
			this.smlayer_loadSound(163, flag, phase);
			this.smlayer_loadSound(164, flag, phase);
			this.smlayer_loadSound(170, flag, phase);
			this.smlayer_loadSound(166, flag, phase);
			this.smlayer_loadSound(175, flag, phase);
			this.smlayer_loadSound(162, flag, phase);
			this.smlayer_loadSound(91, flag, phase);
			this.smlayer_loadCostume(30, phase);
			this.smlayer_loadCostume(33, phase);
			this.smlayer_loadCostume(32, phase);
			this.smlayer_loadCostume(36, phase);
			break;
		case C.EN_VULTF2:
			this.smlayer_loadSound(263, flag, phase);
			this.smlayer_loadSound(264, flag, phase);
			this.smlayer_loadSound(265, flag, phase);
			this.smlayer_loadSound(266, flag, phase);
			this.smlayer_loadSound(267, flag, phase);
			this.smlayer_loadSound(268, flag, phase);
			this.smlayer_loadSound(270, flag, phase);
			this.smlayer_loadSound(271, flag, phase);
			this.smlayer_loadSound(275, flag, phase);
			this.smlayer_loadSound(276, flag, phase);
			this.smlayer_loadSound(261, flag, phase);
			this.smlayer_loadSound(262, flag, phase);
			this.smlayer_loadSound(263, flag, phase);
			this.smlayer_loadSound(274, flag, phase);
			this.smlayer_loadSound(91, flag, phase);
			this.smlayer_loadCostume(31, phase);
			this.smlayer_loadCostume(33, phase);
			this.smlayer_loadCostume(32, phase);
			this.smlayer_loadCostume(35, phase);
			this.smlayer_loadCostume(46, phase);
			break;
		case C.EN_VULTM2:
			this.smlayer_loadSound(179, flag, phase);
			this.smlayer_loadSound(183, flag, phase);
			this.smlayer_loadSound(184, flag, phase);
			this.smlayer_loadSound(186, flag, phase);
			this.smlayer_loadSound(191, flag, phase);
			this.smlayer_loadSound(192, flag, phase);
			this.smlayer_loadSound(180, flag, phase);
			this.smlayer_loadSound(101, flag, phase);
			this.smlayer_loadSound(289, flag, phase);
			this.smlayer_loadSound(177, flag, phase);
			this.smlayer_loadSound(178, flag, phase);
			this.smlayer_loadSound(290, flag, phase);
			this.smlayer_loadSound(102, flag, phase);
			this.smlayer_loadSound(91, flag, phase);
			this.smlayer_loadCostume(34, phase);
			this.smlayer_loadCostume(33, phase);
			this.smlayer_loadCostume(32, phase);
			this.smlayer_loadCostume(44, phase);
			this.smlayer_loadCostume(45, phase);
			break;
		case C.EN_CAVEFISH:
			this.smlayer_loadSound(291, flag, phase);
			this.smlayer_loadSound(100, flag, phase);
			this.smlayer_loadSound(92, flag, phase);
			this.smlayer_loadCostume(39, phase);
			this.smlayer_loadCostume(40, phase);
			this.smlayer_loadCostume(41, phase);
			break;
		default:
			retvalue = 0;
			break;
		}
		this.smlayer_loadSound(64, flag, phase);
		this.smlayer_loadSound(65, flag, phase);
		this.smlayer_loadSound(66, flag, phase);
		this.smlayer_loadSound(67, flag, phase);
		this.smlayer_loadSound(68, flag, phase);
		this.smlayer_loadSound(69, flag, phase);
		this.smlayer_loadSound(70, flag, phase);
		this.smlayer_loadSound(71, flag, phase);
		this.smlayer_loadSound(72, flag, phase);
		this.smlayer_loadSound(73, flag, phase);
		this.smlayer_loadSound(74, flag, phase);
		this.smlayer_loadSound(75, flag, phase);
		this.smlayer_loadSound(76, flag, phase);
		this.smlayer_loadSound(77, flag, phase);
		this.smlayer_loadSound(78, flag, phase);
		this.smlayer_loadSound(79, flag, phase);
		this.smlayer_loadSound(80, flag, phase);
		this.smlayer_loadSound(81, flag, phase);
		this.smlayer_loadSound(82, flag, phase);
		this.smlayer_loadSound(83, flag, phase);
		this.smlayer_loadSound(84, flag, phase);
		this.smlayer_loadSound(85, flag, phase);
		this.smlayer_loadSound(86, flag, phase);
		this.smlayer_loadSound(87, flag, phase);
		this.smlayer_loadSound(62, flag, phase);
		this.smlayer_loadSound(63, flag, phase);
		this.smlayer_loadSound(60, flag, phase);
		this.smlayer_loadSound(61, flag, phase);
		this.smlayer_loadSound(315, flag, phase);
		this.smlayer_loadSound(316, flag, phase);
		this.smlayer_loadSound(317, flag, phase);
		this.smlayer_loadSound(98, flag, phase);
		this.smlayer_loadSound(318, flag, phase);
		this.smlayer_loadSound(96, flag, phase);
		this.smlayer_loadSound(97, flag, phase);
		this.smlayer_loadSound(95, flag, phase);
		this.smlayer_loadSound(89, flag, phase);
		this.smlayer_loadCostume(12, phase);
		this.smlayer_loadCostume(13, phase);
		this.smlayer_loadCostume(14, phase);
		this.smlayer_loadCostume(18, phase);
		this.smlayer_loadCostume(22, phase);
		this.smlayer_loadCostume(19, phase);
		this.smlayer_loadCostume(38, phase);
		this.smlayer_loadCostume(20, phase);
		this.smlayer_loadCostume(21, phase);
		this.smlayer_loadCostume(23, phase);
		this.smlayer_loadCostume(24, phase);
		this.smlayer_loadCostume(25, phase);
		break;
	case 21:
	case 24:
	case 25:
		this.smlayer_loadSound(223, flag, phase);
		this.smlayer_loadSound(224, flag, phase);
		this.smlayer_loadSound(225, flag, phase);
		this.smlayer_loadSound(226, flag, phase);
		this.smlayer_loadSound(228, flag, phase);
		this.smlayer_loadSound(229, flag, phase);
		this.smlayer_loadSound(230, flag, phase);
		this.smlayer_loadSound(232, flag, phase);
		this.smlayer_loadSound(90, flag, phase);
		this.smlayer_loadCostume(15, phase);
		this.smlayer_loadCostume(16, phase);
		this.smlayer_loadCostume(17, phase);
		this.smlayer_loadCostume(43, phase);
		this.smlayer_loadSound(62, flag, phase);
		this.smlayer_loadSound(63, flag, phase);
		this.smlayer_loadSound(60, flag, phase);
		this.smlayer_loadSound(61, flag, phase);
		this.smlayer_loadSound(315, flag, phase);
		this.smlayer_loadSound(316, flag, phase);
		this.smlayer_loadSound(317, flag, phase);
		this.smlayer_loadSound(98, flag, phase);
		this.smlayer_loadSound(318, flag, phase);
		this.smlayer_loadSound(96, flag, phase);
		this.smlayer_loadSound(97, flag, phase);
		this.smlayer_loadSound(95, flag, phase);
		this.smlayer_loadSound(89, flag, phase);
		this.smlayer_loadCostume(12, phase);
		this.smlayer_loadCostume(13, phase);
		this.smlayer_loadCostume(14, phase);
		this.smlayer_loadCostume(18, phase);
		this.smlayer_loadCostume(22, phase);
		break;
	case 17:
		this.smlayer_loadSound(88, flag, phase);
		this.smlayer_loadSound(94, flag, phase);
		break;
	case 2:
	case 7:
	case 8:
	case 9:
	case 10:
	case 11:
	case 12:
	case 14:
	case 15:
	case 16:
	case 18:
	case 19:
	case 20:
	case 22:
	case 23:
		break;
	default:
		retvalue = 0;
		break;
	}
		if (phase == 1) {
			this._sceneData1Loaded = 1;
		}
		return retvalue;
	};

	P.setSceneCostumes = function(sceneId) {
		switch (sceneId) {
		case 1:
			this.smlayer_setActorCostume(0, 2, this.readArray(10));
			this.smlayer_putActor(0, 2, this._actor[0].x, this._actor[0].y1 + 190, this._smlayer_room2);
			this.smlayer_setFluPalette(this._smush_roadrashRip, 0);
			this.setupValues();
			break;
		case 17:
			this.smlayer_setFluPalette(this._smush_goglpaltRip, 0);
			this.setupValues();
			break;
		case 2:
			this.smlayer_setActorCostume(0, 2, this.readArray(10));
			this.setupValues();
			break;
		case 13:
			this.setEnemyCostumes();
			this.smlayer_setFluPalette(this._smush_roadrashRip, 0);
			break;
		case 21:
			this._currEnemy = C.EN_ROTT3; //PATCH
			this.setEnemyCostumes();
			this._actor[1].y = 200;
			this.smlayer_setFluPalette(this._smush_roadrashRip, 0);
			break;
		case 4:
		case 5:
		case 6:
			this.smlayer_setActorCostume(0, 2, this.readArray(11));
			this.smlayer_putActor(0, 2, this._actor[0].x, this._actor[0].y1 + 190, this._smlayer_room2);
			this.setupValues();
			break;
		case 7:
		case 8:
			this.writeArray(4, 0);
			break;
		default:
			break;
		}
	};

	P.setEnemyCostumes = function() {
		var i;
		var a0 = this._actor[0], a1 = this._actor[1];

		this.smlayer_setActorCostume(0, 2, this.readArray(12));
		this.smlayer_setActorCostume(0, 0, this.readArray(14));
		this.smlayer_setActorCostume(0, 1, this.readArray(13));
		this.smlayer_setActorLayer(0, 1, 1);
		this.smlayer_setActorLayer(0, 2, 5);
		this.smlayer_setActorLayer(0, 0, 10);
		this.smlayer_putActor(0, 2, a0.x + 11, a0.y1 + 102, this._smlayer_room2);
		this.smlayer_putActor(0, 1, a0.x, a0.y1 + 200, this._smlayer_room2);
		this.smlayer_putActor(0, 0, a0.x, a0.y1 + 200, this._smlayer_room2);

		if (this._currEnemy == C.EN_CAVEFISH) {
			this.smlayer_setActorCostume(1, 2, this.readArray(this._enemy[this._currEnemy].costume4));
			a1.act[2].room = 1;
			a1.act[1].room = 0;
			a1.act[0].room = 0;
			a1.act[2].animTilt = 1;
			a1.field_8 = 98;
			a1.act[2].state = 98;
			a1.act[0].state = 98;
			a1.act[1].state = 98;

			this.smlayer_putActor(1, 2, a1.x + a1.act[2].tilt - 17,
							 a1.y + a1.y1 - 98, this._smlayer_room2);
		} else if (this._currEnemy == C.EN_TORQUE) {
			this.smlayer_setActorCostume(1, 2, this.readArray(this._enemy[this._currEnemy].costume4));
			a1.act[2].room = 1;
			a1.act[1].room = 0;
			a1.act[0].room = 0;
			a1.field_8 = 1;
			a1.act[2].state = 1;
			a1.act[0].state = 1;
			a1.act[1].state = 1;
			this.smlayer_putActor(1, 2, a1.x + a1.act[2].tilt - 17,
							 a1.y + a1.y1 - 98, this._smlayer_room2);
		} else {
			a1.act[2].room = 1;
			a1.act[1].room = 1;
			a1.act[0].room = 1;

			if (this._enemy[this._currEnemy].costume4)
				this.smlayer_setActorCostume(1, 2, this.readArray(this._enemy[this._currEnemy].costume4));

			if (this._enemy[this._currEnemy].costume5)
				this.smlayer_setActorCostume(1, 0, this.readArray(this._enemy[this._currEnemy].costume5));

			if (this._enemy[this._currEnemy].costume6)
				this.smlayer_setActorCostume(1, 1, this.readArray(this._enemy[this._currEnemy].costume6));

			a1.field_8 = 1;
			a1.act[2].state = 1;
			a1.act[0].state = 1;
			a1.act[1].state = 1;

			if (a1.act[2].room != 0)
				this.smlayer_putActor(1, 2, a1.x + a1.act[2].tilt - 17,
								 a1.y + a1.y1 - 98,
								 this._smlayer_room2);
		}

		if (a1.act[1].room != 0)
			this.smlayer_putActor(1, 1, a1.x, a1.y + a1.y1,
							 this._smlayer_room2);

		if (a1.act[0].room != 0)
			this.smlayer_putActor(1, 0, a1.x, a1.y + a1.y1,
							 this._smlayer_room2);

		this.smlayer_setActorLayer(1, 1, 1);
		this.smlayer_setActorLayer(1, 2, 5);
		this.smlayer_setActorLayer(1, 0, 10);

		a1.damage = 0;
		a1.x = 250;
		a1.y = 300;
		a1.cursorX = 0;
		a1.tilt = 0;
		a1.weapon = -1;
		a1.weaponClass = 2;
		this._enemy[this._currEnemy].occurrences++;
		a1.maxdamage = this._enemy[this._currEnemy].maxdamage;
		a1.enemyHandler = this._enemy[this._currEnemy].handler;
		a1.animWeaponClass = 0;
		for (i = 0; i < 8; i++)
			a1.inventory[i] = 0;
		a0.damage = 0;
		a0.x = 100;
		a0.y = 200;
		a0.weapon = C.INV_HAND;
		a0.weaponClass = 2;
		a0.animWeaponClass = 0;
		a0.newFacingFlag = 2;
		a0.curFacingFlag = 0;
		a0.tilt = 0;
		a0.field_8 = 1;
		a0.act[2].state = 1;
		a0.act[2].animTilt = 1;
		a0.act[0].state = 0;
		a0.act[1].state = 1;
		a0.act[2].room = 1;
		a0.act[1].room = 1;
		a0.act[0].room = 1;
		a0.cursorX = 0;
		a0.defunct = 0;
		a0.scenePropSubIdx = 0;
		a0.field_54 = 0;
		a0.runningSound = 0;
		a0.lost = false;
		a0.kicking = false;
		a0.field_44 = false;
		a1.inventory[this._enemy[this._currEnemy].weapon] = 1;
		a0.field_48 = false;
		a1.defunct = 0;
		a1.scenePropSubIdx = 0;
		a1.field_54 = 0;
		a1.runningSound = 0;
		a1.lost = false;
		a1.kicking = false;
		a1.field_44 = false;
		a1.field_48 = false;
		if (this._enemy[this._currEnemy].initializer != -1)
			this.enemyInitializer(this._enemy[this._currEnemy].initializer, a1.damage,
								 a0.damage, a1.probability);

		this.smush_warpMouse(160, 100, -1);
	};

	P.procPreRendering = function(renderBitmap) {
		this._smush_isSanFileSetup = 0; // FIXME: This shouldn't be here

		this.switchSceneIfNeeded();

		if (this._sceneData1Loaded) {
			this._val115_ = true;
			if (!this._keyboardDisable) {
				this.smush_changeState(1);
				this._keyboardDisable = 1;
			}
		} else {
			this._val115_ = false;
			if (this._keyboardDisable) {
				this.smush_changeState(0);
				this._keyboardDisable = 0;
			}
		}
	};

	P.procPostRendering = function(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame) {
		var tmpSnd;
		var needMore = false;

		if (!this._keyboardDisable) {
			switch (this._currSceneId) {
			case 12:
				this.postCase11(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame);
				break;
			case 1:
				this.postCase0(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame);
				if (!this.smlayer_isSoundRunning(88))
					this.smlayer_startSfx(88);
				this.smlayer_soundSetPan(88, ((this._actor[0].x - 160) >> 2) + 64);
				if (this._tiresRustle) {
					if (!this.smlayer_isSoundRunning(87))
						this.smlayer_startSfx(87);
				} else {
					this.smlayer_stopSound(87);
				}
				break;
			case 18:
			case 19:
				this.postCase17(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame);
				this.smlayer_stopSound(95);
				this.smlayer_stopSound(87);
				if (!this.smlayer_isSoundRunning(88))
					this.smlayer_startSfx(88);
				break;
			case 17:
				this.postCase16(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame);
				if (!this.smlayer_isSoundRunning(88))
					this.smlayer_startSfx(88);
				break;
			case 2:
				this.postCase1(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame);
				break;
			case 3:
				this.postCase2(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame);
				needMore = true;
				if (!this.smlayer_isSoundRunning(89)) {
					this.smlayer_startSfx(89);
					this.smlayer_soundSetPriority(89, 100);
				}
				tmpSnd = this._enemy[this._currEnemy].sound;
				if (!this.smlayer_isSoundRunning(tmpSnd)) {
					this.smlayer_startSfx(tmpSnd);
					this.smlayer_soundSetPriority(tmpSnd, 100);
				}
				this.smlayer_soundSetPan(89, ((this._actor[0].x - 160) >> 2) + 64);
				this.smlayer_soundSetPan(tmpSnd, ((this._actor[1].x - 160) >> 2) + 64);
				if (!this._tiresRustle) {
					this.smlayer_stopSound(87);
				} else {
					if (!this.smlayer_isSoundRunning(87))
						this.smlayer_startSfx(87);
				}
				break;
			case 21:
				this.postCase20(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame);
				needMore = true;
				if (!this.smlayer_isSoundRunning(89)) {
					this.smlayer_startSfx(89);
					this.smlayer_soundSetPriority(89, 100);
				}
				tmpSnd = this._enemy[this._currEnemy].sound;
				if (!this.smlayer_isSoundRunning(tmpSnd)) {
					this.smlayer_startSfx(tmpSnd);
					this.smlayer_soundSetPriority(tmpSnd, 100);
				}
				this.smlayer_soundSetPan(89, ((this._actor[0].x - 160) >> 2) + 64);
				this.smlayer_soundSetPan(tmpSnd, ((this._actor[1].x - 160) >> 2) + 64);
				break;
			case 4:
			case 5:
				this.postCase3(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame);
				if (!this.smlayer_isSoundRunning(88))
					this.smlayer_startSfx(88);
				this.smlayer_soundSetPan(88, ((this._actor[0].x - 160) >> 2) + 64);
				break;
			case 6:
				this.postCase5(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame);
				if (!this.smlayer_isSoundRunning(88))
					this.smlayer_startSfx(88);
				this.smlayer_soundSetPan(88, ((this._actor[0].x - 160) >> 2) + 64);
				break;
			case 7:
			case 8:
				this.postCase6(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame);
				break;
			case 9:
			case 23:
				this.postCase8(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame);
				break;
			case 10:
				this.postCase9(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame);
				break;
			case 11:
			case 20:
			case 22:
				this.postCase10(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame);
				break;
			case 14:
				this.postCase23(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame);
				break;
			case 13:
				this.postCase12(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame);
				needMore = true;
				if (!this.smlayer_isSoundRunning(89)) {
					this.smlayer_startSfx(89);
					this.smlayer_soundSetPriority(89, 100);
				}
				tmpSnd = this._enemy[this._currEnemy].sound;
				if (!this.smlayer_isSoundRunning(tmpSnd)) {
					this.smlayer_startSfx(tmpSnd);
					this.smlayer_soundSetPriority(tmpSnd, 100);
				}
				this.smlayer_soundSetPan(89, ((this._actor[0].x - 160) >> 2) + 64);
				this.smlayer_soundSetPan(tmpSnd, ((this._actor[1].x - 160) >> 2) + 64);
				break;
			case 24:
				if (!this.smlayer_isSoundRunning(90)) {
					this.smlayer_startSfx(90);
					this.smlayer_soundSetPriority(90, 100);
				}
				this.postCase23(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame);
				break;
			case 15:
			case 16:
				this.postCase14(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame);
				break;
			case 25:
			case 26:
			default:
				break;
			}

			if (this._currScenePropIdx)
				this.postCaseAll(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame);

			this._actor[0].frame++;
			this._actor[0].act[3].frame++;
			this._actor[0].act[2].frame++;
			this._actor[0].act[1].frame++;
			this._actor[0].act[0].frame++;
			this._actor[1].act[3].frame++;
			this._actor[1].frame++;
			this._actor[1].act[2].frame++;
			this._actor[1].act[1].frame++;
			this._actor[1].act[0].frame++;
		}

		if (!this._val115_) {
			// C++ passes &renderBitmap[0], renderBitmap[2], renderBitmap[3]
			this.smlayer_overrideDrawActorAt(renderBitmap, renderBitmap[2], renderBitmap[3]);
			this._isBenCut = 0;
		}

		if (this._isBenCut)
			this.smlayer_drawSomething(renderBitmap, codecparam, 89, 56, 1, this._smush_bencutNut, 0, 0, 0);

		if (!this._keyboardDisable)
			this._vm.smushProcessActors(renderBitmap);

		if (needMore)
			this.postCaseMore(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame);

		this._tiresRustle = false;
	};

	P.postCase11 = function(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame) {
		if (curFrame >= maxFrame && !this._needSceneSwitch) {
			if (this._firstBattle) {
				this.smush_setToFinish();
			} else {
				this.queueSceneSwitch(1, this._smush_minedrivFlu, "minedriv.san", 64, 0,
							 this._continueFrame, 1300);
			}
		}
		this._roadBranch = false;
		this._roadStop = false;
	};

	P.postCase0 = function(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame) {
		this.turnBen(true);

		if (!curFrame || curFrame == 420)
			this.smlayer_setFluPalette(this._smush_roadrashRip, 0);

		if (curFrame >= maxFrame)
			this.smush_rewindCurrentSan(1088, -1, -1);

		this._roadBumps = false;
		this._roadBranch = false;
		this._roadStop = false;
		this._benHasGoggles = false;
		this._mineCaveIsNear = false;
		this._continueFrame1 = curFrame;
	};

	P.postCase17 = function(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame) {
		if (curFrame >= maxFrame && !this._needSceneSwitch) {
			if (this._currSceneId == 18) {
				this.queueSceneSwitch(17, this._smush_minedrivFlu, "minedriv.san", 64, 0,
								 this._continueFrame1, 1300);
				this.writeArray(9, 1);
			} else {
				this.queueSceneSwitch(1, this._smush_minedrivFlu, "minedriv.san", 64, 0,
								 this._continueFrame1, 1300);
				this.writeArray(9, 0);
			}
		}
		this._roadBranch = false;
		this._roadStop = false;
	};

	P.postCase16 = function(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame) {
		var buf;
		var tmp;

		this.turnBen(true);
		buf = "^f01" + pad(curFrame & 0x3f, 2, 8, "0");
		this.smlayer_showStatusMsg(-1, renderBitmap, codecparam, 180, 168, 1, 2, 0, "%s", buf);
		tmp = 400 - curFrame;

		if (tmp < 0)
			tmp += 1300;

		// "%04d" (tmp is never negative here in practice)
		buf = "^f01" + (tmp < 0 ? "-" + pad(-tmp, 3, 10, "0") : pad(tmp, 4, 10, "0"));
		this.smlayer_showStatusMsg(-1, renderBitmap, codecparam, 202, 168, 1, 2, 0, "%s", buf);

		buf = "^f01" + pad(curFrame & 0xff, 2, 16, "0");
		this.smlayer_showStatusMsg(-1, renderBitmap, codecparam, 240, 168, 1, 2, 0, "%s", buf);
		this.smlayer_showStatusMsg(-1, renderBitmap, codecparam, 170, 43, 1, 2, 0, "%s", buf);

		this.smlayer_drawSomething(renderBitmap, codecparam, 0, 0, 1, this._smush_bensgoggNut, 0, 0, 0);

		if (!this._objectDetected)
			this.smlayer_drawSomething(renderBitmap, codecparam, 24, 170, 1,
								  this._smush_iconsNut, 23, 0, 0);

		if (!curFrame)
			this.smlayer_setFluPalette(this._smush_goglpaltRip, 0);

		if (curFrame >= maxFrame) {
			this.smush_rewindCurrentSan(1088, -1, -1);
			this.smlayer_setFluPalette(this._smush_goglpaltRip, 0);
		}
		this._roadBumps = false;
		this._mineCaveIsNear = false;
		this._roadBranch = false;
		this._roadStop = false;
		this._objectDetected = false;
		this._counter1++;
		this._continueFrame1 = curFrame;
		if (this._counter1 >= 10)
			this._counter1 = 0;
	};

	P.postCase1 = function(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame) {
		var flu;

		if ((curFrame >= maxFrame) && !this._needSceneSwitch) {
			flu = this._fluConf[14 + this._iactSceneId2];
			this.queueSceneSwitch(flu.sceneId, derefFlu(this, flu.fluPtr), flu.filenamePtr, 64, 0,
							 flu.startFrame, flu.numFrames);
		}
		this._roadBranch = false;
		this._roadStop = false;
	};

	P.postCase2 = function(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame) {
		this.turnBen(!!this._battleScene);
		this.turnEnemy(true);

		if (!curFrame)
			this.smlayer_setFluPalette(this._smush_roadrashRip, 0);

		if (curFrame >= maxFrame)
			this.smush_rewindCurrentSan(1088, -1, -1);

		this._roadBumps = false;
		this._roadBranch = false;
		this._roadStop = false;
		this._continueFrame = curFrame;
	};

	P.postCase20 = function(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame) {
		this.turnBen(true);
		this.turnEnemy(true);

		if (curFrame >= maxFrame)
			this.smush_rewindCurrentSan(1088, -1, -1);

		this._roadBumps = false;
		this._roadBranch = false;
		this._roadStop = false;
		this._continueFrame = curFrame;
	};

	P.postCase3 = function(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame) {
		this.turnBen(true);

		if (this._actor[0].x >= 158 && this._actor[0].x <= 168) {
			if (!this.smlayer_isSoundRunning(86))
				this.smlayer_startSfx(86);
		} else {
			if (this.smlayer_isSoundRunning(86))
				this.smlayer_stopSound(86);
		}

		if (curFrame >= maxFrame) {
			if (this._currSceneId == 4) {
				if (!this._needSceneSwitch) {
					if (this.readArray(6)) {
						if (this.readArray(4))
							this.queueSceneSwitch(14, null, "hitdust2.san", 64, 0, 0, 0);
						else
							this.queueSceneSwitch(14, null, "hitdust4.san", 64, 0, 0, 0);
					} else {
						if (this.readArray(4))
							this.queueSceneSwitch(14, null, "hitdust1.san", 64, 0, 0, 0);
						else
							this.queueSceneSwitch(14, null, "hitdust3.san", 64, 0, 0, 0);
					}
				}
			} else {
				if (this.readArray(4)) {
					if (!this._needSceneSwitch)
						this.queueSceneSwitch(15, null, "vistthru.san", 64, 0, 0, 0);
				} else {
					this.writeArray(1, this._posVista);
					this.smush_setToFinish();
				}
			}
		}

		this._carIsBroken = false;
		this._roadStop = false;
		this._roadBranch = false;
		this._iactSceneId = 0;
	};

	P.postCase5 = function(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame) {
		this.turnBen(true);

		if (this._actor[0].x >= 158 && this._actor[0].x <= 168) {
			if (!this.smlayer_isSoundRunning(86))
				this.smlayer_startSfx(86);
		} else {
			if (this.smlayer_isSoundRunning(86))
				this.smlayer_stopSound(86);
		}

		if (curFrame >= maxFrame) {
			if (this.readArray(4)) {
				if (!this._needSceneSwitch)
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
		}

		this._carIsBroken = false;
		this._roadStop = false;
		this._roadBranch = false;
		this._iactSceneId = 0;
	};

	P.postCase6 = function(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame) {
		var flu;

		if ((curFrame >= maxFrame) && !this._needSceneSwitch) {
			if (this._currSceneId == 8)
				flu = this._fluConf[7 + this._iactSceneId2];
			else
				flu = this._fluConf[0 + this._iactSceneId2];

			this.queueSceneSwitch(flu.sceneId, derefFlu(this, flu.fluPtr), flu.filenamePtr, 64, 0,
							 flu.startFrame, flu.numFrames);
		}
		this._roadBranch = false;
		this._roadStop = false;
	};

	P.postCase8 = function(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame) {
		if (curFrame >= maxFrame && !this._needSceneSwitch) {
			this._actor[0].damage = 0;

			if (this._firstBattle) {
				this.queueSceneSwitch(13, this._smush_minefiteFlu, "minefite.san", 64, 0,
								 this._continueFrame, 1300);
			} else {
				if (this._currSceneId == 23) {
					this.queueSceneSwitch(21, null, "rottfite.san", 64, 0, 0, 0);
				} else {
					this.queueSceneSwitch(1, this._smush_minedrivFlu, "minedriv.san", 64, 0,
							 this._continueFrame, 1300);
				}
			}
		}

		this._roadBranch = false;
		this._roadStop = false;
	};

	P.postCase9 = function(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame) {
		if (curFrame >= maxFrame && !this._needSceneSwitch) {
			this._actor[0].damage = 0;
			this.queueSceneSwitch(1, this._smush_minedrivFlu, "minedriv.san", 64, 0,
							 this._continueFrame1, 1300);
		}
		this._roadBranch = false;
		this._roadStop = false;
	};

	P.postCase10 = function(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame) {
		if (curFrame >= maxFrame && !this._needSceneSwitch) {
			this._actor[0].damage = 0;

			switch (this._currSceneId) {
			case 20:
				this.writeArray(8, 1);
				this.queueSceneSwitch(12, null, "liftgog.san", 0, 0, 0, 0);
				break;
			case 22:
				this.writeArray(1, this._val54d);
				this.smush_setToFinish();
				break;
			default:
				if (this._actor[0].inventory[this._enemy[this._currEnemy].weapon]) {
					this.queueSceneSwitch(1, this._smush_minedrivFlu, "minedriv.san", 64, 0,
									 this._continueFrame, 1300);
					break;
				}

				switch (this._enemy[this._currEnemy].weapon) {
				case C.INV_CHAIN:
					this._actor[0].inventory[C.INV_CHAIN] = 1;
					this.queueSceneSwitch(12, null, "liftchay.san", 0, 0, 0, 0);
					break;
				case C.INV_CHAINSAW:
					this._actor[0].inventory[C.INV_CHAINSAW] = 1;
					this.queueSceneSwitch(12, null, "liftsaw.san", 0, 0, 0, 0);
					break;
				case C.INV_MACE:
					this._actor[0].inventory[C.INV_MACE] = 1;
					this.queueSceneSwitch(12, null, "liftmace.san", 0, 0, 0, 0);
					break;
				case C.INV_2X4:
					this._actor[0].inventory[C.INV_2X4] = 1;
					this.queueSceneSwitch(12, null, "liftbord.san", 0, 0, 0, 0);
					break;
				default:
					this.queueSceneSwitch(1, this._smush_minedrivFlu, "minedriv.san", 64, 0,
									 this._continueFrame, 1300);
					break;
				}
			}
		}

		this._roadBranch = false;
		this._roadStop = false;
	};

	P.postCase12 = function(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame) {
		if (this._actor[1].y <= 200) {
			this.initScene(3);
			this._actor[1].y = 200;

			switch (this._currEnemy) {
			case C.EN_ROTT2:
				this.turnBen(true);

				if (this._enemy[C.EN_ROTT2].occurrences <= 1)
					this.prepareScenePropScene(32, 0, 1);
				else
					this.prepareScenePropScene(33, 0, 1);
				break;
			case C.EN_ROTT3:
				this.turnBen(true);

				if (this._enemy[C.EN_ROTT3].occurrences <= 1)
					this.prepareScenePropScene(25, 0, 1);
				break;
			case C.EN_VULTF1:
				this.turnBen(true);

				if (this._enemy[C.EN_VULTF1].occurrences <= 1)
					this.prepareScenePropScene(2, 0, 1);
				break;
			case C.EN_VULTF2:
				this.turnBen(true);

				if (this._enemy[C.EN_VULTF2].occurrences <= 1)
					this.prepareScenePropScene(9, 0, 1);
				else
					this.prepareScenePropScene(16, 0, 1);
				break;
			case C.EN_VULTM2:
				if (this._enemy[C.EN_VULTM2].occurrences <= 1) {
					this.turnBen(false);
					this.prepareScenePropScene(18, 0, 1);
					this._battleScene = false;
				} else
					this.turnBen(true);
				break;
			case C.EN_TORQUE:
				this.turnBen(false);
				this.writeArray(1, this._posFatherTorque);
				this.smush_setToFinish();
				break;
			case C.EN_ROTT1:
			case C.EN_VULTM1:
			case C.EN_CAVEFISH:
			default:
				this.turnBen(true);
				break;
			}
		} else {
			switch (this._currEnemy) {
			case C.EN_VULTM2:
				if (this._enemy[C.EN_VULTM2].occurrences <= 1)
					this.turnBen(false);
				else
					this.turnBen(true);
				break;
			case C.EN_TORQUE:
				this.turnBen(false);
				if (this._actor[1].y == 300)
					this.prepareScenePropScene(57, 1, 0);
				break;
			default:
				this.turnBen(true);
			}
			this._actor[1].y -= (((this._actor[1].y - 200) / 20) | 0) + 1;
		}

		this.turnEnemy(false);

		if (curFrame == 0)
			this.smlayer_setFluPalette(this._smush_roadrashRip, 0);

		if (curFrame >= maxFrame)
			this.smush_rewindCurrentSan(1088, -1, -1);

		this._roadBranch = false;
		this._roadStop = false;
		this._continueFrame = curFrame;
	};

	P.postCase23 = function(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame) {
		if (curFrame >= maxFrame) {
			if (this._currSceneId == 24) {
				this.queueSceneSwitch(21, null, "rottfite.san", 64, 0, 0, 0);
			} else {
				if (this.readArray(6) && this.readArray(4))
					this.queueSceneSwitch(16, null, "limocrsh.san", 64, 0, 0, 0);
				else
					this.queueSceneSwitch(5, null, "tovista2.san", 64, 0, 0, 290);
			}
		}
		this._roadBranch = false;
		this._roadStop = false;
	};

	P.postCase14 = function(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame) {
		if (curFrame >= maxFrame) {
			if (this._currSceneId == 16) {
				this.writeArray(4, 0);
				this.writeArray(5, 1);
				this.writeArray(1, this._posBrokenCar);
				this.writeArray(3, this._posBrokenTruck);
				this.smush_setToFinish();
			} else {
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
			}
		}

		this._roadBranch = false;
		this._roadStop = false;
	};

	P.postCaseAll = function(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame) {
		var tsceneProp;

		tsceneProp = this._sceneProp[this._currScenePropIdx + this._currScenePropSubIdx];
		if (tsceneProp.actor != -1) {
			if (this._actor[tsceneProp.actor].field_54) {
				tsceneProp.counter++;
				if (!this._actor[tsceneProp.actor].runningSound || this._vm.getSubtitlesEnabled()) {
					if (this._actor[tsceneProp.actor].act[3].state == 72 &&
						this._currTrsMsg) {
						this._player.setPaletteValue(0, tsceneProp.r, tsceneProp.g, tsceneProp.b);
						this._player.setPaletteValue(1, tsceneProp.r, tsceneProp.g, tsceneProp.b);
						this._player.setPaletteValue(0, 0, 0, 0);
						this.smlayer_showStatusMsg(-1, renderBitmap, codecparam, 160, 20, 1, 2, 5,
											  "^f00%s", this._currTrsMsg);
					}
				}
			} else {
				this._currScenePropSubIdx = tsceneProp.index;
				if (this._currScenePropSubIdx && this._currScenePropIdx) {
					tsceneProp = this._sceneProp[this._currScenePropIdx + this._currScenePropSubIdx];
					tsceneProp.counter = 0;
					if (tsceneProp.trsId)
						this._currTrsMsg = this.handleTrsTag(tsceneProp.trsId);
					else
						this._currTrsMsg = 0;

					if (tsceneProp.actor != -1) {
						this._actor[tsceneProp.actor].field_54 = 1;
						this._actor[tsceneProp.actor].act[3].state = 117;
						this._actor[tsceneProp.actor].scenePropSubIdx = this._currScenePropSubIdx;
					}
				} else {
					this._currScenePropIdx = 0;
					this._currTrsMsg = 0;
					this._currScenePropSubIdx = 0;
					this._actor[0].defunct = 0;
					this._actor[1].defunct = 0;
					this._battleScene = true;
				}
			}
		}
		this._roadBranch = false;
		this._roadStop = false;
		this._continueFrame = curFrame;
	};

	P.postCaseMore = function(renderBitmap, codecparam, setupsan12, setupsan13, curFrame, maxFrame) {
		if (this._actor[0].weapon <= 7) {
			this.smlayer_drawSomething(renderBitmap, codecparam, 5, 160, 1, this._smush_iconsNut,
								  this._actor[0].weapon + 11, 0, 0);
		}
	};
})();
