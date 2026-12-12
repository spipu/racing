/**
 * The end of a race of several players as every device shows it, the same on every one: written by the simulation on
 * the main, by the replica of its state elsewhere. From the first finish the others have FINISH_WINDOW_MS left (user
 * decision 2026-10-11); the race is over once every car still on the track is finished, its last lap done or stopped
 * when the time ran out. A player gone after the start, before its finish, abandoned; one gone after its finish keeps
 * its result (user decisions).
 */
class RacingRaceOutcome {
    constructor() {
        this.countdownMs = null;   // time left to the others after the first finish, null before it
        this.over        = false;
        this.abandons    = [];     // player ids, in the order they left
    }

    /**
     * The standings as the results show them: the cars by their places (finished by race time, stopped where they were,
     * then by the ranking of the original, RacingSimulation), then the abandons.
     *
     * @param {RacingPlayer[]} players - on the track
     * @returns {{id: int, race: object|null}[]} race: the player's race display, null for an abandon
     */
    standings(players) {
        const byPlace = players.slice().sort((a, b) => (a.getRace().place - b.getRace().place));

        return [
            ...byPlace.map((player) => ({id: player.getId(), race: player.getRace()})),
            ...this.abandons.map((id) => ({id: id, race: null}))
        ];
    }

    /**
     * The standings as the modal shows them (RacingStandingsModal), from what every device has: the races, the end of
     * the race, the lobby.
     *
     * @param {RacingPlayerRoster}    roster
     * @param {function(int): string} nicknameOf
     * @returns {{rows: object[], over: boolean}}
     */
    standingRows(roster, nicknameOf) {
        const onTrack = roster.getAll().filter((player) => (player.getRace() !== null));
        const rows    = this.standings(onTrack).map((entry, index) => {
            const race = entry.race;
            return {
                place:     ((race !== null) ? (index + 1) : null),
                nickname:  nicknameOf(entry.id),
                color:     RacingCarColors.cssOfSlot(entry.id),
                status:    RacingRaceOutcome.statusOf(race),
                raceMs:    ((race !== null) ? RacingRaceControl.raceMs(race) : null),
                bestLapMs: (((race !== null) && (race.lapTimes.length > 0)) ? Math.min(...race.lapTimes) : null),
                laps:      ((race !== null) ? race.lapTimes.length : 0),
                own:       (entry.id === roster.getLocal().getId())
            };
        });

        return {rows: rows, over: this.over};
    }

    /**
     * @param {object|null} race - a player's race, null once it left the race
     * @returns {string} where it stands: FINISHED, STOPPED (the time ran out), RACING or ABANDON
     */
    static statusOf(race) {
        if (race === null) {
            return RacingRaceOutcome.ABANDON;
        }
        if (race.finished && !race.stopped) {
            return RacingRaceOutcome.FINISHED;
        }

        return ((race.stopped) ? RacingRaceOutcome.STOPPED : RacingRaceOutcome.RACING);
    }
}

RacingRaceOutcome.FINISH_WINDOW_MS = 30000;
RacingRaceOutcome.FINISHED         = 'finished';
RacingRaceOutcome.STOPPED          = 'stopped';
RacingRaceOutcome.RACING           = 'racing';
RacingRaceOutcome.ABANDON          = 'abandon';
