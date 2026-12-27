#!/usr/bin/env bash
# Counts commits whose message carries an AI co-author or "generated with" trailer.
# This undercounts AI use: many developers strip the trailers.
set -euo pipefail
P='co-authored-by:.*(claude|copilot|cursor|codex|devin|gemini|opencode|anthropic|openai)|generated with.*claude|claude-session|assisted-by'
mkdir -p repos
echo "repo,year,commits,ai_marked_commits"
for r in vercel/next.js vercel/ai cloudflare/workers-sdk lodash/lodash honojs/hono vitejs/vite withastro/astro getsentry/sentry-javascript storybookjs/storybook colinhacks/zod axios/axios facebook/react; do
  g="repos/$(basename "$r").git"
  [ -d "$g" ] || git clone -q --bare --filter=tree:0 --single-branch --shallow-since=2025-01-01 "https://github.com/$r" "$g"
  for y in 2025 2026; do
    range=(--since="$y-01-01T00:00:00Z" --until="$y-12-31T23:59:59Z")
    t=$(git -C "$g" log "${range[@]}" --format=%H | wc -l)
    a=$(git -C "$g" log "${range[@]}" -i -E --grep="$P" --format=%H | wc -l)
    echo "$r,$y,$((t)),$((a))"
  done
done
