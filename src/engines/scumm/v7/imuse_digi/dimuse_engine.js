/*
 * iMUSE Digital (ScummVM engines/scumm/imuse_digi/dimuse_engine.h/.cpp):
 * the IMuseDigital class itself. This file defines the constructor, with
 * every member the header declares, the 50 Hz callback and heartbeat, the
 * wrappers the SCUMM engine calls and the diMUSE* entry points. The rest of
 * the class's methods are added to s.IMuseDigital.prototype by the other
 * dimuse_*.js files, which load after this one.
 */
(function() {
  "use strict";

  var s = ScummVM.engines.SCUMM, D = s.DiMUSE;

  // smush/smush_player.h
  var GRP_SFX = 0xFF02;
  var GRP_BKGMUS = 0xFF03;
  var GRP_SPEECH = 0xFF04;

  function CLIP(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  // IMuseDigital(ScummEngine_v7 *scumm, int sampleRate, Audio::Mixer *mixer, Common::Mutex *mutex, bool lowLatencyMode)
  s.IMuseDigital = function(vm, sampleRate, mixer, lowLatencyMode) {
    var t = this, i;
    if (lowLatencyMode === undefined) lowLatencyMode = false;

    t._vm = vm;
    t._mixer = mixer;

    // Members the header declares, given a defined value before anything
    // reads them (C++ leaves most of them to the modules' init functions)

    t._internalMixer = null;
    t._groupsHandler = null;
    t._fadesHandler = null;
    t._triggersHandler = null;
    t._filesHandler = null;

    t._callbackFps = 0;

    t._isEarlyDiMUSE = false;
    t._isEngineDisabled = false;
    t._checkForUnderrun = false;
    t._underrunCooldown = 0;
    t._lowLatencyMode = false;

    t._internalFeedSize = 0;
    t._internalSampleRate = 0;

    // These three are manipulated in the waveOut functions
    t._outputAudioBuffer = null;
    t._outputFeedSize = 0;
    t._outputSampleRate = 0;

    // Used in low latency mode only
    t._outputLowLatencyAudioBuffers = [];
    for (i = 0; i < D.DIMUSE_MAX_TRACKS; i++)
      t._outputLowLatencyAudioBuffers.push(null);

    t._maxQueuedStreams = 0; // maximum number of streams which can be queued before they are played
    t._nominalBufferCount = 0;

    t._currentSpeechVolume = 0;
    t._currentSpeechFrequency = 0;
    t._currentSpeechPan = 0;
    t._curMixerMusicVolume = 0;
    t._curMixerSpeechVolume = 0;
    t._curMixerSFXVolume = 0;
    t._radioChatterSFX = false;

    t._attributes = new Int32Array(188); // internal attributes for each music file to store and check later
    t._nextSeqToPlay = 0;
    t._curMusicState = 0;
    t._curMusicSeq = 0;
    t._curMusicCue = 0;

    t._audioNames = null;    // filenames of sound SFX used in FT (a JS array of strings here)
    t._numAudioNames = 0;    // number of above filenames
    t._currentVOCHeader = new Uint8Array(52); // Header for the current sound for early DiMUSE

    t._stopSequenceFlag = 0;
    t._scriptInitializedFlag = 0;
    t._emptyMarker = "";
    t._spooledMusicEnabled = true;

    t._usecPerInt = 0; // Microseconds between each callback (will be set to 50 Hz)
    t._callbackInterruptFlag = 0;

    // CMDs
    t._cmdsPauseCount = 0;
    t._cmdsRunning60HzCount = 0;
    t._cmdsRunning10HzCount = 0;

    // Streamer
    t._streams = [];
    for (i = 0; i < D.DIMUSE_MAX_STREAMS; i++)
      t._streams.push(s.dimuseNewStream());
    t._lastStreamLoaded = null;
    t._streamerBailFlag = 0;

    // Tracks
    t._tracks = [];
    for (i = 0; i < D.DIMUSE_MAX_TRACKS; i++)
      t._tracks.push(s.dimuseNewTrack());
    t._trackList = null;
    t._trackCount = 0;
    t._tracksPauseTimer = 0;
    t._tracksMicroSecsToFeed = 0;

    // Dispatch
    t._dispatches = [];
    for (i = 0; i < D.DIMUSE_MAX_DISPATCHES; i++)
      t._dispatches.push(s.dimuseNewDispatch());
    t._streamZones = [];
    for (i = 0; i < D.DIMUSE_MAX_STREAMZONES; i++)
      t._streamZones.push(s.dimuseNewStreamZone());
    t._dispatchBuffer = null;
    t._ftCrossfadeBuffer = new Uint8Array(30000); // Used by FT & DIG demo
    t._dispatchSize = 0;
    t._dispatchSmallFadeBufs = null;
    t._dispatchLargeFadeBufs = null;
    t._dispatchFadeSize = 0;
    t._dispatchLargeFadeFlags = new Int32Array(D.DIMUSE_LARGE_FADES);
    t._dispatchSmallFadeFlags = new Int32Array(D.DIMUSE_SMALL_FADES);
    t._dispatchFadeStartedFlag = 0;
    t._dispatchBufferedHookId = 0;
    t._dispatchJumpFadeSize = 0;
    t._dispatchCurStreamBufSize = 0;
    t._dispatchCurStreamCriticalSize = 0;
    t._dispatchCurStreamFreeSpace = 0;
    t._dispatchCurStreamPaused = 0;

    // Waveapi
    t.waveOutSettings = s.dimuseNewWaveOutParams();
    t._waveOutSampleRate = 0;
    t._waveOutBytesPerSample = 0;
    t._waveOutNumChannels = 0;
    t._waveOutZeroLevel = 0;
    t._waveOutPreferredFeedSize = 0;
    t._waveOutMixBuffer = null;
    t._waveOutOutputBuffer = null;
    t._waveOutXorTrigger = 0;
    t._waveOutWriteIndex = 0;
    t._waveOutDisableWrite = 0;
    t._waveOutLowLatencyOutputBuffer = null;

    // The constructor proper

    // 50 Hz rate for the callback
    t._callbackFps = D.DIMUSE_TIMER_BASE_RATE_HZ;
    t._usecPerInt = D.DIMUSE_TIMER_BASE_RATE_USEC;

    t._lowLatencyMode = lowLatencyMode;
    t._internalSampleRate = sampleRate;
    t._internalFeedSize = Math.trunc(D.DIMUSE_BASE_FEEDSIZE * (t._internalSampleRate / D.DIMUSE_BASE_SAMPLERATE));

    if (t._lowLatencyMode) {
      t._internalFeedSize *= 2;
    }

    t._splayer = null;
    t._isEarlyDiMUSE = (t._vm._game == "ft" || (t._vm._game == "dig" && !!t._vm._demo));

    if (t._isEarlyDiMUSE) {
      t._ftCrossfadeBuffer.fill(0);
    }

    t._curMixerMusicVolume = t._mixer.getVolumeForSoundType(D.kMusicSoundType);
    t._curMixerSpeechVolume = t._mixer.getVolumeForSoundType(D.kSpeechSoundType);
    t._curMixerSFXVolume = t._mixer.getVolumeForSoundType(D.kSFXSoundType);
    t._currentSpeechVolume = 0;
    t._currentSpeechFrequency = 0;
    t._currentSpeechPan = 0;

    t._waveOutXorTrigger = 0;
    t._waveOutWriteIndex = 0;
    t._waveOutDisableWrite = 0;
    t._waveOutPreferredFeedSize = 0;

    t._dispatchFadeSize = 0;

    t._stopSequenceFlag = 0;
    t._scriptInitializedFlag = 0;
    t._callbackInterruptFlag = 0;
    t._spooledMusicEnabled = true;

    t._radioChatterSFX = false;
    t._isEngineDisabled = false;
    t._checkForUnderrun = false;
    t._underrunCooldown = 0;

    t._audioNames = null;
    t._numAudioNames = 0;

    t._emptyMarker = "";
    t._internalMixer = new s.IMuseDigiInternalMixer(mixer, t._internalSampleRate, t._isEarlyDiMUSE, t._lowLatencyMode);
    t._groupsHandler = new s.IMuseDigiGroupsHandler(t);
    t._fadesHandler = new s.IMuseDigiFadesHandler(t);
    t._triggersHandler = new s.IMuseDigiTriggersHandler(t);
    t._filesHandler = new s.IMuseDigiFilesHandler(t, vm);

    t.diMUSEInitialize();
    t.diMUSEInitializeScript();
    if (t._vm._game == "comi") {
      t._filesHandler.allocSoundBuffer(D.DIMUSE_BUFFER_SPEECH, 176000, 44000, 88000);
      t._filesHandler.allocSoundBuffer(D.DIMUSE_BUFFER_MUSIC, 528000, 44000, 352000);
    } else if (t._vm._game == "dig" && !t.isFTSoundEngine()) {
      t._filesHandler.allocSoundBuffer(D.DIMUSE_BUFFER_SPEECH, 132000, 22000, 44000);
      t._filesHandler.allocSoundBuffer(D.DIMUSE_BUFFER_MUSIC, 660000, 11000, 132000);
    } else {
      t._filesHandler.allocSoundBuffer(D.DIMUSE_BUFFER_SPEECH, 110000, 22000, 44000);
      t._filesHandler.allocSoundBuffer(D.DIMUSE_BUFFER_MUSIC, 220000, 22000, 44000);
    }

    t._filesHandler.allocSoundBuffer(D.DIMUSE_BUFFER_SFX, 198000, 0, 0);

    if (t._mixer.getOutputBufSize() != 0 && t._waveOutPreferredFeedSize) {
      // Let's find the optimal value for the maximum number of streams which can stay in the queue at once;
      // (A number which is too low can lead to buffer underrun, while the higher the number is, the higher is the audio latency)
      t._maxQueuedStreams = Math.ceil(Math.trunc(t._mixer.getOutputBufSize() / t._waveOutPreferredFeedSize) / (t._mixer.getOutputRate() / t._internalSampleRate));

      // This mixer's optimal output sample rate for this audio engine is one which is a multiple of 22050Hz;
      // if we're dealing with one which is a multiple of 48000Hz, compensate the number of queued streams...
      if (t._mixer.getOutputRate() % t._internalSampleRate) {
        t._maxQueuedStreams++;
      }

      // The lower optimal bound is always 4, except if we're operating in low latency mode
      t._maxQueuedStreams = Math.max(t._mixer.getOutputBufSize() <= 1024 ? 3 : 4, t._maxQueuedStreams);
    } else {
      // output audio buffer size not specified for this platform, defaulting _maxQueuedStreams to 4
      t._maxQueuedStreams = 4;
    }

    // This value has been calculated in a way that is a good compromise
    // between the absence of underruns and the lowest latency achievable.
    // Of course this is never perfect, given the vast number of platforms
    // we support, so the value might eventually be corrected by our custom
    // adaptive buffer underrun correction routine.
    t._nominalBufferCount = t._maxQueuedStreams;
    t._underrunCooldown = t._maxQueuedStreams;

    s.dimuseInstallTimer(t, Math.trunc(1000000 / t._callbackFps));
  };

  var P = s.IMuseDigital.prototype;

  // ~IMuseDigital()
  P.destroy = function() {
    var t = this;
    s.dimuseRemoveTimer(t);
    t._filesHandler.deallocSoundBuffer(D.DIMUSE_BUFFER_SPEECH);
    t._filesHandler.deallocSoundBuffer(D.DIMUSE_BUFFER_MUSIC);
    t._filesHandler.deallocSoundBuffer(D.DIMUSE_BUFFER_SFX);
    t.cmdsDeinit();
    t.diMUSETerminate();
    t._internalMixer = null;
    t._groupsHandler = null;
    t._fadesHandler = null;
    t._triggersHandler = null;
    t._filesHandler = null;

    // Deinit the Dispatch module
    t._dispatchBuffer = null;

    // Deinit the WaveOut module
    t._waveOutOutputBuffer = null;
    t._waveOutLowLatencyOutputBuffer = null;

    t._audioNames = null;
  };

  P.roundRobinSetBufferCount = function() {
    var minStreams = Math.max(this._nominalBufferCount - 5, 1);
    var maxStreams = this._nominalBufferCount + 5;
    this._maxQueuedStreams++;

    if (this._maxQueuedStreams > maxStreams) {
      this._maxQueuedStreams = minStreams;
    }

    return this._maxQueuedStreams;
  };

  P.adaptBufferCount = function() {
    this._maxQueuedStreams++;
    this._nominalBufferCount = this._maxQueuedStreams;
  };

  // MusicEngine::startSound: never called for iMUSE Digital
  P.startSound = function(sound) {
    log("iMUSE Digital: IMuseDigital::startSound(int) should be never called");
  };

  P.setMusicVolume = function(vol) {};

  P.stopSound = function(sound) {
    this.diMUSEStopSound(sound);
  };

  P.stopAllSounds = function() {
    this.diMUSEStopAllSounds();
  };

  P.getSoundStatus = function(sound) {
    return 0;
  };

  P.isSoundRunning = function(soundId) {
    return this.diMUSEGetParam(soundId, D.DIMUSE_P_SND_TRACK_NUM) > 0 ? 1 : 0;
  };

  // startVoice(int soundId, const char *soundName, byte speakingActorId)
  P.startVoice = function(soundId, soundName, speakingActorId) {
    var t = this, vm = t._vm, a, talkActor;
    t._filesHandler.closeSoundImmediatelyById(soundId);

    var fileDoesNotExist = 0;
    if (vm._game == "dig") {
      if (soundName == "PIG.018")
        fileDoesNotExist = t._filesHandler.setCurrentSpeechFilename("PIG.019");
      else
        fileDoesNotExist = t._filesHandler.setCurrentSpeechFilename(soundName);

      if (fileDoesNotExist)
        return 1;

      t.fillStreamsWhileMusicCritical(5);

      // WORKAROUND for this particular sound file not playing (this is a bug in the original):
      // this is happening because the sound buffer responsible for speech
      // is still busy with the previous speech file playing during the SAN
      // movie. We just stop the SMUSH speech sound before playing NEXUS.029.
      if (soundName == "NEXUS.029") {
        t.diMUSEStopSound(D.DIMUSE_SMUSH_SOUNDID + D.DIMUSE_BUFFER_SPEECH);
      }

      // Set up a trigger for extracting mouth sync times;
      // see Sound::extractSyncsFromDiMUSEMarker() for details.
      // Setting up a trigger with an empty marker is a shortcut for
      // activating the trigger for any marker.
      t.diMUSESetTrigger(D.kTalkSoundID, 0, D.DIMUSE_C_GET_MARKER_SYNCS);

      t.diMUSEStartStream(D.kTalkSoundID, 127, D.DIMUSE_BUFFER_SPEECH);
      t.diMUSESetParam(D.kTalkSoundID, D.DIMUSE_P_GROUP, D.DIMUSE_GROUP_SPEECH);
      if (speakingActorId == vm.scummVar("ego")) {
        t.diMUSESetParam(D.kTalkSoundID, D.DIMUSE_P_MAILBOX, 0);
        t.diMUSESetParam(D.kTalkSoundID, D.DIMUSE_P_VOLUME, 127);
      } else {
        t.diMUSESetParam(D.kTalkSoundID, D.DIMUSE_P_MAILBOX, t._radioChatterSFX ? 1 : 0);
        t.diMUSESetParam(D.kTalkSoundID, D.DIMUSE_P_VOLUME, 88);
      }
      t._filesHandler.closeSound(D.kTalkSoundID);
    } else if (vm._game == "comi") {
      fileDoesNotExist = t._filesHandler.setCurrentSpeechFilename(soundName);
      if (fileDoesNotExist)
        return 1;

      t.diMUSEStartStream(D.kTalkSoundID, 127, D.DIMUSE_BUFFER_SPEECH);
      t.diMUSESetParam(D.kTalkSoundID, D.DIMUSE_P_GROUP, D.DIMUSE_GROUP_SPEECH);

      // Let's not give the occasion to raise errors here
      talkActor = vm.scummVar("talk_actor");
      if (vm.isValidActor(talkActor)) {
        a = vm._actors[talkActor];
        if (vm.scummVar("voice_mode") == 2)
          t.diMUSESetParam(D.kTalkSoundID, D.DIMUSE_P_VOLUME, 0);
        else
          t.diMUSESetParam(D.kTalkSoundID, D.DIMUSE_P_VOLUME, a._talkVolume);

        t.diMUSESetParam(D.kTalkSoundID, D.DIMUSE_P_TRANSPOSE, a._talkFrequency);
        t.diMUSESetParam(D.kTalkSoundID, D.DIMUSE_P_PAN, a._talkPan);

        t._currentSpeechVolume = a._talkVolume;
        t._currentSpeechFrequency = a._talkFrequency;
        t._currentSpeechPan = a._talkPan;
      }

      // The interpreter really calls for processStreams two times in a row,
      // and who am I to contradict it?
      t.diMUSEProcessStreams();
      t.diMUSEProcessStreams();
    }

    return 0;
  };

  // startVoice(const char *fileName, ScummFile *file, uint32 offset, uint32 size)
  // Used by FT and DIG demo
  P.startVoiceFile = function(fileName, file, offset, size) {
    this._filesHandler.setCurrentFtSpeechFile(fileName, file, offset, size);
    this.diMUSEStopSound(D.kTalkSoundID);
    this.diMUSEStartStream(D.kTalkSoundID, 127, D.DIMUSE_BUFFER_SPEECH);
    this.diMUSESetParam(D.kTalkSoundID, D.DIMUSE_P_GROUP, D.DIMUSE_GROUP_SPEECH);
    return 0;
  };

  // save/load not ported yet
  P.saveLoadEarly = function() {};

  P.refreshScripts = function() {
    if (this.isFTSoundEngine()) {
      this.diMUSEProcessStreams();
    } else if (!this._vm.isSmushActive()) {
      this.diMUSEProcessStreams();
      this.diMUSERefreshScript();
    }
  };

  P.setRadioChatterSFX = function(state) {
    this._radioChatterSFX = state;
  };

  P.startSfx = function(soundId, priority) {
    this.diMUSEStartSound(soundId, priority);
    this.diMUSESetParam(soundId, D.DIMUSE_P_GROUP, D.DIMUSE_GROUP_SFX);
    return 0;
  };

  // timer_handler(void *refCon) calls this, 50 times a second
  P.callback = function() {
    if (this._cmdsPauseCount)
      return;

    if (!this._callbackInterruptFlag) {
      this._callbackInterruptFlag = 1;
      try {
        this.diMUSEHeartbeat();
      } finally {
        this._callbackInterruptFlag = 0;
      }
    }
  };

  P.diMUSEHeartbeat = function() {
    // This is what happens:
    // - Usual audio stuff like fetching and playing sound (and everything
    //   within waveOutCallback()) happens at a base 50Hz rate;
    // - Triggers and fades handling happens at a (somewhat hacky) 60Hz rate;
    // - Music gain reduction happens at a 10Hz rate.

    var t = this;
    var soundId, foundGroupId, musicTargetVolume, musicEffVol, musicVol, tempVol, tempEffVol, factor, step;

    t.waveOutCallback();

    // (!_vm->isUsingOriginalGUI(), always so here)
    // Update volumes

    if (t._curMixerMusicVolume != t._mixer.getVolumeForSoundType(D.kMusicSoundType)) {
      t._curMixerMusicVolume = t._mixer.getVolumeForSoundType(D.kMusicSoundType);
      t.diMUSESetMusicGroupVol(CLIP(Math.trunc(t._mixer.getVolumeForSoundType(D.kMusicSoundType) / 2), 0, 127));
    }

    if (t._curMixerSpeechVolume != t._mixer.getVolumeForSoundType(D.kSpeechSoundType)) {
      t._curMixerSpeechVolume = t._mixer.getVolumeForSoundType(D.kSpeechSoundType);
      t.diMUSESetVoiceGroupVol(CLIP(Math.trunc(t._mixer.getVolumeForSoundType(D.kSpeechSoundType) / 2), 0, 127));
    }

    if (t._curMixerSFXVolume != t._mixer.getVolumeForSoundType(D.kSFXSoundType)) {
      t._curMixerSFXVolume = t._mixer.getVolumeForSoundType(D.kSFXSoundType);
      t.diMUSESetSFXGroupVol(CLIP(Math.trunc(t._mixer.getVolumeForSoundType(D.kSFXSoundType) / 2), 0, 127));
    }

    // Handle fades and triggers

    t._cmdsRunning60HzCount += t._usecPerInt;
    while (t._cmdsRunning60HzCount >= D.DIMUSE_TIMER_FADES_RATE_USEC) {
      t._cmdsRunning60HzCount -= D.DIMUSE_TIMER_FADES_RATE_USEC;
      t._fadesHandler.loop();
      t._triggersHandler.loop();
    }

    t._cmdsRunning10HzCount += t._usecPerInt;
    if (t._cmdsRunning10HzCount < D.DIMUSE_TIMER_GAIN_RED_RATE_USEC)
      return;

    do {
      // SPEECH GAIN REDUCTION 10Hz
      t._cmdsRunning10HzCount -= D.DIMUSE_TIMER_GAIN_RED_RATE_USEC;
      soundId = 0;
      musicTargetVolume = t._groupsHandler.setGroupVol(D.DIMUSE_GROUP_MUSIC, -1);
      while (1) { // Check all tracks to see if there's a speech file playing
        soundId = t.waveGetNextSound(soundId);
        if (!soundId)
          break;

        foundGroupId = -1;
        if (t._filesHandler.getNextSound(soundId) == 2) {
          foundGroupId = t.waveGetParam(soundId, D.DIMUSE_P_GROUP); // Check the groupId of this sound
        }

        if (foundGroupId == D.DIMUSE_GROUP_SPEECH) {
          // Remember: when a speech file stops playing this block stops
          // being executed, so musicTargetVolume returns back to its original value
          factor = t._isEarlyDiMUSE ? 82 : 80;
          musicTargetVolume = Math.trunc((musicTargetVolume * factor) / 128);
          break;
        }
      }

      musicEffVol = t._groupsHandler.setGroupVol(D.DIMUSE_GROUP_MUSICEFF, -1); // MUSIC EFFECTIVE VOLUME GROUP (used for gain reduction)
      musicVol = t._groupsHandler.setGroupVol(D.DIMUSE_GROUP_MUSIC, -1); // MUSIC VOLUME SUBGROUP (keeps track of original music volume)

      if (musicEffVol < musicTargetVolume) { // If there is gain reduction already going on...
        tempEffVol = musicEffVol + 3;
        if (tempEffVol < musicTargetVolume) {
          if (musicVol <= tempEffVol) {
            musicVol = tempEffVol;
          }
        } else if (musicVol <= musicTargetVolume) { // Bring up the music volume immediately when speech stops playing
          musicVol = musicTargetVolume;
        }
        t._groupsHandler.setGroupVol(D.DIMUSE_GROUP_MUSICEFF, musicVol);
      } else if (musicEffVol > musicTargetVolume) {
        // Bring music volume down to target volume with a -18 (or -6 for FT & DIG demo) step
        // if there's speech playing or else, just cap it to the target if it's out of range
        step = t._isEarlyDiMUSE ? 6 : 18;
        tempVol = musicEffVol - step;
        if (tempVol <= musicTargetVolume) {
          if (musicVol >= musicTargetVolume) {
            musicVol = musicTargetVolume;
          }
        } else {
          if (musicVol >= tempVol) {
            musicVol = tempVol;
          }
        }
        t._groupsHandler.setGroupVol(D.DIMUSE_GROUP_MUSICEFF, musicVol);
      }

    } while (t._cmdsRunning10HzCount >= D.DIMUSE_TIMER_GAIN_RED_RATE_USEC);
  };

  P.setPriority = function(soundId, priority) {
    this.diMUSESetParam(soundId, D.DIMUSE_P_PRIORITY, priority);
  };

  P.setVolume = function(soundId, volume) {
    this.diMUSESetParam(soundId, D.DIMUSE_P_VOLUME, volume);
    if (soundId == D.kTalkSoundID)
      this._currentSpeechVolume = volume;
  };

  P.setPan = function(soundId, pan) {
    this.diMUSESetParam(soundId, D.DIMUSE_P_PAN, pan);
    if (soundId == D.kTalkSoundID)
      this._currentSpeechPan = pan;
  };

  P.setFrequency = function(soundId, frequency) {
    this.diMUSESetParam(soundId, D.DIMUSE_P_TRANSPOSE, frequency);
    if (soundId == D.kTalkSoundID)
      this._currentSpeechFrequency = frequency;
  };

  P.getCurSpeechVolume = function() {
    return this._currentSpeechVolume;
  };

  P.getCurSpeechPan = function() {
    return this._currentSpeechPan;
  };

  P.getCurSpeechFrequency = function() {
    return this._currentSpeechFrequency;
  };

  P.flushTracks = function() {
    this._filesHandler.flushSounds();
  };

  // This is used in order to avoid crash everything
  // if a compressed audio resource file is found
  P.disableEngine = function() {
    this._isEngineDisabled = true;
  };

  P.isEngineDisabled = function() {
    return this._isEngineDisabled;
  };

  P.stopSMUSHAudio = function() {
    var t = this;
    if (!t.isFTSoundEngine()) {
      if (t._vm._game == "dig") {
        var foundSoundId, out = {};
        foundSoundId = t.diMUSEGetNextSound(0);
        while (foundSoundId) {
          if (t.diMUSEGetParam(foundSoundId, D.DIMUSE_P_SND_HAS_STREAM)) {
            t.diMUSEQueryStream(foundSoundId, out);

            // Here, the original engine for DIG explicitly asks for "bufSize == 193900";
            // since this works half of the time in ScummVM (because of how we handle sound buffers),
            // we do the check but we alternatively check for the SMUSH channel soundId, so to cover the
            // remaining cases. This fixes instances in which exiting from a cutscene leaves both
            // DiMUSE streams locked, with speech consequently unable to play and a "WARNING: three
            // streams in use" message from streamerProcessStreams()
            if (out.bufSize == 193900 || foundSoundId == D.DIMUSE_SMUSH_SOUNDID + D.DIMUSE_BUFFER_SFX)
              t.diMUSEStopSound(foundSoundId);
          }

          foundSoundId = t.diMUSEGetNextSound(foundSoundId);
        }
      }

      t.diMUSESetSequence(0);
    }
  };

  P.isFTSoundEngine = function() {
    return this._isEarlyDiMUSE;
  };

  P.getCurMusicPosInMs = function() {
    var soundId, curSoundId;

    curSoundId = 0;
    soundId = 0;
    while (1) {
      curSoundId = this.diMUSEGetNextSound(curSoundId);
      if (!curSoundId)
        break;

      if (this.diMUSEGetParam(curSoundId, D.DIMUSE_P_SND_HAS_STREAM) && this.diMUSEGetParam(curSoundId, D.DIMUSE_P_STREAM_BUFID) == D.DIMUSE_BUFFER_MUSIC) {
        soundId = curSoundId;
        return this.diMUSEGetParam(soundId, D.DIMUSE_P_SND_POS_IN_MS);
      }
    }

    return this.diMUSEGetParam(soundId, D.DIMUSE_P_SND_POS_IN_MS);
  };

  P.getCurVoiceLipSyncWidth = function() {
    var out = {};
    this.getSpeechLipSyncInfo(out);
    return out.width;
  };

  P.getCurVoiceLipSyncHeight = function() {
    var out = {};
    this.getSpeechLipSyncInfo(out);
    return out.height;
  };

  P.getCurMusicLipSyncWidth = function(syncId) {
    var out = {};
    this.getMusicLipSyncInfo(syncId, out);
    return out.width;
  };

  P.getCurMusicLipSyncHeight = function(syncId) {
    var out = {};
    this.getMusicLipSyncInfo(syncId, out);
    return out.height;
  };

  // getSpeechLipSyncInfo(int32 &width, int32 &height): sets out.width, out.height
  P.getSpeechLipSyncInfo = function(out) {
    var curSpeechPosInMs;

    out.width = 0;
    out.height = 0;

    if (this.diMUSEGetParam(D.kTalkSoundID, D.DIMUSE_P_SND_TRACK_NUM) > 0) {
      curSpeechPosInMs = this.diMUSEGetParam(D.kTalkSoundID, D.DIMUSE_P_SND_POS_IN_MS);
      this.diMUSELipSync(D.kTalkSoundID, 0, this._vm.scummVar("sync") + curSpeechPosInMs + 50, out);
    }
  };

  // getMusicLipSyncInfo(int syncId, int32 &width, int32 &height): sets out.width, out.height
  P.getMusicLipSyncInfo = function(syncId, out) {
    var soundId;
    var speechSoundId;
    var curSpeechPosInMs;

    soundId = 0;
    speechSoundId = 0;
    out.width = 0;
    out.height = 0;
    while (1) {
      soundId = this.diMUSEGetNextSound(soundId);
      if (!soundId)
        break;
      if (this.diMUSEGetParam(soundId, D.DIMUSE_P_SND_HAS_STREAM)) {
        if (this.diMUSEGetParam(soundId, D.DIMUSE_P_STREAM_BUFID) == D.DIMUSE_BUFFER_MUSIC) {
          speechSoundId = soundId;
          break;
        }
      }
    }

    if (speechSoundId) {
      curSpeechPosInMs = this.diMUSEGetParam(speechSoundId, D.DIMUSE_P_SND_POS_IN_MS);
      this.diMUSELipSync(speechSoundId, syncId, this._vm.scummVar("sync") + curSpeechPosInMs + 50, out);
    }
  };

  P.getSoundElapsedTimeInMs = function(soundId) {
    if (this.diMUSEGetParam(soundId, D.DIMUSE_P_SND_HAS_STREAM)) {
      return this.diMUSEGetParam(soundId, D.DIMUSE_P_SND_POS_IN_MS);
    }
    return 0;
  };

  P.pause = function(p) {
    if (p) {
      this.diMUSEPause();
    } else {
      this.diMUSEResume();
    }
  };

  // setAudioNames(int32 num, char *names): names is a JS array of the ANAM strings
  P.setAudioNames = function(num, names) {
    this._numAudioNames = num;
    this._audioNames = names;
  };

  P.getSoundIdByName = function(soundName) {
    if (soundName && soundName.length) {
      for (var r = 0; r < this._numAudioNames; r++) {
        if (soundName === this._audioNames[r]) {
          return r;
        }
      }
    }

    return 0;
  };

  P.setSmushPlayer = function(splayer) {
    this._splayer = splayer;
    // Perform a first-time volume update for both SMUSH and iMUSE
    this.diMUSESetMusicGroupVol(CLIP(Math.trunc(this._mixer.getVolumeForSoundType(D.kMusicSoundType) / 2), 0, 127));
    this.diMUSESetVoiceGroupVol(CLIP(Math.trunc(this._mixer.getVolumeForSoundType(D.kSpeechSoundType) / 2), 0, 127));
    this.diMUSESetSFXGroupVol(CLIP(Math.trunc(this._mixer.getVolumeForSoundType(D.kSFXSoundType) / 2), 0, 127));
  };

  P.receiveAudioFromSMUSH = function(srcBuf, inFrameCount, feedSize, mixBufStartIndex, volume, pan, is11025Hz) {
    this._internalMixer.mix(srcBuf, inFrameCount, 8, 1, feedSize, mixBufStartIndex, volume, pan, is11025Hz);
  };

  P.floodMusicBuffer = function() {
    while (!this.isMusicStreamIdle()) {
      this.diMUSEProcessStreams();
    }
  };

  P.fillStreamsWhileMusicCritical = function(fillTimesAfter) {
    if (!this.isFTSoundEngine()) {
      while (this.isMusicCritical()) {
        this.diMUSEProcessStreams();
      }
    }

    for (var i = 0; i < fillTimesAfter; i++) {
      this.diMUSEProcessStreams();
    }
  };

  P.isMusicStreamIdle = function() {
    var out = {};
    var bufInfo = this._filesHandler.getBufInfo(D.DIMUSE_BUFFER_MUSIC);

    if (!this.queryNextSoundFile(out))
      return true;
    return (out.paused > 0) || (out.bufSize - bufInfo.loadSize < out.freeSpace);
  };

  P.isMusicCritical = function() {
    var out = {};

    if (!this.queryNextSoundFile(out))
      return false;
    return (out.paused == 0) && out.freeSpace <= out.criticalSize;
  };

  // queryNextSoundFile(int32 &bufSize, int32 &criticalSize, int32 &freeSpace, int &paused):
  // sets out.bufSize, out.criticalSize, out.freeSpace, out.paused
  P.queryNextSoundFile = function(out) {
    var soundId;
    if (this.isFTSoundEngine()) {
      soundId = this.diMUSEQueryStream(0, out);
      if (soundId) {
        while (out.freeSpace >= out.criticalSize) {
          soundId = this.diMUSEQueryStream(soundId, out);
          if (!soundId)
            return false;
        }
        return true;
      }
    } else {
      soundId = this.diMUSEGetNextSound(0);
      while (soundId) {
        if (this.diMUSEGetParam(soundId, D.DIMUSE_P_SND_HAS_STREAM) &&
          (this.diMUSEGetParam(soundId, D.DIMUSE_P_GROUP) == D.DIMUSE_GROUP_MUSIC || this.diMUSEGetParam(soundId, D.DIMUSE_P_GROUP) == D.DIMUSE_GROUP_MUSICEFF)) {
          this.diMUSEQueryStream(soundId, out);
          return true;
        }
        soundId = this.diMUSEGetNextSound(soundId);
      }
    }
    return false;
  };

  P.getSampleRate = function() {
    return this._internalSampleRate;
  };

  P.getFeedSize = function() {
    return this._internalFeedSize;
  };

  P.parseScriptCmds = function(cmd, soundId, sub_cmd, d, e, f, g, h, i, j, k, l, m, n, o, p) {
    var t = this;
    var b = soundId;
    var c = sub_cmd;
    var id;
    var volume = b;
    switch (cmd) {
    case D.DIMUSE_C_KLUDGE_SET_STATE:
      t.diMUSESetState(soundId);
      break;
    case D.DIMUSE_C_KLUDGE_SET_SEQUENCE:
      t.diMUSESetSequence(soundId);
      break;
    case D.DIMUSE_C_KLUDGE_SET_CUE_POINT:
      t.diMUSESetCuePoint(soundId);
      break;
    case D.DIMUSE_C_KLUDGE_SET_ATTRIBUTE:
      t.diMUSESetAttribute(b, c);
      break;
    case D.DIMUSE_C_KLUDGE_SET_SFX_VOLUME:
      // (!_vm->isUsingOriginalGUI(), always so here)
      volume = CLIP(Math.trunc(t._mixer.getVolumeForSoundType(D.kSFXSoundType) / 2), 0, 127);

      t.diMUSESetSFXGroupVol(volume);
      break;
    case D.DIMUSE_C_KLUDGE_SET_VOICE_VOLUME:
      volume = CLIP(Math.trunc(t._mixer.getVolumeForSoundType(D.kSpeechSoundType) / 2), 0, 127);

      t.diMUSESetVoiceGroupVol(volume);
      break;
    case D.DIMUSE_C_KLUDGE_SET_MUSIC_VOLUME:
      volume = CLIP(Math.trunc(t._mixer.getVolumeForSoundType(D.kMusicSoundType) / 2), 0, 127);

      t.diMUSESetMusicGroupVol(volume);
      break;
    case D.DIMUSE_C_KLUDGE_STOP_ALL_SNDS:
    case D.DIMUSE_C_KLUDGE_SET_PARAM:
    case D.DIMUSE_C_KLUDGE_FADE_PARAM:
      t.cmdsHandleCmd(cmd, null, soundId, sub_cmd, d, e, f, g, h, i, j, k, l, m, n, o);
      break;
    case D.DIMUSE_C_KLUDGE_START_STREAM:
      if (t._vm._game == "ft") {
        id = t.getSoundIdByName("kstand");
        t._filesHandler.openSound(id);
      } else if (t._vm._game == "dig" && t._vm._demo) {
        // Special opcode used in place of the first setState instruction
        t._filesHandler.openSound(soundId);
        t.diMUSEStartStream(soundId, 126, D.DIMUSE_BUFFER_MUSIC);
      }

      break;
    case D.DIMUSE_C_KLUDGE_SWITCH_STREAM:
      if (t._vm._game == "dig" && t._vm._demo) {
        t._filesHandler.openSound(c);
        t.diMUSESwitchStreamCrossfade(soundId, c, t._ftCrossfadeBuffer, t._ftCrossfadeBuffer.length, 0);
        t._filesHandler.closeSound(soundId);
      }
      break;
    default:
      log("iMUSE Digital: IMuseDigital::parseScriptCmds(): WARNING: unhandled command " + cmd);
    }
  };

  P.diMUSETerminate = function() {
    if (this._scriptInitializedFlag) {
      this.diMUSEStopAllSounds();
      this._filesHandler.closeAllSounds();
    }

    return 0;
  };

  P.diMUSEInitialize = function() {
    return this.cmdsHandleCmd(D.DIMUSE_C_INIT);
  };

  P.diMUSEPause = function() {
    return this.cmdsHandleCmd(D.DIMUSE_C_PAUSE);
  };

  P.diMUSEResume = function() {
    return this.cmdsHandleCmd(D.DIMUSE_C_RESUME);
  };

  P.diMUSESaveLoad = function(ser) {
    this.cmdsSaveLoad(ser);
  };

  P.diMUSESetGroupVol = function(groupId, volume) {
    return this.cmdsHandleCmd(D.DIMUSE_C_SET_GRP_VOL, null, groupId, volume);
  };

  P.diMUSEStartSound = function(soundId, priority) {
    return this.cmdsHandleCmd(D.DIMUSE_C_START_SND, null, soundId, priority);
  };

  P.diMUSEStopSound = function(soundId) {
    return this.cmdsHandleCmd(D.DIMUSE_C_STOP_SND, null, soundId);
  };

  P.diMUSEStopAllSounds = function() {
    return this.cmdsHandleCmd(D.DIMUSE_C_STOP_ALL_SNDS);
  };

  P.diMUSEGetNextSound = function(soundId) {
    return this.cmdsHandleCmd(D.DIMUSE_C_GET_NEXT_SND, null, soundId);
  };

  P.diMUSESetParam = function(soundId, paramId, value) {
    return this.cmdsHandleCmd(D.DIMUSE_C_SET_PARAM, null, soundId, paramId, value);
  };

  P.diMUSEGetParam = function(soundId, paramId) {
    return this.cmdsHandleCmd(D.DIMUSE_C_GET_PARAM, null, soundId, paramId);
  };

  P.diMUSEFadeParam = function(soundId, opcode, destValue, fadeLength) {
    return this.cmdsHandleCmd(D.DIMUSE_C_FADE_PARAM, null, soundId, opcode, destValue, fadeLength);
  };

  P.diMUSESetHook = function(soundId, hookId) {
    return this.cmdsHandleCmd(D.DIMUSE_C_SET_HOOK, null, soundId, hookId);
  };

  P.diMUSESetTrigger = function(soundId, marker, opcode, d, e, f, g, h, i, j, k, l, m, n) {
    if (d === undefined) d = -1;
    if (e === undefined) e = -1;
    if (f === undefined) f = -1;
    if (g === undefined) g = -1;
    if (h === undefined) h = -1;
    if (i === undefined) i = -1;
    if (j === undefined) j = -1;
    if (k === undefined) k = -1;
    if (l === undefined) l = -1;
    if (m === undefined) m = -1;
    if (n === undefined) n = -1;
    return this.cmdsHandleCmd(D.DIMUSE_C_SET_TRIGGER, null, soundId, marker, opcode, d, e, f, g, h, i, j, k, l, m, n);
  };

  P.diMUSEStartStream = function(soundId, priority, bufferId) {
    return this.cmdsHandleCmd(D.DIMUSE_C_START_STREAM, null, soundId, priority, bufferId);
  };

  // diMUSESwitchStream(int oldSoundId, int newSoundId, int fadeDelay, int fadeSyncFlag2, int fadeSyncFlag1)
  P.diMUSESwitchStream = function(oldSoundId, newSoundId, fadeDelay, fadeSyncFlag2, fadeSyncFlag1) {
    return this.cmdsHandleCmd(D.DIMUSE_C_SWITCH_STREAM, null, oldSoundId, newSoundId, fadeDelay, fadeSyncFlag2, fadeSyncFlag1);
  };

  // diMUSESwitchStream(int oldSoundId, int newSoundId, uint8 *crossfadeBuffer, int crossfadeBufferSize, int vocLoopFlag)
  // Variation for FT and DIG demo
  P.diMUSESwitchStreamCrossfade = function(oldSoundId, newSoundId, crossfadeBuffer, crossfadeBufferSize, vocLoopFlag) {
    return this.cmdsHandleCmd(D.DIMUSE_C_SWITCH_STREAM, crossfadeBuffer, oldSoundId, newSoundId, -1, crossfadeBufferSize, vocLoopFlag);
  };

  P.diMUSEProcessStreams = function() {
    return this.cmdsHandleCmd(D.DIMUSE_C_PROCESS_STREAMS);
  };

  // diMUSEQueryStream(int soundId, int32 &bufSize, int32 &criticalSize, int32 &freeSpace, int &paused)
  P.diMUSEQueryStream = function(soundId, out) {
    return this.waveQueryStream(soundId, out);
  };

  P.diMUSEFeedStream = function(soundId, srcBuf, sizeToFeed, paused) {
    return this.cmdsHandleCmd(D.DIMUSE_C_FEED_STREAM, srcBuf, soundId, -1, sizeToFeed, paused);
  };

  // diMUSELipSync(int soundId, int syncId, int msPos, int32 &width, int32 &height)
  P.diMUSELipSync = function(soundId, syncId, msPos, out) {
    return this.waveLipSync(soundId, syncId, msPos, out);
  };

  // (_vm->isUsingOriginalGUI() is false here, so these read ScummVM's mixer)
  P.diMUSEGetMusicGroupVol = function() {
    return Math.trunc(this._mixer.getVolumeForSoundType(D.kMusicSoundType) / 2);
  };

  P.diMUSEGetSFXGroupVol = function() {
    return Math.trunc(this._mixer.getVolumeForSoundType(D.kSFXSoundType) / 2);
  };

  P.diMUSEGetVoiceGroupVol = function() {
    return Math.trunc(this._mixer.getVolumeForSoundType(D.kSpeechSoundType) / 2);
  };

  P.diMUSESetMusicGroupVol = function(volume) {
    if (this._isEarlyDiMUSE && this._splayer)
      this._splayer.setGroupVolume(GRP_BKGMUS, volume);
    return this.diMUSESetGroupVol(D.DIMUSE_GROUP_MUSIC, volume);
  };

  P.diMUSESetSFXGroupVol = function(volume) {
    if (this._isEarlyDiMUSE && this._splayer)
      this._splayer.setGroupVolume(GRP_SFX, volume);
    return this.diMUSESetGroupVol(D.DIMUSE_GROUP_SFX, volume);
  };

  P.diMUSESetVoiceGroupVol = function(volume) {
    if (this._isEarlyDiMUSE && this._splayer)
      this._splayer.setGroupVolume(GRP_SPEECH, volume);
    return this.diMUSESetGroupVol(D.DIMUSE_GROUP_SPEECH, volume);
  };

  P.diMUSEUpdateGroupVolumes = function() {
    this.waveUpdateGroupVolumes();
  };

  P.diMUSEInitializeScript = function() {
    return this.scriptParse(D.DIMUSE_C_SCRIPT_INIT, -1, -1);
  };

  P.diMUSERefreshScript = function() {
    this.scriptParse(D.DIMUSE_C_SCRIPT_REFRESH, -1, -1);
  };

  P.diMUSESetState = function(soundId) {
    return this.scriptParse(D.DIMUSE_C_SCRIPT_SET_STATE, soundId, -1);
  };

  P.diMUSESetSequence = function(soundId) {
    return this.scriptParse(D.DIMUSE_C_SCRIPT_SET_SEQUENCE, soundId, -1);
  };

  P.diMUSESetCuePoint = function(cueId) {
    return this.scriptParse(D.DIMUSE_C_SCRIPT_CUE_POINT, cueId, -1);
  };

  P.diMUSESetAttribute = function(attrIndex, attrVal) {
    return this.scriptParse(D.DIMUSE_C_SCRIPT_SET_ATTRIBUTE, attrIndex, attrVal);
  };

  P.diMUSEEnableSpooledMusic = function() {
    this._spooledMusicEnabled = true;
  };

  P.diMUSEDisableSpooledMusic = function() {
    this._spooledMusicEnabled = true;
    this.diMUSESetState(0);
    this.diMUSESetSequence(0);
    this._spooledMusicEnabled = false;
  };

  // (The debugger's listStates, listSeqs, listCues, listTracks and
  // listGroups are not ported.)
})();
