/**
 * The variants of a course, in the order of their buttons on the course and
 * best laps screens, the first shown on opening; the name of a course in its
 * variant, built from the variant's label.
 */
class RacingCourseVariants {
    /**
     * @param {boolean} mirror
     * @param {boolean} reverse
     * @returns {{labelCode: string, mirror: boolean, reverse: boolean}} the variant of a selection
     */
    static of(mirror, reverse) {
        return RacingCourseVariants.ALL.find((variant) => ((variant.mirror === (mirror === true)) && (variant.reverse === (reverse === true))));
    }

    /**
     * "Sand Park - Mirrored"; the first variant (Normal) adds nothing.
     *
     * @param {string}  courseName
     * @param {boolean} mirror
     * @param {boolean} reverse
     * @returns {string}
     */
    static label(courseName, mirror, reverse) {
        const variant = RacingCourseVariants.of(mirror, reverse);
        if (variant === RacingCourseVariants.ALL[0]) {
            return courseName;
        }

        return appTranslator.get('course.withVariant', {course: courseName, variant: appTranslator.get(variant.labelCode)});
    }
}

RacingCourseVariants.ALL = [
    {labelCode: 'course.variant.normal', mirror: false, reverse: false},
    {labelCode: 'course.variant.mirror', mirror: true, reverse: false},
    {labelCode: 'course.variant.reverse', mirror: false, reverse: true},
    {labelCode: 'course.variant.reverseMirror', mirror: true, reverse: true}
];
