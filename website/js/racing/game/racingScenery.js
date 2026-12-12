/**
 * The scenery of a course in the loader, one instance a model of the course file, placed by its own coordinates: the
 * same for a race (RacingPresentation) and for the gallery's scale model (RacingGalleryView).
 */
class RacingScenery {
    /**
     * Inside a loader batch.
     *
     * @param {RacingModelConverter} converter
     * @param {object}               course    - courses/<code>.json
     * @param {boolean}              mirror
     * @returns {int[]} the loader's ids of the instances
     */
    static load(converter, course, mirror) {
        return Object.values(course.models).map((model) => {
            const objectId = loader.objects().loadFromData(null, converter.toObjectData(model, RacingUnits.METRES_PER_SCENERY_UNIT, mirror));

            return loader.instances().loadFromData(null, RacingCarView.instanceData(objectId));
        });
    }
}
