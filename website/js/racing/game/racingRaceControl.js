/**
 * The Time Attack race of the original around the car's physics, at its 20 Hz
 * ticks (race.md):
 *   - the opening (21 ticks, the car still), then the start: on Big Forest
 *     "PIT START" over the mechanics (60 ticks), "3", "2", "1" (20 ticks each,
 *     voices $C0-$C2), "GO!" ($C3, 60 ticks); elsewhere the "READY" lights,
 *     red after 21 ticks (beep $A6), green 21 ticks later = the start ($A7),
 *     gone 41 ticks later ($9EC0, $3D5A); a race of several players starts as
 *     the 2 players VS mode on every course: "3" two ticks after the opening,
 *     "2", "1", "GO!" 21 ticks apart, its own jingle ($98, $3E58-$3F2A);
 *   - the lap and race times from the start, a lap taken off by the time
 *     past the line ($B2E4), the lap message (LAP TIME, BEST LAP of the race,
 *     FASTEST LAP over the record: 80 ticks blinking 4 on / 4 off, $34E8), the
 *     split at the checkpoints against the record's ($825C), REVERSE ($C312),
 *     PIT WORK during a stop;
 *   - the finish after the last lap: the car drives itself, the results come
 *     51 ticks after the line, over the race that goes on (user decision: the
 *     original closes the blinds after 40 ticks, $476A); the laps and
 *     checkpoints after the line count no more.
 * The display reads the state; the sounds go to a callback (command ids).
 */
class RacingRaceControl {
    /**
     * @param {RacingCarPhysics} physics
     * @param {object} course - race.json course (records, lineCorrection, checkpointCorrections)
     * @param {{lapMs: number, checkpointsMs: (number|null)[]}|null} record - the record of the course and car, null
     *        before any lap: the first lap makes it
     * @param {string} start - START_PIT (the original's Big Forest, in the pit box with the mechanics: the race bench
     *        only, the game starts on the grid), START_LIGHTS, START_TWO_PLAYERS
     * @param {string[]} lapJingles - music command of the lap done, by laps done ($8989EE)
     * @param {string[]} checkpointJingles - music command after a checkpoint, by laps done ($8256, mode Virtua Racing)
     */
    constructor(physics, course, record, start, lapJingles, checkpointJingles) {
        this._physics           = physics;
        this._course            = course;
        this._sequence          = RacingRaceControl.SEQUENCES[start];
        this._pitStart          = (start === RacingRaceControl.START_PIT);
        this._lapJingles        = lapJingles;
        this._checkpointJingles = checkpointJingles;
        this._onSound           = () => {};
        this._onFinish          = () => {};
        this._onRecord          = () => {};
        this._splitAgainst      = null;     // pass → the race time of the car ahead there; null: against the record
        this._crewSoundsByClips = false;

        // The race, read by the simulation and captured into RacingRaceView.
        this.record       = ((record === null) ? null : {lapMs: record.lapMs, checkpointsMs: record.checkpointsMs.slice()});
        this.newRecord    = false;
        this.laps         = physics.laps;
        this.lapTimes     = [];
        this.bestLapMs    = null;
        this.lapMs        = 0;              // $C806, from the start
        this.started      = false;
        this.finished     = false;
        this.stopped      = false;          // a race of several players ended before this car's last lap: unclassified
        this.resultsDue   = false;          // the results of this car's race are shown (its finish 51 ticks behind)
        this.place        = 0;              // in a race of several players, 1 = leading (RacingSimulation)
        this.passesMs     = [];             // race time at each checkpoint passed, by pass (lap × 2 + checkpoint − 1)
        // Display: start (SIGN_*), lights of the READY gantry (LIGHTS_*), messages.
        this.startSign    = null;
        this.lights       = null;
        this.pitStartSign = false;          // $FF6990, blinking from the end of the opening to GO
        this.message      = null;           // {kind: MESSAGE_*, ms, shown}
        this.split        = null;           // {ms (signed gap), shown}
        this.reverse      = false;
        this.pitWork      = false;
        this.blinds       = 1;              // share of the screen closed by the blinds (opening, finish)
        this.crewRunning  = false;          // the start crew plays its animation

        this._sounds       = [];           // {tick, command}: sounds the race sends some ticks later
        this._ticks        = 0;            // ticks of the race, whole ones counted at their end
        this._tickCount    = 0;            // whole ticks ended
        this._step         = RacingRaceControl.STEP_INTRO;
        this._stepTicks    = 0;            // $C8AA of the step
        this._blink        = 0;            // $C8AA as the blinking reads it
        this._blinkRestart = false;        // a message shown at the end of the tick blinks from it, shown first
        this._crewTicks    = 0;            // +$B0 of the start crew
        this._inPit        = false;        // in a pit stop at the end of the tick before
        this._messageTimer = null;         // the message shown, with its ticks: message is what of it shows
        this._splitTimer   = null;         // the split shown, with its ticks: split is what of it shows
        this._splitsMs     = [null, null]; // $C270 / $C274 of the lap
        this._finishTick   = null;         // the tick the last lap ends
        physics.mode = RacingCarPhysics.MODE_INTRO;
        if (this._pitStart) {
            physics.pitCrewFrame = 0;
        } else if (start === RacingRaceControl.START_LIGHTS) {
            this.startSign = RacingRaceControl.SIGN_READY;
            this.lights    = RacingRaceControl.LIGHTS_OFF;
        }
    }

    /**
     * The game's mechanics send their own wheel gun bursts (RacingPitCrew): none sent by the frame of the original
     * ($3D28), which the bench keeps.
     *
     * @param {boolean} byClips
     */
    setCrewSoundsByClips(byClips) {
        this._crewSoundsByClips = byClips;

        return this;
    }

    setOnSound(callback) {
        this._onSound = callback;

        return this;
    }

    // A new record of the lap, as soon as it is done: {lapMs, checkpointsMs}.
    setOnRecord(callback) {
        this._onRecord = callback;

        return this;
    }

    /**
     * A race of several players compares the split with the car just ahead at the same pass, as the 2 players VS mode
     * with the other player ($8418, user decision); the record is left out of it.
     *
     * @param {function(int): (number|null)} source - pass → the race time of the car ahead there, null when it has not
     *                                                 passed it or none leads this car
     */
    setSplitAgainst(source) {
        this._splitAgainst = source;

        return this;
    }

    setOnFinish(callback) {
        this._onFinish = callback;

        return this;
    }

    /**
     * After the physics step of a frame: the time, the race events, the ticks ended in the frame.
     *
     * @param {number} ticks - time elapsed, in original ticks
     */
    update(ticks) {
        if (this.started && !this.finished) {
            this.lapMs += (ticks * RacingUnits.TICK_MS);
        }
        // The events of the physics end the first tick ending in the frame.
        for (const event of this._physics.events) {
            this._event(event, (this._tickCount + 1));
        }
        this._physics.events.length = 0;
        const end = (this._ticks + ticks);
        while (RacingUnits.wholeTicks(this._ticks) < RacingUnits.wholeTicks(end)) {
            this._ticks = (RacingUnits.wholeTicks(this._ticks) + 1);
            this._tick();
        }
        this._ticks = end;
        this._blinds();

        return this;
    }

    // --- A tick ---

    _tick() {
        this._tickCount++;
        this._stepTicks++;
        this._blink = ((this._blinkRestart) ? 0 : (this._blink + 1));
        this._blinkRestart = false;
        const physics = this._physics;
        this._start();
        this.reverse = ((physics.wrongWay !== 0) && !this.finished);
        // $ACC0 runs before the pit entry of the tick: PIT WORK shows from the next one, blinking from the entry.
        const inPit = ((physics.pitState === RacingCarPhysics.PIT_DRIVEN) || (physics.pitState === RacingCarPhysics.PIT_WORK));
        if (inPit && !this._inPit) {
            this._blink = 0;
        }
        this.pitWork = (inPit && this._inPit);
        this._inPit  = inPit;
        // $3D28 / $3D34: the mechanics' wrench every tick their frame is 4 or 22, at the start and at a pit stop.
        if (!this._crewSoundsByClips && RacingRaceControl.CREW_WRENCH_FRAMES.includes(physics.pitCrewFrame)) {
            this._onSound(RacingRaceControl.SOUND_WRENCH);
        }
        this._messages();
        this._delayedSounds();
        if ((this._finishTick !== null) && ((this._tickCount - this._finishTick) === RacingRaceControl.RESULTS_TICKS)) {
            this.resultsDue = true;
            this._onFinish(this.result());
        }
    }

    // After the opening of 20 ticks ($6A3A): the countdown ($9EC0: Big Forest, several players) or the lights ($3D5A).
    _start() {
        if (RacingRaceControl.LIGHTS_STEPS.includes(this._step)) {
            this._lightsStep(this._stepTicks);
            return;
        }
        this._countdownStep(this._stepTicks);
    }

    // The opening, then "3", "2", "1", "GO!" (from the pit box, or as the 2 players VS mode).
    _countdownStep(ticks) {
        const physics = this._physics;
        switch (this._step) {
            case RacingRaceControl.STEP_INTRO:
                if (ticks >= RacingRaceControl.INTRO_TICKS) {
                    physics.mode = RacingCarPhysics.MODE_GRID;
                    this._next(this._sequence.firstStep);
                    this.pitStartSign = this._pitStart;
                    if (this._pitStart) {
                        this._crew();
                    }
                }
                break;
            case RacingRaceControl.STEP_PIT_START:
                this._crew();
                if (ticks >= RacingRaceControl.PIT_START_TICKS) {
                    this._count(RacingRaceControl.SIGN_THREE, RacingRaceControl.STEP_THREE, RacingRaceControl.SOUND_THREE);
                }
                break;
            case RacingRaceControl.STEP_TWO_PLAYERS:
                if (ticks >= RacingRaceControl.TWO_PLAYERS_SETUP) {
                    this._count(RacingRaceControl.SIGN_THREE, RacingRaceControl.STEP_THREE, RacingRaceControl.SOUND_THREE);
                }
                break;
            case RacingRaceControl.STEP_THREE:
            case RacingRaceControl.STEP_TWO:
            case RacingRaceControl.STEP_ONE:
                this._crew();
                if (ticks >= this._sequence.countTicks) {
                    if (this._step === RacingRaceControl.STEP_THREE) {
                        this._count(RacingRaceControl.SIGN_TWO, RacingRaceControl.STEP_TWO, RacingRaceControl.SOUND_TWO);
                    } else if (this._step === RacingRaceControl.STEP_TWO) {
                        this._count(RacingRaceControl.SIGN_ONE, RacingRaceControl.STEP_ONE, RacingRaceControl.SOUND_ONE);
                    } else {
                        this._count(RacingRaceControl.SIGN_GO, RacingRaceControl.STEP_GO, RacingRaceControl.SOUND_GO);
                        this.pitStartSign = false;
                        this._go();
                    }
                }
                break;
            case RacingRaceControl.STEP_GO:
                this._crew();
                if (ticks >= this._sequence.goTicks) {
                    // $A04E: the crew goes.
                    if (this._pitStart) {
                        physics.pitCrewFrame = -1;
                        this.crewRunning     = false;
                    }
                    this.startSign = null;
                    this._next(RacingRaceControl.STEP_RACE);
                }
                break;
            default:
                break;
        }
    }

    // The READY gantry: its red row, then its green row = the start.
    _lightsStep(ticks) {
        switch (this._step) {
            case RacingRaceControl.STEP_LIGHTS:
                if (ticks >= RacingRaceControl.RED_TICKS) {
                    this.lights = RacingRaceControl.LIGHTS_RED;
                    this._onSound(RacingRaceControl.SOUND_BEEP_LOW);
                    this._next(RacingRaceControl.STEP_RED);
                }
                break;
            case RacingRaceControl.STEP_RED:
                if (ticks >= RacingRaceControl.GREEN_TICKS) {
                    this.lights = RacingRaceControl.LIGHTS_GREEN;
                    this._onSound(RacingRaceControl.SOUND_BEEP_HIGH);
                    this._go();
                    this._next(RacingRaceControl.STEP_GREEN);
                }
                break;
            case RacingRaceControl.STEP_GREEN:
                if (ticks >= RacingRaceControl.LIGHTS_GONE_TICKS) {
                    this.lights    = null;
                    this.startSign = null;
                    this._next(RacingRaceControl.STEP_RACE);
                }
                break;
            default:
                break;
        }
    }

    _next(step) {
        this._step      = step;
        this._stepTicks = 0;
        this._blink     = 0;
    }

    _count(sign, step, sound) {
        this.startSign = sign;
        this._onSound(sound);
        this._next(step);
    }

    // $9FBC / $3DD4: the race starts ($C30E bit 4), the car goes from the next tick.
    _go() {
        this._physics.raceFlags |= RacingCarPhysics.RACE_STARTED;
        this.started  = true;
        this._later(this._tickCount, this._sequence.jingleTicks, this._sequence.jingle);
    }

    // $A034: the crew of the pit start, frame = ticks x 7 / 30 from the last tick of the opening.
    _crew() {
        if (!this._pitStart) {
            return;
        }
        this._physics.pitCrewFrame = RacingCarPhysics.crewFrame(this._crewTicks);
        this._crewTicks++;
        this.crewRunning = true;
    }

    // --- Laps ---

    _event(event, tick) {
        if (this.finished) {
            return;
        }
        if (event.type === RacingCarPhysics.EVENT_LAP) {
            this._lap(event, tick);
        } else if (event.type === RacingCarPhysics.EVENT_CHECKPOINT) {
            this._checkpoint(event.checkpoint);
        }
    }

    // The race time at the pass against the car ahead's, when it passed there already.
    _splitAhead(pass, raceMs) {
        this.passesMs[pass] = raceMs;
        const aheadMs = this._splitAgainst(pass);
        if ((this._messageTimer !== null) || (aheadMs === null)) {
            return;
        }
        this._splitTimer = {ms: (raceMs - aheadMs), ticks: 0};
        this._blinkRestart = true;
    }

    // $34E8 state 4 / $B2E4: the lap time less the time past the line, against the best lap of the race and the record.
    _lap(event, tick) {
        // Whole milliseconds: the time is summed by shares of ticks.
        const lapMs = Math.max(0, Math.round(this.lapMs - this._lineCorrection(this._course.lineCorrection)));
        this.lapTimes.push(lapMs);
        this.lapMs = 0;
        let kind = RacingRaceControl.MESSAGE_LAP_TIME;
        if ((this.bestLapMs === null) || (lapMs < this.bestLapMs)) {
            this.bestLapMs = lapMs;
            kind = RacingRaceControl.MESSAGE_BEST_LAP;
            if ((this.record === null) || (lapMs < this.record.lapMs)) {
                kind = RacingRaceControl.MESSAGE_FASTEST_LAP;
                this.newRecord = true;
                this.record = {lapMs: lapMs, checkpointsMs: this._splitsMs.slice()};
                this._onRecord(this.record);
            }
        }
        this._splitsMs = [null, null];
        if (event.finished) {
            this.finished    = true;
            this._finishTick = tick;
        }
        // $34E8 state 36: the jingle of the lap at the end of the first blink of its message (the second when the voice
        // of the last lap plays first), $97 for a new record; none after the finish nor through the pit lane.
        if (!event.throughPits && !event.finished) {
            const jingles = this._lapJingles;
            const command = ((kind === RacingRaceControl.MESSAGE_FASTEST_LAP) ? RacingRaceControl.JINGLE_RECORD : jingles[Math.min(event.lap, (jingles.length - 1))]);
            this._later(tick, ((event.lap === (this.laps - 1)) ? RacingRaceControl.LAST_LAP_JINGLE_TICKS : RacingRaceControl.LAP_JINGLE_TICKS), command);
        }
        // Through the pit lane $C04E is left at 0 and counts down past it: the message blinks until the arrival in the box
        // sets it to 0 again ($A972).
        this._messageTimer = {kind: kind, ms: lapMs, ticks: 0, frozen: event.finished, untilBox: (event.throughPits && !event.finished)};
        this._splitTimer   = null;
        this._blinkRestart = true;
    }

    // A sound some ticks after the tick it is decided in.
    _later(tick, ticks, command) {
        if (command !== undefined) {
            this._sounds.push({tick: (tick + ticks), command: command});
        }
    }

    _delayedSounds() {
        for (const sound of this._sounds) {
            if (sound.tick === this._tickCount) {
                this._onSound(sound.command);
            }
        }
        this._sounds = this._sounds.filter((sound) => (sound.tick > this._tickCount));
    }

    // $825C: the lap time at a checkpoint (less its correction) against the record's, unless a lap message shows.
    // The music of the mode Virtua Racing at once (user request, Time Attack has none; the original plays it 20 ticks
    // after its voice $BF, left out), by laps done, unless a lap message shows ($81D8).
    _checkpoint(checkpoint) {
        const jingles = this._checkpointJingles;
        if (this._messageTimer === null) {
            this._onSound(jingles[Math.min(this._physics.lap, (jingles.length - 1))]);
        }
        const ms = Math.max(0, Math.round(this.lapMs - this._lineCorrection(this._course.checkpointCorrections[checkpoint - 1])));
        this._splitsMs[checkpoint - 1] = ms;
        if (this._splitAgainst !== null) {
            this._splitAhead(((this.lapTimes.length * RacingRaceControl.CHECKPOINTS) + (checkpoint - 1)), (RacingRaceControl.raceMs(this) + ms));
            return;
        }
        const recordMs = ((this.record === null) ? null : this.record.checkpointsMs[checkpoint - 1]);
        if ((this._messageTimer !== null) || (recordMs === null)) {
            return;
        }
        this._splitTimer = {ms: (ms - recordMs), ticks: 0};
        this._blinkRestart = true;
    }

    // $B2E4 / $B386: the time the car took past the point ((K + +$E2) x 800 / +$06 ms, at most 50).
    _lineCorrection(base) {
        const physics = this._physics;
        const past    = (base + physics.roadAlong);
        if ((past < 0) || (physics.speed <= 0)) {
            return 0;
        }

        return Math.min(RacingRaceControl.LINE_CORRECTION_MAX, Math.trunc((past * RacingRaceControl.LINE_CORRECTION_FACTOR) / physics.speed));
    }

    // 80 ticks blinking 4 on / 4 off, shown first; the finish freezes the last lap message.
    _messages() {
        const on = ((this._blink & RacingRaceControl.BLINK_BIT) === 0);
        const age = (item) => {
            if (item === null) {
                return null;
            }
            item.ticks++;
            if (item.untilBox === true) {
                return ((this._physics.pitState === RacingCarPhysics.PIT_WORK) ? null : item);
            }

            return ((item.ticks > RacingRaceControl.MESSAGE_TICKS) ? null : item);
        };
        if ((this._messageTimer !== null) && !this._messageTimer.frozen) {
            this._messageTimer = age(this._messageTimer);
        }
        this._splitTimer = age(this._splitTimer);
        this.message = ((this._messageTimer === null) ? null : {kind: this._messageTimer.kind, ms: this._messageTimer.ms, shown: (this._messageTimer.frozen || on)});
        this.split   = ((this._splitTimer === null) ? null : {ms: this._splitTimer.ms, shown: on});
    }

    // The blinds of the opening by eighths a tick ($B684, $B6D0) from tick 3; in between two ticks, the share goes from
    // one step to the next.
    _blinds() {
        this.blinds = this._blindsShare(RacingRaceControl.BLINDS_OPENING, (this._ticks - RacingRaceControl.BLINDS_OPEN_FIRST));
    }

    _blindsShare(steps, at) {
        const last  = (steps.length - 1);
        const index = Math.min(last, Math.max(0, at));
        const first = Math.floor(index);
        const next  = Math.min(last, (first + 1));

        return ((steps[first] + ((steps[next] - steps[first]) * (index - first))) / RacingRaceControl.BLINDS_EIGHTHS);
    }

    /**
     * @returns {boolean} the blinking signs (PIT START, GO!, REVERSE, PIT WORK) shown now: 4 ticks on, 4 off
     */
    isBlinkOn(firstOn) {
        const on = ((this._blink & RacingRaceControl.BLINK_BIT) === 0);

        return ((firstOn) ? on : !on);
    }

    /**
     * A race of several players is over before this car's last lap (30 s after the first finish): the car drives
     * itself as after the finish, its laps count no more, its results come as after a finish.
     */
    stop() {
        if (this.finished) {
            return;
        }
        this.finished    = true;
        this.stopped     = true;
        this._finishTick = this._tickCount;
        this._physics.endRace();
    }

    /**
     * The record this car races against, known once the race is built (a sub's device sends its own).
     *
     * @param {{lapMs: number, checkpointsMs: (number|null)[]}} record
     */
    setRecord(record) {
        this.record = {lapMs: record.lapMs, checkpointsMs: record.checkpointsMs.slice()};
    }

    /**
     * @returns {int} the counter the blinking reads (RacingRaceView replicates it)
     */
    getBlink() {
        return this._blink;
    }

    /**
     * @param {object} race - RacingRaceControl or RacingRaceView
     * @returns {number} the time of its laps done
     */
    static raceMs(race) {
        let ms = 0;
        for (const lapMs of race.lapTimes) {
            ms += lapMs;
        }

        return ms;
    }

    /**
     * @returns {{raceMs: number, lapsMs: number[], bestLapMs: number, record: object, newRecord: boolean, classified: boolean}}
     */
    result() {
        return {
            raceMs:     RacingRaceControl.raceMs(this),
            lapsMs:     this.lapTimes.slice(),
            bestLapMs:  this.bestLapMs,
            record:     this.record,
            newRecord:  this.newRecord,
            classified: !this.stopped
        };
    }
}

// Checkpoints of a lap ($C270 / $C274).
RacingRaceControl.CHECKPOINTS            = 2;
RacingRaceControl.STEP_INTRO             = 0;
RacingRaceControl.STEP_PIT_START         = 8;
RacingRaceControl.STEP_THREE             = 12;
RacingRaceControl.STEP_TWO               = 16;
RacingRaceControl.STEP_ONE               = 20;
RacingRaceControl.STEP_GO                = 24;
RacingRaceControl.STEP_LIGHTS            = 36;
RacingRaceControl.STEP_RED               = 40;
RacingRaceControl.STEP_GREEN             = 44;
RacingRaceControl.STEP_TWO_PLAYERS       = 48;
RacingRaceControl.STEP_RACE              = 28;
RacingRaceControl.LIGHTS_STEPS           = [RacingRaceControl.STEP_LIGHTS, RacingRaceControl.STEP_RED, RacingRaceControl.STEP_GREEN];
RacingRaceControl.INTRO_TICKS            = 21;
RacingRaceControl.PIT_START_TICKS        = 60;
// Several players: the step $3E58 a tick, then "3" ($3E64).
RacingRaceControl.TWO_PLAYERS_SETUP      = 2;
// The lights after the opening: red at tick 42, green at 63, gone at 104 ($3D9A, then > 20, > 20, > 40).
RacingRaceControl.RED_TICKS              = 21;
RacingRaceControl.GREEN_TICKS            = 21;
RacingRaceControl.LIGHTS_GONE_TICKS      = 41;
RacingRaceControl.MESSAGE_TICKS          = 80;
RacingRaceControl.BLINK_BIT              = 4;
RacingRaceControl.BLINDS_OPEN_FIRST      = 3;
RacingRaceControl.BLINDS_EIGHTHS         = 8;
// Eighths of the screen closed, a step a tick: masks FF FE FD FC FB FA F9 F8 F8 80.
RacingRaceControl.BLINDS_OPENING         = [8, 7, 6, 5, 4, 3, 2, 1, 1, 0];
// The 40 ticks of the finish drive and the 10 of the blinds closing ($476A).
RacingRaceControl.RESULTS_TICKS          = 51;
RacingRaceControl.LAP_JINGLE_TICKS          = 7;
RacingRaceControl.LAST_LAP_JINGLE_TICKS     = 15;
RacingRaceControl.LINE_CORRECTION_MAX    = 50;
RacingRaceControl.LINE_CORRECTION_FACTOR = 800;
// The countdown's signs and the sound command of each.
RacingRaceControl.SIGN_THREE             = 3;
RacingRaceControl.SIGN_TWO               = 2;
RacingRaceControl.SIGN_ONE               = 1;
RacingRaceControl.SIGN_GO                = 'go';
RacingRaceControl.SOUND_THREE            = 'C0';
RacingRaceControl.SOUND_TWO              = 'C1';
RacingRaceControl.SOUND_ONE              = 'C2';
RacingRaceControl.SOUND_GO               = 'C3';
// The message of a lap done: its time, a best lap of the race, a record of the course (the HUD's hud.message.<kind>).
RacingRaceControl.MESSAGE_LAP_TIME       = 'lapTime';
RacingRaceControl.MESSAGE_BEST_LAP       = 'bestLap';
RacingRaceControl.MESSAGE_FASTEST_LAP    = 'fastestLap';
// The READY gantry: red top row, then green bottom row = the start.
RacingRaceControl.LIGHTS_OFF             = 0;
RacingRaceControl.LIGHTS_RED             = 1;
RacingRaceControl.LIGHTS_GREEN           = 2;
RacingRaceControl.SIGN_READY             = 'ready';
RacingRaceControl.SOUND_BEEP_LOW         = 'A6';
RacingRaceControl.SOUND_WRENCH           = 'BA';
RacingRaceControl.CREW_WRENCH_FRAMES     = [4, 22];
RacingRaceControl.SOUND_BEEP_HIGH        = 'A7';
RacingRaceControl.START_PIT              = 'pit';
RacingRaceControl.START_LIGHTS           = 'lights';
RacingRaceControl.START_TWO_PLAYERS      = 'twoPlayers';
// The start sequence of each kind: its first step after the opening, the ticks between "3", "2", "1" and "GO!"
// ($9F4A tests BLT 20, $3E7E BLE 20), the ticks "GO!" shows ($9FF4 BLT 60, $3F16 BLE 60), its jingle and the ticks after
// the start it plays ($9FBC, $3E08, $3EF6; the Time Attack's chains the DAC $C6).
RacingRaceControl.SEQUENCES = {
    [RacingRaceControl.START_PIT]:         {firstStep: RacingRaceControl.STEP_PIT_START,   countTicks: 20, goTicks: 60, jingle: '93', jingleTicks: 5},
    [RacingRaceControl.START_LIGHTS]:      {firstStep: RacingRaceControl.STEP_LIGHTS,      countTicks: 20, goTicks: 60, jingle: '93', jingleTicks: 10},
    [RacingRaceControl.START_TWO_PLAYERS]: {firstStep: RacingRaceControl.STEP_TWO_PLAYERS, countTicks: 21, goTicks: 61, jingle: '98', jingleTicks: 5},
};
RacingRaceControl.JINGLE_RECORD          = '97';
