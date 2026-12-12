/**
 * Choice of the course: the base courses in the variant shown; a course not unlocked in that variant stays in the
 * list, greyed and inactive, with how to unlock it.
 */
class CourseScreen extends AbstractVariantListScreen {
    _build() {
        this._buildVariantList('menu.course');
    }

    _onBack() {
        this._navigator.leaveCourses();
    }

    _addCourseRow(course, variant, unlocked) {
        if (!unlocked) {
            const item = this._addListItem(this._listEl, course.name, () => {});
            item.classList.add('racing-course-locked');
            this._addListItemInfos(item, this._lockHint(course, variant));
            return true;
        }
        this._addListItem(this._listEl, course.name, () => {
            this._navigator.openCars({course: course.code, mirror: variant.mirror, reverse: variant.reverse});
        });

        return true;
    }
}
