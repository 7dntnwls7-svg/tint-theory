"""개인정보 원칙 강제: 서버(api/, services/)는 vision·tryon·이미지 라이브러리를 import하지 않는다.

1. 정적 검사: AST로 api/·services/(+ 서버가 쓰는 repositories/) 모든 import를 훑는다.
2. 런타임 검사: 새 파이썬 프로세스에서 앱을 만든 뒤 sys.modules에 금지 모듈이 없는지 본다.
3. 스키마 검사: 요청 모델에 bytes·UploadFile 필드가 없다.
"""

from __future__ import annotations

import ast
import subprocess
import sys
from pathlib import Path

import pytest

PACKAGE = Path(__file__).resolve().parents[1] / "src" / "tint_theory"
SERVER_DIRS = ("api", "services", "repositories")
FORBIDDEN = ("tint_theory.vision", "tint_theory.tryon", "cv2", "stone", "PIL", "torch")


def _imports(path: Path) -> list[str]:
    tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
    names: list[str] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            names.extend(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom):
            if node.level:  # 상대 import → 절대 경로로 바꿔 검사
                parts = path.relative_to(PACKAGE.parent).with_suffix("").parts[: -node.level]
                base = ".".join(parts)
                names.append(f"{base}.{node.module}" if node.module else base)
            elif node.module:
                names.append(node.module)
    return names


SERVER_FILES = sorted(p for d in SERVER_DIRS for p in (PACKAGE / d).rglob("*.py"))


def test_server_files_exist():
    assert len(SERVER_FILES) >= 20


@pytest.mark.parametrize("path", SERVER_FILES, ids=lambda p: str(p.relative_to(PACKAGE)))
def test_server_modules_do_not_import_vision_or_tryon(path: Path):
    for name in _imports(path):
        for forbidden in FORBIDDEN:
            assert name != forbidden and not name.startswith(forbidden + "."), (
                f"{path.relative_to(PACKAGE)}가 {name}을 import한다"
            )


def test_server_dependencies_transitively_clean():
    """서버가 import하는 공용 모듈(core·catalog·extraction·models)도 금지 모듈을 끌어오지 않는다."""
    shared = [PACKAGE / "models.py", *sorted((PACKAGE / "core").rglob("*.py"))]
    shared += sorted((PACKAGE / "catalog").rglob("*.py")) + sorted(
        (PACKAGE / "extraction").rglob("*.py")
    )
    for path in shared:
        for name in _imports(path):
            assert not any(name == f or name.startswith(f + ".") for f in FORBIDDEN), (path, name)


def test_app_runtime_does_not_load_vision_or_tryon():
    code = (
        "import sys\n"
        "from fastapi.testclient import TestClient\n"
        "from tint_theory.api.app import create_app\n"
        "client = TestClient(create_app())\n"
        "client.get('/promotions/winter')\n"
        f"bad = [m for m in sys.modules if m.startswith({FORBIDDEN!r})]\n"
        "print(','.join(bad))\n"
    )
    completed = subprocess.run(
        [sys.executable, "-c", code], capture_output=True, text=True, check=True
    )
    assert completed.stdout.strip() == "", completed.stdout


def test_request_schemas_have_no_binary_fields():
    from tint_theory.api import schemas

    for name in dir(schemas):
        model = getattr(schemas, name)
        if isinstance(model, type) and issubclass(model, schemas.StrictModel):
            assert model.model_config.get("extra") == "forbid", name
            for field_name, field in model.model_fields.items():
                annotation = str(field.annotation)
                assert "bytes" not in annotation and "UploadFile" not in annotation, (
                    name,
                    field_name,
                )
                assert "image" not in field_name, (name, field_name)
