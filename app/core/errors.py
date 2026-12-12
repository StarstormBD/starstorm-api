"""Every error leaves the API in one shape: {"error": {"code": "...", "message": "..."}}."""

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pymongo.errors import ConnectionFailure, PyMongoError
from starlette.exceptions import HTTPException

from app.search.engine import SearchUnavailableError

log = logging.getLogger(__name__)


class ApiError(Exception):
    """An error with a code the web app can act on, e.g. 404 repo_not_found."""

    def __init__(self, status: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message


def error_response(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(status_code=status, content={"error": {"code": code, "message": message}})


def is_unavailable(error: PyMongoError) -> bool:
    """True when MongoDB is down, unreachable or too slow, as opposed to rejecting a wrong query."""
    return isinstance(error, ConnectionFailure) or error.timeout


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    def api_error(_: Request, error: ApiError) -> JSONResponse:
        return error_response(error.status, error.code, error.message)

    @app.exception_handler(SearchUnavailableError)
    def search_unavailable(request: Request, error: SearchUnavailableError) -> JSONResponse:
        log.warning("%s: %s", request.url.path, error)
        return error_response(503, "search_unavailable", "Search isn't available yet.")

    @app.exception_handler(PyMongoError)
    def mongo_error(request: Request, error: PyMongoError) -> JSONResponse:
        if is_unavailable(error):
            # Without the rest of pymongo's message, which lists its timeouts and the state of every server.
            log.warning("%s: MongoDB unavailable: %s", request.url.path, str(error).split(" (configured")[0])
            return error_response(
                503, "service_unavailable", "The database is not available. Try again shortly."
            )
        log.error("%s: MongoDB rejected a query", request.url.path, exc_info=error)
        return error_response(500, "internal_error", "Something went wrong.")

    @app.exception_handler(RequestValidationError)
    def invalid_request(_: Request, error: RequestValidationError) -> JSONResponse:
        problems = [f"{'.'.join(str(part) for part in e['loc'][1:])}: {e['msg']}" for e in error.errors()]
        return error_response(422, "invalid_request", "; ".join(problems))

    @app.exception_handler(HTTPException)
    def http_error(_: Request, error: HTTPException) -> JSONResponse:
        code = {404: "not_found", 405: "method_not_allowed"}.get(error.status_code, "http_error")
        return error_response(error.status_code, code, str(error.detail))

    @app.exception_handler(Exception)
    def unexpected(request: Request, error: Exception) -> JSONResponse:
        log.error("%s: unexpected error", request.url.path, exc_info=error)
        return error_response(500, "internal_error", "Something went wrong.")
