/**
 * The gallery (user decisions, after light-lane's): on the left the list of its items, the cars then the courses, the
 * locked ones as "???" (greyed, in the view a notice and how to unlock it); on the right the item highlighted in 3D (RacingGalleryView).
 * Up / Down walk the list, Left / Right (held), the gamepad's d-pad or stick, or a finger dragged across the view turn
 * the item. The rules of the items are RacingProgress's.
 */
class GalleryScreen extends AbstractRacingMenuScreen {
    constructor(navigator, display) {
        super(navigator, display);

        this._view      = null;
        this._lockedEl  = null;
        this._hintEl    = null;
        this._all       = [];      // every item, in the order of the list
        this._items     = [];      // the items in the order of their list entries, null where locked
        this._held      = {left: false, right: false};
        this._swipeX    = null;    // the finger's last position on the view, null while none is down
        this._swipeY    = 0;
        this._swipeId   = null;    // the pointer followed (the first down; another finger is ignored)
        this._onKeyDown = (event) => this._key(event, true);
        this._onKeyUp   = (event) => this._key(event, false);
        this._onBlur    = () => this._release();
    }

    _build() {
        const {panel, listEl} = this._buildPanel(appTranslator.get('menu.gallery'));
        const detail = this._addDetailPanel();
        this._container.classList.add('racing-gallery');
        detail.classList.add('racing-gallery-detail');
        const host     = AppMenuDom.addElement(detail, 'div', 'racing-gallery-view');
        this._lockedEl = AppMenuDom.addElement(detail, 'div', 'racing-gallery-locked');
        AppMenuDom.addText(this._lockedEl, 'racing-gallery-locked-title', appTranslator.get('gallery.notUnlocked'));
        this._hintEl   = AppMenuDom.addText(this._lockedEl, 'racing-gallery-locked-hint', '');
        this._bindSwipe(host);

        // Every item in the list, the locked ones too: "???", greyed, nothing in the view but a notice.
        this._all   = racingProgress.galleryItems();
        this._items = this._all.map((item) => (racingProgress.isGalleryUnlocked(item) ? item : null));
        for (const item of this._items) {
            const entry = this._nav.addItemIn(listEl, ((item !== null) ? RacingProgress.galleryName(item) : appTranslator.get('gallery.locked')), () => {});
            if (item === null) {
                entry.classList.add(GalleryScreen.LOCKED_CLASS);
            }
        }
        this._addBackButton(panel);
        this._nav.setOnSelect((index) => this._select(index));

        // Its first item shown by the selection (setOnSelect).
        this._view = new RacingGalleryView(host).start(null);
        this._nav.selectFirst();
        document.addEventListener('keydown', this._onKeyDown);
        document.addEventListener('keyup', this._onKeyUp);
        window.addEventListener('blur', this._onBlur);
    }

    hide() {
        this._swipeX  = null;
        this._swipeId = null;
        document.removeEventListener('keydown', this._onKeyDown);
        document.removeEventListener('keyup', this._onKeyUp);
        window.removeEventListener('blur', this._onBlur);
        if (this._view !== null) {
            this._view.stop();
            this._view = null;
        }

        return super.hide();
    }

    _onBack() {
        this._navigator.showMainMenu();
    }

    _select(index) {
        const item = this._items[index];
        if ((item === undefined) || (this._view === null)) {
            return;
        }
        this._lockedEl.classList.toggle(GalleryScreen.SHOWN_CLASS, (item === null));
        if (item === null) {
            this._hintEl.textContent = GalleryScreen._hint(this._all[index]);
        }
        this._view.show(item);
    }

    // How to unlock a locked item: "Finish every course in Normal with the Formula", "Finish Big Forest in every variant".
    static _hint(item) {
        const name = RacingProgress.galleryName(item);

        return appTranslator.get(((item.kind === RacingProgress.GALLERY_CAR) ? 'gallery.hintCar' : 'gallery.hintCourse'), {item: name});
    }

    // Left / Right held turn the item (the list's own navigation ignores them: its entries have no value to change).
    _key(event, down) {
        if ((event.key !== GalleryScreen.KEY_LEFT) && (event.key !== GalleryScreen.KEY_RIGHT)) {
            return;
        }
        this._held[(event.key === GalleryScreen.KEY_LEFT) ? 'left' : 'right'] = (down && !this._navBlocked());
        this._applyTurn();
    }

    _release() {
        this._held.left  = false;
        this._held.right = false;
        this._applyTurn();
    }

    _applyTurn() {
        if (this._view !== null) {
            this._view.setTurn((this._held.right ? 1 : 0) - (this._held.left ? 1 : 0));
        }
    }

    // A finger (or the mouse, button down) moved across the view turns the item, up and down too.
    _bindSwipe(host) {
        host.addEventListener('pointerdown', (event) => {
            if (this._swipeId !== null) {
                return;
            }
            this._swipeId = event.pointerId;
            this._swipeX  = event.clientX;
            this._swipeY  = event.clientY;
            host.setPointerCapture(event.pointerId);
        });
        host.addEventListener('pointermove', (event) => {
            if ((this._swipeX === null) || (event.pointerId !== this._swipeId) || (this._view === null)) {
                return;
            }
            this._view.swipe((event.clientX - this._swipeX), (event.clientY - this._swipeY));
            this._swipeX = event.clientX;
            this._swipeY = event.clientY;
        });
        const end = (event) => {
            if (event.pointerId !== this._swipeId) {
                return;
            }
            this._swipeX  = null;
            this._swipeId = null;
        };
        host.addEventListener('pointerup', end);
        host.addEventListener('pointercancel', end);
        host.addEventListener('lostpointercapture', end);
    }
}

GalleryScreen.KEY_LEFT     = 'ArrowLeft';
GalleryScreen.KEY_RIGHT    = 'ArrowRight';
// A locked item of the gallery.
GalleryScreen.LOCKED_CLASS = 'racing-menu-locked';
// The notice of a locked item, shown.
GalleryScreen.SHOWN_CLASS  = 'racing-gallery-locked-shown';
