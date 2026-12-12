/**
 * What a device hears of the race: the engine note of the viewed car (RacingEngineSound), the other players' engines
 * and noises from where their cars are (RacingCarSounds, in a race of several players), the race's voices and music
 * (racingSound) for the viewed car only. Paused with the race, lowered under the results' music.
 */
class RacingRaceAudio {
    /**
     * @param {string}  car         - the car code of the race
     * @param {boolean} multiplayer - the other cars are heard
     */
    constructor(car, multiplayer) {
        const engine = racingSound.getEngine();
        const voiced = ((engine !== null) && racingSound.hasEngineVoice());

        this._engineSound = null;
        this._carSounds   = null;
        if (voiced) {
            this._engineSound = new RacingEngineSound(engine, car);
        }
        // The other cars' noises play without the engine voice.
        if (multiplayer && (engine !== null)) {
            this._carSounds = new RacingCarSounds(((voiced) ? engine : null), car);
        }
    }

    /**
     * @param {number}         ticks - time elapsed, in original ticks
     * @param {RacingCarState} state - the viewed car's
     */
    updateViewed(ticks, state) {
        if (this._engineSound !== null) {
            this._engineSound.update(ticks, state.rpm, state.isInTunnel());
        }
    }

    /**
     * @param {number}   ticks
     * @param {object[]} others - the other cars in camera space (RacingCarSounds.update)
     */
    updateOthers(ticks, others) {
        if (this._carSounds !== null) {
            this._carSounds.update(ticks, others);
        }
    }

    // A wheel gun's burst of the crew working on the viewed car, on its own channel.
    playWrench(voice) {
        racingSound.send(RacingRaceControl.SOUND_WRENCH, voice);
    }

    playViewed(command) {
        racingSound.send(command);
    }

    /**
     * @param {int}      playerId
     * @param {string}   command
     * @param {function(): number[]} cameraSpace - where the car is, [right, up, ahead] metres, asked only when heard
     */
    playOther(playerId, command, cameraSpace) {
        if ((this._carSounds !== null) && RacingRaceAudio.CAR_SOUNDS.includes(command)) {
            this._carSounds.play(playerId, command, cameraSpace());
        }
    }

    // The pause silences every voice ($8507), the engines with them.
    setPaused(paused) {
        racingSound.setPaused(paused);
        if (this._engineSound !== null) {
            this._engineSound.setRunning(!paused);
        }
        if (this._carSounds !== null) {
            this._carSounds.setRunning(!paused);
        }
    }

    // The results' music over the engines, lowered (user decision: the original stops every voice, $F3).
    showResults() {
        if (this._engineSound !== null) {
            this._engineSound.setLevelShare(RacingRaceAudio.RESULTS_ENGINE_SHARE);
        }
        if (this._carSounds !== null) {
            this._carSounds.setLevelShare(RacingRaceAudio.RESULTS_ENGINE_SHARE);
        }
        racingSound.stopAll().send(RacingRaceAudio.JINGLE_RESULTS);
    }

    teardown() {
        if (this._engineSound !== null) {
            this._engineSound.destroy();
            this._engineSound = null;
        }
        if (this._carSounds !== null) {
            this._carSounds.destroy();
            this._carSounds = null;
        }
        racingSound.stopAll();
    }
}

RacingRaceAudio.JINGLE_RESULTS       = '8E';
RacingRaceAudio.RESULTS_ENGINE_SHARE = 0.5;
// The noises of a car, heard from the other players' cars too; the race's voices and music are each player's own.
RacingRaceAudio.CAR_SOUNDS           = [
    RacingCarPhysics.SOUND_CRASH, RacingCarPhysics.SOUND_SKID, RacingCarPhysics.SOUND_SPIN, RacingCarPhysics.SOUND_WHEELSPIN,
    RacingCarPhysics.SOUND_WALL, RacingCarPhysics.SOUND_SPARKS, RacingCarPhysics.SOUND_CONTACT, RacingCarPhysics.SOUND_SQUEAL,
    RacingCarPhysics.SOUND_SQUEAL_CUT, RacingCarPhysics.SOUND_GRASS
];
