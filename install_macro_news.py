#!/usr/bin/env python3
"""Patch MacroBoard's existing index with the integrated Latest news workspace.
Run from the root of the Macro-Correlation repository.
"""
from pathlib import Path
import re
import shutil
import sys

ROOT = Path.cwd()
INDEX = ROOT / "index.html"
HERE = Path(__file__).resolve().parent

PANE = r'''<div class="tab-pane" id="tab-news">
  <div class="ni-shell" id="news-app">
    <div class="ni-head">
      <div><div class="ni-kicker">MACROBOARD / GLOBAL EVENT MONITOR</div><div class="ni-title">NEWS INTELLIGENCE</div><div class="ni-sub">News clustering, event coverage and macro context — inside the Signal Terminal.</div></div>
      <div class="ni-status" id="ni-status"><span class="ni-led"></span>CONNECTING TO NEWS SNAPSHOT…</div>
    </div>
    <div class="ni-kpis" id="ni-kpis"></div>
    <div class="ni-toolbar">
      <div class="ni-modes" id="ni-modes">
        <button class="ni-btn on" data-ni-mode="today">Today / Focus</button>
        <button class="ni-btn" data-ni-mode="latest">Latest / Briefing</button>
      </div>
      <div class="ni-search"><input id="ni-search" type="search" placeholder="Search events, sources, themes…" aria-label="Search news"><select id="ni-days" class="ni-btn" aria-label="Time range"><option value="1">24H</option><option value="3" selected>3D</option><option value="7">7D</option><option value="10">10D</option></select><button class="ni-btn" id="ni-refresh">↻ Refresh</button></div>
    </div>
    <div class="ni-cats" id="ni-cats"></div>
    <div class="ni-grid" style="margin-top:10px">
      <div class="ni-main">
        <div class="ni-panel"><h3>TOP EVENT / MULTI-SOURCE COVERAGE</h3><div class="ni-lead" id="ni-lead"><div class="ni-empty">Loading news snapshot…</div></div></div>
        <div class="ni-panel"><div class="ni-toolbar"><h3 style="margin:0">EVENT BRIEFING / RELATED REPORTS</h3><span class="ni-meta">Grouped by headline similarity · not semantic verification</span></div><div id="ni-clusters"></div></div>
      </div>
      <aside class="ni-side">
        <div class="ni-panel"><h3>MARKET THEMES · 24H</h3><div class="ni-side-list" id="ni-themes"></div></div>
        <div class="ni-panel"><h3>MACROBOARD SNAPSHOT · INDICATORS TO WATCH</h3><div id="ni-macro"></div></div>
        <div class="ni-panel"><h3>PREDICTION MARKETS · POLYMARKET</h3><div id="ni-odds"></div></div>
        <div class="ni-panel"><h3>NEWS SOURCE HEALTH</h3><div id="ni-sources"></div></div>
      </aside>
    </div>
    <div class="ni-foot">Headline tone and theme labels use deterministic keyword rules. They do not establish causality or imply a trade. Open the original publisher for full context.</div>
  </div>
</div>
'''


def copy_payload(rel: str) -> None:
    src = HERE / rel
    dst = ROOT / rel
    dst.parent.mkdir(parents=True, exist_ok=True)
    if src.resolve() == dst.resolve():
        print(f"OK ready: {rel}")
        return
    if dst.exists():
        backup = dst.with_name(dst.name + ".news-backup")
        if not backup.exists():
            shutil.copy2(dst, backup)
    shutil.copy2(src, dst)
    print(f"OK installed: {rel}")


def main() -> int:
    if not INDEX.exists():
        print("ERROR: index.html not found. Run this script from the root of Macro-Correlation.")
        return 2
    text = INDEX.read_text(encoding="utf-8")
    if "MacroBoard" not in text or 'id="tab-signals"' not in text or 'id="tab-shocks"' not in text or 'id="tab-cal"' not in text:
        print("ERROR: index.html does not look like the expected MacroBoard source. No changes made.")
        return 3
    if 'id="tab-news"' in text or "news.js" in text:
        print("News Intelligence already appears to be installed. No duplicate changes made.")
    else:
        backup = INDEX.with_name("index.html.news-backup")
        if not backup.exists():
            shutil.copy2(INDEX, backup)
            print("Backup created: index.html.news-backup")
        # Add CSS in <head>.
        if "news.css" not in text:
            text = text.replace("</head>", '  <link rel="stylesheet" href="news.css"/>\n</head>', 1)
        # Add navigation button next to existing Economic Calendar.
        nav_pat = re.compile(r'(<button class="nav-item" onclick="switchTab\(\'cal\',this\)">.*?</button>)', re.S)
        m = nav_pat.search(text)
        if not m:
            print("ERROR: Could not locate Economic Calendar navigation anchor. No index changes written.")
            return 4
        nav_add = m.group(1) + '\n  <button class="nav-item" onclick="switchTab(\'news\',this)">🗞️ News Intelligence</button>'
        text = text[:m.start()] + nav_add + text[m.end():]
        # Insert the news pane just before the existing FRED disclaimer.
        marker = '<div class="fred-note">'
        if marker not in text:
            print("ERROR: Could not locate FRED footer anchor. No index changes written.")
            return 5
        text = text.replace(marker, PANE + '\n' + marker, 1)
        # Load after live.js; the news module is isolated from the existing app IIFE.
        script_marker = '<script src="live.js"></script>'
        if script_marker not in text:
            print("ERROR: Could not locate live.js script include. No index changes written.")
            return 6
        text = text.replace(script_marker, script_marker + '\n<script src="news.js"></script>', 1)
        INDEX.write_text(text, encoding="utf-8")
        print("OK patched index.html: News Intelligence nav + pane + script")
    for rel in ("news.css", "news.js", "scripts/build_news.py", ".github/workflows/news-intelligence.yml"):
        copy_payload(rel)
    print("\nDone. Next run: python scripts/build_news.py")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
