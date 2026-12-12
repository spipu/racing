/**
 * One player of the race: the car the simulation drives for it and its race (physics, RacingRaceControl, only on the
 * device that simulates the race), and what every device shows of them, whoever writes it: the display of its race
 * (RacingRaceView) and the drawable state of its car (RacingCarState).
 */
class RacingPlayer {
    /**
     * @param {int} id - its slot, unique within the race, stable for its whole length
     */
    constructor(id) {
        this._id          = id;
        this._physics     = null;
        this._raceControl = null;
        this._race        = null;
        this._carState    = new RacingCarState();
    }

    getId() {
        return this._id;
    }

    /**
     * Its car takes its place in the race.
     *
     * @param {RacingCarPhysics|null}  physics     - null where the race is not simulated
     * @param {RacingRaceControl|null} raceControl - null where the race is not simulated
     * @param {RacingRaceView}         race        - the display of its race, captured from raceControl or replicated
     */
    enterRace(physics, raceControl, race) {
        this._physics     = physics;
        this._raceControl = raceControl;
        this._race        = race;

        return this;
    }

    // Its car leaves the track.
    leaveRace() {
        this._physics     = null;
        this._raceControl = null;
        this._race        = null;

        return this;
    }

    /**
     * @returns {RacingCarPhysics|null} null before the race, or where the race is not simulated
     */
    getPhysics() {
        return this._physics;
    }

    /**
     * @returns {RacingRaceControl|null} its race, null before the race, or where the race is not simulated
     */
    getRaceControl() {
        return this._raceControl;
    }

    /**
     * @returns {RacingRaceView|null} the display of its race (start signs, lights, times, messages, blinds), null off
     *          the track
     */
    getRace() {
        return this._race;
    }

    /**
     * @returns {RacingCarState} what the presentation draws and plays of the car, whoever writes it
     */
    getCarState() {
        return this._carState;
    }
}

// The main's own player: slot 1, and the whole roster of a race alone.
RacingPlayer.MAIN_ID = 1;
