import datetime as dt, json, os, sys, tempfile, unittest
from pathlib import Path
from unittest import mock
sys.path.insert(0, str(Path(__file__).parent))
import brief as b

NOW = dt.datetime.now(dt.timezone.utc)
TOPICS = ["RBI raises repo rate sharply", "Palo Alto purchases startup Terra", "Wall Street climbs after truce", "Gold lenders seek relief", "Rupee weakens against dollar",
          "Cloud spending slows worldwide", "Factory output jumps unexpectedly", "Ransomware gang hits hospitals", "Oil supply tightens again", "Startup funding recovers strongly"]


def feed():
    items = "".join(f"<item><title>{t} 12%</title><link>https://site{i // 2}.example/{i}</link><description>&lt;b&gt;Detail&lt;/b&gt; on {t}</description><pubDate>{NOW.strftime('%a, %d %b %Y %H:%M:%S +0000')}</pubDate></item>" for i, t in enumerate(TOPICS))
    return f"<rss><channel>{items}</channel></rss>".encode()


def fake_get(url, headers=None, body=None, **k):
    if "openrouter" in url:
        p = json.loads(body)["messages"][1]["content"]
        fake_get.calls += 1
        if "Part 1." in p:
            ids = [x["id"] for x in json.loads(p.split("OUTLOOK\n")[1].split("\n\nPRICES")[0])]
            leg = {"story": "s", "wrong_if": "w"}
            m = {"summary": "s", "difference": "d", "drivers": [{"cause": "c", "effect": "e", "certainty": "likely"}], "watch": ["w"]}
            ans = {"markets": {"india": m, "world": m}, "outlook": {i: {"odds": {"up": 90, "flat": 5, "down": 5}, "up": leg, "flat": leg, "down": leg} for i in ids}}
        else:
            num = "It moved 99%." if fake_get.calls == 1 else "It moved 12%."
            ans = {"headline": "h", "thread": "t", "stories": [{**{k: "text" for k in b.STORY_KEYS}, "what": num, "source_id": f"n{i+1}", "region": "India", "model_id": list(b.MODELS)[i],
                   "model_why": "w", "model_apply": "a", "lesson_id": "value"} for i in range(5)]}
        return json.dumps({"choices": [{"message": {"content": "```json\n" + json.dumps(ans) + "\n```"}}]}).encode()
    if "stlouisfed" in url:
        d = NOW.date()
        return json.dumps({"observations": [{"date": str(d - dt.timedelta(days=i)), "value": "." if i == 2 else str(100 + i % 3)} for i in range(60)]}).encode()
    if "finnhub.io/api/v1/news" in url:
        return b"[]"
    if "quote" in url:
        return json.dumps({"c": 50, "pc": 49, "t": NOW.timestamp()}).encode()
    if "nseindia" in url:
        return b"Index Name,Index Date,Closing Index Value\nNifty 50,x,25280.4\nNifty Bank,x,50000\nNifty IT,x,30000\n"
    if "thehindu" in url:
        raise RuntimeError("HTTP 403")
    return feed()


class T(unittest.TestCase):
    def test_whole_run(self):
        fake_get.calls = 0
        env = {"OPENROUTER_API_KEY": "k", "FINNHUB_API_KEY": "k", "FRED_API_KEY": "k"}
        with tempfile.TemporaryDirectory() as t, mock.patch.object(b, "DATA", Path(t)), mock.patch.object(b, "get", fake_get), mock.patch.dict(os.environ, env):
            b.main()
            out = json.loads((Path(t) / "latest.json").read_text())
            self.assertEqual(fake_get.calls, 3)  # the invented 99% was caught and corrected
            self.assertEqual(len(out["stories"]), 5)
            self.assertEqual(len(out["forecasts"]), 6)
            self.assertEqual(out["health"]["The Hindu Business"], "failed: HTTP 403")
            for f in out["forecasts"]:
                self.assertEqual(sum(s["odds"] for s in f["scenarios"].values()), 100)
            b.main()  # same day again: no duplicate outlooks
            self.assertEqual(len(json.loads((Path(t) / "latest.json").read_text())["forecasts"]), 6)

    def test_resolve(self):
        f = {"metric": "x", "base": 100.0, "band_pct": 2, "due_on": "2026-01-10"}
        d = dt.date
        a = [dict(f)]; b.resolve(a, {"x": {"2026-01-12": 103}}, d(2026, 1, 9)); self.assertIsNone(a[0].get("result"))
        for v, want in ((103, "up"), (101, "flat"), (97, "down")):
            a = [dict(f)]; b.resolve(a, {"x": {"2026-01-09": 50, "2026-01-12": v}}, d(2026, 1, 13)); self.assertEqual(a[0]["result"]["outcome"], want)
        a = [dict(f)]; b.resolve(a, {}, d(2026, 1, 25)); self.assertEqual(a[0]["result"]["outcome"], "void")

    def test_partly_filled_day_is_fetched_again(self):
        day = dt.date(2026, 12, 24)
        hist = {"nifty50": {str(day): 25280.4}}
        with mock.patch.object(b, "get", fake_get), mock.patch.dict(os.environ, {}, clear=True):
            b.fetch_prices(hist, day, {})
        self.assertIn(str(day), hist["niftybank"])

    def test_one_publisher_cannot_fill_the_brief(self):
        news = [{"id": f"n{i}", "title": "t", "summary": "s", "url": f"https://same.example/{i}", "when": NOW} for i in range(5)]
        st = [{**{k: "x" for k in b.STORY_KEYS}, "source_id": f"n{i}", "model_id": list(b.MODELS)[i], "model_why": "w", "model_apply": "a", "lesson_id": "value"} for i in range(5)]
        bad = b.check_stories({"headline": "h", "thread": "t", "stories": st}, news, {})
        self.assertEqual(len(bad), 1)

    def test_dates_and_number_words_are_allowed(self):
        src = {"title": "Two banks merge", "summary": "s", "when": dt.datetime(2026, 12, 27, 20, tzinfo=dt.timezone.utc)}
        self.assertLessEqual({"2", "27", "28", "2026"}, b.allowed_numbers(src))
        self.assertNotIn("99", b.allowed_numbers(src))

    def run_with(self, change):
        def ai(url, headers=None, body=None, **k):
            raw = fake_get(url, headers, body, **k)
            return change(raw, json.loads(body)["messages"][1]["content"]) if "openrouter" in url else raw
        fake_get.calls = 5
        env = {"OPENROUTER_API_KEY": "k", "FINNHUB_API_KEY": "k", "FRED_API_KEY": "k"}
        with tempfile.TemporaryDirectory() as t, mock.patch.object(b, "DATA", Path(t)), mock.patch.object(b, "get", ai), mock.patch.dict(os.environ, env), mock.patch.object(b.time, "sleep"):
            b.main()
            return json.loads((Path(t) / "latest.json").read_text())

    def test_one_bad_story_does_not_stop_the_brief(self):
        def change(raw, prompt):
            if "Part 1." in prompt:
                return raw
            a = b.parse_json(json.loads(raw)["choices"][0]["message"]["content"]); a["stories"][2]["what"] = "It fell 777%."
            return json.dumps({"choices": [{"message": {"content": json.dumps(a)}}]}).encode()
        out = self.run_with(change)
        self.assertEqual(len(out["stories"]), 4)
        self.assertNotIn("777", json.dumps(out))

    def test_failed_market_notes_do_not_stop_the_brief(self):
        out = self.run_with(lambda raw, prompt: b'{"error": {}}' if "Part 1." in prompt else raw)
        self.assertEqual(len(out["stories"]), 5)
        self.assertEqual(out["forecasts"], [])

    def test_too_many_bad_stories_stops(self):
        with self.assertRaises(RuntimeError):
            self.run_with(lambda raw, prompt: raw.replace(b"12%", b"888%"))

    def test_odds(self):
        for r in ({"up": 100, "flat": 0, "down": 0}, {"up": 33, "flat": 33, "down": 33}, {"up": 41, "flat": 29, "down": 30}):
            v = b.fix_odds(r); self.assertEqual(sum(v.values()), 100); self.assertGreaterEqual(min(v.values()), 10)


if __name__ == "__main__":
    unittest.main()
