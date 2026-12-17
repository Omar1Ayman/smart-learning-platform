import io
import zipfile

import pytest

from apps.common.import_utils import read_rows


def _zip(files: dict[str, bytes]) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for k, v in files.items():
            z.writestr(k, v)
    return buf.getvalue()


def test_zip_bomb_xlsx_is_rejected_cheaply():
    bomb = _zip({"xl/worksheets/sheet1.xml": b"0" * (120 * 1024 * 1024)})
    assert len(bomb) < 1024 * 1024  # tiny on disk
    with pytest.raises(ValueError):
        read_rows(bomb)


def test_corrupt_xlsx_signature_gives_clean_error():
    with pytest.raises(ValueError):
        read_rows(b"PK\x03\x04not really a zip")


def test_csv_row_cap_and_ragged_rows():
    from apps.common import import_utils as iu

    old = iu.MAX_IMPORT_ROWS
    iu.MAX_IMPORT_ROWS = 3
    try:
        with pytest.raises(ValueError):
            read_rows(b"a,b\n1,2\n3,4\n5,6\n7,8\n")
        assert len(read_rows(b"a,b\n1,2\n3,4\n")) == 2
    finally:
        iu.MAX_IMPORT_ROWS = old
    with pytest.raises(ValueError):
        read_rows(b"a,b\n1,2,3\n")


def test_other_importers_share_the_zip_bomb_guard():
    from apps.questions.import_service import _read_rows as q_rows
    from apps.tenant_ops.services import _read_rows as t_rows

    bomb = _zip({"xl/worksheets/sheet1.xml": b"0" * (120 * 1024 * 1024)})
    for fn in (q_rows, t_rows):
        with pytest.raises(ValueError):
            fn(bomb)
