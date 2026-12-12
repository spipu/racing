/**
 * What a race leaves on this device: the record it races against and the best times it beats (racingBestTimes), the
 * race finished in the progress and what it unlocked (racingProgress). A storage error never stops the race: it is
 * only told in the console.
 */
class RacingRaceRecords {
    /**
     * @param {{course: string, mirror: boolean, reverse: boolean, car: string}} selection
     */
    constructor(selection) {
        this._selection = selection;
    }

    /**
     * @returns {Promise<{lapMs: number, checkpointsMs: (number|null)[]}|null>} the record of this device, null before a
     *          first lap (no record of the original: user decision)
     */
    async storedRecord() {
        const selection = this._selection;
        if (!racingBestTimes.isReady()) {
            return null;
        }
        const best = await racingBestTimes.get(selection.course, selection.mirror, selection.reverse, selection.car).catch(() => null);
        if ((best === null) || (best.lapMs === null)) {
            return null;
        }

        return {lapMs: best.lapMs, checkpointsMs: (best.checkpointsMs ?? new Array(RacingRaceControl.CHECKPOINTS).fill(null))};
    }

    /**
     * Into the best times of this device: a lap as soon as it beats the record, the race time at the finish.
     *
     * @returns {Promise<{newLap: boolean, newRace: boolean}>}
     */
    saveRecord(lapMs, raceMs, checkpointsMs) {
        const selection = this._selection;
        if (!racingBestTimes.isReady()) {
            return Promise.resolve(RacingRaceRecords.NO_RECORD);
        }

        return racingBestTimes.record(selection.course, selection.mirror, selection.reverse, selection.car, lapMs, raceMs, checkpointsMs).catch((error) => {
            console.warn('RacingRaceRecords - best times not saved: ' + error.message);
            return RacingRaceRecords.NO_RECORD;
        });
    }

    /**
     * The race finished, kept in the progress of this device.
     *
     * @returns {Promise<{variants: object[], gallery: object[]}>} what it unlocked (nothing on a storage error)
     */
    finish() {
        const selection = this._selection;

        return racingProgress.finish(selection.course, selection.mirror, selection.reverse, selection.car).catch((error) => {
            console.warn('RacingRaceRecords - progress not saved: ' + error.message);
            return RacingRaceRecords.NOTHING_UNLOCKED;
        });
    }
}

RacingRaceRecords.NO_RECORD        = Object.freeze({newLap: false, newRace: false});
RacingRaceRecords.NOTHING_UNLOCKED = Object.freeze({variants: [], gallery: []});
