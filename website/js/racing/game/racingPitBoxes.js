/**
 * The pit boxes of a course, the first one the original's ($A868, place 0) and, for a race of several players, a
 * second one 400 units behind it along the pit lane (user decision): far enough for a car driven to the first box
 * ($A972) to pass it still on the right of the lane (on a reversed course, as far the other side). Each box with the
 * base of its crew: the original's at the first box ($3C2A), the road under the second one.
 */
class RacingPitBoxes {
    /**
     * @param {object}                race       - race.json
     * @param {string}                course     - course code
     * @param {RacingCourseCollision} collision  - of the course
     * @param {boolean}               withSecond - the second box too (a race of several players)
     * @returns {{x: int, z: int, base: int[]}[]} entity units; base [x, height, z] of the crew; the first box on every
     *          course, even one without a pit lane (Bay Bridge, Sand Park), where no car reaches it
     */
    static of(race, course, collision, withSecond) {
        const pit   = race.pit;
        const first = pit.pitBoxes[course][0];
        const boxes = [{x: first[0], z: first[1], base: pit.mechanicBases[course]}];
        let place   = RacingPitBoxes._second(pit, course);
        // A reversed course's pits face -z: its second box is on the other side of the first one.
        if ((place !== null) && ((pit.heading ?? RacingCarPhysics.PIT_HEADING) !== RacingCarPhysics.PIT_HEADING)) {
            place = [place[0], ((first[1] * 2) - place[1])];
        }
        if (withSecond && (place !== null)) {
            boxes.push({x: place[0], z: place[1], base: [place[0], collision.heightAt(place[0], place[1], 0), place[1]]});
        }

        return boxes;
    }

    // Big Forest and Acropolis keep a box of the original's table 400 units behind ($A868, never read by it); Highland
    // has none (its places 1 to 3 copy Bay Bridge's).
    static _second(pit, course) {
        const second = (RacingPitBoxes.SECOND[course] ?? null);
        if (second === null) {
            return null;
        }

        return (second.place ?? pit.pitBoxes[course][second.romPlace]);
    }
}

RacingPitBoxes.SECOND = {
    big_forest: {romPlace: 1},
    acropolis:  {romPlace: 2},
    highland:   {place: [-5888, 1648]},
};
