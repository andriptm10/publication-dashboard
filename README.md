# STEAM-Voc Edu Publication Dashboard

PWA dashboard for monitoring publications. Deploy this folder to Netlify from a private GitHub repository.

## Deploy

1. Create a private GitHub repository.
2. Push this folder to the repository.
3. In Netlify, choose **Add new site** then **Import an existing project**.
4. Connect GitHub and select the private repository.
5. Use these settings:
   - Build command: leave empty
   - Publish directory: `.`
6. Deploy.

## iPhone install

1. Open the Netlify URL in Safari.
2. Tap Share.
3. Choose **Add to Home Screen**.

## Editor access

The public dashboard opens in viewer mode. An editor can log in to add, update, and delete publications.

Publication data is loaded from `data/publications.json`. Editor changes are saved in that browser's local storage, so they do not update the deployed dataset for other visitors. Update `data/publications.json` and push to GitHub for shared production data changes.

Netlify settings: production branch `main`, no build command, publish directory `.`.

## Research metrics

The dashboard displays Scopus Author ID `57222618904` and Google Scholar ID `825itBQAAAAJ`. After editor login, the Scopus h-index can be entered manually and is stored in the browser. The Netlify function at `/api/research-metrics` refreshes the Google Scholar h-index from the public profile (or SerpAPI when configured). Results are cached for six hours and refreshed periodically while the dashboard is open.

Configure these Netlify environment variables for live updates:

- `SERPAPI_KEY` for the Google Scholar Author API.

Publications, year filters, and the year chart are ordered from the newest year to the oldest year.

## Collaboration map

Published articles can be enriched from their DOI through the Netlify function at `/api/collaboration`. It reads author institutions and ISO country codes from OpenAlex, then displays the countries on the dashboard map. Editors can override incomplete DOI metadata by entering two-letter ISO country codes such as `ID, AT, DE` in the publication form.

The bundled country boundaries in `data/countries.geo.json` are derived from [world.geo.json](https://github.com/johan/world.geo.json).

## macOS application

The native macOS wrapper loads the production dashboard in a dedicated WebKit window and keeps its browser storage inside the app. Build it on Apple Silicon with:

```bash
./macos/build-app.sh
```

The app bundle and distributable ZIP are created in `dist/`.

If either key is unavailable or its provider cannot be reached, the dashboard displays the latest verified snapshot instead of leaving the metric empty.
