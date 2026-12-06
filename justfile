set shell := ["bash", "-euo", "pipefail", "-c"]

# The one gate before a commit.
check: typecheck lint fmt-check max-lines folders readability dead-code test build

dev:
    pnpm dev

# The production build served locally, as a milestone demo runs it.
preview: build
    pnpm preview

build:
    pnpm build

typecheck:
    pnpm typecheck

lint:
    pnpm lint

fmt:
    pnpm format

fmt-check:
    pnpm format --check

test:
    pnpm test

# Files within 300 lines, tests too: split by concern before a file outgrows it.
max-lines:
    scripts/max-lines

# At most 7 files per folder under src, tests in a tests/ folder beside the code they test.
folders:
    scripts/folders

# At most 5 comment lines per 100 lines of code in each file, no banned words (lint/words.json) in
# comments or file names. Names in code are checked by oxlint (`lint`).
readability:
    pnpm --silent readability

# Unused files, exports and packages (knip), and code only tests use. Silencing a finding fails too.
dead-code:
    scripts/dead-code

# The Vue team's agent skills vendored into .omp/skills at an upstream commit (default: the latest).
skills ref="":
    scripts/skills vue {{ ref }}
