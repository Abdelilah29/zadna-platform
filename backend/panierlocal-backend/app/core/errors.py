import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.logging import get_request_id

logger = logging.getLogger("panierlocal.errors")


class AppError(Exception):
    def __init__(
        self,
        status_code: int,
        code: str,
        message: str,
        details: Any = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.details = details


def error_payload(code: str, message: str, details: Any = None) -> dict[str, Any]:
    return {
        "error": {
            "code": code,
            "message": message,
            "details": details,
        }
    }


def _json_error_response(
    status_code: int,
    code: str,
    message: str,
    details: Any = None,
) -> JSONResponse:
    headers = {}
    req_id = get_request_id()
    if req_id:
        headers["X-Request-ID"] = req_id
    return JSONResponse(
        status_code=status_code,
        content=error_payload(code=code, message=message, details=details),
        headers=headers,
    )


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def app_error_handler(request: Request, exc: AppError) -> JSONResponse:
        return _json_error_response(
            status_code=exc.status_code,
            code=exc.code,
            message=exc.message,
            details=exc.details,
        )

    @app.exception_handler(RequestValidationError)
    async def validation_error_handler(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        # Malformed JSON body -> 400 BAD_REQUEST
        for err in exc.errors():
            if err.get("type") == "json_invalid":
                return _json_error_response(
                    status_code=400,
                    code="BAD_REQUEST",
                    message="Malformed JSON request body",
                    details=None,
                )
        details = []
        for err in exc.errors():
            loc = [str(part) for part in err.get("loc", ()) if part != "body"]
            field = ".".join(loc) if loc else "body"
            details.append({"field": field, "message": err.get("msg", "Invalid value")})
        return _json_error_response(
            status_code=422,
            code="VALIDATION_ERROR",
            message="Validation failed",
            details=details,
        )

    @app.exception_handler(StarletteHTTPException)
    async def http_exception_handler(request: Request, exc: StarletteHTTPException) -> JSONResponse:
        status_map = {
            400: "BAD_REQUEST",
            401: "NOT_AUTHENTICATED",
            403: "FORBIDDEN",
            404: "NOT_FOUND",
            405: "BAD_REQUEST",
            409: "STATE_CONFLICT",
            422: "VALIDATION_ERROR",
            429: "RATE_LIMITED",
        }
        code = status_map.get(exc.status_code, "INTERNAL_ERROR")
        message = str(exc.detail) if exc.detail else code
        return _json_error_response(
            status_code=exc.status_code,
            code=code,
            message=message,
            details=None,
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
        req_id = get_request_id()
        logger.exception(
            "Unhandled exception [request_id=%s] %s %s",
            req_id,
            request.method,
            request.url.path,
            exc_info=exc,
        )
        return _json_error_response(
            status_code=500,
            code="INTERNAL_ERROR",
            message="An unexpected internal error occurred",
            details=None,
        )
