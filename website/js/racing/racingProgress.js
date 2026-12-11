/**
 * The races this device's player has finished (classified), by course,
 * variant and car, kept in the `finished` store of the spipuracing database,
 * and what they unlock (user decisions):
 * - a course's Normal is always open; its Mirror opens once a race of that
 *   course is finished in Normal, its Reverse and Reverse + Mirror once one is
 *   finished in Mirror, whatever the car;
 * - clearing the best times keeps them; "clear the progress" locks again.
 * Read once at start, then answered from memory; without a storage, the
 * session's finishes are kept in memory only.
 */
class RacingProgress {
    constructor() {
        this._database = null;
        this._finished = new Set();
    }

    /**
     * @param {AppDatabase} database - the opened database holding the store
     * @returns {Promise<RacingProgress>}
     */
    async init(database) {
        this._database = database;
        for (const row of await database.getAll(RacingDatabaseSchema.FINISHED)) {
            this._finished.add(RacingProgress._key(row.course, (row.mirror === 1), (row.reverse === 1), row.car));
        }

        return this;
    }

    /**
     * @param {string} course
     * @param {{mirror: boolean, reverse: boolean}} variant - an entry of RacingCourseVariants.ALL
     * @returns {boolean} the variant of the course can be raced
     */
    isUnlocked(course, variant) {
        const needed = RacingProgress.neededVariant(variant);

        return ((needed === null) || this._finishedIn(course, needed));
    }

    /**
     * @param {{mirror: boolean, reverse: boolean}} variant
     * @returns {{mirror: boolean, reverse: boolean}|null} the variant to finish a race in to unlock it, null if open
     */
    static neededVariant(variant) {
        if (variant.reverse) {
            return RacingCourseVariants.of(true, false);
        }
        if (variant.mirror) {
            return RacingCourseVariants.of(false, false);
        }

        return null;
    }

    /**
     * Keeps a finished race; resolves to the variants it unlocked: [{course, variant}].
     *
     * @returns {Promise<{course: string, variant: object}[]>}
     */
    async finish(course, mirror, reverse, car) {
        const before = this._unlockedVariants();
        const key    = RacingProgress._key(course, mirror, reverse, car);
        if (!this._finished.has(key)) {
            this._finished.add(key);
            if (this._database !== null) {
                await this._database.upsert(RacingDatabaseSchema.FINISHED, RacingDatabaseSchema.FINISHED_BY_RACE, {
                    course:  course,
                    mirror:  RacingBestTimes.flagKey(mirror),
                    reverse: RacingBestTimes.flagKey(reverse),
                    car:     car,
                });
            }
        }

        return this._unlockedVariants().filter((entry) => !before.some((old) => ((old.course === entry.course) && (old.variant === entry.variant))));
    }

    /**
     * Locks everything again: every finished race forgotten (the best times stay).
     */
    async clearAll() {
        this._finished.clear();
        if (this._database !== null) {
            await this._database.clear(RacingDatabaseSchema.FINISHED);
        }
    }

    // Every locked-at-first variant now open: [{course, variant}].
    _unlockedVariants() {
        const open = [];
        for (const course of racingCatalog.getCourses()) {
            for (const variant of RacingCourseVariants.ALL) {
                if ((RacingProgress.neededVariant(variant) !== null) && this.isUnlocked(course.code, variant)) {
                    open.push({course: course.code, variant: variant});
                }
            }
        }

        return open;
    }

    // A race of the course finished in the variant, with any car.
    _finishedIn(course, variant) {
        return racingCatalog.getCars().some((car) => this._finished.has(RacingProgress._key(course, variant.mirror, variant.reverse, car.code)));
    }

    static _key(course, mirror, reverse, car) {
        return [course, RacingBestTimes.flagKey(mirror), RacingBestTimes.flagKey(reverse), car].join('|');
    }
}

const racingProgress = new RacingProgress();
