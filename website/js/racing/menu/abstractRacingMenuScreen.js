/**
 * Base class of the Spipu-Racing menu screens: the socle skeleton
 * (AppMenuAbstractScreen) with the racing title.
 */
class AbstractRacingMenuScreen extends AppMenuAbstractScreen {
    /**
     * @param {RacingMenuNavigator} navigator
     * @param {AppMenuDisplay}      display
     */
    constructor(navigator, display) {
        super(display);

        this._navigator = navigator;
    }

    _titleText() {
        return RacingMenuNavigator.BRAND;
    }

    /**
     * The bottom row of a screen listing the base courses: one button per course variant on the left, Back on the
     * right. A variant button shows its variant at once; the one shown is marked active.
     *
     * @param {HTMLElement}                panel
     * @param {function(Object): void}     onVariant receives an entry of RacingMenuNavigator.COURSE_VARIANTS
     * @returns {function(Object): void}   marks the button of the given variant active
     */
    _addVariantRow(panel, onVariant) {
        const actions  = this._addElement('div', 'app-menu-actions app-menu-actions-split', panel);
        const group    = this._addElement('div', 'app-menu-actions', actions);
        const variants = RacingMenuNavigator.COURSE_VARIANTS;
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
