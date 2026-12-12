/**
 * The message of a session over the race (a turn waiting for a player, a pause), shown until replaced, over the HUD
 * and sized by the display as the HUD is; its text is kept across a renderer swap, which builds the display again.
 */
class RacingSessionNoticeLayer {
    constructor() {
        this._text = null;
        this._el   = null;
        this._root = null;
    }

    /**
     * A new display: the message shown on it, if any.
     *
     * @param {HTMLElement} display
     */
    attach(display) {
        this._root = display;
        this._el   = null;

        return this.set(this._text);
    }

    /**
     * @param {string|null} text - null hides it
     */
    set(text) {
        this._text = text;
        if ((this._root === null) || ((this._el === null) && (text === null))) {
            return this;
        }
        if (this._el === null) {
            const layer = AppMenuDom.addElement(this._root, 'div', 'racing-game-notice-layer');
            this._el    = AppMenuDom.addElement(layer, 'div', 'racing-game-notice');
        }
        this._el.textContent   = (text ?? '');
        this._el.style.display = ((text !== null) ? '' : 'none');

        return this;
    }
}
