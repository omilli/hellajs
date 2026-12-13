---
title: Prune nested empty directories with find -depth, not fd
description: "Prune nested empty directories in one pass with find <root> -mindepth 1 -depth -type d -empty -delete (or per-entry -exec rmdir); fd's empty filter is -t e -t d (not --empty, which exits 2) and lacks post-order traversal, so fd -x rmdir leaves vacated parent directories behind."
tags: [shell, find, fd, directories, empty]
confirmed: 2026-12-13
---
# Why

Reaching for `fd` to prune empty directories after a tree reshuffle hits two distinct traps:

1. `fd` has no standalone `--empty` flag. Passing `fd --type d --empty` exits 2 (`error: unexpected argument '--empty' found`) and aborts the rest of a `set -euo pipefail` sequence. `fd` does have an empty filter, spelled as a `--type` value: `-t e` / `--type empty`, combined with `-t d` / `--type directory` (`fd -t e -t d` or `fd --type empty --type directory`; add `-H -I` to include hidden and `.gitignore`d directories).
2. Even with `fd -t e -t d`, `fd` cannot prune nested empty directory chains in one pass. `fd` has no post-order (`-depth`) traversal (`-x`/`--exec` executes in parallel with non-deterministic order) and evaluates emptiness once during the walk, so `fd -H -I -t d -t e . <root> -x rmdir` deletes only initially-empty leaf directories (`a/b/c`) and leaves newly-vacated parents (`a/b`, `a`) behind.

`find <root> -mindepth 1 -depth -type d -empty -exec rmdir {} \;` (or `find <root> -mindepth 1 -depth -type d -empty -delete`, where GNU `find`'s `-delete` implies `-depth`) traverses bottom-up and deletes each empty directory immediately before testing its parent, pruning arbitrarily nested empty subtrees (including hidden and ignored directories) in one pass. Use `\;` rather than `+` with `-exec rmdir` (batching with `+` delays removal until after parents are tested, leaving vacated parents behind), keep `-mindepth 1` when `<root>` itself must survive if everything underneath empties, and rely on `rmdir` refusing non-empty directories as a safety check.

# Evidence

Verified 2026-12-13 with `fd 10.4.2` and `find (GNU findutils) 4.10.0`:

- `fd --help` (`-t, --type <filetype>`): documents `'e' or 'empty': empty files or directories` and explicitly shows `fd --type empty --type directory` / `fd -te -td` for finding empty directories; `-x, --exec` documents parallel, non-deterministic execution order with no `-depth` option.
- `fd --type d --empty . <dir>` → exit 2, `error: unexpected argument '--empty' found`; inside a `set -euo pipefail` subshell, aborts before the following command runs.
- On a directory tree containing `a/b/c`, `.hidden-empty`, `dist` (gitignored), `has-ignored/foo.log` (gitignored file), and `keep/sub` + `keep/file.txt`:
  - `fd -t d -t e . <dir>` listed only `a/b/c/` and `keep/sub/` (skipped `.hidden-empty` and `dist`).
  - `fd -H -I -t d -t e . <dir>` listed `a/b/c/`, `dist/`, `.hidden-empty/`, and `keep/sub/` (and excluded `has-ignored` because `foo.log` makes it non-empty on disk).
  - `fd -H -I -t d -t e . <dir> -x rmdir` exited 0 and left `a` and `a/b` behind.
  - `find <dir> -mindepth 1 -depth -type d -empty -exec rmdir {} +` exited 0 and left `a` and `a/b` behind.
  - `find <dir> -mindepth 1 -depth -type d -empty -exec rmdir {} \;` and `find <dir> -mindepth 1 -depth -type d -empty -delete` each exited 0 and pruned `a/b/c`, `a/b`, `a`, `.hidden-empty`, `dist`, and `keep/sub` in one pass while keeping `<dir>`, `has-ignored`, and `keep`.
  - On an all-empty root `all-empty/x/y`: with `-mindepth 1`, `all-empty` survived; without `-mindepth 1`, `find all-empty -depth -type d -empty -exec rmdir {} \;` removed `all-empty` as well.
