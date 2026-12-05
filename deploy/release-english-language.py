import base64
import hashlib
from unittest.mock import patch
from uuid import NAMESPACE_URL, uuid5

from django.db import transaction
from django.utils import timezone

from apps.api.admin_content import _record_publication_snapshot
from apps.content.learning_import import commit_import, plan_import, publish_lesson
from apps.content.models import Course, Lesson
from apps.content.services.lifecycle import transition_item
from apps.rebuild.github_dispatch import request_site_build_on_commit

SLUG = "english-language"
SOURCE = "tahamohamadi-ir/tahamohamadi-website-courses:courses/english-language"
TRANSLATION_KEY = uuid5(NAMESPACE_URL, "https://tahamohamadi.ir/education/english-language/")
TEXT = {
    "fa": ("زبان انگلیسی", "گرامر و واژگان انگلیسی با تمرکز بر کاربرد آن‌ها در آمادگی برای آیلتس."),
    "en": ("English Language", "English grammar and vocabulary with a focus on applying them in IELTS preparation."),
}


def release(encoded_bundle, expected_digest, publish):
    payload = base64.b64decode(encoded_bundle, validate=True)
    if hashlib.sha256(payload).hexdigest() != expected_digest:
        raise ValueError("Bundle checksum does not match the reviewed release.")
    with transaction.atomic():
        existing = list(Course.objects.select_for_update().filter(slug=SLUG, locale__in=TEXT))
        keys = {item.translation_key for item in existing if item.translation_key is not None}
        if len(keys) > 1:
            raise ValueError("The existing course versions are linked to different translations.")
        translation_key = next(iter(keys), TRANSLATION_KEY)
        versions = {}
        for locale, (title, description) in TEXT.items():
            item, _ = Course.objects.select_for_update().get_or_create(
                slug=SLUG,
                locale=locale,
                defaults={
                    "title": title,
                    "description": description,
                    "course_kind": "study",
                    "course_format": "self_paced",
                    "course_language": "bilingual",
                    "translation_key": translation_key,
                    "source_title": "Cambridge Grammar for IELTS / Cambridge Vocabulary for IELTS",
                    "content_repo": SOURCE,
                    "last_updated": timezone.localdate(),
                    "status": "draft",
                },
            )
            if item.translation_key not in {None, translation_key} or item.content_repo != SOURCE:
                raise ValueError("Existing course registration needs review. No content was changed.")
            if item.status not in {"draft", "published"}:
                raise ValueError("Existing course has an unexpected lifecycle status.")
            if item.translation_key is None:
                item.translation_key = translation_key
                item.save(update_fields=["translation_key"])
            versions[locale] = item

        plan = plan_import(versions["fa"], payload.decode("utf-8"), update_published=True)
        if not plan.check.ok or plan.blocked or plan.check.bundle is None:
            raise ValueError("Import plan did not pass validation.")
        if len(plan.check.lessons) != 33 or set(plan.check.bundle.locales) != {"fa", "en"}:
            raise ValueError("Bundle must contain 33 bilingual lessons and reviews.")
        commit_import(versions["fa"], plan)
        slugs = [lesson.slug for lesson in plan.check.lessons]
        lessons = list(
            Lesson.objects.select_for_update()
            .filter(course__in=versions.values(), slug__in=slugs)
            .order_by("course_id", "slug")
        )
        expected = {(course.pk, slug) for course in versions.values() for slug in slugs}
        if {(lesson.course_id, lesson.slug) for lesson in lessons} != expected:
            raise ValueError("Expected both locale versions of every lesson.")
        if any(lesson.status not in {"draft", "published"} for lesson in lessons):
            raise ValueError("A lesson has an unexpected lifecycle status.")
        with patch("apps.rebuild.github_dispatch.request_site_build_on_commit"):
            for lesson in lessons:
                publish_lesson(lesson)
            for course in versions.values():
                if course.status == "draft":
                    transition_item(
                        course,
                        entity="course",
                        to_status="published",
                        reason="Owner-requested GFI grammar release",
                        scheduled_for=None,
                        user=None,
                        ip="",
                    )
                _record_publication_snapshot(course, "course", user=None)
        if publish:
            request_site_build_on_commit("Publish English Language grammar release")
        else:
            transaction.set_rollback(True)
        print(f"Validated {len(lessons)} lesson versions and {len(versions)} course versions.")
        print("Committed publication." if publish else "Dry run rolled back.")
