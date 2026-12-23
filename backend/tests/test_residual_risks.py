"""Residual-risk fixes: exam snapshot, partial-points leak, key
separation, local upload malware scan."""

import io
import zipfile

import pytest
from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile

from apps.content.validators import scan_uploaded_file
from apps.exam_engine.serializers import AttemptResultSerializer
from apps.exam_engine.services import save_answer, start_attempt, submit_attempt

from .test_exam_engine_services import _enrolled_student_targeted_by_grade, _link

pytestmark = pytest.mark.django_db


def test_grading_uses_snapshot_after_bank_edit():
    student, _, assessment = _enrolled_student_targeted_by_grade()
    q = _link(assessment, points="2.00")
    correct = q.options.get(is_correct=True)
    attempt = start_attempt(assessment, student, assessment.tenant)
    assert attempt.question_snapshot[str(q.id)]["text"] == q.text
    save_answer(attempt, q.id, chosen_option_id=correct.id)
    # Teacher edits bank after start: flips correctness, text, points.
    correct.is_correct = False
    correct.save(update_fields=["is_correct"])
    other = q.options.get(text="B")
    other.is_correct = True
    other.save(update_fields=["is_correct"])
    q.text = "سؤال مختلف تمامًا"
    q.points = "99.00"
    q.save(update_fields=["text", "points"])
    submit_attempt(attempt)
    attempt.refresh_from_db()
    assert str(attempt.score) == "2.00"
    assert str(attempt.max_score) == "2.00"
    row = AttemptResultSerializer(attempt).data["answers"][0]
    assert row["question_text"] != "سؤال مختلف تمامًا"
    assert row["is_correct"] is True


def test_partial_points_hidden_when_answers_hidden():
    student, _, assessment = _enrolled_student_targeted_by_grade()
    q = _link(assessment)
    correct = q.options.get(is_correct=True)
    attempt = start_attempt(assessment, student, assessment.tenant)
    save_answer(attempt, q.id, chosen_option_id=correct.id)
    submit_attempt(attempt)
    tenant = assessment.tenant
    s = tenant.get_settings()
    s["exam_policy"].update({"show_correct_answers_after_submit": False})
    tenant.settings = s
    tenant.save()
    attempt.refresh_from_db()
    row = AttemptResultSerializer(attempt).data["answers"][0]
    assert row["awarded_points"] is None
    assert row["is_correct"] is None
    assert row["correct_option_text"] == ""


def test_key_separation_decrypts_legacy_and_new(settings):
    from apps.common.emailing import decrypt_secret, encrypt_secret

    settings.SECRET_ENCRYPTION_KEY = ""
    legacy = encrypt_secret("smtp-pass")
    settings.SECRET_ENCRYPTION_KEY = "dedicated-high-entropy-key-for-tests"
    assert decrypt_secret(legacy) == "smtp-pass"
    fresh = encrypt_secret("totp-secret")
    assert decrypt_secret(fresh) == "totp-secret"
    # Fresh value must NOT decrypt under legacy-only scheme.
    settings.SECRET_ENCRYPTION_KEY = ""
    assert decrypt_secret(fresh) == ""


def test_scan_blocks_eicar_executable_macro_and_pdf_script():
    with pytest.raises(ValidationError):
        scan_uploaded_file(SimpleUploadedFile("a.pdf", b"%PDF EICAR-STANDARD-ANTIVIRUS-TEST-FILE"))
    with pytest.raises(ValidationError):
        scan_uploaded_file(SimpleUploadedFile("a.docx", b"MZ\x90\x00payload"))
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr("word/vbaProject.bin", b"macro")
    with pytest.raises(ValidationError):
        scan_uploaded_file(SimpleUploadedFile("a.docx", buf.getvalue()))
    with pytest.raises(ValidationError):
        scan_uploaded_file(SimpleUploadedFile("a.pdf", b"%PDF-1.4 /OpenAction /JavaScript"))
    # Clean PDF passes.
    scan_uploaded_file(SimpleUploadedFile("a.pdf", b"%PDF-1.4 clean content"))
