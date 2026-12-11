#!/usr/bin/env node
/**
 * Checks the courses driven the other way (RacingReversedCourse), run from the repository root:
 *
 *   node bench/reverseCourses.js
 *
 * For each course, normal then reversed:
 * - every start place (the solo one and the 8 of the multiplayer grid, for each car) has its 4 wheel probes on the
 *   road and faces the road's direction;
 * - from the solo place, the reference physics (RacingCarPhysics) driven by its back-on-track autopilot along the
 *   course's racing line runs 3 laps: each lap meets the first checkpoint, then the second, then the line; the car is
 *   never seen going the wrong way once moving; the lap takes about as long as the normal one.
 * The pits are kept closed (no free box): the reversed pits come later. Exits with 1 on a failure.
 */

const fs   = require('fs');
const path = require('path');
const vm   = require('vm');

const WEBSITE_DIR = path.resolve(__dirname, '..', 'website');
const SOURCES     = ['js/racing/game/racingCourseCollision.js', 'js/racing/game/racingCarPhysics.js', 'js/racing/game/racingReversedCourse.js'];
const CLASSES     = ['RacingCourseCollision', 'RacingCarPhysics', 'RacingReversedCourse'];
const DATA        = 'assets/virtual_racing/';
const COURSES     = ['big_forest', 'bay_bridge', 'acropolis', 'highland', 'sand_park'];
const CARS        = ['formula', 'stock', 'prototype'];
const DRIVER_CAR  = 'formula';
// The solo place: the Time Attack's (race group, place 0), the pole of the multiplayer grid at Big Forest (user decision:
// no more pit start).
const POLE_COURSES = ['big_forest'];
const LAPS         = 3;
const TICK_LIMIT   = 20000;
// The autopilot, as the original's back on track: the throttle open, the car driven to its line.
const AUTOPILOT_TICKS = 40;
const THROTTLE_OPEN   = 0x100;
// Moving, once the start is behind: no wrong way after these ticks.
const SETTLE_TICKS = 40;
// A reversed lap takes within this share of the normal one.
const LAP_SHARE   = 0.05;
const ROAD_CODE   = 2;
const TURN        = 65536;
const HALF_TURN   = 32768;
const QUARTER     = 0x4000;

class ReverseCoursesBench {
    constructor() {
        const ctx = vm.createContext({console, Math, Object, Array, Number, Error, JSON, Map, Set});
        for (const file of SOURCES) {
            vm.runInContext(fs.readFileSync(path.join(WEBSITE_DIR, file), 'utf8'), ctx, {filename: file});
        }
        for (const name of CLASSES) {
            this[name] = vm.runInContext(name, ctx);
        }
        const read     = (file) => JSON.parse(fs.readFileSync(path.join(WEBSITE_DIR, DATA, file), 'utf8'));
        this._physics  = read('physics.json');
        this._race     = read('race.json');
        this._grids    = read('multiplayer_grids.json');
        this._courses  = Object.fromEntries(COURSES.map((code) => [code, read('courses/' + code + '.json')]));
        this._failures = 0;
    }

    run() {
        COURSES.forEach((code, index) => {
            const normal = this._variant(code, index, false);
            const reverse = this._variant(code, index, true);
            this._places(code, normal);
            this._places(code, reverse);
            const normalLap  = this._drive(code, normal);
            const reverseLap = this._drive(code, reverse);
            if ((normalLap !== null) && (reverseLap !== null)) {
                this._check(code + ' reversed: lap of ' + reverseLap + ' ticks against ' + normalLap, (Math.abs(reverseLap - normalLap) <= (normalLap * LAP_SHARE)));
            }
        });
        console.log('reverse courses: ' + ((this._failures === 0) ? 'all checks passed' : (this._failures + ' failure(s)')));
        process.exitCode = ((this._failures === 0) ? 0 : 1);
    }

    // The course as the physics reads it, and its start places by car (solo, then the 8 of the grid).
    _variant(code, index, reverse) {
        const race      = this._race.courses[code];
        const normal    = new this.RacingCourseCollision(this._courses[code].collision);
        const collision = (reverse ? new this.RacingCourseCollision(this.RacingReversedCourse.collision(this._courses[code].collision, race)) : normal);
        const course    = {index: index, collision: collision, ...(reverse ? this.RacingReversedCourse.race(race) : race), pit: {boxes: []}};
        const turn      = (reverse ? this.RacingReversedCourse.placer(race, normal) : ((place) => place));
        const places    = Object.fromEntries(CARS.map((car) => {
            const grid = this._grids.grids[code][car];
            const solo = (POLE_COURSES.includes(code) ? grid[0] : this._race.startGrids[car].race[index][0]);

            return [car, [solo, ...grid].map(turn)];
        }));

        return {name: (code + (reverse ? ' reversed' : '')), course: course, places: places};
    }

    _places(code, variant) {
        for (const car of CARS) {
            variant.places[car].forEach((place, n) => {
                const physics = this._car(variant, car, place);
                const label   = (variant.name + ' ' + car + ' place ' + ((n === 0) ? 'solo' : n));
                this._check(label + ': wheels on the road ' + JSON.stringify(physics.probeCodes), physics.probeCodes.every((probe) => (probe === ROAD_CODE)));
                const gap = Math.abs(((((physics.heading - physics.roadHeading) % TURN) + TURN + HALF_TURN) % TURN) - HALF_TURN);
                this._check(label + ': facing the road (' + gap + ')', (gap < QUARTER));
            });
        }
    }

    _car(variant, car, place) {
        const physics = new this.RacingCarPhysics(this._physics, car, false, variant.course);
        physics.place(...place);
        if (physics.progress > this.RacingCarPhysics.LINE_GAP) {
            physics.startBehindLine();
        }

        return physics;
    }

    // Laps from the solo place: the ticks of the second lap, or null on a failure.
    _drive(code, variant) {
        const physics = this._car(variant, DRIVER_CAR, variant.places[DRIVER_CAR][0]);
        physics.laps              = (LAPS + 1);
        physics.drivenBackOnTrack = true;
        physics.freePitBox        = -1;
        const input   = {accelerate: true, brake: false, gearUp: false, gearDown: false, steer: 0};
        const marks   = [];
        const lapAt   = [];
        let wrongWays = 0;
        for (let tick = 0; (tick < TICK_LIMIT) && (lapAt.length < LAPS); tick++) {
            physics.backOnTrack  = AUTOPILOT_TICKS;
            physics.throttleGate = THROTTLE_OPEN;
            physics.events       = [];
            physics.tick(input);
            if ((tick > SETTLE_TICKS) && (physics.wrongWay !== 0)) {
                wrongWays++;
            }
            for (const event of physics.events) {
                if (event.type === 'checkpoint') {
                    marks.push(event.checkpoint);
                } else if (event.type === 'lap') {
                    marks.push('L');
                    lapAt.push(tick);
                }
            }
        }
        this._check(variant.name + ': ' + LAPS + ' laps driven (' + lapAt.length + ')', (lapAt.length === LAPS));
        this._check(variant.name + ': checkpoints then line each lap ' + marks.join(''), (marks.join('') === '12L'.repeat(LAPS)));
        this._check(variant.name + ': never the wrong way (' + wrongWays + ' ticks)', (wrongWays === 0));

        return ((lapAt.length === LAPS) ? (lapAt[2] - lapAt[1]) : null);
    }

    _check(label, ok) {
        if (!ok) {
            this._failures++;
        }
        console.log('  ' + (ok ? 'ok  ' : 'FAIL') + ' ' + label);
    }
}

new ReverseCoursesBench().run();
