"""서비스 계층 예외. API 계층이 HTTP 상태 코드로 옮긴다."""


class ServiceError(Exception):
    """서비스 예외의 공통 부모."""


class NotFoundError(ServiceError):
    """요청한 대상(상품·쉐이드·추천 등)이 없다."""


class ProfileRequiredError(ServiceError):
    """Beauty ID(진단 결과)가 먼저 있어야 하는 요청."""


class ConsentRequiredError(ServiceError):
    """진단·무드 기록은 동의가 있어야 저장한다."""


class InvalidInputError(ServiceError):
    """값의 범위나 조합이 맞지 않는다."""


class ExternalServiceError(ServiceError):
    """제휴 외부 서비스 호출 실패(캐시도 없을 때 API까지 올라간다)."""
