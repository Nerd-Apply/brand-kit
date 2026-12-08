# packages/

Code more than one app or worker uses. Each package imports only the ones below it:
`contracts/` (the shapes of all data; imports nothing of ours) and `kernel/` (the doors) at the
bottom, then `db/`, then the domain packages.

The doors in `kernel/src/`, `db/src/` and `llm/src/` are shared code, the same in every Nerd Apply
repo and kept in step from nerdapply-shared. Never edit them here. Each folder's README says which
files are shared and which are the repo's own.
