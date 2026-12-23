MACROBOARD — FRONTEND NEWS INTEGRATION

Upload these three files to the ROOT of the Macro-Correlation repository on branch main:
- index.html (replace the existing homepage)
- news.css
- news.js

The news collector and snapshot are already separate:
- scripts/build_news.py
- data/news.json

This index keeps the existing Signal Board, Correlation Shocks, Economic Calendar, reminder panel, live pricing and live.js. It adds the News Intelligence nav item, its tab pane, and loads news.css/news.js.

After committing all three files, wait for GitHub Pages deployment, then hard-refresh the site with Ctrl+Shift+R. Open browser DevTools > Network if the news panel reports snapshot not found; data/news.json must be served from the repository's /data/ path.
