# Agent instructions: update-blizzard

This repo is one data page: its website, data, code and hosting.

## Who owns what

| Repo | Owns | Goes live |
|---|---|---|
| [oh-ai](https://github.com/klh/oh-ai) | Routing for oh-ai.com: which app gets which path | By hand: Actions, Router, Run workflow |
| [shirt-storm](https://github.com/klh/shirt-storm) | The shops: their pages, assets, hosting, checkout, Stripe and Gelato | Push to `main` |
| [oh-no-clock](https://github.com/klh/oh-no-clock) | The clock: its website, assets and hosting | Publish `site/` from `source` to `main` |
| [update-blizzard](https://github.com/klh/update-blizzard) | The data page: its website, data and hosting | Push to `main` |

Every app hosts its own site and assets, and oh-ai routes its path to it. Never put one app's
pages or files in another app's repo, and never host content in oh-ai.

## Working here

- **`main` is the live site**, served by GitHub Pages from the root. Everything in the repo is public.
- Use relative links, so the page works both on oh-ai.com and on klh.github.io.
- The page loads its numbers from `data/`, then refreshes them live from cve.icu and ecosyste.ms (`refresh` in `page.js`). Keep the saved copy complete: people see it when a source is down.
- `index.html`, `README.md` and the poster hold dated numbers from the saved copy. Change them together with the data.
- Raise the `?v=` number on `page.css`, `page.js`, `threads-stitch.js` and the poster links in `index.html` when either changes, or returning visitors get old code with new HTML.
- Hours and rates come from `data/cost_inputs.csv`. State the source and type of every number on the page: counted, projected, modelled, self-reported or assumed. Update the table "Where each number comes from" with it.
- The line at the bottom reads "a threads~ thing". The ~ is the Threads mark in sewing thread: `threads-stitch.js`, a copy of `content/static/embed/threads-stitch.js` in klh/www.threads.dk. Change it there first, then copy it here. Keep the text small.
- The falling dots run at a measured rate. Do not speed them up for effect.
- Test with the sources blocked, with reduced motion on, and at phone width.
- Run `python blizzard.py --jpg` after changing data or code, and look at the chart.
- Keep the method notes in the README, and call the 2027 and 2028 figures projections.
- Write copy in short, plain statements of fact. Leave out "X, not Y" contrasts, "if" framing, similes, slogans and dramatic fragments.
- The path and proxy live in oh-ai, not here. This repo needs no Cloudflare key.
