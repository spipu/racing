/**
 * A screen listing the base courses in one variant at a time (the course screen, the best laps screen): the variant
 * chosen by the bottom buttons, Normal on opening, Back on the right; a course not unlocked in the variant stays in the
 * list (RacingProgress). The list is built again on each variant, on the entry selected before; the focus stays on a
 * bottom button that has it.
 */
class AbstractVariantListScreen extends AbstractRacingMenuScreen {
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

    /**
     * @param {string} titleCode - translation of the panel's subtitle
     */
    _buildVariantList(titleCode) {
        const {panel, listEl} = this._buildPanel(appTranslator.get(titleCode));

        this._addListHeader(panel, listEl);
        this._listEl      = listEl;
        this._markVariant = this._addVariantRow(panel, (variant) => this._showVariant(variant));
        this._showVariant(RacingCourseVariants.ALL[0]);
    }

    _showVariant(variant) {
        const selected = Math.max(0, this._nav.getSelectedIndex());
        let entries    = 0;

        this._variant = variant;
        this._clearList(this._listEl);
        this._beginRows(variant);
        for (const course of racingCatalog.getCourses()) {
            if (this._addCourseRow(course, variant, racingProgress.isUnlocked(course.code, variant), entries)) {
                entries++;
            }
        }
        this._markVariant(variant);
        this._nav.restoreIndex(Math.min(selected, Math.max(0, (entries - 1))));
        this._endRows(variant);
    }

    /**
     * Something over the list (it stays in view while the list scrolls); none by default.
     */
    _addListHeader(panel, listEl) {
    }

    // Before the rows of a variant.
    _beginRows(variant) {
    }

    /**
     * @param {{code: string, name: string}} course
     * @param {object}  variant    - an entry of RacingCourseVariants.ALL
     * @param {boolean} unlocked   - the course can be raced in the variant
     * @param {int}     entryIndex - the index the row's entry of the navigation would take
     * @returns {boolean} the row added an entry to the navigation
     */
    _addCourseRow(course, variant, unlocked, entryIndex) {
        throw new Error('AbstractVariantListScreen: _addCourseRow not implemented');
    }

    // Once the rows of a variant are in.
    _endRows(variant) {
    }

    /**
     * @param {{name: string}} course
     * @param {object}         variant - an entry of RacingCourseVariants.ALL, locked for the course
     * @returns {string} how to unlock it: "Finish Big Forest in Normal"
     */
    _lockHint(course, variant) {
        return appTranslator.get('course.locked', {course: course.name, variant: appTranslator.get(RacingProgress.neededVariant(variant).labelCode)});
    }

    // One button per course variant on the left (each shows its variant at once, unlocked or not: its locked courses
    // say how to unlock them), Back on the right; returns what marks the shown one active.
    _addVariantRow(panel, onVariant) {
        const actions  = this._addElement('div', 'app-menu-actions app-menu-actions-split', panel);
        const group    = this._addElement('div', 'app-menu-actions', actions);
        const variants = RacingCourseVariants.ALL;
        const buttons  = variants.map((variant) => {
            const button = this._addButton(appTranslator.get(variant.labelCode), () => onVariant(variant), group);
            button.classList.add('app-menu-tab');

            return button;
        });
        const back = this._addButton(appTranslator.get('menu.back'), () => this._onBack(), actions);
        AppMenuDom.markBack(back);
        this._nav.setBottomButtons([...buttons, back], back);

        return (shown) => {
            buttons.forEach((button, index) => button.classList.toggle('app-menu-tab-active', (variants[index] === shown)));
        };
    }
}
