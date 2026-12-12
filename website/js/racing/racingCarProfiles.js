/**
 * What the game knows of each car besides its exported models and physics, in one place: adding a car means adding its
 * profile here (and its data). Each part has its one reader: the HUD (tach), the engine sound (engine), the slot
 * colours (livery), the simulation (overtakeSound).
 */
class RacingCarProfiles {
    /**
     * @param {string} car - car code
     * @returns {{tach: {labels: int[], red: int}, engine: {main: string, tunnel: string, shifts: int[], max: int,
     *          volume: int}, livery: int[][], overtakeSound: string}}
     */
    static of(car) {
        const profile = RacingCarProfiles.CARS[car];
        if (profile === undefined) {
            throw new RangeError('RacingCarProfiles - unknown car ' + car);
        }

        return profile;
    }
}

// tach: the graduations of the dial (x1000 rpm), the first one in red.
// engine: the sound commands of the engine and of its tunnel copy ($4CB8, $232A), the rpm shifts of the frequency word,
// its cap and the track volume ($2372 through $8789).
// livery: the red and blue ramps of the car's palette (palettes.json cars, from index 32) its slot colour is painted
// with; the slate ramp 33-37 of the Stock and the Prototype, their windows, keeps its colour.
// overtakeSound: played when a car passes another ($87E2).
RacingCarProfiles.CARS = {
    formula: {
        tach:          {labels: [6, 8, 10, 12, 14, 16], red: 4},
        engine:        {main: 'A2', tunnel: 'AF', shifts: [4, 5, 6, 8], max: 0x21D0, volume: 15},
        livery:        [[33, 46], [47, 57]],
        overtakeSound: 'B3',
    },
    stock: {
        tach:          {labels: [4, 5, 6, 7, 8, 9, 10], red: 5},
        engine:        {main: 'A0', tunnel: 'AD', shifts: [5, 7, 8], max: 0x1E00, volume: 16},
        livery:        [[38, 43], [44, 51]],
        overtakeSound: 'CC',
    },
    prototype: {
        tach:          {labels: [4, 6, 8, 10, 12, 14], red: 4},
        engine:        {main: 'A1', tunnel: 'AE', shifts: [4, 5, 6], max: 0x21A0, volume: 16},
        livery:        [[38, 45], [46, 51]],
        overtakeSound: 'CF',
    },
};
