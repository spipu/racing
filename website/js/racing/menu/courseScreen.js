/**
 * Choice of the course: the base courses, in the variant chosen by the bottom
 * buttons (Normal on opening); a course not unlocked in that variant stays in
 * the list, greyed and inactive, with how to unlock it (RacingProgress).
 */
class CourseScreen extends AbstractRacingMenuScreen {
    /**
     * @param {RacingMenuNavigator} navigator
     * @param {AppMenuDisplay}      display
     */
    constructor(navigator, display) {
        super(navigator, display);

        this._listEl      = null;
        this._markVariant = null;
    }

    _build() {
        const {panel, listEl} = this._buildPanel(appTranslator.get('menu.course'));

        this._listEl      = listEl;
        this._markVariant = this._addVariantRow(panel, (variant) => this._showVariant(variant));
        this._showVariant(RacingCourseVariants.ALL[0]);
    }

    _onBack() {
        this._navigator.leaveCourses();
    }

    // The courses of the variant, on the entry selected before; the focus stays on a bottom button that has it.
    _showVariant(variant) {
        const selected = Math.max(0, this._nav.getSelectedIndex());

        this._clearList(this._listEl);
        for (const course of racingCatalog.getCourses()) {
            if (!racingProgress.isUnlocked(course.code, variant)) {
                const item = this._addListItem(this._listEl, course.name, () => {});
                item.classList.add('racing-course-locked');
                this._addListItemInfos(item, AbstractRacingMenuScreen.lockHint(course, variant));
                continue;
            }
            this._addListItem(this._listEl, course.name, () => {
                this._navigator.openCars({course: course.code, mirror: variant.mirror, reverse: variant.reverse});
            });
        }
        this._markVariant(variant);
        this._nav.restoreIndex(selected);
    }
}
