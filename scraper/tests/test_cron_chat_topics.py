"""post_chat_topics asks the web app to post its topics, signed, and never
takes the rest of the run down with it."""

from datetime import datetime, timezone

import cron
import requests

NOW = datetime.fromtimestamp(1800000000, tz=timezone.utc)
# the same vector is checked from the app's side in signed-request.test.ts
SIGNATURE = "6248753f10e804bb398508ce863219c7226c431636c8c4263078848bd77a81e7"


class Response:
    status_code = 200
    text = '{"posted":0}'


def test_signs_the_call_without_sending_the_key(monkeypatch):
    calls = []
    monkeypatch.setenv("APP_URL", "https://app.test/")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "test-key")
    monkeypatch.setattr(cron.requests, "post", lambda url, **kw: calls.append((url, kw)) or Response())
    cron.post_chat_topics(NOW)
    [(url, kw)] = calls
    assert url == "https://app.test/api/internal/chat-topics"
    assert kw["headers"] == {"X-Timestamp": "1800000000", "X-Signature": SIGNATURE}
    assert "test-key" not in str(kw)


def test_an_unreachable_app_does_not_stop_the_run(monkeypatch):
    def fail(*args, **kwargs):
        raise requests.ConnectionError("down")

    monkeypatch.setenv("APP_URL", "https://app.test")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "test-key")
    monkeypatch.setattr(cron.requests, "post", fail)
    cron.post_chat_topics(NOW)
