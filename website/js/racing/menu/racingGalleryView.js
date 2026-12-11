/**
 * The gallery's 3D view (user decisions, after light-lane's): a car or a whole course as a scale model, in a canvas of
 * the gallery screen, framed on its bounding sphere, rendered as in a race. It turns on its own (a turn in
 * TURN_PERIOD seconds) until the player turns it (Left / Right held, the gamepad's d-pad or stick, a finger or the
 * mouse dragged across: up and down too, the camera going higher or lower), then stays where it was left until the
 * next item. A car is seen from a little above, a course from high above; the course's moving objects (Ferris wheel,
 * windmill...) keep moving.
 *
 * Each item is built in the loader when shown (the loader is reset: a race resets it again as it starts); the files
 * read are kept between items and visits.
 */
class RacingGalleryView {
    /**
     * @param {HTMLElement} host - the element the canvas fills (it gets the id HOST_ID)
     */
    constructor(host) {
        this._host        = host;
        this._screen      = null;
        this._engine      = null;
        this._width       = 0;
        this._height      = 0;
        this._running     = false;
        this._build       = 0;        // the item built last: a file read for an item left meanwhile is dropped
        this._instances   = [];       // the item's fixed instances (the car's parts, the course's scenery)
        this._car         = null;     // RacingCarView of a car shown
        this._objects     = null;     // RacingCourseObjects of a course shown
        this._sceneryIds  = [];       // the loader's instances of a course's scenery, until bound
        this._pivot       = [0, 0, 0];
        this._radius      = 1;
        this._angle       = 0;        // degrees about the vertical
        this._pitch       = RacingGalleryView.CAR_PITCH;
        this._pitchMin    = 0;
        this._manual      = false;    // the player turned it: no turn on its own until the next item
        this._turn        = 0;        // -1, 0, +1: Left / Right held
        this._last        = null;
        this._pad         = new AppInputGamepad();
        this._resizeTimer = null;
        // A size that changes on and on (a window dragged): the canvas built again once it rests.
        this._observer    = new ResizeObserver(() => {
            clearTimeout(this._resizeTimer);
            this._resizeTimer = setTimeout(() => this._resize(), RacingGalleryView.RESIZE_DELAY_MS);
        });
        this._frame       = (timestamp) => this._animate(timestamp);
    }

    /**
     * @param {{kind: string, code: string}|null} item - a gallery item (RacingProgress), null for none
     */
    start(item) {
        this._running = true;
        this._host.id = RacingGalleryView.HOST_ID;
        this._observer.observe(this._host);
        this._resize();
        this.show(item);
        requestAnimationFrame(this._frame);

        return this;
    }

    stop() {
        this._running = false;
        this._build++;
        clearTimeout(this._resizeTimer);
        this._observer.disconnect();
        this._clear();
        loader.reset();
        this._destroyScreen();
    }

    /**
     * @param {{kind: string, code: string}|null} item - null for a locked item: nothing drawn
     */
    show(item) {
        this._manual = false;
        this._angle  = RacingGalleryView.START_ANGLE;
        this._clear();
        const build  = ++this._build;
        if (item === null) {
            return this;
        }
        RacingGalleryView._files(item).then((files) => {
            if (this._running && (build === this._build)) {
                this._buildItem(item, files);
            }
        }).catch((error) => {
            console.warn('RacingGalleryView - item not shown: ' + error.message);
        });

        return this;
    }

    /**
     * @param {int} direction - -1 Left held, +1 Right held, 0 none
     */
    setTurn(direction) {
        this._turn = direction;

        return this;
    }

    /**
     * @param {number} dx - a finger's move across the view, pixels: the item turns
     * @param {number} dy - its move down, pixels: the camera goes higher over it
     */
    swipe(dx, dy) {
        this._manual = true;
        // The item follows the finger: a move to the right brings its near side to the right.
        this._angle += (dx * RacingGalleryView.TURN_SWIPE);
        this._pitch  = Math.max(this._pitchMin, Math.min(RacingGalleryView.PITCH_MAX, (this._pitch + (dy * RacingGalleryView.TURN_SWIPE))));

        return this;
    }

    // The JSON files an item needs, read once.
    static _files(item) {
        const base  = RacingGame.ASSETS;
        const names = ['cars.json', 'palettes.json'];
        if (item.kind === RacingProgress.GALLERY_COURSE) {
            names.push('courses/' + item.code + '.json');
        }

        return Promise.all(names.map((name) => {
            if (!RacingGalleryView._read.has(name)) {
                RacingGalleryView._read.set(name, appBootstrap.fetchJsonAsync(base + name).catch((error) => {
                    RacingGalleryView._read.delete(name);
                    throw error;
                }));
            }
            return RacingGalleryView._read.get(name);
        }));
    }

    // In a fresh loader: the item's objects, then its framing.
    _buildItem(item, [cars, palettes, course]) {
        const carScale = (1 / (RacingGame.SCENERY_UNITS_PER_METRE * RacingGame.CAR_UNITS_PER_SCENERY_UNIT));
        loader.reset();
        loader.beginBatch();
        if (item.kind === RacingProgress.GALLERY_CAR) {
            const car     = cars.cars.find((entry) => (entry.code === item.code));
            // A car wears its colours on the first course.
            const palette = new RacingPalette(palettes, racingCatalog.getCourses()[0].code, item.code);
            this._car     = new RacingCarView(new RacingModelConverter(palette), cars, car, new RacingWheelModels(cars, car), carScale, false, false);
        } else {
            // The scenery's colours are the course's (the palette's car colours are not used).
            const converter = new RacingModelConverter(new RacingPalette(palettes, item.code, cars.cars[0].code));
            const ids       = Object.values(course.models).map((model) => {
                const objectId = loader.objects().loadFromData(null, converter.toObjectData(model, (1 / RacingGame.SCENERY_UNITS_PER_METRE), false));

                return loader.instances().loadFromData(null, RacingCarView.instanceData(objectId));
            });
            this._objects   = new RacingCourseObjects(converter, course, carScale, false, false);
            this._sceneryIds = ids;
        }
        // Built from memory: the loader calls back at once.
        loader.setCallback(() => {
            loader.clearCallback();
            this._bind();
        });
        loader.endBatch();
    }

    _bind() {
        if (this._car !== null) {
            this._car.bind();
            this._car.place([0, 0, 0], 0, 0, 0, RacingGalleryView.REST_POSE);
            this._instances  = this._car.getInstances().slice();
            this._pitch      = RacingGalleryView.CAR_PITCH;
            this._pitchMin   = RacingGalleryView.CAR_PITCH_MIN;
        } else {
            this._instances  = this._sceneryIds.map((id) => loader.instances().get(id));
            this._objects.bind().animate(0);
            this._pitch      = RacingGalleryView.COURSE_PITCH;
            this._pitchMin   = RacingGalleryView.COURSE_PITCH_MIN;
        }
        this._frameInstances();
    }

    // The bounding sphere of the item's instances: its centre the pivot of the turn, its radius the camera's distance.
    _frameInstances() {
        const min = [Infinity, Infinity, Infinity];
        const max = [-Infinity, -Infinity, -Infinity];
        for (const instance of this._instances) {
            const at     = instance.getWorldCenter();
            const radius = instance.getObject().getBoundingRadius();
            for (let k = 0; k < 3; k++) {
                min[k] = Math.min(min[k], (at[k] - radius));
                max[k] = Math.max(max[k], (at[k] + radius));
            }
        }
        this._pivot  = min.map((low, k) => ((low + max[k]) / 2));
        this._radius = 0;
        for (const instance of this._instances) {
            const at = instance.getWorldCenter();
            this._radius = Math.max(this._radius, (Math.hypot((at[0] - this._pivot[0]), (at[1] - this._pivot[1]), (at[2] - this._pivot[2])) + instance.getObject().getBoundingRadius()));
        }
    }

    _clear() {
        this._instances  = [];
        this._car        = null;
        this._objects    = null;
        this._sceneryIds = [];
    }

    _animate(timestamp) {
        if (!this._running) {
            return;
        }
        const dt   = ((this._last === null) ? 0 : Math.min(RacingGalleryView.MAX_STEP, ((timestamp - this._last) / RacingGalleryView.MS_PER_SECOND)));
        this._last = timestamp;
        const turn = this._readTurn();
        if (turn !== 0) {
            this._manual = true;
            this._angle += (turn * RacingGalleryView.TURN_SPEED * dt);
        } else if (!this._manual) {
            this._angle += ((RacingGalleryView.FULL_TURN / RacingGalleryView.TURN_PERIOD) * dt);
        }
        this._angle %= RacingGalleryView.FULL_TURN;
        if (this._objects !== null) {
            this._objects.animate((dt * RacingGalleryView.MS_PER_SECOND) / RacingGame.TICK_MS);
        }
        if (this._engine !== null) {
            this._draw();
        }
        requestAnimationFrame(this._frame);
    }

    // Left / Right held, or the gamepad's d-pad or stick.
    _readTurn() {
        if (this._turn !== 0) {
            return this._turn;
        }
        if (!this._pad.isAvailable()) {
            return 0;
        }
        const stick = this._pad.readMenuStickX();
        if (this._pad.readDpadLeft() || (stick < -RacingGalleryView.STICK)) {
            return -1;
        }

        return ((this._pad.readDpadRight() || (stick > RacingGalleryView.STICK)) ? 1 : 0);
    }

    // The camera on a sphere around the pivot, at the distance that fits the item's sphere in the view.
    _draw() {
        const engine   = this._engine;
        const tanX     = Math.tan(RacingGalleryView.FOV * Math.PI / RacingGalleryView.HALF_TURN);
        const tanY     = (tanX * this._height / this._width);
        const distance = (this._radius * RacingGalleryView.MARGIN / Math.min(tanX, tanY));
        const down     = (this._pitch * Math.PI / RacingGalleryView.HALF_TURN);
        const [x, y, z] = this._pivot;
        engine.setZBuffer(Math.max(RacingGalleryView.NEAR_MIN, (distance - (this._radius * RacingGalleryView.DEPTH_MARGIN))), (distance + (this._radius * RacingGalleryView.DEPTH_MARGIN)));
        engine.drawInit();
        engine.matrixIdentity();
        engine.matrixRotateX(-this._pitch);
        engine.matrixTranslate(0, -(distance * Math.sin(down)), (distance * Math.cos(down)));
        engine.matrixRotateY(this._angle);
        engine.matrixTranslate(-x, -y, -z);
        engine.lightsCalculatePosition();
        for (const instance of this._instances) {
            engine.drawInstance(instance);
        }
        if (this._objects !== null) {
            for (const instance of this._objects.getInstances()) {
                engine.drawInstance(instance);
            }
        }
        engine.drawFinish();
    }

    // A canvas of the host's size, built again when it changes (ScreenManager sizes a canvas only at its creation).
    _resize() {
        const width  = Math.floor(this._host.clientWidth);
        const height = Math.floor(this._host.clientHeight);
        if ((width === 0) || (height === 0) || ((width === this._width) && (height === this._height) && (this._engine !== null))) {
            return;
        }
        this._destroyScreen();
        this._width  = width;
        this._height = height;
        this._screen = new ScreenManager(RacingGalleryView.HOST_ID, {width: width, height: height});
        this._engine = new Engine3d(this._screen, new Object3dRendererList().getRenderer(racingSettings.getRenderer()));
        this._engine.setFov(RacingGalleryView.FOV)
            .setZBuffer(RacingPresentation.NEAR, RacingPresentation.FAR)
            .setBackground(...RacingGalleryView.BACKGROUND)
            .setLightAmbient(RacingPresentation.AMBIENT);
    }

    _destroyScreen() {
        if (this._screen !== null) {
            this._screen.destroyContainer();
            this._screen = null;
            this._engine = null;
        }
    }
}

RacingGalleryView.HOST_ID          = 'racingGalleryView';
// The JSON files read, by name (promises), kept between items and visits.
RacingGalleryView._read            = new Map();
// The car at rest: no crash pose.
RacingGalleryView.REST_POSE        = Object.freeze({lift: 0, yaw: 0, pitch: 0, roll: 0});
// Half the view's horizontal field, degrees (Engine3d.setFov); the item's sphere fills it but for this margin.
RacingGalleryView.FOV              = 25;
RacingGalleryView.MARGIN           = 1.05;
// The depth range around the item's sphere (its radius times this on both sides), the near plane at least this, metres.
RacingGalleryView.DEPTH_MARGIN     = 1.2;
RacingGalleryView.NEAR_MIN         = 0.05;
// The camera above the item, degrees: a car from a little above, a course from high above; how low or high a finger
// takes it.
RacingGalleryView.CAR_PITCH        = 15;
RacingGalleryView.CAR_PITCH_MIN    = 0;
RacingGalleryView.COURSE_PITCH     = 55;
RacingGalleryView.COURSE_PITCH_MIN = 15;
RacingGalleryView.PITCH_MAX        = 85;
// Seen from the front and a side first.
RacingGalleryView.START_ANGLE      = 150;
// A turn on its own in this many seconds; Left / Right held turn it this fast (degrees per second), a finger this
// many degrees per pixel.
RacingGalleryView.TURN_PERIOD      = 12;
RacingGalleryView.TURN_SPEED       = 120;
RacingGalleryView.TURN_SWIPE       = 0.4;
// The gamepad's stick turns past this.
RacingGalleryView.STICK            = 0.5;
// The background behind an item (the menus' navy), r g b.
RacingGalleryView.BACKGROUND       = Object.freeze([12, 20, 48]);
// A frame's time at most, s (a tab back from the background).
RacingGalleryView.MAX_STEP         = 0.1;
RacingGalleryView.MS_PER_SECOND    = 1000;
RacingGalleryView.HALF_TURN        = 180;
RacingGalleryView.FULL_TURN        = 360;
// A size change waits this long for the next before the canvas is built again, ms.
RacingGalleryView.RESIZE_DELAY_MS  = 200;
