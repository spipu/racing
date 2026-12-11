/**
 * The races this device's player has finished (classified), by course,
 * variant and car, kept in the `finished` store of the spipuracing database,
 * and what they unlock (user decisions):
 * - a course's Normal is always open; its Mirror opens once a race of that
 *   course is finished in Normal, its Reverse and Reverse + Mirror once one is
 *   finished in Mirror, whatever the car;
 * - in the gallery, a car once every course is finished in Normal with it, a
 *   course once it is finished in its four variants, whatever the car;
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
     * @param {{kind: string, code: string}} item - a gallery item: kind GALLERY_CAR or GALLERY_COURSE, its catalog code
     * @returns {boolean} shown in the gallery
     */
    isGalleryUnlocked(item) {
        if (item.kind === RacingProgress.GALLERY_CAR) {
            const normal = RacingCourseVariants.of(false, false);
            return racingCatalog.getCourses().every((course) => this._finished.has(RacingProgress._key(course.code, normal.mirror, normal.reverse, item.code)));
        }

        return RacingCourseVariants.ALL.every((variant) => this._finishedIn(item.code, variant));
    }

    /**
     * @returns {{kind: string, code: string}[]} the gallery's items, in its order: the cars, then the courses
     */
    galleryItems() {
        return [
            ...racingCatalog.getCars().map((car) => ({kind: RacingProgress.GALLERY_CAR, code: car.code})),
            ...racingCatalog.getCourses().map((course) => ({kind: RacingProgress.GALLERY_COURSE, code: course.code})),
        ];
    }

    /**
     * @param {{kind: string, code: string}} item - a gallery item
     * @returns {string} its name: the car's or the course's
     */
    static galleryName(item) {
        return ((item.kind === RacingProgress.GALLERY_CAR) ? racingCatalog.getCars().find((car) => (car.code === item.code)) : racingCatalog.getCourse(item.code)).name;
    }

    /**
     * @returns {boolean} an item of the gallery is unlocked
     */
    hasGalleryItem() {
        return this.galleryItems().some((item) => this.isGalleryUnlocked(item));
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
     * Keeps a finished race; resolves to what it unlocked: the variants, then the gallery's items.
     *
     * @returns {Promise<{variants: {course: string, variant: object}[], gallery: {kind: string, code: string}[]}>}
     */
    async finish(course, mirror, reverse, car) {
        const before  = this._unlockedVariants();
        const gallery = this.galleryItems().filter((item) => !this.isGalleryUnlocked(item));
        const key     = RacingProgress._key(course, mirror, reverse, car);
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

        return {
            variants: this._unlockedVariants().filter((entry) => !before.some((old) => ((old.course === entry.course) && (old.variant === entry.variant)))),
            gallery:  gallery.filter((item) => this.isGalleryUnlocked(item)),
        };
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

RacingProgress.GALLERY_CAR    = 'car';
RacingProgress.GALLERY_COURSE = 'course';

const racingProgress = new RacingProgress();
