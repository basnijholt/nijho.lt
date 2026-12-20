#!/bin/sh
# Run with sh from a regular shell. Requires Git 2.28+ and mktemp.
# Two pretend machines, one local remote. All the files stay under this directory.
set -eu
root=$(mktemp -d "${TMPDIR:-/tmp}/repos-demo.XXXXXXXX")
cd "$root"
root=$(pwd -P)
printf 'Demo: %s\n' "$root"
export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null
export GIT_AUTHOR_NAME=Demo GIT_AUTHOR_EMAIL=demo@example.invalid
export GIT_COMMITTER_NAME=$GIT_AUTHOR_NAME GIT_COMMITTER_EMAIL=$GIT_AUTHOR_EMAIL

git init -q -b main seed
printf '41\n' > seed/value
printf '%s\n' 'test "$(cat value)" = 42' > seed/test.sh
git -C seed add value test.sh
git -C seed commit -qm 'A tiny project with a failing test'
git clone -q --bare seed app.git

git init -q -b main template
printf 'app %s/app.git\n' "$root" > template/repos.txt
printf '/app/\n/worktrees/\n' > template/.gitignore
cat > template/sync.sh <<'SYNC'
#!/bin/sh
set -eu
cd "$(dirname "$0")"
while read -r name url; do
    case "$name" in ''|.*|*[!a-zA-Z0-9_-]*) exit 2 ;; esac
    if [ ! -e "$name" ]; then
        git clone -q -- "$url" "$name" </dev/null
        continue
    fi
    [ -d "$name/.git" ] || exit 2
    [ "$(git -C "$name" remote get-url origin)" = "$url" ] || exit 2
    [ "$(git -C "$name" branch --show-current)" = main ] || continue
    changes=$(git -C "$name" status --porcelain)
    [ -z "$changes" ] || continue
    git -C "$name" pull -q --no-rebase --ff-only origin main </dev/null
done < repos.txt
SYNC
cat > template/test-commit.sh <<'RUN'
#!/bin/sh
set -eu
cd "$(dirname "$0")"
name=$1
sha=$2
case "$name" in ''|.*|*[!a-zA-Z0-9_-]*) exit 2 ;; esac
case "$sha" in ''|*[!0-9a-f]*) exit 2 ;; esac
[ -d "$name/.git" ] || exit 2
git -C "$name" fetch -q origin
commit=$(git -C "$name" rev-parse --verify "$sha^{commit}")
[ "$sha" = "$commit" ] || exit 2
mkdir -p worktrees
job=$(mktemp -d "$PWD/worktrees/test.XXXXXXXX")
git -C "$name" worktree add -q --detach "$job" "$sha"
trap 'git -C "$name" worktree remove --force "$job"' EXIT
printf 'Testing %s\n' "$sha"
(cd "$job" && sh test.sh)
RUN
git -C template add .
git -C template commit -qm 'List of repositories and two helper scripts'
for machine in a b; do
    git clone -q template "$machine/repos"
    sh "$machine/repos/sync.sh"
done

# A edits a separate worktree and pushes the fix to the local bare repo.
mkdir -p a/repos/worktrees
git -C a/repos/app worktree add -q -b fix "$root/a/repos/worktrees/fix"
printf '42\n' > a/repos/worktrees/fix/value
git -C a/repos/worktrees/fix commit -qam 'Make the test pass'
git -C a/repos/worktrees/fix push -q origin fix
sha=$(git -C a/repos/worktrees/fix rev-parse HEAD)

# B fetches the commit by way of the pushed branch. Its main stays put.
sh b/repos/test-commit.sh app "$sha"
printf 'Test passed. Machine B still has %s on main.\n' "$(cat b/repos/app/value)"
