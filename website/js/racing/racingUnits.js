/**
 * The units of the game, shared by the simulation, the presentation, the menus and the benches (none of them depends
 * on another for them): the original's scenery, entity, height, car model and angle units, and its 50 ms tick.
 */
class RacingUnits {
    /**
     * @param {number} clock - a time in ticks, as summed from frame steps
     * @returns {int} the whole ticks in it, a step's rounding error just under a tick counting as that tick
     */
    static wholeTicks(clock) {
        return Math.floor(clock + RacingUnits.TICK_EPSILON);
    }
}

RacingUnits.SCENERY_UNITS_PER_METRE       = 32;
RacingUnits.SCENERY_UNITS_PER_ENTITY_UNIT = 2;
RacingUnits.HEIGHT_UNITS_PER_SCENERY_UNIT = 8;
RacingUnits.CAR_UNITS_PER_SCENERY_UNIT    = 32;
RacingUnits.ANGLE_UNITS                   = 65536;
// The original's tick.
RacingUnits.TICK_MS                       = 50;
RacingUnits.MS_PER_SECOND                 = 1000;
// A rounding error of summed frame steps, in ticks.
RacingUnits.TICK_EPSILON                  = 1e-6;
RacingUnits.METRES_PER_ENTITY_UNIT        = (RacingUnits.SCENERY_UNITS_PER_ENTITY_UNIT / RacingUnits.SCENERY_UNITS_PER_METRE);
RacingUnits.METRES_PER_HEIGHT_UNIT        = (1 / (RacingUnits.HEIGHT_UNITS_PER_SCENERY_UNIT * RacingUnits.SCENERY_UNITS_PER_METRE));
// Metres per scenery unit, and per car model unit.
RacingUnits.METRES_PER_SCENERY_UNIT       = (1 / RacingUnits.SCENERY_UNITS_PER_METRE);
RacingUnits.METRES_PER_CAR_UNIT           = (RacingUnits.METRES_PER_SCENERY_UNIT / RacingUnits.CAR_UNITS_PER_SCENERY_UNIT);
