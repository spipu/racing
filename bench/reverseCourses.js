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
 * On the courses with pits, from the pit lane before its band (normal: the lane's section before the line; reversed: the
 * lane's end past the line), the car is driven into its box (stopped exactly on it, facing the box's heading), worked
 * 120 ticks as the original, given back facing that heading, and then runs to the line, never the wrong way. For the
 * laps above, the pits are kept closed (no free box). Exits with 1 on a failure.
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
const PIT_COURSES = ['big_forest', 'acropolis', 'highland'];
const PIT_TICKS   = 4000;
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
            if (PIT_COURSES.includes(code)) {
                this._pitStop(normal);
                this._pitStop(reverse);
            }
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
        const reversed  = (reverse ? this.RacingReversedCourse.of(code, index, this._courses[code], this._race, this._grids) : null);
        const course    = {
            index:     index,
            collision: collision,
            ...(reverse ? reversed.race.courses[code] : race),
            pit:       this.RacingCarPhysics.coursePit((reverse ? reversed.race : this._race), code)
        };
        const turn      = (reverse ? this.RacingReversedCourse.placer(race, normal) : ((place) => place));
        const places    = Object.fromEntries(CARS.map((car) => {
            const grid = this._grids.grids[code][car];
            const solo = (POLE_COURSES.includes(code) ? grid[0] : this._race.startGrids[car].race[index][0]);

            return [car, [solo, ...grid].map(turn)];
        }));

        return {name: (code + (reverse ? ' reversed' : '')), course: course, places: places, reverse: reverse, race: race};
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
                if (event.type === this.RacingCarPhysics.EVENT_CHECKPOINT) {
                    marks.push(event.checkpoint);
                } else if (event.type === this.RacingCarPhysics.EVENT_LAP) {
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

    // From the pit lane before its band into the box, the work, back on the track to the line.
    _pitStop(variant) {
        const race    = variant.race;
        const last    = this.RacingReversedCourse.lastProgress(race);
        const lanes   = this.RacingReversedCourse.LANES;
        let end       = 0;
        while (race.crashSections[((end + 1) * lanes) + 1] !== race.crashSections[(end + 1) * lanes]) {
            end++;
        }
        // The normal pit lane: its point before the line, driven to +z; the reversed one: its end past the line, to -z.
        const from    = (variant.reverse ? race.pitPath[end] : race.pitPath[last - 1]);
        const toward  = (variant.reverse ? race.pitPath[end - 1] : race.pitPath[last]);
        const heading = Math.round((Math.atan2(-(toward[0] - from[0]), (toward[1] - from[1])) * TURN) / (2 * Math.PI));
        const physics = new this.RacingCarPhysics(this._physics, DRIVER_CAR, false, variant.course);
        physics.place(from[0], (variant.course.collision.heightAt(from[0], from[1], 0) ?? 0), from[1], heading);
        physics.drivenBackOnTrack = true;
        const input = {accelerate: true, brake: false, gearUp: false, gearDown: false, steer: 0};
        const box   = variant.course.pit.box;
        let stopped = null;
        let left    = null;
        let wrong   = 0;
        let lineAt  = null;
        for (let tick = 0; (tick < PIT_TICKS) && (lineAt === null); tick++) {
            physics.backOnTrack  = AUTOPILOT_TICKS;
            physics.throttleGate = THROTTLE_OPEN;
            physics.events       = [];
            const state          = physics.pitState;
            physics.tick(input);
            if ((stopped === null) && (physics.pitState === this.RacingCarPhysics.PIT_WORK)) {
                stopped = {x: physics.x, z: physics.z, heading: physics.heading};
            }
            if ((left === null) && (state !== this.RacingCarPhysics.PIT_FREE) && (physics.pitState === this.RacingCarPhysics.PIT_FREE)) {
                left = {tick: tick, heading: physics.heading};
            }
            if ((left !== null) && (tick > (left.tick + SETTLE_TICKS)) && (physics.wrongWay !== 0)) {
                wrong++;
            }
            if ((left !== null) && physics.events.some((event) => (event.type === this.RacingCarPhysics.EVENT_LAP))) {
                lineAt = tick;
            }
        }
        const name = (variant.name + ' pit stop');
        this._check(name + ': stopped on the box ' + JSON.stringify(stopped) + ' ' + JSON.stringify(box), ((stopped !== null) && (stopped.x === box[0]) && (stopped.z === box[1])));
        this._check(name + ': facing the box\'s heading ' + variant.course.pit.heading, ((stopped !== null) && (stopped.heading === variant.course.pit.heading)));
        this._check(name + ': given back facing it', ((left !== null) && (left.heading === variant.course.pit.heading)));
        this._check(name + ': then to the line (' + lineAt + '), never the wrong way (' + wrong + ' ticks)', ((lineAt !== null) && (wrong === 0)));
    }

    _check(label, ok) {
        if (!ok) {
            this._failures++;
        }
        console.log('  ' + (ok ? 'ok  ' : 'FAIL') + ' ' + label);
    }
}

new ReverseCoursesBench().run();
