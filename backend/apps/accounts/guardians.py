"""Guardian identity logic for student creation.

One guardian account per identity: siblings share the same PARENT user
(linked via ParentChild), never a duplicate guardian per child. And one
student identity per tenant: the same name + same guardian contact is
the same child entered twice, not a sibling — siblings differ by name
(and by their own phone when one is recorded).
"""

from django.db.models import Q

from .identity import normalize_phone
from .models import ParentChild, User

DUPLICATE_STUDENT_ERROR = (
    "يوجد طالب مسجل بالفعل بنفس الاسم ورقم ولي الأمر في هذه المؤسسة. "
    "إذا كان هذا طالبًا آخر (أخًا أو أختًا) غيّر الاسم، "
    "أو راجع قائمة الطلاب بدل إنشاء حساب مكرر."
)


def _normalized_name(first_name, last_name) -> str:
    return " ".join(f"{first_name or ''} {last_name or ''}".split()).casefold()


def find_duplicate_student(tenant, *, first_name, last_name, parent_phone, parent_email, exclude_id=None):
    """Existing STUDENT in this tenant with the same identity, or None.

    Identity = normalized full name + guardian contact (phone, else
    email). Without any guardian contact, namesakes cannot be told
    apart, so no duplicate is claimed. A student's own phone is already
    globally unique (login identity) and checked separately.
    """
    phone = normalize_phone(parent_phone)
    email = (parent_email or "").strip().lower()
    if tenant is None or not (phone or email):
        return None
    contact_q = Q(parent_phone=phone) if phone else Q(parent_email__iexact=email)
    candidates = User.objects.for_tenant(tenant).filter(
        role=User.Role.STUDENT,
    ).filter(contact_q)
    if exclude_id:
        candidates = candidates.exclude(pk=exclude_id)
    name = _normalized_name(first_name, last_name)
    for candidate in candidates.only("id", "first_name", "last_name"):
        if _normalized_name(candidate.first_name, candidate.last_name) == name:
            return candidate
    return None


def link_or_create_guardian(tenant, student, *, parent_name, parent_email, parent_phone):
    """Attach the student's guardian account, reusing an existing one.

    Returns a status string:
      linked_existing   — guardian account already existed in this
                          tenant; the student was linked to it (the
                          sibling case — no duplicate guardian).
      created_and_linked— no account owned the identity; a PARENT
                          account was created (pending activation) and
                          linked.
      manual_review     — the phone/email belongs to another role or
                          another tenant; never take it over. Contact
                          fields on the student row still hold the info.
      no_contact        — no guardian phone/email supplied.
    """
    phone = normalize_phone(parent_phone)
    email = (parent_email or "").strip().lower()
    if not phone and not email:
        return "no_contact"
    identity_q = Q()
    if phone:
        identity_q |= Q(phone=phone)
    if email:
        identity_q |= Q(email__iexact=email)
    matches = list(User.objects.filter(identity_q).distinct()[:3])
    parent = None
    status = "manual_review"
    if (
        len(matches) == 1
        and matches[0].tenant_id == tenant.id
        and matches[0].role == User.Role.PARENT
        and matches[0].is_active
    ):
        parent = matches[0]
        status = "linked_existing"
    elif not matches:
        parts = (parent_name or "").strip().split(" ", 1)
        parent = User(
            tenant=tenant,
            role=User.Role.PARENT,
            first_name=parts[0] if parts and parts[0] else "ولي أمر",
            last_name=parts[1] if len(parts) > 1 else "",
            phone=phone,
            email=email or None,
        )
        parent.set_unusable_password()
        parent.save()
        status = "created_and_linked"
    if parent is not None:
        ParentChild.objects.get_or_create(
            tenant=tenant,
            parent=parent,
            student=student,
            defaults={"is_primary": True},
        )
    return status
