/**
 * The objects the original places around a course besides its scenery grid
 * (courses/<code>.json objects): animated banners, the Ferris wheel and the
 * swing boat of Big Forest, the windmill of Bay Bridge, the weather vane of
 * Highland... The original shows one at a time, near the car (a limit of the
 * 32X): here they all stay in the scenery, like the rest of the course.
 *
 * The first 3 objects of every course are its banners: START over the line,
 * then the two checkpoints'. On a reversed course they turn half round about the
 * centre of their box (seen from the front, on the same ground); on a mirrored
 * one they stand where the mirror puts them, their text not mirrored (user
 * decisions).
 *
 * A part is placed in the world (x / z in entity units, y in 1/256 m) or, for
 * the second part of an object, in the frame of the first one (1/256 m);
 * angles in 1/8192 turn, scale in 8.8 (0 = unscaled). An animation turns an
 * angle of a part by a counter of the ticks ($C8E2), or swings it by its sine.
 */
class RacingCourseObjects {
    /**
     * @param {RacingModelConverter} converter
     * @param {object}  course   - the course file (objects, objectModels)
     * @param {number}  carScale - metres per car model unit
     * @param {boolean} mirror
     * @param {boolean} reverse
     */
    constructor(converter, course, carScale, mirror, reverse) {
        this._side      = ((mirror) ? -1 : 1);
        this._ticks     = 0;
        this._instances = [];
        this._objects   = (course.objects ?? []).map((object, index) => {
            const banner = (index < RacingCourseObjects.BANNERS);

            return {
                animation: (object.animation ?? null),
                parts:     object.parts.map((part) => this._part(converter, course.objectModels, part, carScale, (mirror && !banner), (banner && reverse))),
            };
        });
    }

    bind() {
        for (const object of this._objects) {
            for (const part of object.parts) {
                part.instances = part.instanceIds.map((id) => loader.instances().get(id));
            }
        }

        return this;
    }

    /**
     * @returns {Instance[]} every image of every part
     */
    getAllInstances() {
        return this._objects.flatMap((object) => object.parts.flatMap((part) => part.instances));
    }

    /**
     * @returns {Instance[]} the instances to draw: the current image of each part
     */
    getInstances() {
        return this._instances;
    }

    /**
     * @param {number} ticks - time elapsed, in original ticks
     */
    animate(ticks) {
        this._ticks += ticks;
        this._instances.length = 0;
        for (const object of this._objects) {
            const [first, second] = object.parts;
            const turn = this._turn(object.animation);
            const yaw  = (first.yaw + ((turn.part === 0) ? turn.yaw : 0));
            this._place(first, first.position, [0, 0, 0], yaw, (first.roll + ((turn.part === 0) ? turn.roll : 0)));
            if (second !== undefined) {
                this._place(second, first.position, second.offset, (yaw + second.yaw), (second.roll + ((turn.part === 1) ? turn.roll : 0)));
            }
        }

        return this;
    }

    // Angles of the animation now, in degrees.
    _turn(animation) {
        if (animation === null) {
            return {part: -1, yaw: 0, roll: 0};
        }
        const counter = (animation.perTick * this._ticks);
        let angle     = ((counter % RacingCourseObjects.TURN) / RacingCourseObjects.TURN);
        if (animation.swing !== undefined) {
            // sin((counter << 8) in 1/65536 turn) x 256 x swing, in 1/8192 turn.
            const phase = ((counter * RacingCourseObjects.SWING_SHIFT) / RacingCourseObjects.SINE_TURN);
            angle = ((Math.sin(phase * 2 * Math.PI) * RacingCourseObjects.SINE_AMPLITUDE * animation.swing) / RacingCourseObjects.TURN);
        }
        const degrees = (angle * 360);

        return {
            part: animation.part,
            yaw:  ((animation.angle === 'yaw') ? (-degrees * this._side) : 0),
            roll: ((animation.angle === 'roll') ? (degrees * this._side) : 0),
        };
    }

    _place(part, position, offset, yaw, roll) {
        const instance = part.instances[(part.frameTicks > 0) ? (Math.floor(this._ticks / part.frameTicks) % part.instances.length) : 0];
        instance.setRotation([0, yaw, 0]).setPose(position, offset, [0, 0, roll]);
        this._instances.push(instance);
    }

    // mirrorModel: the model's x negated (a mirrored course, but for its banners); turned: half round about its box centre.
    _part(converter, models, part, carScale, mirrorModel, turned) {
        const scale  = (carScale * ((part.scale === 0) ? 1 : (part.scale / RacingCourseObjects.SCALE_ONE)));
        const angles = part.angles.map((value) => ((value * 360) / RacingCourseObjects.TURN));
        const height = RacingGame.METRES_PER_HEIGHT_UNIT;
        const place  = ((part.position === undefined) ? null : [part.position[0], part.position[2]]);
        let yaw      = -angles[RacingCourseObjects.YAW];
        if (turned && (place !== null)) {
            const [cx, cz] = RacingCourseObjects._boxCentre(models[part.frames[0]], scale);
            const radians  = ((yaw * Math.PI) / 180);
            // The engine turns a point by its yaw as (x cos + z sin, -x sin + z cos) (Matrix.rotationY).
            place[0] += ((2 * ((cx * Math.cos(radians)) + (cz * Math.sin(radians)))) / RacingGame.METRES_PER_ENTITY_UNIT);
            place[1] += ((2 * ((cz * Math.cos(radians)) - (cx * Math.sin(radians)))) / RacingGame.METRES_PER_ENTITY_UNIT);
            yaw      += RacingCourseObjects.HALF_TURN_DEGREES;
        }

        return {
            instanceIds: part.frames.map((id) => {
                const objectId = loader.objects().loadFromData(null, converter.toObjectData(models[id], scale, mirrorModel));

                return loader.instances().loadFromData(null, RacingCarView.instanceData(objectId));
            }),
            instances:  [],
            frameTicks: (part.frameTicks ?? 0),
            position:   ((place === null) ? null : [
                (place[0] * RacingGame.METRES_PER_ENTITY_UNIT * this._side),
                (part.position[1] * height),
                (place[1] * RacingGame.METRES_PER_ENTITY_UNIT)
            ]),
            offset:     ((part.offset === undefined) ? null : [(part.offset[0] * height * this._side), (part.offset[1] * height), (part.offset[2] * height)]),
            yaw:        (yaw * this._side),
            roll:       (angles[RacingCourseObjects.ROLL] * this._side),
        };
    }

    // The centre of a model's box in x and z, metres.
    static _boxCentre(model, scale) {
        const xs = model.v.filter((unused, index) => ((index % RacingCourseObjects.AXES) === RacingCourseObjects.X));
        const zs = model.v.filter((unused, index) => ((index % RacingCourseObjects.AXES) === RacingCourseObjects.Z));

        return [(((Math.min(...xs) + Math.max(...xs)) / 2) * scale), (((Math.min(...zs) + Math.max(...zs)) / 2) * scale)];
    }
}

// The banners: the first objects of every course (START, then the two checkpoints').
RacingCourseObjects.BANNERS           = 3;
RacingCourseObjects.HALF_TURN_DEGREES = 180;
// A model's vertices: x, y, z one after the other.
RacingCourseObjects.AXES              = 3;
RacingCourseObjects.X                 = 0;
RacingCourseObjects.Z                 = 2;
// Descriptor angles: 1/8192 turn, [pitch, yaw, roll].
RacingCourseObjects.TURN           = 8192;
RacingCourseObjects.YAW            = 1;
RacingCourseObjects.ROLL           = 2;
RacingCourseObjects.SCALE_ONE      = 256;
// The swing reads the sine table at the counter << 8, in 1/65536 turn, amplitude 256.
RacingCourseObjects.SWING_SHIFT    = 256;
RacingCourseObjects.SINE_TURN      = 65536;
RacingCourseObjects.SINE_AMPLITUDE = 256;
