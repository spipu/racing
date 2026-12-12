/**
 * The crews of the pit boxes of a race (RacingPitBoxes: a second box in a race of several players): each works on the
 * car whose stop at its box started last, while the original shows it ($C026 not -1) for that car stopped at that box,
 * its wheels and bursts as its clips go; away, it is back to its first pose. The bursts of one frame make one sound
 * (the mechanics in step would add up), told for the viewed car only (setOnWrench).
 */
class RacingPitCrews {
    /**
     * @param {object[]}             boxes     - RacingPitBoxes.of
     * @param {RacingModelConverter} converter
     * @param {RacingWheelModels}    wheels
     * @param {object}               pit       - race.json pit
     * @param {object}               car       - entry of cars.json cars
     * @param {number}               carScale  - metres per car model unit
     * @param {boolean}              mirror
     * @param {RacingPlayer}         viewed
     */
    constructor(boxes, converter, wheels, pit, car, carScale, mirror, viewed) {
        this._viewed   = viewed;
        this._onWrench = () => {};
        this._boxes    = boxes.map((box, index) => ({
            index:    index,
            crew:     new RacingPitCrew(RacingCatalog.ASSETS, converter, wheels, pit, car, box.base, carScale, mirror),
            player:   viewed,
            schedule: null,     // of a passage started this step, until the car is placed
            voice:    null,     // of its gun's burst this frame
        }));
        this._crews    = this._boxes.map((box) => box.crew);
    }

    /**
     * @param {function(int): RacingCarView} carOf - the view of a player's car
     */
    bind(carOf) {
        for (const box of this._boxes) {
            box.crew.bind()
                .setOnWheel((wheel, off) => carOf(box.player.getId()).setWheelOff(wheel, off))
                .setOnWrench((mechanic) => {
                    box.voice ??= (RacingPitCrews.CREW_VOICE + mechanic);
                });
        }

        return this;
    }

    /**
     * @param {function(string)} callback - a wheel gun's burst at the viewed car's box: its sound channel
     */
    setOnWrench(callback) {
        this._onWrench = callback;

        return this;
    }

    /**
     * A passage of the crew at the box of the car's stop, started with the cars placed next (start).
     *
     * @param {RacingPlayer}          player
     * @param {RacingPitCrewSchedule} schedule
     */
    crewStarted(player, schedule) {
        const box    = this._boxes[player.getCarState().pitBox];
        box.schedule = schedule;
        box.player   = player;
    }

    /**
     * @param {number}             ticks
     * @param {RacingPlayerRoster} roster
     */
    update(ticks, roster) {
        for (const box of this._boxes) {
            const state = box.player.getCarState();
            const shown = ((roster.getById(box.player.getId()) !== null) && (state.pitCrewFrame >= 0) && (state.pitBox === box.index));
            if (!shown && box.crew.isStarted()) {
                box.crew.reset();
            }
            box.voice = null;
            box.crew.show(shown).update(ticks);
            if ((box.voice !== null) && (box.player === this._viewed)) {
                this._onWrench(box.voice);
            }
        }
    }

    /**
     * The passages started this step, on the cars' wheels as just placed.
     *
     * @param {function(int): RacingCarView} carOf
     */
    start(carOf) {
        for (const box of this._boxes) {
            if (box.schedule === null) {
                continue;
            }
            const car = carOf(box.player.getId());
            box.crew.start(box.schedule, RacingPitCrews.WHEELS.map((wheel) => car.hubMatrix(wheel, Mat4.create())));
            box.schedule = null;
        }
    }

    /**
     * @returns {RacingPitCrew[]} the crews, one a box (their instances to draw change every frame)
     */
    getCrews() {
        return this._crews;
    }
}

// The car's wheels (RacingCarView.setWheelOff), and the sound channel of a mechanic's wheel gun ('crew0').
RacingPitCrews.WHEELS     = [0, 1, 2, 3];
RacingPitCrews.CREW_VOICE = 'crew';
