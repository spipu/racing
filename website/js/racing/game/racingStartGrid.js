/**
 * Where a car starts, the same on the device that simulates the race and on a sub, which poses its cars there until
 * the main's first state: the Time Attack's place alone (the pole of the grid of 8 at Big Forest, user decision: no
 * more pit start), else the slot's place of the grid of 8.
 */
class RacingStartGrid {
    /**
     * @param {object} data - see RacingSimulation.adoptRace (race, multiplayerGrids, selection, courseIndex, multiplayer)
     * @param {int}    slot - the player's
     * @returns {number[]} [x, height, z, heading] in entity units
     */
    static placeOf(data, slot) {
        const {race, multiplayerGrids, selection, courseIndex, multiplayer} = data;
        if (multiplayer) {
            return multiplayerGrids.grids[selection.course][selection.car][slot - RacingPlayer.MAIN_ID];
        }
        if (RacingStartGrid.POLE_COURSES.includes(selection.course)) {
            return multiplayerGrids.grids[selection.course][selection.car][RacingStartGrid.POLE];
        }

        return race.startGrids[selection.car].race[courseIndex][RacingStartGrid.TIME_ATTACK_PLACE];
    }
}

// No grid of the original's Time Attack: its place is the pit box (user decision: the pole of the grid of 8 instead).
RacingStartGrid.POLE_COURSES      = ['big_forest'];
RacingStartGrid.POLE              = 0;
// A race alone starts on the first place of the race grid of the original, the Time Attack's.
RacingStartGrid.TIME_ATTACK_PLACE = 0;
