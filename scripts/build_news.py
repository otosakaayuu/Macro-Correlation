#!/usr/bin/env python3
"""Build MacroBoard's cached news intelligence snapshot from the Latest feed set.
Uses only Python standard library; run from any working directory.
"""
from __future__ import annotations
import calendar
import email.utils
import hashlib
import html
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"
OUT = DATA_DIR / "news.json"
WIB = timezone(timedelta(hours=7))
USER_AGENT = "MacroBoard-NewsIntelligence/1.0 (+https://otosakaayuu.github.io/Macro-Correlation/)"
MAX_PER_FEED = 30
MAX_AGE_DAYS = 10

# Feed categories preserved from Latest by Waterdrainer.
CATS = {
    "World": {
        "BBC": "https://feeds.bbci.co.uk/news/world/rss.xml",
        "Al Jazeera": "https://www.aljazeera.com/xml/rss/all.xml",
        "The Guardian": "https://www.theguardian.com/world/rss",
    },
    "Indonesia": {
        "Antara": "https://en.antaranews.com/rss/news.xml",
    },
    "Politics": {
        "NPR": "https://feeds.npr.org/1014/rss.xml",
    },
    "Economy & Markets": {
        "BBC Business": "https://feeds.bbci.co.uk/news/business/rss.xml",
        "CNBC": "https://www.cnbc.com/id/100003114/device/rss/rss.html",
    },
    "Crypto": {
        "CoinDesk": "https://www.coindesk.com/arc/outboundfeeds/rss/",
        "Decrypt": "https://decrypt.co/feed",
    },
    "Central Banks & Data": {
        "FRED News": "https://fred.stlouisfed.org/news/rss",
    },
    "Tech & AI": {
        "OpenAI": "https://openai.com/news/rss.xml",
        "Google DeepMind": "https://deepmind.google/blog/rss.xml",
        "Hugging Face": "https://huggingface.co/blog/feed.xml",
        "TechCrunch AI": "https://techcrunch.com/category/artificial-intelligence/feed/",
        "Ars Technica AI": "https://arstechnica.com/ai/feed/",
        "The Verge AI": "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml",
    },
}

STOP = set("the a an and or of to in on for with is are its how new from at by as after over says said will be has have his her their this that what why who more than amid into could not can you yang dan di ke dari untuk dengan untuk the their about after before into across over under while as it its we our they them these those".split())
THEMES = [
    ("Interest rates", re.compile(r"\b(rates?|fed|ecb|central bank|suku bunga|monetary policy|fomc)\b", re.I), "USD · Gold · Bonds · Equities · Crypto", "Policy-rate expectations can reprice yields, FX and risk assets. Check the latest MacroBoard rate and yield series."),
    ("Inflation", re.compile(r"\b(inflation|cpi|ppi|pce|inflasi|consumer prices|producer prices)\b", re.I), "USD · Bonds · Gold", "Compare the headline with actual CPI/PCE data, breakevens and Treasury yields before drawing a market conclusion."),
    ("War & geopolitics", re.compile(r"\b(war|strikes?|missile|ceasefire|sanctions?|military|perang|geopolitic|conflict)\b", re.I), "Oil · Gold · FX · Equities", "Escalation can affect energy supply and risk sentiment; verify the event and observe actual cross-asset reactions."),
    ("Regulation", re.compile(r"\b(sec|law|bill|court|regulat\w+|lawsuit|ban|legislation)\b", re.I), "Affected sectors · Crypto · Equities", "Separate proposals, court proceedings and enacted rules. Confirm the jurisdiction and effective date."),
    ("ETFs & institutions", re.compile(r"\b(etf|institution\w*|fund|treasury|flows?|asset manager)\b", re.I), "BTC · ETH · Equities", "Flows and institutional announcements need size, direction and time context; a headline alone is not confirmation."),
    ("AI & chips", re.compile(r"\b(ai|artificial intelligence|chips?|semiconductors?|nvidia|openai|anthropic|deepmind)\b", re.I), "NVDA · QQQ · Semiconductors", "Technology announcements can affect expectations for capex and earnings; distinguish product news from revenue impact."),
]
UP = re.compile(r"\b(surg\w+|jump\w*|rall\w+|gains?|rises?|soar\w*|record|approv\w+|ceasefire|naik|menguat)\b", re.I)
DOWN = re.compile(r"\b(falls?|drops?|plunge\w*|crash\w*|kills?|attack\w*|strikes?|lawsuit|ban\w*|cuts? jobs|hack\w*|turun|melemah)\b", re.I)


def clean(value: str) -> str:
    value = re.sub(r"<[^>]+>", " ", value or "")
    return " ".join(html.unescape(value).split())


def local_name(tag: str) -> str:
    return tag.rsplit("}", 1)[-1].lower()


def child_text(elem: ET.Element, names: set[str]) -> str:
    for child in list(elem):
        if local_name(child.tag) in names:
            if child.text:
                return child.text.strip()
            # Some RSS fields (content:encoded) contain nested text.
            return "".join(child.itertext()).strip()
    return ""


def parse_date(raw: str) -> int | None:
    if not raw:
        return None
    try:
        d = email.utils.parsedate_to_datetime(raw)
        if d.tzinfo is None:
            d = d.replace(tzinfo=timezone.utc)
        return int(d.timestamp())
    except Exception:
        pass
    try:
        d = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        if d.tzinfo is None:
            d = d.replace(tzinfo=timezone.utc)
        return int(d.timestamp())
    except Exception:
        return None


def extract_image(elem: ET.Element, desc: str) -> str:
    for node in elem.iter():
        n = local_name(node.tag)
        if n in {"thumbnail", "content", "enclosure"}:
            url = node.attrib.get("url") or node.attrib.get("href") or ""
            typ = node.attrib.get("type", "")
            if url.startswith("https://") and ("image" in typ or re.search(r"\.(jpe?g|png|webp)(\?|$)", url, re.I)):
                return url
    m = re.search(r'<img[^>]+src=["\'](https://[^"\']+)', desc or "", re.I)
    return html.unescape(m.group(1)) if m else ""


def fetch_feed(source: str, url: str, category: str) -> list[dict]:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml, */*"})
    with urllib.request.urlopen(req, timeout=22) as response:
        payload = response.read(5_000_000)
    root = ET.fromstring(payload)
    entries = [n for n in root.iter() if local_name(n.tag) in {"item", "entry"}]
    out = []
    min_ts = int(time.time()) - MAX_AGE_DAYS * 86400
    for entry in entries[:MAX_PER_FEED]:
        title = clean(child_text(entry, {"title"}))
        if not title:
            continue
        link = child_text(entry, {"link"})
        if not link:
            for node in list(entry):
                if local_name(node.tag) == "link":
                    link = node.attrib.get("href", "")
                    if node.attrib.get("rel", "alternate") in {"alternate", ""}:
                        break
        if not link.startswith("http"):
            continue
        raw_date = child_text(entry, {"pubdate", "published", "updated", "date"})
        ts = parse_date(raw_date)
        if ts is None or ts < min_ts:
            continue
        desc = child_text(entry, {"description", "summary", "encoded", "content"})
        summary = clean(desc)
        if len(summary) > 600:
            summary = summary[:597].rsplit(" ", 1)[0] + "…"
        img = extract_image(entry, desc)
        text = f"{title} {summary}"
        tone, theme = analyse(text)
        ident = hashlib.sha1((source + "|" + link).encode("utf-8")).hexdigest()[:16]
        out.append({
            "id": ident, "published": ts, "publishedAt": datetime.fromtimestamp(ts, timezone.utc).isoformat(),
            "category": category, "source": source, "title": title, "url": link,
            "summary": summary, "image": img, "tone": tone,
            "theme": theme[0] if theme else "", "watch": theme[2] if theme else "",
            "context": theme[3] if theme else "",
        })
    out.sort(key=lambda x: x["published"], reverse=True)
    return out


def analyse(text: str):
    score = len(UP.findall(text)) - len(DOWN.findall(text))
    tone = "positive" if score > 0 else "negative" if score < 0 else "neutral"
    theme = next((t for t in THEMES if t[1].search(text)), None)
    return tone, theme


def cluster_stories(stories: list[dict]) -> list[dict]:
    """Greedy title-keyword clustering, matching the original Latest approach."""
    groups: list[dict] = []
    recent = [s for s in stories if s["published"] > int(time.time()) - 2 * 86400]
    candidates = recent or stories
    for story in sorted(candidates, key=lambda x: x["published"], reverse=True):
        words = {w for w in re.findall(r"\w{3,}", story["title"].lower()) if w not in STOP}
        assigned = False
        for group in groups:
            base = group["_words"]
            union = words | base
            common = len(words & base)
            if common >= 3 or (common >= 2 and union and common / len(union) > 0.25):
                group["stories"].append(story)
                assigned = True
                break
        if not assigned:
            groups.append({"_words": set(words), "stories": [story]})
    result = []
    for g in groups:
        items = sorted(g["stories"], key=lambda x: x["published"], reverse=True)
        lead = items[0]
        sources = sorted({x["source"] for x in items})
        themes = [x["theme"] for x in items if x["theme"]]
        theme = max(set(themes), key=themes.count) if themes else lead["theme"]
        result.append({
            "id": hashlib.sha1("|".join(x["id"] for x in items).encode()).hexdigest()[:16],
            "title": lead["title"], "category": lead["category"], "published": lead["published"],
            "summary": lead["summary"], "image": lead["image"], "url": lead["url"],
            "sources": sources, "sourceCount": len(sources), "storyCount": len(items),
            "theme": theme, "stories": [x["id"] for x in items],
        })
    result.sort(key=lambda x: (x["sourceCount"], x["published"] > int(time.time()) - 43200, x["published"]), reverse=True)
    return result


def fetch_prediction_markets() -> list[dict]:
    url = "https://gamma-api.polymarket.com/markets?closed=false&order=volume24hr&ascending=false&limit=40"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(req, timeout=12) as response:
            rows = json.loads(response.read().decode("utf-8"))
        out = []
        for row in rows:
            try:
                outcomes = json.loads(row.get("outcomes") or "[]")
                prices = json.loads(row.get("outcomePrices") or "[]")
                prob = float(prices[0])
                if outcomes and 0.05 < prob < 0.95:
                    out.append({"question": clean(row.get("question", "")), "outcome": clean(outcomes[0]), "probability": prob, "url": row.get("slug") and "https://polymarket.com/event/" + row["slug"] or "https://polymarket.com/"})
            except Exception:
                continue
        return out[:8]
    except Exception as exc:
        print(f"Polymarket unavailable: {exc}", file=sys.stderr)
        return []


def main() -> int:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    stories: list[dict] = []
    feed_status = []
    for category, feeds in CATS.items():
        for source, url in feeds.items():
            try:
                got = fetch_feed(source, url, category)
                if not got:
                    raise ValueError("feed returned no recent items")
                stories.extend(got)
                feed_status.append({"name": source, "category": category, "ok": True, "count": len(got), "error": ""})
                print(f"OK {source}: {len(got)}")
            except Exception as exc:
                feed_status.append({"name": source, "category": category, "ok": False, "count": 0, "error": str(exc)[:180]})
                print(f"FAIL {source}: {exc}", file=sys.stderr)
    # Do not replace a good snapshot with an empty one when all providers fail.
    if not stories:
        if OUT.exists():
            # Preserve the last good snapshot and keep scheduled Actions green.
            print("::warning:: All feeds failed; previous data/news.json kept.", file=sys.stderr)
            return 0
        print("::error:: All feeds failed and no previous data/news.json exists.", file=sys.stderr)
        return 1
    unique = {}
    for item in stories:
        unique[item["id"]] = item
    stories = sorted(unique.values(), key=lambda x: x["published"], reverse=True)[:700]
    clusters = cluster_stories(stories)
    now = int(time.time())
    last24 = [s for s in stories if s["published"] >= now - 86400]
    theme_counts = {}
    for story in last24:
        if story["theme"]:
            theme_counts[story["theme"]] = theme_counts.get(story["theme"], 0) + 1
    themes = []
    theme_lookup = {t[0]: t for t in THEMES}
    for name, count in sorted(theme_counts.items(), key=lambda x: x[1], reverse=True):
        t = theme_lookup[name]
        themes.append({"name": name, "count": count, "watch": t[2], "context": t[3]})
    failed = [x["name"] for x in feed_status if not x["ok"]]
    payload = {
        "schemaVersion": 1,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "generatedAtWIB": datetime.now(WIB).isoformat(),
        "categories": list(CATS.keys()),
        "stats": {"articles": len(stories), "articles24h": len(last24), "clusters": len(clusters), "activeFeeds": sum(1 for x in feed_status if x["ok"]), "totalFeeds": len(feed_status)},
        "sources": {"active": sum(1 for x in feed_status if x["ok"]), "total": len(feed_status), "failed": failed, "feeds": feed_status},
        "themes": themes,
        "stories": stories,
        "clusters": clusters,
        "predictionMarkets": fetch_prediction_markets(),
    }
    tmp = OUT.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    tmp.replace(OUT)
    print(f"Saved {OUT}: {len(stories)} stories, {len(clusters)} clusters, {payload['sources']['active']}/{payload['sources']['total']} feeds active")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
