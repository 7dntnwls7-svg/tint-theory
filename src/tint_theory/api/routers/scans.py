"""POST /scans — 바코드·OCR 텍스트·색 수치로 상품을 식별한다(사진은 받지 않음)."""

from __future__ import annotations

from dataclasses import asdict
from typing import Any

from fastapi import APIRouter, Depends

from tint_theory.api.deps import Container, current_user, get_container
from tint_theory.api.schemas import ScanRequest

router = APIRouter(tags=["Scan & Match"])


@router.post("/scans", status_code=201)
def create_scan(
    body: ScanRequest,
    user_id: str = Depends(current_user),
    container: Container = Depends(get_container),
) -> dict[str, Any]:
    scan = container.scans.scan(
        user_id,
        body.mode,
        gtin=body.gtin,
        text=body.text,
        lab=body.lab,
        hex_code=body.hex,
        add_to_pouch=body.add_to_pouch,
    )
    data = asdict(scan)
    data["created_at"] = scan.created_at.isoformat()
    return data
