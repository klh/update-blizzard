# The update blizzard

Data and code behind a chart of published CVEs and package releases, 2024 to 2027. Live at [oh-ai.com/update-blizzard](https://oh-ai.com/update-blizzard/).

![CVEs per year and all package releases so far](charts/update-blizzard.jpg)

Run it locally, or open `blizzard.ipynb` in Jupyter:

```bash
pip install -r requirements.txt
python blizzard.py          # prints the fits, writes charts/update-blizzard.svg
python blizzard.py --jpg    # also the JPEG; needs playwright, Chromium and pillow
```

The chart uses the Inter typeface and falls back to Helvetica or Arial without it.

## Results

| Series | 2024 | 2025 | 2026 | Growth per year | R² | 2027 |
|---|---|---|---|---|---|---|
| CVEs published in the year | 39,952 | 48,149 | 125,923 to 27 Dec | ×2.63 | 0.79 | ~340,000 |
| Package releases so far, all registries | ~117M | ~145M | 212M on 27 Dec | ×1.61 | 0.997 | ~340M |

2027 is a scenario, not a forecast. Both ending on 340 is a coincidence.

- **CVEs:** a two-parameter exponential, fitted by least squares to 35 monthly counts from January 2024 to November 2026.
- **Releases:** the same curve, fitted to the four dated 2026 counts. Growth broke upward in 2026. A curve through every count since 2023 reads 204M for 27 December 2026, below the 212M already counted, and gives ~270M for 2027.

## Live data

The page draws at once from the CSV files in `data/`, saved on 27 December 2026. It then asks two sources for newer counts, straight from the visitor's browser:

- [cve.icu](https://cve.icu/) for CVEs per month
- [ecosyste.ms](https://packages.ecosyste.ms/) for the release totals of every registry

Answers are kept in the browser for six hours. The curves are refitted with the new counts, so the numbers on the page move ahead of this README and the poster. If a source is down, or an answer looks broken, the page keeps the saved copy and says so under "Take the data".

The falling dots follow the growth of the eight largest registries since 23 October 2026: 164.7M to 179.3M versions by 27 December, or 2.6 a second.

## What to be careful with

**CVEs**

- **The method matters a lot.** Fitted to the three yearly totals, the same curve gives ~265,000. Including December scaled to a full month gives ~440,000. An exponential on top of a flat base fits best (R² 0.96) but gives 1.3 million.
- **So does the end date.** Fitted only to September 2026, the curve gives ~220,000.
- **The curve misses 2024**, at about 19,000 against 39,952, because growth took off in 2026 rather than building steadily.
- **All CVE counts come from cve.icu**, which reads the National Vulnerability Database. The current month is left out of the fit because it is incomplete, and past months can still be corrected.
- **CVE counts measure reporting**, not how unsafe software is. New numbering authorities and backfill add to the rise.

**Releases**

- **Only 7½ months carry the curve.** Four points and two parameters make a high R² easy.
- **2024 and 2025 are interpolated** at a constant growth rate. There is no published count between April 2024 and May 2026, and the date of the 2024 count is approximate.
- **Registries added since May 2026 account for about 5M** of the 55M rise. Without them the curve gives ~332M. Older releases that were indexed late cannot be separated out.
- **Two checks:** growth of the eight largest registries from 23 October to 27 December gives ~343M. The May to December pace without acceleration gives ~302M.

**Supporting data, not in the chart**

- **npm:** stable releases of today's 1,000 most-downloaded packages (`npm-high-impact` 1.14.0), 1 January to 25 December: 6,751, 6,896 and 8,652.
- **AI-marked commits** only count visible trailers, so they undercount AI use. They do not show that AI caused more releases.

## Files

| Path | What it is |
|---|---|
| `index.html`, `page.css`, `page.js` | The page. No libraries |
| `fonts/` | Inter and Inter Display, cut down to the characters used ([SIL Open Font License](https://github.com/rsms/inter/blob/master/LICENSE.txt)) |
| `blizzard.py` | Loads the data, fits the curves, draws the chart |
| `blizzard.ipynb` | The same, as a notebook to play with |
| `collect_npm.py` | Refreshes the npm data from the registry |
| `count_ai_commits.sh` | Counts AI-marked commits in 12 repositories |
| `data/` | All inputs as CSV, with source links |

## Where this fits

This repo hosts its own page and assets on GitHub Pages. [oh-ai](https://github.com/klh/oh-ai) routes oh-ai.com/update-blizzard/ to it. See [AGENTS.md](AGENTS.md).

## Sources

[cve.icu](https://cve.icu/), [ecosyste.ms](https://packages.ecosyste.ms/) (CC BY-SA 4.0), [safeguard.sh](https://safeguard.sh/resources/blog/open-source-package-ecosystems-compared-size-growth-risk), Andrew Nesbitt ([2023](https://dev.to/teabass/ecosystems-2023-end-of-year-update-20bp), [2024](https://users.ugent.be/~kehoste/eum24/021_eum24_Ecosyste.ms.pdf), [May 2026](https://nesbitt.io/2026/05/13/showing-our-work.html), [December 2026](https://github.com/ecosyste-ms/packages/pull/2040)) and the public npm registry. Collected 27 December 2026.
