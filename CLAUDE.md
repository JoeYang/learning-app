# CLAUDE.md

Rules for agents that work in this repository.

## Generated files

- `package-lock.json` is generated. Never merge it by hand.
- On a merge or rebase conflict in it, first settle every `package.json` by hand and keep both sides' dependencies.
- Then take the copy of `package-lock.json` from the branch you rebase onto (in a rebase: `git checkout --ours package-lock.json`), and run `npm install --package-lock-only`.
- Add the file, continue the rebase, and run the checks again.
- Never delete `package-lock.json` and install from nothing: that moves versions nobody asked for.
- For a reviewer, this is resolving the conflict. It is not adding work to the branch.
