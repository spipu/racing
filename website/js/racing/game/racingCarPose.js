/**
 * Where and how a car is drawn from its state (RacingCarState), in the engine's units, and the lean of the cockpit eye.
 * Entity units: x / z in collision units (2 scenery units), height in 1/8 scenery unit; the original moves along
 * (sin(-h), cos(-h)), the engine's yaw along (sin(yaw), cos(yaw)); a mirrored race flips x.
 * The height, smoothed by half a tick, lags up to a metre under a steep climb at full speed: the original paints the car
 * over the road, the depth buffer would hide it, so it is drawn on the road (user decision).
 */
class RacingCarPose {
    /**
     * @param {boolean} mirror
     */
    constructor(mirror) {
        this._side    = ((mirror) ? -1 : 1);
        this._eyeLean = 0;
    }

    /**
     * @param {RacingCarState} state
     * @returns {number[]} where the car is drawn, metres (a new array: the caller keeps it)
     */
    position(state) {
        return [
            (state.x * RacingUnits.METRES_PER_ENTITY_UNIT * this._side),
            (state.height * RacingUnits.METRES_PER_HEIGHT_UNIT),
            (state.z * RacingUnits.METRES_PER_ENTITY_UNIT)
        ];
    }

    // $2984 turns the camera and the body by the heading plus the shown slip (+$3C + +$96), not by +$40, which a wall
    // deflection swings round.
    yaw(state) {
        return (-RacingCarPose.degrees(state.heading + state.shownSlip) * this._side);
    }

    pitch(state) {
        return RacingCarPose.degrees(state.pitch);
    }

    roll(state) {
        return (RacingCarPose.degrees(state.roll) * this._side);
    }

    // $2984 / $70AA: a crash lifts the body by +$9C x 16 / 256 m and tumbles it (+$44 pitch); the slip and the shock
    // yaw it (+$46), the turn and the crash roll it ((+$4A + +$4C) / 4); 1/65536 turn.
    bodyPose(state) {
        return {
            lift:  (state.crashLift / RacingCarPose.LIFT_UNITS_PER_METRE),
            yaw:   (RacingCarPose.degrees(state.bodyYaw) * this._side),
            pitch: RacingCarPose.degrees(state.bodyPitch),
            roll:  (-RacingCarPose.degrees((state.bodyRoll + state.slipInput) / 4) * this._side)
        };
    }

    // Not in the original (user decision): the cockpit eye leans into the turn like on a motorbike, by the steering
    // (+$8E) and the speed above 100 km/h; +$8E drops to 0 on release, so the lean then comes back at a bounded rate.
    cockpitLean(ticks, state) {
        const top    = ((state.maxSpeed * RacingCarPhysics.DISPLAY_FACTOR) >> 8);
        const share  = Math.max(0, Math.min(1, ((state.displaySpeed - RacingCarPose.COCKPIT_LEAN_FROM_KMH) / (top - RacingCarPose.COCKPIT_LEAN_FROM_KMH))));
        const steer  = Math.max(-1, Math.min(1, (state.steer / RacingCarPose.COCKPIT_LEAN_FULL_STEER)));
        const target = (-steer * share * RacingCarPose.COCKPIT_LEAN_DEGREES * this._side);
        const lean   = this._eyeLean;
        if (((lean === 0) || (Math.sign(target) === Math.sign(lean))) && (Math.abs(target) >= Math.abs(lean))) {
            this._eyeLean = target;

            return target;
        }
        const step = ((RacingCarPose.COCKPIT_LEAN_DEGREES / RacingCarPose.COCKPIT_LEAN_RETURN_SECONDS) * ((ticks * RacingUnits.TICK_MS) / RacingUnits.MS_PER_SECOND));
        this._eyeLean = (lean + Math.max(-step, Math.min(step, (target - lean))));

        return this._eyeLean;
    }

    // An angle of the original, in 1/65536 turn.
    static degrees(value) {
        return ((value * 360) / RacingUnits.ANGLE_UNITS);
    }
}

RacingCarPose.LIFT_UNITS_PER_METRE        = 16;
RacingCarPose.COCKPIT_LEAN_DEGREES        = 8;
RacingCarPose.COCKPIT_LEAN_RETURN_SECONDS = 0.25;
RacingCarPose.COCKPIT_LEAN_FROM_KMH       = 100;
RacingCarPose.COCKPIT_LEAN_FULL_STEER     = (RacingCarPhysics.STEER_SPEED_MAX << 8);
