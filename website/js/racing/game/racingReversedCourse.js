/**
 * A course driven the other way, built at load from the data of the normal one (user decision: no data of its own,
 * a fix of the normal course holds for its reverse). The physics reads it as any course:
 *
 * - the track's sections 0..last (progress = section) are numbered from the line the other way (last - section), the
 *   other lanes keep their numbers; the progress of every section is counted the other way (last - progress), the line
 *   staying where it is: crossed the other way, it is still the jump of the progress from last to 0;
 * - the road heading of every collision polygon turns half round; the two checkpoints swap (surface $80 / $C0);
 * - the road point of a track section is the start of the section in its own direction: the next one's point;
 * - the paths (racePath, pitPath, by progress) and the sections of each lane by progress (crashSections) are read
 *   backwards from the line;
 * - the line and checkpoint corrections measure from the road point the other way;
 * - Bay Bridge's special cases (bridge progress ranges, tunnel section) follow the numbering;
 * - the pits are driven the other way: the band across the pit lane that starts a stop (surface $0D) moves to the
 *   other end of the lane, its last section after the line in the normal direction; a car stops in its box facing -z
 *   (pit.heading), its second box on the other side of the first;
 * - a start place keeps its distance to the line along the track, in the reverse direction, and its place across the
 *   road between its edges (the racing line wanders across the road: an offset from it could fall off the road),
 *   facing the reverse road.
 *
 * Unchanged: the geometry, the heights, the surfaces and the lanes of the polygons.
 */
class RacingReversedCourse {
    /**
     * The data of a race on a course driven the other way: the course file with its reversed collision, race.json with
     * the reversed course and the reversed Time Attack place of each car (the race grid's first, the only one read),
     * the reversed multiplayer grids of the course.
     *
     * @param {string} code      - the course's
     * @param {int}    index     - the course's, in the start grids
     * @param {object} file      - courses/<code>.json
     * @param {object} race      - race.json
     * @param {object} grids     - multiplayer_grids.json
     * @returns {{course: object, race: object, grids: object}} new objects (the loaded ones untouched)
     */
    static of(code, index, file, race, grids) {
        const normal    = race.courses[code];
        const collision = new RacingCourseCollision(file.collision);
        const place     = RacingReversedCourse.placer(normal, collision);

        return {
            course: {...file, collision: RacingReversedCourse.collision(file.collision, normal)},
            race:   {
                ...race,
                pit:        {...race.pit, heading: RacingReversedCourse.PIT_HEADING},
                courses:    {...race.courses, [code]: RacingReversedCourse.race(normal)},
                startGrids: Object.fromEntries(Object.entries(race.startGrids).map(([car, groups]) => [car, {
                    ...groups,
                    race: groups.race.map((places, courseIndex) => ((courseIndex === index) ? [place(places[0])] : places))
                }]))
            },
            grids:  {
                ...grids,
                grids: {...grids.grids, [code]: Object.fromEntries(Object.entries(grids.grids[code]).map(([car, places]) => [car, places.map(place)]))}
            }
        };
    }

    /**
     * @param {object} race - race.json course: sectionBytes, sectionPairs, crashSections, racePath, pitPath,
     *                        lineCorrection, checkpointCorrections
     * @returns {object} its reverse, a new object (the normal one untouched)
     */
    static race(race) {
        const last     = RacingReversedCourse.lastProgress(race);
        const sections = race.sectionBytes.length;
        const reversed = {...race};

        reversed.sectionBytes = new Array(sections);
        reversed.sectionPairs = new Array(sections);
        for (let section = 0; section < sections; section++) {
            const into = RacingReversedCourse.section(section, last);
            reversed.sectionBytes[into] = (last - race.sectionBytes[section]);
            reversed.sectionPairs[into] = race.sectionPairs[(section <= last) ? ((section + 1) % (last + 1)) : section];
        }
        reversed.crashSections = race.crashSections.map((unused, index) => {
            const lane     = (index % RacingReversedCourse.LANES);
            const progress = RacingReversedCourse._normalProgress((index - lane) / RacingReversedCourse.LANES, last);

            return RacingReversedCourse.section(race.crashSections[(progress * RacingReversedCourse.LANES) + lane], last);
        });
        reversed.racePath              = RacingReversedCourse._path(race.racePath, last);
        reversed.pitPath               = RacingReversedCourse._path(race.pitPath, last);
        reversed.lineCorrection        = -race.lineCorrection;
        reversed.checkpointCorrections = [-race.checkpointCorrections[1], -race.checkpointCorrections[0]];
        const bridge = RacingCarPhysics.BRIDGE;
        reversed.bridge = {
            wall:          [(last - bridge.wall[1]), (last - bridge.wall[0])],
            crash:         [(last - bridge.crash[1]), (last - bridge.crash[0])],
            tunnelSection: RacingReversedCourse.section(bridge.tunnelSection, last)
        };

        return reversed;
    }

    /**
     * @param {{gridSize: int, layers: {cells: int[], records: (int[][]|null)[]}[]}} collision - courses/<c>.json collision
     * @param {object} race - race.json course (normal)
     * @returns {object} its reverse, new records and polygons (the normal ones untouched)
     */
    static collision(collision, race) {
        const last = RacingReversedCourse.lastProgress(race);
        const band = (RacingReversedCourse._hasPitBand(collision) ? RacingReversedCourse._pitLaneEnd(race, last) : null);

        return {
            ...collision,
            layers: collision.layers.map((layer) => ({
                ...layer,
                records: layer.records.map((record) => ((record === null) ? null : record.map((polygon) => RacingReversedCourse._polygon(polygon, last, band))))
            }))
        };
    }

    /**
     * Moves the start places of the normal course to the reverse: the same distance to the line along the track, in
     * the reverse direction, the same place across the road between its edges, facing the reverse road, on the road's
     * height.
     *
     * @param {object}                race      - race.json course (normal)
     * @param {RacingCourseCollision} collision - the normal course's
     * @returns {function(number[]): number[]} [x, height, z, heading] (entity units, 1/65536 turn) to its reverse
     */
    static placer(race, collision) {
        const track = RacingReversedCourse._track(race.racePath.slice(0, (RacingReversedCourse.lastProgress(race) + 1)));

        return (place) => RacingReversedCourse._place(place, track, collision);
    }

    static _place(place, track, collision) {
        const onPath = RacingReversedCourse._project(track, place[0], place[2]);
        const along  = ((onPath.along > (track.length / 2)) ? (onPath.along - track.length) : onPath.along);
        const from   = RacingReversedCourse._road(collision, onPath);
        const target = RacingReversedCourse._pointAt(track, -along);
        const to     = RacingReversedCourse._road(collision, target);
        const across = (to.middle + (((onPath.side - from.middle) / from.half) * to.half));
        const x      = Math.round(target.x - (across * target.dz));
        const z      = Math.round(target.z + (across * target.dx));
        const height = (collision.heightAt(x, z, 0) ?? place[1]);

        return [x, height, z, RacingReversedCourse._heading(-target.dx, -target.dz)];
    }

    /**
     * @param {object} race - race.json course
     * @returns {int} the progress of the track's last section (its paths hold 2 more points past it)
     */
    static lastProgress(race) {
        return (race.racePath.length - 1 - RacingCarPhysics.PATH_AHEAD);
    }

    /**
     * @param {int} section
     * @param {int} last    - lastProgress
     * @returns {int} the number of a section in the reverse course: the track's from the line the other way
     */
    static section(section, last) {
        return ((section <= last) ? (last - section) : section);
    }

    // The normal progress of a reverse one, past the line the other way.
    static _normalProgress(progress, last) {
        const lap = (last + 1);

        return ((((last - progress) % lap) + lap) % lap);
    }

    // A path by progress read from the line the other way: the start of each reverse section is the next normal one's.
    static _path(path, last) {
        const lap = (last + 1);

        return path.map((unused, progress) => path[((((lap - progress) % lap) + lap) % lap)]);
    }

    // A course with pits: a band across its pit lane.
    static _hasPitBand(collision) {
        return collision.layers.some((layer) => layer.records.some((record) => ((record !== null)
            && record.some((polygon) => ((polygon[RacingCourseCollision.SURFACE] & RacingCarPhysics.SURFACE_CLASS) === RacingCarPhysics.SURFACE_PIT)))));
    }

    // The pit lane's section at its end after the line (the normal direction): the side lane's sections from the line
    // on, as long as they are not the track's (crashSections), the last one.
    static _pitLaneEnd(race, last) {
        const lanes = RacingReversedCourse.LANES;
        let end     = null;
        for (let progress = 0; progress <= last; progress++) {
            const lane = race.crashSections[(progress * lanes) + 1];
            if (lane === race.crashSections[progress * lanes]) {
                break;
            }
            end = lane;
        }

        return end;
    }

    static _polygon(polygon, last, band) {
        const reversed = polygon.slice();
        const surface  = polygon[RacingCourseCollision.SURFACE];
        const mark     = (surface & RacingReversedCourse.CHECKPOINT_MASK);
        const kind     = (surface & RacingCarPhysics.SURFACE_CLASS);
        if (kind === RacingCarPhysics.SURFACE_PIT) {
            reversed[RacingCourseCollision.SURFACE] = ((surface & ~RacingCarPhysics.SURFACE_CLASS) | RacingReversedCourse.SURFACE_ROAD);
        } else if (polygon[RacingCourseCollision.SECTION] === band) {
            reversed[RacingCourseCollision.SURFACE] = ((surface & ~RacingCarPhysics.SURFACE_CLASS) | RacingCarPhysics.SURFACE_PIT);
        }
        reversed[RacingCourseCollision.DIRECTION] = ((polygon[RacingCourseCollision.DIRECTION] + RacingReversedCourse.HALF_TURN) & RacingReversedCourse.BYTE_MASK);
        reversed[RacingCourseCollision.SECTION]   = RacingReversedCourse.section(polygon[RacingCourseCollision.SECTION], last);
        const kept = (reversed[RacingCourseCollision.SURFACE] & ~RacingReversedCourse.CHECKPOINT_MASK);
        if (mark === RacingReversedCourse.FIRST_CHECKPOINT) {
            reversed[RacingCourseCollision.SURFACE] = (kept | RacingReversedCourse.SECOND_CHECKPOINT);
        } else if (mark === RacingReversedCourse.SECOND_CHECKPOINT) {
            reversed[RacingCourseCollision.SURFACE] = (kept | RacingReversedCourse.FIRST_CHECKPOINT);
        }

        return reversed;
    }

    // The track as a loop of segments from the line: their start points, unit directions, lengths, distance from the line.
    static _track(path) {
        const segments = [];
        let length     = 0;
        path.forEach((point, index) => {
            const next = path[(index + 1) % path.length];
            const dx   = (next[0] - point[0]);
            const dz   = (next[1] - point[1]);
            const size = Math.hypot(dx, dz);
            segments.push({x: point[0], z: point[1], dx: (dx / size), dz: (dz / size), size: size, from: length});
            length += size;
        });

        return {segments: segments, length: length};
    }

    // The nearest point of the track: its distance from the line along the track, the offset across it (+ left of the
    // direction), the point and the direction there.
    static _project(track, x, z) {
        let best = null;
        for (const segment of track.segments) {
            const t        = Math.max(0, Math.min(segment.size, (((x - segment.x) * segment.dx) + ((z - segment.z) * segment.dz))));
            const px       = (segment.x + (segment.dx * t));
            const pz       = (segment.z + (segment.dz * t));
            const distance = Math.hypot((x - px), (z - pz));
            if ((best === null) || (distance < best.distance)) {
                best = {distance: distance, along: (segment.from + t), side: ((segment.dx * (z - pz)) - (segment.dz * (x - px))), x: px, z: pz, dx: segment.dx, dz: segment.dz};
            }
        }

        return best;
    }

    // The point of the track at a distance from the line along it (either way), and the direction there.
    static _pointAt(track, along) {
        const at      = (((along % track.length) + track.length) % track.length);
        const segment = track.segments.find((entry) => ((at >= entry.from) && (at <= (entry.from + entry.size))));
        const t       = (at - segment.from);

        return {x: (segment.x + (segment.dx * t)), z: (segment.z + (segment.dz * t)), dx: segment.dx, dz: segment.dz};
    }

    // The road across a point of the track, its edges found on the collision (road surfaces, the main layer): its middle
    // and half its width, as offsets from the point (+ left of the direction).
    static _road(collision, point) {
        const edge = (sign) => {
            let offset = 0;
            while ((offset < RacingReversedCourse.ROAD_SCAN_MAX)
                && RacingReversedCourse._onRoad(collision, (point.x - (sign * (offset + RacingReversedCourse.ROAD_SCAN_STEP) * point.dz)), (point.z + (sign * (offset + RacingReversedCourse.ROAD_SCAN_STEP) * point.dx)))) {
                offset += RacingReversedCourse.ROAD_SCAN_STEP;
            }

            return (sign * offset);
        };
        const left  = edge(1);
        const right = edge(-1);

        return {middle: ((left + right) / 2), half: Math.max(RacingReversedCourse.ROAD_SCAN_STEP, ((left - right) / 2))};
    }

    static _onRoad(collision, x, z) {
        const polygon = collision.find(collision.record(Math.round(x), Math.round(z), 0), RacingCourseCollision.local(Math.round(x)), RacingCourseCollision.local(Math.round(z)));

        return ((polygon !== null) && ((RacingCarPhysics.SURFACE_CODES[polygon[RacingCourseCollision.SURFACE] & RacingReversedCourse.SURFACE_LOW] ?? RacingCarPhysics.CODE_ROAD) === RacingCarPhysics.CODE_ROAD));
    }

    // The heading of a direction: a car moves by (-sin, cos) of its heading ($6F98), a word in 1/65536 turn.
    static _heading(dx, dz) {
        const turn = Math.round((Math.atan2(-dx, dz) * RacingReversedCourse.TURN) / (2 * Math.PI));

        return ((((turn + RacingReversedCourse.HALF_WORD) % RacingReversedCourse.TURN) + RacingReversedCourse.TURN) % RacingReversedCourse.TURN) - RacingReversedCourse.HALF_WORD;
    }
}

// crashSections: the section of the track (0) and of the side lane (1) at each progress.
RacingReversedCourse.LANES             = 2;
// Road direction byte of a polygon (heading >> 8): half a turn.
RacingReversedCourse.HALF_TURN         = 0x80;
RacingReversedCourse.BYTE_MASK         = 0xFF;
// Surface bits 6-7 of a polygon: $80 the first checkpoint, $C0 the second.
RacingReversedCourse.CHECKPOINT_MASK   = 0xC0;
RacingReversedCourse.FIRST_CHECKPOINT  = 0x80;
RacingReversedCourse.SECOND_CHECKPOINT = 0xC0;
RacingReversedCourse.TURN              = 65536;
// A car in a box of the reversed pits faces -z; the band of the normal pits becomes plain road (class 1).
RacingReversedCourse.PIT_HEADING       = -32768;
RacingReversedCourse.SURFACE_ROAD      = 0x01;
// The road's edges: scanned by 4 units (a quarter metre) up to 2048 units (128 m) each side of the track.
RacingReversedCourse.ROAD_SCAN_STEP    = 4;
RacingReversedCourse.ROAD_SCAN_MAX     = 2048;
// The surface class read by the probes ($7A40).
RacingReversedCourse.SURFACE_LOW       = 0x0F;
RacingReversedCourse.HALF_WORD         = 32768;
