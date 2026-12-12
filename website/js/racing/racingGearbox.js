/**
 * The two gearboxes of a car, as a race selection carries them (menus, network level, records of the car screen,
 * translations value.gearbox.<code>).
 */
class RacingGearbox {
    /**
     * @param {string} code - AUTOMATIC or MANUAL
     * @returns {boolean} the gears are shifted by the player
     */
    static isManual(code) {
        return (code === RacingGearbox.MANUAL);
    }
}

RacingGearbox.AUTOMATIC = 'automatic';
RacingGearbox.MANUAL    = 'manual';
