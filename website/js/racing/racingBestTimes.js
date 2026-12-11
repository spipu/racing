/**
 * Best lap and best race time of each course, variant (mirror, reverse) and
 * car, kept in the `record` store of the spipuracing database (this device's player only),
 * with the lap times at the two checkpoints of the best lap (the splits of the
 * original are shown against them).
 */
class RacingBestTimes {
    constructor() {
        this._database = null;
    }

    /**
     * @param {AppDatabase} database - the opened database holding the store
     */
    init(database) {
        this._database = database;

        return this;
    }

    // False when the storage could not open.
    isReady() {
        return (this._database !== null);
    }

    /**
     * @returns {Promise<{lapMs: int|null, raceMs: int|null, checkpointsMs: int[]|null}>} null without a record
     */
    async get(course, mirror, reverse, car) {
        const record = await this._find(course, mirror, reverse, car);

        return {lapMs: (record?.lapMs ?? null), raceMs: (record?.raceMs ?? null), checkpointsMs: (record?.checkpointsMs ?? null)};
    }

    /**
     * Keeps the better of the stored and the new times.
     *
     * @param {int|null}   lapMs         - best lap of the race
     * @param {int|null}   raceMs        - total time, null when the race was not finished
     * @param {int[]|null} checkpointsMs - lap times at the checkpoints of that best lap
     * @returns {Promise<{newLap: boolean, newRace: boolean}>}
     */
    async record(course, mirror, reverse, car, lapMs, raceMs, checkpointsMs = null) {
        const stored  = await this._find(course, mirror, reverse, car);
        const best    = (previous, value) => (((value !== null) && ((previous === null) || (value < previous))) ? value : previous);
        const lap     = best((stored?.lapMs ?? null), lapMs);
        const race    = best((stored?.raceMs ?? null), raceMs);
        const changes = {newLap: (lap !== (stored?.lapMs ?? null)), newRace: (race !== (stored?.raceMs ?? null))};
        if (changes.newLap || changes.newRace) {
            await this._database.upsert(RacingDatabaseSchema.RECORD, RacingDatabaseSchema.RECORD_BY_RACE, {
                course:        course,
                mirror:        RacingBestTimes.flagKey(mirror),
                reverse:       RacingBestTimes.flagKey(reverse),
                car:           car,
                lapMs:         lap,
                raceMs:        race,
                checkpointsMs: ((changes.newLap) ? checkpointsMs : (stored?.checkpointsMs ?? null)),
            });
        }

        return changes;
    }

    /**
     * @returns {Promise<object[]>} every record: {course, mirror (0 | 1), reverse (0 | 1), car, lapMs, raceMs, checkpointsMs}
     */
    getAll() {
        return this._database.getAll(RacingDatabaseSchema.RECORD);
    }

    // The records of one course variant, every car.
    async clearCourse(course, mirror, reverse) {
        for (const record of await this.getAll()) {
            if ((record.course === course) && RacingBestTimes.isVariant(record, mirror, reverse)) {
                await this._database.delete(RacingDatabaseSchema.RECORD, record.id);
            }
        }
    }

    async clearAll() {
        await this._database.clear(RacingDatabaseSchema.RECORD);
    }

    /**
     * @returns {boolean} the record is of that variant
     */
    static isVariant(record, mirror, reverse) {
        return ((record.mirror === RacingBestTimes.flagKey(mirror)) && (record.reverse === RacingBestTimes.flagKey(reverse)));
    }

    // A flag as a record stores it.
    static flagKey(flag) {
        return ((flag === true) ? 1 : 0);
    }

    _find(course, mirror, reverse, car) {
        return this._database.getByIndex(RacingDatabaseSchema.RECORD, RacingDatabaseSchema.RECORD_BY_RACE,
            [course, RacingBestTimes.flagKey(mirror), RacingBestTimes.flagKey(reverse), car]);
    }
}

const racingBestTimes = new RacingBestTimes();
