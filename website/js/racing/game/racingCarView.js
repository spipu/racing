/**
 * The car as the original assembles it, every part one engine instance at the
 * car position, its offset and turn given as animation deltas:
 *   - outside: the body, the two front wheels and the rear axle at their
 *     offsets (cars.json wheels), the axle cut in its two wheels, and the flat
 *     shadow darkening the ground;
 *   - cockpit view: the cockpit shell, its front wheels at the same offsets
 *     when the car shows them (cars.json cockpitWheels: the Formula only), and
 *     the steering wheel with the driver's arms (the rear axle is not drawn).
 * Every wheel is the car's one wheel made at its size (RacingWheelModels).
 * The wheels spin with the speed ($859A), the front wheels steer by the turn
 * rate (+$90, $2984), the steering wheel follows the steering ($C088). The
 * shadow, a part of the body (its descriptor relative to the body, angles 0),
 * is hidden while the car recovers from a crash ($2A86). The original paints
 * the car over the road it dips into: its outside parts carry a depth bias. Outside, the
 * effect models of the common bank play at the car's render slots ($3F86,
 * cars.json effectOffsets): tyre smoke, grass and sand behind each rear wheel
 * (the left ones mirrored), sparks under the tail, exhaust flames; the Stock
 * moves its smoke towards the side it slides to. On the courses with damage,
 * a crash bends the body ($2A86: one crash, two and more) and the cockpit
 * shell; during the pit work the mechanics take the wheels off, one by one.
 * While the car drives itself, the original leaves its front wheels straight
 * (+$90 at 0, or within 2 degrees in the pits): here they steer by the turn
 * the car makes (user request), as far as the driver's steering would to turn so,
 * and the steering wheel follows them (user request).
 * The cars of the other players are seen from outside only: they have no cockpit.
 */
class RacingCarView {
    /**
     * @param {RacingModelConverter} converter
     * @param {object}  cars   - cars.json
     * @param {object}  car    - entry of cars.json cars
     * @param {RacingWheelModels} wheels - the car's wheels
     * @param {number}  scale  - metres per model unit
     * @param {boolean} mirror
     * @param {boolean} cockpit - the cockpit view is built too: the viewed player's car
     */
    constructor(converter, cars, car, wheels, scale, mirror, cockpit) {
        this._side      = ((mirror) ? -1 : 1);
        this._scale     = scale;
        this._outside   = [];
        this._cockpit   = [];
        this._effects   = [];
        this._shown     = [];
        this._instances = [];
        this._inCockpit = false;
        this._wheelSpin = 0;
        this._steering  = 0;
        this._wheelTurn = 0;
        this._heading   = null;     // as animated last, to read the turn of a car driving itself
        this._frames    = null;
        this._shadowOn  = true;
        this._damage    = 0;
        this._wheelsOff = [false, false, false, false];
        this._shadowOff = car.pitHidesShadow;
        this._body      = new Matrix();
        this._partPlace = Mat4.create();
        this._axis      = new Matrix();
        this._rotation  = [0, 0, 0];
        this._roadBias  = true;
        this._biased    = [];       // the outside parts, drawn with the road bias
        this._tilt      = [0, 0, 0];
        this._raised    = [0, 0, 0];
        this._offset    = [0, 0, 0, 1];

        const model  = (code, mirrored) => converter.toObjectData(cars.models[code], scale, mirrored);
        const offset = (units) => [(units[0] * scale * this._side), (units[1] * scale), (units[2] * scale)];
        this._bodies = [car.body, ...car.damaged].map((code) => this._addPart(model(code, mirror), [0, 0, 0], null));
        this._outside.push(this._bodies[0]);
        // The wheels, as RacingWheelModels.wheelsOf finds them: front left, front right, rear left, rear right.
        const made   = (wheel) => converter.toObjectData(wheels.replace(wheel.model, wheel.offset), scale, mirror);
        const [frontLeft, frontRight, axle] = car.wheels;
        this._wheels = [
            this._addPart(made(frontLeft), offset(frontLeft.offset), 'front'),
            this._addPart(made(frontRight), offset(frontRight.offset), 'front'),
            ...RacingCarView._splitAxle(made(axle), this._side).map((data) => this._addPart(data, offset(axle.offset), 'spin')),
        ];
        this._outside.push(...this._wheels);
        // Each hub in its wheel part, in the frame of a wheel handled by the mechanics (RacingWheelModels.centred).
        this._hubs = car.wheels.flatMap((wheel) => wheels.wheelsOf(wheel.model, wheel.offset).map((hub) => {
            const at = hub.centre.map((value, k) => ((value - wheel.offset[k]) * scale * ((k === 0) ? this._side : 1)));

            return Mat4.fromTranslationRotationScale(Mat4.create(), at, 0, ((hub.side < 0) ? RacingCarView.HALF_TURN : RacingCarView.NO_TURN), 0, RacingCarView.UNIT_SCALE, 0);
        }));
        this._shadow = this._addPart(RacingCarView._screened(model(car.shadow, mirror)), [0, RacingCarView.SHADOW_LIFT, 0], null);
        this._outside.push(this._shadow);

        // One part per frame of each effect at the car's render slot: kind (physics effectFrames), side (index in it,
        // null: one frame for both), wheel (0 left, mirrored, 1 right, null: centre).
        const slots     = car.effectOffsets;
        const addEffect = (kind, side, wheel, frames, screened) => {
            const units = slots[kind];
            const left  = (wheel === RacingCarView.LEFT);
            frames.forEach((code, frame) => {
                const data = model(code, (mirror !== left));
                const part = this._addPart(((screened) ? RacingCarView._screened(data) : data), offset([((left) ? -units[0] : units[0]), units[1], units[2]]), null);
                this._effects.push({kind, side, wheel, frame, part});
            });
        };
        addEffect('smoke', null, RacingCarView.LEFT, cars.effects.tyre_smoke, true);
        addEffect('smoke', null, RacingCarView.RIGHT, cars.effects.tyre_smoke, true);
        addEffect('sparks', null, null, cars.effects.sparks, false);
        addEffect('flames', null, null, cars.effects.exhaust_flames, false);
        addEffect('grass', RacingCarView.LEFT, RacingCarView.LEFT, cars.effects.grass, false);
        addEffect('grass', RacingCarView.RIGHT, RacingCarView.RIGHT, cars.effects.grass, false);
        addEffect('sand', RacingCarView.LEFT, RacingCarView.LEFT, cars.effects.dirt, false);
        addEffect('sand', RacingCarView.RIGHT, RacingCarView.RIGHT, cars.effects.dirt, false);

        this._shells        = [];
        this._cockpitWheels = [];
        if (!cockpit) {
            return;
        }
        const [shell, left, right] = car.cockpit;
        this._shells = [shell, car.damagedCockpit].map((code) => this._addPart(model(code, mirror), [0, 0, 0], null));
        this._cockpit.push(this._shells[0]);
        if (car.cockpitWheels) {
            this._cockpitWheels = [left, right].map((code, i) => this._addPart(converter.toObjectData(wheels.replace(code, car.wheels[i].offset), scale, mirror), offset(car.wheels[i].offset), 'front'));
            this._cockpit.push(...this._cockpitWheels);
        }
        this._cockpit.push(this._addPart(model(cars.steeringWheel, mirror), offset(car.steeringWheelOffset), 'steer'));
    }

    /**
     * Instances are created by the loader: the parts are bound once it has loaded them.
     */
    bind() {
        const outside = [...this._bodies, ...this._wheels, this._shadow, ...this._effects.map((effect) => effect.part)];
        for (const part of [...outside, ...this._shells, ...this._cockpit]) {
            part.instance = loader.instances().get(part.instanceId);
        }
        // Not the cockpit: within the bias of the eye, its parts would all share the near plane depth.
        this._biased = outside;
        this._applyRoadBias();

        return this;
    }

    /**
     * The car drawn over the road it dips into (the painter's order of the original), or at its true depth: with a
     * crew at work around it (user decision), the mechanics and the wheels they hold must pass in front of it.
     *
     * @param {boolean} on
     */
    setRoadBias(on) {
        if (on !== this._roadBias) {
            this._roadBias = on;
            this._applyRoadBias();
        }

        return this;
    }

    _applyRoadBias() {
        const bias = ((this._roadBias) ? RacingCarView.DEPTH_BIAS : 0);
        for (const part of this._biased) {
            part.instance.setRenderDepthBias(bias);
        }
    }

    /**
     * @param {boolean} cockpit - the cockpit view, inside the car
     */
    setCockpit(cockpit) {
        this._inCockpit = cockpit;

        return this;
    }

    /**
     * @param {int} damage - frontal crashes (+$8A): the body bent after one, more after two; the cockpit shell
     */
    setDamage(damage) {
        this._damage = damage;

        return this;
    }

    /**
     * A wheel taken off by its mechanic is hidden, inside too for a front one; the Formula's shadow with it.
     *
     * @param {int}     wheel - 0 front left, 1 front right, 2 rear left, 3 rear right
     * @param {boolean} off
     */
    setWheelOff(wheel, off) {
        this._wheelsOff[wheel] = off;

        return this;
    }

    /**
     * Where a wheel is now, as placed last (its turn and steering included), in the frame of a wheel handled by the
     * mechanics: its hub, its axis on x, its outer face towards +x.
     *
     * @param {int}          wheel - as setWheelOff
     * @param {Float32Array} out   - Mat4
     */
    hubMatrix(wheel, out) {
        const part = Mat4.fromMatrix(this._partPlace, Matrix.composeInstanceTransform(this._wheels[wheel].instance.getTransform()));

        return Mat4.multiply(out, this._hubs[wheel], part);
    }

    /**
     * @param {object}        frames - RacingCarPhysics.effectFrames, read when the car is placed
     * @param {boolean}       shadow - the shadow shown
     * @param {number[]|null} smokeX - RacingCarPhysics.smokeX: x of the left and right tyre smoke, model units / 4
     */
    setEffects(frames, shadow, smokeX) {
        this._frames   = frames;
        this._shadowOn = shadow;
        if (smokeX !== null) {
            for (const effect of this._effects) {
                if (effect.kind === 'smoke') {
                    const x = ((effect.wheel === RacingCarView.LEFT) ? -smokeX[RacingCarView.LEFT] : smokeX[RacingCarView.RIGHT]);
                    effect.part.offset[0] = (x * RacingCarView.SLOT_UNITS * this._scale * this._side);
                }
            }
        }

        return this;
    }

    /**
     * The wheels turn by the speed, the steering wheel goes halfway to the steering each tick; a car driving itself
     * turns its steering wheel with its front wheels.
     *
     * @param {number}  ticks        - time elapsed, in original ticks
     * @param {number}  displaySpeed - km/h (+$04)
     * @param {number}  steer        - +$8E
     * @param {number}  turnRate     - +$90, the front wheels' angle in 1/65536 turn
     * @param {number}  heading      - 1/65536 turn
     * @param {boolean} driven       - the car drives itself: the front wheels steer by its turn
     */
    animate(ticks, displaySpeed, steer, turnRate, heading, driven) {
        this._wheelTurn = ((driven) ? this._drivenTurn(ticks, displaySpeed, heading) : turnRate);
        this._heading   = heading;
        let spin = (Math.max(0, displaySpeed) * RacingCarView.SPIN_PER_KMH);
        if (spin >= RacingCarView.SPIN_FAST) {
            spin *= RacingCarView.SPIN_FAST_FACTOR;
            if (spin >= RacingCarView.SPIN_LIMIT) {
                spin = RacingCarView.SPIN_MAX;
            }
        }
        this._wheelSpin = ((this._wheelSpin - (spin * ticks)) % RacingCarView.TURN);
        if (driven) {
            this._steering = RacingCarView._steerFor(this._wheelTurn, displaySpeed);
        } else {
            this._steering += ((steer - this._steering) * (1 - Math.pow(0.5, ticks)));
        }

        return this;
    }

    // The +$8E that gives this +$90 at this speed, $9688 turned back: +$90 = s + s x ($497 - +$06) / $497, s = +$8E >> 4;
    // within full lock, which the driven turn passes at speed.
    static _steerFor(turnRate, displaySpeed) {
        const speed = ((Math.max(0, displaySpeed) * RacingCarView.DISPLAY_SPEED_SCALE) / RacingCarPhysics.DISPLAY_FACTOR);
        const share = (1 + ((RacingCarPhysics.YAW_SPEED - speed) / RacingCarPhysics.YAW_SPEED));
        const steer = ((turnRate / share) * RacingCarView.STEER_TO_TURN);

        return Math.max(-RacingCarView.STEER_FULL_LOCK, Math.min(RacingCarView.STEER_FULL_LOCK, steer));
    }

    // The +$90 the driver's steering would give for the turn of the car since the last frame, $9688 turned back at its
    // nominal gain (+$76 = $100): a tick turns the heading by 1.5 x ((+$90 x +$04) >> 10). Within the largest +$90, it
    // goes halfway to it each tick, as the steering wheel does.
    _drivenTurn(ticks, displaySpeed, heading) {
        if ((ticks <= 0) || (this._heading === null)) {
            return this._wheelTurn;
        }
        const half   = (RacingCarView.TURN / 2);
        const turned = ((((heading - this._heading) % RacingCarView.TURN) + RacingCarView.TURN + half) % RacingCarView.TURN) - half;
        let target   = 0;
        if (displaySpeed >= RacingCarView.DRIVEN_MIN_KMH) {
            target = (((turned / ticks) * RacingCarView.YAW_SPEED_SCALE) / (RacingCarView.YAW_HEADING_SHARE * displaySpeed));
            target = Math.max(-RacingCarView.DRIVEN_TURN_MAX, Math.min(RacingCarView.DRIVEN_TURN_MAX, target));
        }

        return (this._wheelTurn + ((target - this._wheelTurn) * (1 - Math.pow(RacingCarView.DRIVEN_TURN_KEPT, ticks))));
    }

    /**
     * Places the parts of the current view: they turn with the body's roll, then its pitch, then the yaw; their
     * offsets tilt the same way.
     *
     * @param {number[]} position - metres
     * @param {number}   yaw      - degrees
     * @param {number}   pitch    - degrees, the engine's rotation about x
     * @param {number}   roll     - degrees, the engine's rotation about z
     * @param {{lift: number, yaw: number, pitch: number, roll: number}} pose - the body's own pose (metres, degrees):
     *        a crash lifts and tumbles it
     */
    place(position, yaw, pitch, roll, pose) {
        // +$BC goes down as the car goes forward; the engine's x rotation rolls a wheel forward going up.
        const spin   = ((-this._wheelSpin * 360) / RacingCarView.TURN);
        // rot = ((-s >> 6) + (-s >> 7)) x 2 in 1/8192 turn (descriptor $FF6174), the engine's roll turning the other way.
        const steer  = ((((this._steering * 3) / 64) * 360) / RacingCarView.STEERING_TURN) * this._side;
        // A left turn (positive) points the front wheels left: the engine's y rotation turns them right.
        const front  = (-((this._wheelTurn * 360) / RacingCarView.TURN) * this._side);
        // Reused from frame to frame: the instances copy them (setPose).
        const tilt   = this._tilt;
        const raised = this._raised;
        const offset = this._offset;
        tilt[0]   = (pitch + pose.pitch);
        tilt[2]   = (roll + pose.roll);
        raised[0] = position[0];
        raised[1] = (position[1] + pose.lift);
        raised[2] = position[2];
        this._body.identity();
        this._axis.rotationX(tilt[0] * Math.PI / 180);
        this._body.multiply(this._axis);
        this._axis.rotationZ(tilt[2] * Math.PI / 180);
        this._body.multiply(this._axis);
        this._rotation[1] = (yaw + pose.yaw);

        this._showParts();
        for (const part of this._shown) {
            offset[0] = part.offset[0];
            offset[1] = part.offset[1];
            offset[2] = part.offset[2];
            part.instance.setPreRotate(this._ownTurn(part, spin, front, steer))
                .setRotation(this._rotation)
                .setPose(raised, this._body.multiplyPosition(offset), tilt);
        }

        return this;
    }

    /**
     * @returns {Instance[]} the parts shown, as placed last
     */
    getInstances() {
        return this._instances;
    }

    // The parts of the current view, the shadow unless hidden, the effects at their current frame outside.
    _showParts() {
        this._shown.length = 0;
        const body  = this._bodies[Math.min(this._damage, (this._bodies.length - 1))];
        const shell = this._shells[(this._damage === 0) ? 0 : 1];
        for (const part of (this._inCockpit ? this._cockpit : this._outside)) {
            if (this._isShown(part)) {
                this._shown.push((part === this._bodies[0]) ? body : ((part === this._shells[0]) ? shell : part));
            }
        }
        if (!this._inCockpit && (this._frames !== null)) {
            for (const effect of this._effects) {
                const frame = ((effect.side === null) ? this._frames[effect.kind] : this._frames[effect.kind][effect.side]);
                if (frame === effect.frame) {
                    this._shown.push(effect.part);
                }
            }
        }
        this._instances.length = 0;
        for (const part of this._shown) {
            this._instances.push(part.instance);
        }
    }

    _isShown(part) {
        if (part === this._shadow) {
            return (this._shadowOn && !(this._shadowOff && this._wheelsOff.includes(true)));
        }
        const wheel = this._wheels.indexOf(part);
        if (wheel >= 0) {
            return !this._wheelsOff[wheel];
        }
        const cockpitWheel = this._cockpitWheels.indexOf(part);

        return ((cockpitWheel < 0) || !this._wheelsOff[cockpitWheel]);
    }

    // The rear axle's two wheels, each its own part (the mechanics take them off one by one): its faces cut by the
    // side of x their corners are on, the vertices kept.
    static _splitAxle(data, side) {
        return [-side, side].map((sign) => ({
            points: data.points,
            faces:  data.faces.filter((face) => face.pts.every((index) => (Math.sign(data.points[index - 1][0]) === sign))),
        }));
    }

    // A wheel rolls, then steers; the steering wheel turns on its column. Written into the part's own array, which its
    // instance keeps (setPreRotate).
    _ownTurn(part, spin, front, steer) {
        const turn = part.turn;
        switch (part.turns) {
            case 'front':
                turn[0] = spin;
                turn[1] = front;
                return turn;
            case 'spin':
                turn[0] = spin;
                return turn;
            case 'steer':
                turn[2] = steer;
                return turn;
            default:
                return null;
        }
    }

    _addPart(data, offset, turns) {
        const objectId   = loader.objects().loadFromData(null, data);
        const instanceId = loader.instances().loadFromData(null, RacingCarView.instanceData(objectId));

        return {instanceId, instance: null, offset, turns, turn: [0, 0, 0]};
    }

    /**
     * Loader data of a still instance of an object, placed by the game.
     *
     * @param {int} objectId
     * @returns {object}
     */
    static instanceData(objectId) {
        return {object: objectId, position: [0, 0, 0], rotation: [0, 0, 0], trigger: 'none', keyframes: [], collisionShape: 'none'};
    }

    // The original screens the shadow and the tyre smoke with a 50 % dither (its captures); here as a 50 % blend
    // of their own colours.
    static _screened(data) {
        for (const face of data.faces) {
            face.color = [face.color[0], face.color[1], face.color[2], RacingCarView.SCREEN_ALPHA];
        }

        return data;
    }
}

RacingCarView.SCREEN_ALPHA      = 0.5;
// Metres: deeper than the car ever dips into the road (painter's order of the original), short of the walls beside it.
RacingCarView.DEPTH_BIAS        = 1.5;
// Above the road, against z-fighting.
RacingCarView.SHADOW_LIFT       = 0.02;
// Wheel spin of a tick in 1/65536 turn: speed x 64, x 4 from $1900, at most $7080.
RacingCarView.TURN              = 65536;
RacingCarView.SPIN_PER_KMH      = 64;
RacingCarView.SPIN_FAST         = 0x1900;
RacingCarView.SPIN_FAST_FACTOR  = 4;
RacingCarView.SPIN_LIMIT        = 0x7000;
RacingCarView.SPIN_MAX          = 0x7080;
RacingCarView.STEERING_TURN     = 8192;
// A car driving itself: below this speed (km/h) its wheels go straight; at most +$90 at full lock standing ($9688: twice
// +$8E >> 4); the yaw of a tick, (+$90 x +$04) >> 10, turns the heading by 1.5 times itself.
RacingCarView.DRIVEN_MIN_KMH    = 1;
RacingCarView.DRIVEN_TURN_MAX   = (((RacingCarPhysics.STEER_SPEED_MAX << 8) >> 4) * 2);
RacingCarView.YAW_SPEED_SCALE   = 1024;
RacingCarView.YAW_HEADING_SHARE = 1.5;
// +$04 = (+$06 x $48) >> 8; the turn rate takes the steering >> 4.
RacingCarView.DISPLAY_SPEED_SCALE = 256;
RacingCarView.STEER_TO_TURN       = 16;
RacingCarView.STEER_FULL_LOCK     = (RacingCarPhysics.STEER_SPEED_MAX << 8);
// The wheels join the driven turn halfway each tick, as the steering wheel does.
RacingCarView.DRIVEN_TURN_KEPT  = 0.5;
// A left wheel is the right one turned half round the vertical.
RacingCarView.HALF_TURN         = [0, 1, 0, 0];
RacingCarView.NO_TURN           = [0, 0, 0, 1];
RacingCarView.UNIT_SCALE        = [1, 1, 1];
// Wheel of an effect pair; the left one is mirrored.
RacingCarView.LEFT              = 0;
RacingCarView.RIGHT             = 1;
// Model units per unit of the render slots.
RacingCarView.SLOT_UNITS        = 4;
