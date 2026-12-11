/**
 * The spipuracing database, version by version.
 *
 * Records:
 *  - setting: {id, key, value}
 *  - record: {id, course, mirror, reverse (0 | 1: a boolean is not a valid IndexedDB key), car, lapMs, raceMs,
 *    checkpointsMs}: one per course, variant and car; lapMs / raceMs null until set (version 2: bestTime, without
 *    reverse, copied into record with reverse 0 by version 3)
 *  - finished: {id, course, mirror, reverse, car}: a race finished (classified) on this device; filled by version 4 from
 *    the records with a race time (RacingProgress)
 */
class RacingDatabaseSchema {
    /**
     * @returns {AppDatabaseSchema}
     */
    static build() {
        return new AppDatabaseSchema(RacingDatabaseSchema.NAME)
            .addVersion(1, (upgrade) => {
                upgrade.createStore(RacingDatabaseSchema.SETTING, {indexes: [{name: RacingDatabaseSchema.SETTING_BY_KEY, keyPath: 'key', unique: true}]});
            })
            .addVersion(2, (upgrade) => {
                upgrade.createStore(RacingDatabaseSchema.BEST_TIME_V2, {indexes: [{name: RacingDatabaseSchema.RECORD_BY_RACE, keyPath: ['course', 'mirror', 'car'], unique: true}]});
            })
            .addVersion(3, async (upgrade) => {
                upgrade.createStore(RacingDatabaseSchema.RECORD, {indexes: [{name: RacingDatabaseSchema.RECORD_BY_RACE, keyPath: ['course', 'mirror', 'reverse', 'car'], unique: true}]});
                await upgrade.copy(RacingDatabaseSchema.BEST_TIME_V2, RacingDatabaseSchema.RECORD, (record) => ({...record, reverse: 0}));
                upgrade.deleteStore(RacingDatabaseSchema.BEST_TIME_V2);
            })
            .addVersion(4, async (upgrade) => {
                upgrade.createStore(RacingDatabaseSchema.FINISHED, {indexes: [{name: RacingDatabaseSchema.FINISHED_BY_RACE, keyPath: ['course', 'mirror', 'reverse', 'car'], unique: true}]});
                await upgrade.copy(RacingDatabaseSchema.RECORD, RacingDatabaseSchema.FINISHED, (record) => (((record.raceMs ?? null) === null) ? null : {
                    course:  record.course,
                    mirror:  record.mirror,
                    reverse: record.reverse,
                    car:     record.car,
                }));
            });
    }
}

RacingDatabaseSchema.NAME              = 'spipuracing';
RacingDatabaseSchema.SETTING           = 'setting';
RacingDatabaseSchema.SETTING_BY_KEY    = 'key';
RacingDatabaseSchema.RECORD            = 'record';
RacingDatabaseSchema.RECORD_BY_RACE    = 'race';
RacingDatabaseSchema.FINISHED          = 'finished';
RacingDatabaseSchema.FINISHED_BY_RACE  = 'race';
// The store of the records before the reverse variants (version 2).
RacingDatabaseSchema.BEST_TIME_V2      = 'bestTime';
