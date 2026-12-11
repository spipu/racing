/**
 * Best laps of this device: one row per base course, in the variant chosen by
 * the bottom buttons (Normal on opening), one column per car. Only the cross of
 * a row clears that course in that variant, after a confirmation (user
 * decision): the crosses are the entries of the navigation (keyboard, gamepad),
 * and a click, a tap or the mouse on a row only selects its cross: the row is
 * highlighted, nothing is cleared. Every best time is cleared from the Race tab
 * of the options. A course not unlocked in the variant is greyed, without a
 * cross (RacingProgress).
 */
class BestLapsScreen extends AbstractRacingMenuScreen {
    /**
     * @param {RacingMenuNavigator} navigator
     * @param {AppMenuDisplay}      display
     */
    constructor(navigator, display) {
        super(navigator, display);

        this._listEl      = null;
        this._markVariant = null;
        this._variant     = null;
    }

    _build() {
        const {panel, listEl} = this._buildPanel(appTranslator.get('menu.bestLaps'));

        // Above the list: it stays in view while the list scrolls.
        const header = document.createElement('div');
        header.className = 'racing-best-laps-row racing-best-laps-header';
        panel.insertBefore(header, listEl);
        AppMenuDom.addText(header, 'racing-best-laps-course', appTranslator.get('records.course'));
        for (const car of racingCatalog.getCars()) {
            AppMenuDom.addText(header, 'racing-best-laps-time', car.name);
        }
        AppMenuDom.addText(header, 'racing-best-laps-reset', '');

        this._listEl      = listEl;
        this._markVariant = this._addVariantRow(panel, (variant) => this._showVariant(variant));
        this._showVariant(RacingCourseVariants.ALL[0]);
    }

    _onBack() {
        this._navigator.showMainMenu();
    }

    // The rows of the variant, on the entry selected before; the focus stays on a bottom button that has it.
    _showVariant(variant) {
        const cars     = racingCatalog.getCars();
        const cells    = new Map();
        const selected = Math.max(0, this._nav.getSelectedIndex());

        this._variant = variant;
        this._clearList(this._listEl);
        let crosses = 0;
        for (const course of racingCatalog.getCourses()) {
            const row = AppMenuDom.addElement(this._listEl, 'div', 'app-menu-item racing-best-laps-row');
            AppMenuDom.addText(row, 'app-menu-item-label racing-best-laps-course', course.name);
            for (const car of cars) {
                cells.set(BestLapsScreen._key(course.code, car.code), AppMenuDom.addText(row, 'racing-best-laps-time', RacingTime.NONE));
            }
            if (!racingProgress.isUnlocked(course.code, variant)) {
                row.classList.add('app-menu-item-disabled');
                AppMenuDom.addText(row, 'racing-best-laps-reset', '');
                continue;
            }
            const crossIndex = crosses++;
            const reset      = AppMenuDom.addDeleteButton(row, appTranslator.get('records.resetCourse'), () => this._confirmClear(course));
            reset.classList.add('racing-best-laps-reset');
            this._nav.addButtonItem(reset);
            // The cross stops its own click: a click on the row is the rest of it, which only selects.
            row.addEventListener('click', () => this._nav.selectIndex(crossIndex));
            row.addEventListener('mousemove', () => this._nav.selectIndex(crossIndex));
        }
        this._markVariant(variant);
        this._nav.restoreIndex(Math.min(selected, Math.max(0, (crosses - 1))));
        this._fill(cells, variant);
    }

    // The best lap of each course and car of the variant, once read; a list switched meanwhile is left alone.
    _fill(cells, variant) {
        if (!racingBestTimes.isReady()) {
            return;
        }
        racingBestTimes.getAll().then((records) => {
            if (this._variant !== variant) {
                return;
            }
            for (const record of records) {
                const cell = (RacingBestTimes.isVariant(record, variant.mirror, variant.reverse) ? cells.get(BestLapsScreen._key(record.course, record.car)) : undefined);
                if ((cell !== undefined) && ((record.lapMs ?? null) !== null)) {
                    cell.textContent = RacingTime.format(record.lapMs);
                }
            }
        }).catch((error) => this._failed(error));
    }

    _confirmClear(course) {
        const variant = this._variant;
        const label   = RacingCourseVariants.label(course.name, variant.mirror, variant.reverse);
        new AppMenuModal(this._display).confirm(appTranslator.get('records.resetCourseConfirm', {course: label}), () => {
            racingBestTimes.clearCourse(course.code, variant.mirror, variant.reverse).then(() => this._showVariant(variant), (error) => this._failed(error));
        }, null, null, true, appTranslator.get('records.resetDetail'));
    }

    _failed(error) {
        new AppMenuModal(this._display).showError(appTranslator.get('records.failed'), error.message);
    }

    static _key(course, car) {
        return (course + '|' + car);
    }
}
