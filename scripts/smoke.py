"""Calls every endpoint once against the running stack, and opens the web app.

    uv run python -m scripts.smoke                                 through the web app, as a browser does
    uv run python -m scripts.smoke --web http://localhost:5173     the dev server
    uv run python -m scripts.smoke --api http://localhost:8000     the API alone

Works on an empty database too: it checks that everything answers as it should, not what the data says. Ends
with an error when something doesn't.
"""

import argparse
import json
import sys
import time
from collections.abc import Callable
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import urlopen

TIMEOUT = 15  # seconds


class Smoke:
    def __init__(self, api: str) -> None:
        self.api = api
        self.failures = 0
        self.called: set[str] = set()  # the endpoints as /openapi.json names them

    def check(self, name: str, call: Callable[[], str]) -> None:
        started = time.perf_counter()
        try:
            result, mark = call(), "ok  "
        except (AssertionError, KeyError, TypeError, URLError, TimeoutError, json.JSONDecodeError) as error:
            result, mark = f"{type(error).__name__}: {error}", "FAIL"
            self.failures += 1
        print(f"{mark} {(time.perf_counter() - started) * 1000:6.0f} ms  {name:36} {result}")

    def get(self, endpoint: str, path: str | None = None, expect: int = 200) -> Any:
        """The JSON answer of `path`, one of `endpoint`'s addresses."""
        self.called.add(endpoint)
        try:
            with urlopen(self.api + (path or endpoint), timeout=TIMEOUT) as response:
                status, body = response.status, json.load(response)
        except HTTPError as error:
            status, body = error.code, json.load(error)
        assert status == expect, f"HTTP {status}, expected {expect}: {str(body)[:200]}"
        return body

    def first_event(self) -> str:
        """The live stream sends something as soon as it is open."""
        self.called.add("/stream/alerts")
        with urlopen(self.api + "/stream/alerts", timeout=TIMEOUT) as stream:
            kind = stream.headers["Content-Type"]
            assert kind.startswith("text/event-stream"), kind
            return stream.readline().decode().strip()


def run(api: str, web: str | None) -> int:
    smoke = Smoke(api)
    get = smoke.get
    known: dict[str, Any] = {"repo": None, "search": False}

    def health() -> str:
        answer = get("/health")
        known["search"] = answer["search"]
        return ", ".join(f"{part} {'yes' if works else 'NO'}" for part, works in answer.items())

    def status() -> str:
        answer = get("/status")
        return answer["label"] if answer["available"] else "the pipeline hasn't started"

    def top() -> str:
        window = get("/top")["window"]
        if window is None:
            return "no window yet"
        return f"{window['windowStart']}: {len(window.get('top10Approx', []))} repos"

    def alerts() -> str:
        answer = get("/alerts")
        if answer["items"]:
            known["repo"] = answer["items"][0]["repo"]
        return f"{answer['total']} alerts"

    def path_of(repo: str) -> str:
        return "/repos/" + "/".join(quote(part, safe="") for part in repo.split("/"))

    def repo() -> str:
        if known["repo"] is None:
            return get("/repos/{owner}/{name}", "/repos/no/such", 404)["error"]["code"]
        answer = get("/repos/{owner}/{name}", path_of(known["repo"]))
        return f"{answer['_id']}: {len(answer['history'])} windows, {len(answer['alerts'])} alerts"

    def unknown_repo() -> str:
        return get("/repos/{owner}/{name}", "/repos/no/such", 404)["error"]["code"]

    def search() -> str:
        path = f"/search?q={quote('vector database in rust')}"
        if not known["search"]:
            return get("/search", path, 503)["error"]["code"]
        answer = get("/search", path)
        best = answer["results"][0]["repo"] if answer["results"] else "nothing"
        return f"{best}, best of {answer['candidates']} compared"

    def similar() -> str:
        endpoint = "/repos/{owner}/{name}/similar"
        if known["search"]:
            found = get("/search", f"/search?q={quote('python web app')}")["results"]
            if found:
                answer = get(endpoint, path_of(found[0]["repo"]) + "/similar")
                return f"{len(answer['results'])} similar to {found[0]['repo']}"
        return get(endpoint, "/repos/no/such/similar", 404)["error"]["code"]

    def insights() -> str:
        answer = get("/insights")
        found = [name for name, insight in answer.items() if name != "day" and insight]
        return f"{answer['day']}: {', '.join(found) or 'none yet'}"

    def evaluation() -> str:
        return ", ".join(f"{item['structure']} {len(item['runs'])}" for item in get("/eval")["items"])

    def pipeline() -> str:
        answer = get("/pipeline")
        repos, alerts = answer["repos"], answer["alerts"]
        return f"{answer['events']} events, {repos['embedded']} embedded, {alerts['active']} active"

    def timeline() -> str:
        items = get("/timeline")["items"]
        errors = [abs(item["hllError"]) for item in items if item.get("hllError") is not None]
        mean = f", mean HLL error {sum(errors) / len(errors):.2%}" if errors else ""
        return f"{len(items)} windows{mean}"

    def leaderboard() -> str:
        items = get("/leaderboard")["items"]
        return f"{items[0]['repo']} first of {len(items)}" if items else "no repos yet"

    def lookup() -> str:
        return f"{len(get('/lookup', '/lookup?q=py')['items'])} names for 'py'"

    def meaning_map() -> str:
        answer = get("/meaning-map")
        return (
            f"{len(answer['points'])} repos placed, {len(answer['districts'])} districts"
            if answer["ready"]
            else "not ready"
        )

    def meaning_route() -> str:
        path = f"/meaning-map/route?q={quote('vector database in rust')}"
        if not known["search"]:
            return get("/meaning-map/route", path, 503)["error"]["code"]
        answer = get("/meaning-map/route", path)
        return f"{answer['candidates']} candidates, {len(answer['results'])} routed"

    smoke.check("GET /health", health)
    smoke.check("GET /status", status)
    smoke.check("GET /top", top)
    smoke.check("GET /windows", lambda: f"{len(get('/windows')['items'])} windows")
    smoke.check("GET /alerts", alerts)
    smoke.check("GET /stream/alerts", smoke.first_event)
    smoke.check("GET /repos/{owner}/{name}", repo)
    smoke.check("GET /repos/no/such", unknown_repo)
    smoke.check("GET /repos/{owner}/{name}/similar", similar)
    smoke.check("GET /search", search)
    smoke.check("GET /insights/days", lambda: f"{len(get('/insights/days')['items'])} days")
    smoke.check("GET /insights", insights)
    smoke.check("GET /eval", evaluation)
    smoke.check("GET /pipeline", pipeline)
    smoke.check("GET /timeline", timeline)
    smoke.check("GET /leaderboard", leaderboard)
    smoke.check("GET /lookup", lookup)
    smoke.check("GET /meaning-map", meaning_map)
    smoke.check("GET /meaning-map/route", meaning_route)

    def nothing_left_out() -> str:
        """So that a new endpoint can't be forgotten here."""
        paths = set(get("/openapi.json")["paths"])
        assert paths <= smoke.called, f"not called: {', '.join(sorted(paths - smoke.called))}"
        return f"all {len(paths)} endpoints called"

    smoke.check("every endpoint", nothing_left_out)

    if web is not None:
        for page in ("/", "/rising", "/alerts", "/insights", "/accuracy", "/search", "/repos/a/b"):

            def open_page(page: str = page) -> str:
                with urlopen(web + page, timeout=TIMEOUT) as response:
                    html = response.read().decode()
                assert '<div id="root">' in html, "not the web app"
                return "the web app"

            smoke.check(f"page {page}", open_page)
    return smoke.failures


def main() -> None:
    parser = argparse.ArgumentParser(description="Call every endpoint of a running StarStorm once.")
    # Not localhost: on Windows that tries IPv6 first, where Docker doesn't listen, and takes 2 s per call.
    parser.add_argument("--web", default="http://127.0.0.1:8080", help="the web app's address")
    parser.add_argument("--api", help="call the API at this address instead, without the web app")
    options = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[union-attr]
    web = None if options.api else options.web.rstrip("/")
    failures = run(options.api.rstrip("/") if options.api else f"{web}/api", web)
    if failures:
        sys.exit(f"\n{failures} failed")
    print("\nEverything answers")


if __name__ == "__main__":
    main()
