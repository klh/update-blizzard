# The update blizzard

Data and code behind a chart of published CVEs and package releases, 2024 to 2028. Live at [oh-ai.com/update-blizzard](https://oh-ai.com/update-blizzard/).

![CVEs per year and all package releases so far](charts/update-blizzard.jpg)

Run it locally, or open `blizzard.ipynb` in Jupyter:

```bash
pip install -r requirements.txt
python blizzard.py          # prints the fits, writes charts/update-blizzard.svg
python blizzard.py --jpg    # also the poster and post images as JPEG; needs playwright, Chromium and pillow
```

The chart uses the Inter typeface and falls back to Helvetica or Arial without it.

## Results

| Series | 2024 | 2025 | 2026 | Growth per year | R² | 2027 | 2028 |
|---|---|---|---|---|---|---|---|
| CVEs published in the year | 39,952 | 48,149 | 125,923 to 27 Dec | ×2.63 | 0.79 | ~340,000 | ~900,000 |
| Package releases so far, all registries | ~117M | ~145M | 212M on 27 Dec | ×1.61 | 0.997 | ~340M | ~550M |

The 2027 and 2028 figures are projections. 2028 follows the same curves for one more year, so its error is larger.

- **CVEs:** a two-parameter exponential, fitted by least squares to 35 monthly counts from January 2024 to November 2026.
- **Releases:** the same curve, fitted to the four dated counts from 2026. Growth sped up that year. A curve through every count since 2023 gives 204M for 27 December 2026, below the 212M already counted, and ~270M for 2027.

## Hours behind the fixes

| | 2026 | 2027 | 2028 |
|---|---|---|---|
| Hours to write one fix per CVE | 3.0M | ~8.1M | ~21M |
| The same as full-time people | ~1,700 | ~4,700 | ~12,300 |
| The same at $150 an hour | $450M | ~$1.2B | ~$3.2B |
| People to install 1% of them in one organisation, median to mean | 1.6 to 10 | 4.4 to 27 | 11 to 72 |

These are estimates. The inputs are in `data/cost_inputs.csv`:

| Input | Type | Source |
|---|---|---|
| 23.7 hours to write a fix, $150 an hour | Modelled and assumed | [AppSecAI](https://www.appsecai.io/blog/vulnerability-remediation-cost), a security vendor, October 2026. Scored from the public patches for 11,652 vulnerabilities. Median 16 hours. Covers code, tests and rework. Leaves out triage and deployment |
| 2.2 hours (median) and 13.9 hours (mean) to update a package | Self-reported | [Google](https://opensource.google/static/documentation/publications/Cost_of_OSS_Use_2026.pdf), 54 updates from April to December 2024, 52 of them to Go packages. The report gives no number for security updates |
| 1,726 working hours a year | Statistic | [Eurofound](https://www.eurofound.europa.eu/en/publications/all/working-time-2021-2022), collectively agreed hours for full-time workers in the EU, 2022 |
| 1% of CVEs need an update in one organisation | Our assumption | Adjustable on the page from 0.1% to 5% |
| One fix and one update per CVE | Our assumption | Some patches close several CVEs, and some CVEs never get a fix. Both make the real hours lower |

## Live data

The page draws at once from the CSV files in `data/`, saved on 27 December 2026. It then asks two sources for newer counts, straight from the visitor's browser:

- [cve.icu](https://cve.icu/) for CVEs per month
- [ecosyste.ms](https://packages.ecosyste.ms/) for the release totals of every registry

Answers stay in the browser for six hours, and the curves and the hours are recalculated with the new counts. The page falls back to the saved counts when a source is down or returns broken data. The time of the last reading is under "Data and code".

The falling dots follow the growth of the eight largest registries since 23 October 2026: 164.7M to 179.3M versions by 27 December, or 2.6 a second.

## Notes on the method

**CVEs**

- All counts come from cve.icu, which reads the National Vulnerability Database. The current month is left out of the fit. Past months can still be corrected.
- The projection is sensitive to the method. The three yearly totals give ~265,000 with the same curve. Adding December, scaled to a full month, gives ~440,000. An exponential on top of a flat base has the best fit (R² 0.96) and gives 1.3 million.
- It is also sensitive to the end date. Data up to September 2026 gives ~220,000.
- The curve gives about 19,000 for 2024. The real count was 39,952. Growth took off in 2026.
- CVE counts show how many vulnerabilities were reported and published. New numbering authorities and backfill add to the rise.

**Releases**

- The curve uses four counts from 7½ months. Four points and two parameters make a high R² easy to reach.
- 2024 and 2025 are interpolated at a constant growth rate. No count was published between April 2024 and May 2026. The date of the 2024 count is approximate.
- Registries added since May 2026 account for about 5M of the 55M rise. The curve gives ~332M without them. Older releases that were indexed late are included in the counts.
- Growth of the eight largest registries from 23 October to 27 December gives ~343M. The average pace from May to December gives ~302M.

**Supporting data**

- npm: stable releases of today's 1,000 most-downloaded packages (`npm-high-impact` 1.14.0), 1 January to 25 December: 6,751, 6,896 and 8,652.
- AI-marked commits: visible trailers only. The true number is higher.

## Files

| Path | What it is |
|---|---|
| `index.html`, `page.css`, `page.js` | The page. No libraries |
| `threads-stitch.js` | The Threads mark in the last line, copied from threads.dk |
| `fonts/` | Inter and Inter Display, cut down to the characters used ([SIL Open Font License](https://github.com/rsms/inter/blob/master/LICENSE.txt)) |
| `blizzard.py` | Loads the data, fits the curves, draws the chart |
| `blizzard.ipynb` | The same, as a notebook to play with |
| `collect_npm.py` | Refreshes the npm data from the registry |
| `count_ai_commits.sh` | Counts AI-marked commits in 12 repositories |
| `charts/` | The poster, and `post-1` to `post-4`: one chart per image, for posts and articles |
| `data/` | All inputs as CSV, with source links |

## Where this fits

This repo hosts its own page and assets on GitHub Pages. [oh-ai](https://github.com/klh/oh-ai) routes oh-ai.com/update-blizzard/ to it. See [AGENTS.md](AGENTS.md).

## Sources

[cve.icu](https://cve.icu/), [ecosyste.ms](https://packages.ecosyste.ms/) (CC BY-SA 4.0), [safeguard.sh](https://safeguard.sh/resources/blog/open-source-package-ecosystems-compared-size-growth-risk), Andrew Nesbitt ([2023](https://dev.to/teabass/ecosystems-2023-end-of-year-update-20bp), [2024](https://users.ugent.be/~kehoste/eum24/021_eum24_Ecosyste.ms.pdf), [May 2026](https://nesbitt.io/2026/05/13/showing-our-work.html), [December 2026](https://github.com/ecosyste-ms/packages/pull/2040)) and the public npm registry. Collected 27 December 2026.
