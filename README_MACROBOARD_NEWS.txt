MACROBOARD + LATEST BY WATERDRAINER — INTEGRATION PATCH

GOAL
- Keep MacroBoard as the main product and preserve its existing Signal Board,
  Correlation Shock Map, Economic Calendar, Macro/FRED data and live pricing.
- Bring Latest by Waterdrainer's news capabilities into MacroBoard's visual
  system: Today focus, latest stories, topic categories, multi-source clustering,
  source health, keyword themes, Polymarket snapshot, and a macro context lens.
- This does NOT add a separate generic dashboard to the local terminal_riset
  project. It modifies the Macro-Correlation GitHub Pages repository.

FILES
- install_macro_news.py : safe patcher for Macro-Correlation/index.html
- news.css              : MacroBoard-native news styles
- news.js               : browser renderer, reads data/news.json and data/macro.json
- scripts/build_news.py : RSS collector + JSON snapshot, Python standard library only
- .github/workflows/news-intelligence.yml : scheduled 30-minute refresh and manual run

INSTALL
1. Download/clone https://github.com/otosakaayuu/Macro-Correlation
2. Extract this patch ZIP into the root of the Macro-Correlation repository,
   preserving folder structure. Merge folders; do not replace the whole repo.
3. Run from the Macro-Correlation repository root:
       py install_macro_news.py
   The installer makes index.html.news-backup before editing index.html.
4. Build a first news snapshot:
       py scripts/build_news.py
5. Open index.html locally with a local server (not file://) or push the changes
   to GitHub and open the GitHub Pages site.
6. In GitHub, enable Actions write permission if the workflow cannot push:
   Settings > Actions > General > Workflow permissions > Read and write permissions.
   The workflow itself requests contents: write.
7. Run Actions > MacroBoard News Intelligence > Run workflow once to confirm.

WHAT CHANGES IN MACROBOARD
- Adds one tab: NEWS INTELLIGENCE.
- Adds a Today focus, multi-source clusters, category/search filters, theme watch,
  MacroBoard indicator context, feed health and prediction market snapshot.
- Existing tabs and live.js are not rewritten.

DATA NOTES
- Feed classifications and impact themes are keyword-based, ported from the
  Latest by Waterdrainer approach. They are research navigation aids, not
  causality claims, price forecasts or trading signals.
- Source timestamps are normalized from feed metadata and shown in WIB.
- A GitHub Actions schedule is best-effort; GitHub may delay scheduled workflows.
- RSS providers can intermittently fail. The builder retains a previous JSON
  snapshot if all feeds fail, rather than replacing it with an empty feed.
