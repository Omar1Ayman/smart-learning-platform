"""Hard-delete ONE tenant and everything it owns, in FK-safe order.

This exists for exactly two callers, both management commands run
deliberately by the platform owner:
  - ``seed_demo_school --refresh`` (recreate the demo tenant), and
  - ``cleanup_test_tenants --confirm`` (remove TEST-named tenants).

There is intentionally NO API endpoint for this: the platform API's
lifecycle is update_status -> CHURNED (data retained). Callers are
responsible for proving the tenant is disposable before calling —
this helper only guarantees the deletion itself is complete and
does not trip RESTRICT/PROTECT foreign keys:

  - AttemptAnswer/ExamAttempt/AssessmentQuestion RESTRICT Question /
    Assessment / User, so exam history goes first.
  - Question RESTRICTs its bank; AttendanceSession RESTRICTs teacher.
  - Course PROTECTs its academic year; AcademicYear PROTECTs its
    rollover source.

AuditLog rows survive with tenant/actor nulled (SET_NULL by design —
the trail of what happened is not wiped). DemoRequests converted
into this tenant are deleted with it (they are part of its
onboarding record, and for TEST tenants they are test artifacts).
Notifications addressed to the tenant's users cascade with the users;
any remaining tenant-tagged notifications are deleted explicitly.
"""

from django.db import transaction


def delete_tenant_completely(tenant) -> dict:
    """Delete ``tenant`` and all rows it owns. Returns {label: count}.

    Runs in one transaction: either the tenant is fully gone or
    nothing was touched.
    """
    from apps.academics.models import (
        AcademicYear,
        Chapter,
        Course,
        Grade,
        Group,
        Lesson,
        Stage,
        Subject,
        Term,
    )
    from apps.accounts.models import ParentChild, User
    from apps.assessments.models import Assessment, AssessmentQuestion, AssessmentTarget
    from apps.attendance.models import (
        AbsenceExcuse,
        AttendanceRecord,
        AttendanceSession,
        GroupSchedule,
    )
    from apps.billing.models import Subscription
    from apps.content.models import Content
    from apps.exam_engine.models import AttemptAnswer, AttemptEvent, ExamAttempt
    from apps.fees.models import FeeCharge, FeePayment
    from apps.messaging.models import Announcement, AnnouncementRecipient, Message, Thread
    from apps.notifications.models import Notification
    from apps.people.models import Enrollment, TeacherAssignment
    from apps.questions.models import Question, QuestionBank, QuestionOption
    from apps.tenants.models import DemoRequest
    from apps.timetable.models import TimetableSlot

    # Ordered so every RESTRICT/PROTECT reference is gone before its
    # target. Anything tenant-scoped not listed here still cascades
    # from the final tenant.delete().
    ordered = [
        ("attempt_events", AttemptEvent),
        ("attempt_answers", AttemptAnswer),
        ("exam_attempts", ExamAttempt),
        ("assessment_questions", AssessmentQuestion),
        ("assessment_targets", AssessmentTarget),
        ("assessments", Assessment),
        ("question_options", QuestionOption),
        ("questions", Question),
        ("question_banks", QuestionBank),
        ("attendance_records", AttendanceRecord),
        ("absence_excuses", AbsenceExcuse),
        ("attendance_sessions", AttendanceSession),
        ("group_schedules", GroupSchedule),
        ("timetable_slots", TimetableSlot),
        ("fee_payments", FeePayment),
        ("fee_charges", FeeCharge),
        ("announcement_recipients", AnnouncementRecipient),
        ("announcements", Announcement),
        ("messages", Message),
        ("message_threads", Thread),
        ("content", Content),
        ("enrollments", Enrollment),
        ("teacher_assignments", TeacherAssignment),
        ("parent_links", ParentChild),
        ("notifications", Notification),
        ("lessons", Lesson),
        ("chapters", Chapter),
        ("courses", Course),
        ("groups", Group),
        ("grades", Grade),
        ("stages", Stage),
        ("subjects", Subject),
        ("terms", Term),
    ]

    counts = {}
    with transaction.atomic():
        for label, model in ordered:
            deleted, _ = model.objects.filter(tenant=tenant).delete()
            counts[label] = deleted
        # AcademicYear PROTECTs its rollover source (same tenant).
        AcademicYear.objects.filter(tenant=tenant).update(rollover_source=None)
        counts["academic_years"] = AcademicYear.objects.filter(tenant=tenant).delete()[0]
        counts["users"] = User.objects.filter(tenant=tenant).delete()[0]
        counts["subscriptions"] = Subscription.objects.filter(tenant=tenant).delete()[0]
        counts["demo_requests"] = DemoRequest.objects.filter(converted_tenant=tenant).delete()[0]
        tenant.delete()
        counts["tenant"] = 1
    return counts
