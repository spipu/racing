/**
 * How a race is named on its pause and results screens: the course in its variant, the car and its gearbox, and what
 * the race unlocked.
 */
class RacingRaceLabels {
    /**
     * @param {{course: string, mirror: boolean, reverse: boolean, car: string, gearbox: string}} selection
     */
    constructor(selection) {
        this._selection = selection;
    }

    /**
     * @returns {{title: string, subtitles: string[]}} the course, its variant, the car and its gearbox
     */
    pauseHeader() {
        const selection = this._selection;
        const variant   = RacingCourseVariants.of(selection.mirror, selection.reverse);

        return {
            title:     racingCatalog.getCourse(selection.course).name,
            subtitles: [appTranslator.get(variant.labelCode), this._carLabel()]
        };
    }

    /**
     * @param {{variants: object[], gallery: object[]}} opened - what the race unlocked (RacingProgress.finish)
     * @returns {{title: string, subtitle: string, unlocked: (string|null)}} the course in its variant, finished, the
     *          car and its gearbox, and "Unlocked: Bay Bridge - Mirrored, Formula in the gallery" (null when nothing)
     */
    resultsHeader(opened) {
        const selection = this._selection;
        const course    = RacingCourseVariants.label(racingCatalog.getCourse(selection.course).name, selection.mirror, selection.reverse);

        return {
            title:    appTranslator.get('race.results.title', {course: course}),
            subtitle: this._carLabel(),
            unlocked: RacingRaceLabels._unlockedText(opened)
        };
    }

    // "Formula - Automatic".
    _carLabel() {
        const car = racingCatalog.getCars().find((entry) => (entry.code === this._selection.car)).name;

        return appTranslator.get('race.carGearbox', {car: car, gearbox: appTranslator.get('value.gearbox.' + this._selection.gearbox)});
    }

    static _unlockedText(opened) {
        const names = [
            ...opened.variants.map((entry) => RacingCourseVariants.label(racingCatalog.getCourse(entry.course).name, entry.variant.mirror, entry.variant.reverse)),
            ...opened.gallery.map((item) => appTranslator.get('gallery.unlockedItem', {item: RacingProgress.galleryName(item)})),
        ];
        if (names.length === 0) {
            return null;
        }

        return appTranslator.get('race.results.unlocked', {items: new Intl.ListFormat(appTranslator.getLocale(), {type: 'conjunction'}).format(names)});
    }
}
