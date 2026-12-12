/**
 * What a device shows and plays of the race, through the car of one player: the scene in the engine (one instance
 * per scenery cell: RacingScenery, the players' cars, the course's moving objects, the pit crews: RacingPitCrews, the
 * sky panorama), the camera views of the original (RacingCamera), the HUD and its map, the session's notice
 * (RacingSessionNoticeLayer) and what is heard (RacingRaceAudio). As DoomPresentation, it never knows the simulation:
 * it reads only the state every device has, the cars' (RacingCarState, posed by RacingCarPose) and the viewed race's
 * display (RacingRaceView), and plays the one-shot events as they are emitted.
 *
 * In a race of several players, each car wears the colour of its player's slot (RacingCarColors); the other players'
 * cars are seen from outside, their nicknames over them (RacingCarTags), their engines and noises heard from where they
 * are. A mirrored race flips the scene along x.
 */
class RacingPresentation {
    /**
     * @param {{course: string, mirror: boolean, reverse: boolean, car: string, gearbox: string}} selection
     */
    constructor(selection) {
        this._selection      = selection;
        this._screen         = null;
        this._engine         = null;
        this._camera         = null;
        this._car            = null;       // the viewed player's car
        this._cars           = new Map();  // player id → RacingCarView, the viewed one included
        this._roster         = null;
        this._objects        = null;
        this._pitCrews       = null;       // RacingPitCrews
        this._audio          = null;       // RacingRaceAudio
        this._pose           = new RacingCarPose(selection.mirror);
        this._sceneryIds     = [];         // the loader's instances of the course's scenery, until shown
        this._hud            = null;
        this._hudMap         = null;
        this._instances      = [];
        this._skyId          = null;
        this._rendererCode   = null;
        this._forcedRenderer = null;       // renderer imposed over the setting, null = the setting's
        this._player         = null;
        this._controls       = null;
        this._viewWasDown    = true;       // a view button held as the race starts does not switch the view
        this._pingSource     = null;       // () => round trip in ms or null, during a session
        this._outcome        = null;       // RacingRaceOutcome: the time left after the first finish
        this._multiplayer    = false;
        this._nicknameOf     = () => '';
        this._tags           = null;       // RacingCarTags, in a race of several players
        this._positions      = new Map();  // player id → where its car is drawn, metres
        this._others         = [];         // the other cars in camera space, rebuilt only when a player comes or goes
        this._othersOf       = null;       // the roster's list they were built from
        this._notice         = new RacingSessionNoticeLayer();
    }

    /**
     * @param {RacingControls} controls - the view button read here, the touch controls laid on the display
     */
    bindControls(controls) {
        this._controls = controls;

        return this;
    }

    /**
     * Inside the loader batch: the scenery, the players' cars, the course's objects, the crew, the camera and the map.
     *
     * @param {object}             data             - the exports of the course and of the game, and the race's players
     * @param {object}             data.course
     * @param {object}             data.cars
     * @param {object}             data.palettes
     * @param {object}             data.race
     * @param {object}             data.physics
     * @param {object[]}           data.pitBoxes    - RacingPitBoxes.of: the boxes the crews work at
     * @param {RacingPlayerRoster} data.roster      - the players of the race, the local one viewed with its cockpit
     * @param {int[]}              data.slots       - the slots a car is built for: every slot of a session (a sub may
     *                                                enter its lobby once the race is built, as doom builds the body of
     *                                                every slot), the local player's alone
     * @param {boolean}            data.multiplayer - the cars wear the colours of their slots
     */
    build(data) {
        const selection = this._selection;
        const converter = new RacingModelConverter(new RacingPalette(data.palettes, selection.course, selection.car));
        const mirror    = selection.mirror;
        const carScale  = RacingUnits.METRES_PER_CAR_UNIT;
        this._sceneryIds = RacingScenery.load(converter, data.course, mirror);
        const car = data.cars.cars.find((entry) => (entry.code === selection.car));
        if (car === undefined) {
            throw new Error('RacingPresentation - unknown car ' + selection.car);
        }
        this._multiplayer = data.multiplayer;
        const wheels  = new RacingWheelModels(data.cars, car);
        const viewed  = data.roster.getLocal();
        this._roster  = data.roster;
        this._tags    = ((data.multiplayer) ? new RacingCarTags((id) => this._nicknameOf(id)) : null);
        for (const slot of data.slots) {
            const palette = new RacingPalette(data.palettes, selection.course, selection.car);
            if (data.multiplayer) {
                palette.paintLivery(RacingCarColors.liveryOf(selection.car), RacingCarColors.ofSlot(slot));
            }
            this._cars.set(slot, new RacingCarView(new RacingModelConverter(palette), data.cars, car, wheels, carScale, mirror, (slot === viewed.getId())));
        }
        this._car     = this._cars.get(viewed.getId());
        this._objects = new RacingCourseObjects(converter, data.course, carScale, mirror, selection.reverse);
        this._pitCrews = new RacingPitCrews(data.pitBoxes, converter, wheels, data.race.pit, car, carScale, mirror, viewed);
        this._camera  = new RacingCamera(data.physics.cars[selection.car].viewTransitions, racingSettings.getStartView());
        this._hudMap  = new RacingHudMap(data.course.map, data.race.courses[selection.course].racePath, data.course.collision.toScenery, mirror)
            .bindPlayers(data.roster, data.multiplayer);
    }

    /**
     * The scene loaded: the screen and the engine, the parts bound, shown through the player's car.
     *
     * @param {int}          skyId
     * @param {RacingPlayer} player
     */
    showRace(skyId, player) {
        this._skyId  = skyId;
        this._player = player;
        this._buildDisplay();
        for (const view of this._cars.values()) {
            view.bind();
        }
        this._objects.bind();
        this._pitCrews.bind((id) => this._cars.get(id));
        this._audio     = new RacingRaceAudio(this._selection.car, this._multiplayer);
        this._pitCrews.setOnWrench((voice) => this._audio.playWrench(voice));
        this._instances = this._sceneryIds.map((id) => loader.instances().get(id));
        this._placeCars(0);
    }

    getEngine() {
        return this._engine;
    }

    /**
     * @returns {HTMLElement} the display the touch controls are laid on
     */
    getDisplay() {
        return this._screen.getDisplay();
    }

    /**
     * A renderer imposed whatever the setting says (a multiplayer session renders with WebGL); the stored setting is
     * left untouched and applies again once released. Applied on the next live frame.
     *
     * @param {string|null} code - null releases it
     */
    setForcedRenderer(code) {
        this._forcedRenderer = code;

        return this;
    }

    /**
     * The screen, the engine and the HUD built again when the renderer setting changed (in the pause options), since a
     * canvas keeps one context type for its whole life: applied on the first live frame no menu covers.
     *
     * @param {boolean} menuOpen - a menu still covers the screen
     */
    applyRendererSetting(menuOpen) {
        if ((this._wantedRenderer() === this._rendererCode) || menuOpen) {
            return;
        }
        this._screen.destroyContainer();
        this._buildDisplay();
        this._controls.bindDisplay(this._screen.getDisplay());
    }

    /**
     * @param {RacingRaceOutcome} outcome - the end of the race, its countdown on the HUD
     */
    setOutcome(outcome) {
        this._outcome = outcome;

        return this;
    }

    /**
     * @param {function(int): string} nicknameOf - the label over another player's car
     */
    setNicknames(nicknameOf) {
        this._nicknameOf = nicknameOf;

        return this;
    }

    /**
     * @param {function(): (number|null)|null} source - the ping shown beside the fps, null outside a session
     */
    setPingSource(source) {
        this._pingSource = source;
        if (this._hud !== null) {
            this._hud.bindPingSource(source);
        }

        return this;
    }

    /**
     * A message of the session shown over the race until replaced (a turn waiting for a player, a pause), kept across
     * a renderer swap.
     *
     * @param {string|null} text - null hides it
     */
    setNotice(text) {
        this._notice.set(text);

        return this;
    }

    /**
     * The pause silences every voice ($8507), the engine with them.
     *
     * @param {boolean} paused
     */
    setSoundPaused(paused) {
        if (this._audio !== null) {
            this._audio.setPaused(paused);
        }
    }

    /**
     * The results over the race that goes on (user decision: the original closes the blinds and stops every voice, $F3):
     * their music over the engine, lowered, no HUD.
     */
    showResults() {
        this._audio.showResults();
        this._hud.setVisible(false);
    }

    // The voices stop, the screen goes.
    teardown() {
        if (this._audio !== null) {
            this._audio.teardown();
            this._audio = null;
        } else {
            racingSound.stopAll();
        }
        if (this._screen !== null) {
            this._screen.destroyContainer();
        }
    }

    // Before the step of a live frame, as the original reads the view button before its tick.
    readViewToggles() {
        const viewDown = this._controls.readButtonView();
        // After the line, the original holds the close chase view ($6B04: $C048 = 1).
        if (this._player.getRace().finished) {
            this._camera.setView(RacingPresentation.FINISH_VIEW);
        } else if (viewDown && !this._viewWasDown) {
            this._camera.cycleView();
        }
        this._viewWasDown = viewDown;
    }

    /**
     * A live frame, after the step: the engine note, the crew, the cars placed, the scene drawn.
     *
     * @param {number}  ticks    - time elapsed, in original ticks
     * @param {boolean} menuOpen - a menu covers the screen (the results run over live frames)
     */
    present(ticks, menuOpen) {
        // Before every push onto the engine, which a swap replaces.
        this.applyRendererSetting(menuOpen);
        this._audio.updateViewed(ticks, this._player.getCarState());
        this._pitCrews.update(ticks, this._roster);
        this._placeCars(ticks);
        this._pitCrews.start((id) => this._cars.get(id));
        this._objects.animate(ticks);
        this._draw();
        this._presentOthers(ticks);
    }

    // After the scene is drawn, its camera set: the other players' cars labelled and heard from where they are.
    _presentOthers(ticks) {
        if (!this._multiplayer) {
            return;
        }
        const others = this._otherCars();
        const m      = this._engine.viewMatrix.v;
        for (const car of others) {
            this._inCameraSpace((this._positions.get(car.id) ?? RacingPresentation.ORIGIN), car.camera);
            car.distance = Math.hypot(car.camera[0], car.camera[1], car.camera[2]);
            // The point over the car: the view is linear, its up axis is the matrix's second row.
            for (let axis = 0; axis < car.tag.length; axis++) {
                car.tag[axis] = (car.camera[axis] + (m[1][axis] * RacingPresentation.TAG_HEIGHT));
            }
        }
        this._audio.updateOthers(ticks, others);
        this._tags.update(this._engine, others);
    }

    // One entry by other player, kept from frame to frame.
    _otherCars() {
        const all = this._roster.getAll();
        if (all !== this._othersOf) {
            this._othersOf = all;
            this._others   = all.filter((player) => (player !== this._player)).map((player) => ({
                id:       player.getId(),
                state:    player.getCarState(),
                camera:   [0, 0, 0],
                tag:      [0, 0, 0],
                distance: 0,
                near:     false
            }));
        }

        return this._others;
    }

    // A point in the world, metres, in camera space: [right, up, ahead].
    _inCameraSpace(p, out) {
        const m = this._engine.viewMatrix.v;
        out[0] = ((m[0][0] * p[0]) + (m[1][0] * p[1]) + (m[2][0] * p[2]) + m[3][0]);
        out[1] = ((m[0][1] * p[0]) + (m[1][1] * p[1]) + (m[2][1] * p[2]) + m[3][1]);
        out[2] = ((m[0][2] * p[0]) + (m[1][2] * p[1]) + (m[2][2] * p[2]) + m[3][2]);

        return out;
    }

    // Frozen frame (pause): redrawn since a resize wipes the canvas, nothing moves.
    presentFrozen() {
        this._draw();
    }

    /**
     * Played as the simulation emits them: the sounds of the viewed car at once, in the step's order; the start of the
     * crew of a car's box, whichever car, once the cars are placed.
     *
     * @param {object} event - see RacingTurnEvents
     */
    playTurnEvent(event) {
        // Not shown yet (a sub still loading its sky): a late event of the race before plays nothing here.
        if (this._player === null) {
            return;
        }
        if (event.type === RacingTurnEvents.CREW_STARTED) {
            const player = this._roster.getById(event.playerId);
            if (player === null) {
                return;
            }
            this._pitCrews.crewStarted(player, event.schedule);
        } else if ((event.type === RacingTurnEvents.SOUND) && (event.playerId === this._player.getId())) {
            this._audio.playViewed(event.command);
        } else if ((event.type === RacingTurnEvents.SOUND) && this._positions.has(event.playerId)) {
            this._audio.playOther(event.playerId, event.command, () => this._inCameraSpace(this._positions.get(event.playerId), [0, 0, 0]));
        }
    }

    // The screen, the engine, the HUD, the session's notice and the nicknames.
    _buildDisplay() {
        const selection    = this._selection;
        this._rendererCode = this._wantedRenderer();
        this._screen       = new ScreenManager('screen', {fullscreen: true, virtualWidth: RacingPresentation.VIRTUAL_WIDTH, virtualHeight: RacingPresentation.VIRTUAL_HEIGHT});
        this._engine       = new Engine3d(this._screen, new Object3dRendererList().getRenderer(this._rendererCode));
        this._engine.setFov(this._horizontalFov())
            .setZBuffer(RacingPresentation.NEAR, RacingPresentation.FAR)
            .setBackground(...racingCatalog.getCourse(selection.course).skyColor)
            .setLightAmbient(RacingPresentation.AMBIENT)
            .setSky(this._sky(this._skyId));
        this._hud = new RacingHud(this._engine).bindRace(this._player.getRace(), this._player.getCarState(), {
            car:    selection.car,
            course: () => RacingCourseVariants.label(racingCatalog.getCourse(selection.course).name, selection.mirror, selection.reverse),
            manual: RacingGearbox.isManual(selection.gearbox),
            map:    this._hudMap
        }).bindPingSource(this._pingSource).bindOutcome(this._outcome).bindRoster(((this._multiplayer) ? this._roster : null));
        this._screen.bindHud(this._hud);
        this._notice.attach(this._screen.getDisplay());
        if (this._tags !== null) {
            this._tags.build(this._screen.getDisplay(), this._screen.getCanvas());
        }
    }

    _wantedRenderer() {
        return (this._forcedRenderer ?? racingSettings.getRenderer());
    }

    _draw() {
        const engine = this._engine;
        engine.setCamera(this._camera);
        engine.lightsCalculatePosition();
        engine.drawInit();
        this._drawInstances(this._instances);
        this._drawInstances(this._objects.getInstances());
        for (const crew of this._pitCrews.getCrews()) {
            this._drawInstances(crew.getInstances());
        }
        for (const player of this._roster.getAll()) {
            if (player !== this._player) {
                this._drawInstances(this._cars.get(player.getId()).getInstances());
            }
        }
        // The original has no depth buffer and paints the cockpit last: it stays over the road it dips into. In its own
        // depth layer, the cockpit gets a near plane close enough for the roof right above the eye.
        const cockpit = this._camera.isCockpitShown();
        if (cockpit) {
            engine.clearDepth().setZBuffer(RacingPresentation.COCKPIT_NEAR, RacingPresentation.COCKPIT_FAR);
        }
        this._drawInstances(this._car.getInstances());
        if (cockpit) {
            engine.setZBuffer(RacingPresentation.NEAR, RacingPresentation.FAR);
        }
        engine.drawFinish();
        this._screen.update();
    }

    _drawInstances(instances) {
        for (const instance of instances) {
            if (this._engine.isInView(instance)) {
                this._engine.drawInstance(instance);
            }
        }
    }

    // The panorama wraps once around the horizon, as wide in angle as high: its horizon row sits at elevation 0.
    _sky(skyId) {
        const sky       = racingCatalog.getSky();
        const perRadian = (sky.width / (2 * Math.PI));

        return {
            loaderId:    skyId,
            wrap:        1,
            top:         (sky.horizonRow / perRadian),
            bottom:      (-(sky.height - sky.horizonRow) / perRadian),
            mirrorBelow: false,
            followRoll:  true
        };
    }

    // The vertical field of the original, widened to the screen.
    _horizontalFov() {
        const vertical = ((RacingCamera.VERTICAL_HALF_FOV_DEGREES * Math.PI) / 180);

        return ((Math.atan((RacingPresentation.VIRTUAL_WIDTH / RacingPresentation.VIRTUAL_HEIGHT) * Math.tan(vertical)) * 180) / Math.PI);
    }

    _placeCars(ticks) {
        for (const player of this._roster.getAll()) {
            this._positions.set(player.getId(), this._placeCar(ticks, player.getCarState(), this._cars.get(player.getId()), (player === this._player)));
        }
    }

    // Returns where the car is drawn; the camera follows the viewed car.
    _placeCar(ticks, state, view, viewed) {
        const pose     = this._pose;
        const position = pose.position(state);
        const yaw      = pose.yaw(state);
        const pitch    = pose.pitch(state);
        const roll     = pose.roll(state);
        const body     = pose.bodyPose(state);
        view.setCockpit(viewed && this._camera.isCockpitShown())
            .setRoadBias(state.pitCrewFrame < 0)
            .setDamage(state.damage)
            .setEffects(state.effectFrames, (state.crashRecovery === 0), state.smokeX)
            .animate(ticks, state.displaySpeed, state.steer, state.yawRate, state.heading, state.autoDriven)
            .place(position, yaw, pitch, roll, body);
        if (viewed) {
            this._camera.follow(ticks, position, yaw, pitch, roll, body, pose.cockpitLean(ticks, state));
        }

        return position;
    }
}

RacingPresentation.VIRTUAL_WIDTH               = 1920;
RacingPresentation.VIRTUAL_HEIGHT              = 1080;
RacingPresentation.NEAR                        = 0.5;
RacingPresentation.FAR                         = 2000;
RacingPresentation.COCKPIT_NEAR                = 0.01;
RacingPresentation.COCKPIT_FAR                 = 10;
RacingPresentation.AMBIENT                     = [255, 255, 255];
RacingPresentation.FINISH_VIEW                 = 1;
RacingPresentation.ORIGIN                      = [0, 0, 0];
// Metres over a car's place where its nickname stands.
RacingPresentation.TAG_HEIGHT                  = 1.6;
