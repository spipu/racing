/**
 * The data of a race, read for a selection: the exports of the course and of the game (driven the other way, reversed
 * from the normal course's: RacingReversedCourse), the course's collision and pit boxes, made once for both the
 * simulation and the presentation, the sounds, and the sky checked (the texture loader has no error path: a missing
 * image would hang the race).
 */
class RacingRaceLoader {
    /**
     * @param {{course: string, mirror: boolean, reverse: boolean, car: string}} selection
     * @param {boolean} multiplayer - a race of several players: a second pit box
     * @returns {Promise<{course: object, cars: object, palettes: object, race: object, physics: object,
     *          multiplayerGrids: object, courseIndex: int, collision: RacingCourseCollision, pitBoxes: object[],
     *          sky: string}>}
     */
    static async load(selection, multiplayer) {
        const base = RacingCatalog.ASSETS;
        const sky  = (base + 'skies/' + selection.course + '.png');
        const [courseFile, cars, palettes, raceFile, physics, gridsFile] = await Promise.all([
            appBootstrap.fetchJsonAsync(base + 'courses/' + selection.course + '.json'),
            appBootstrap.fetchJsonAsync(base + 'cars.json'),
            appBootstrap.fetchJsonAsync(base + 'palettes.json'),
            appBootstrap.fetchJsonAsync(base + 'race.json'),
            appBootstrap.fetchJsonAsync(base + 'physics.json'),
            appBootstrap.fetchJsonAsync(base + 'multiplayer_grids.json'),
            appBootstrap.fetchAsync(sky),
            racingSound.loadAsync()
        ]);
        const courseIndex = racingCatalog.getCourseIndex(selection.course);
        const {course, race, grids} = ((selection.reverse)
            ? RacingReversedCourse.of(selection.course, courseIndex, courseFile, raceFile, gridsFile)
            : {course: courseFile, race: raceFile, grids: gridsFile});
        const collision = new RacingCourseCollision(course.collision);

        return {
            course:           course,
            cars:             cars,
            palettes:         palettes,
            race:             race,
            physics:          physics,
            multiplayerGrids: grids,
            courseIndex:      courseIndex,
            collision:        collision,
            pitBoxes:         RacingPitBoxes.of(race, selection.course, collision, multiplayer),
            sky:              sky,
        };
    }
}
