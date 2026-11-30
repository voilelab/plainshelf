# Releasing

A release is a pull request into `release/<major>.x`: `release/0.x` for every
`v0.*` tag, `release/1.x` from `v1.0.0-rc1` on. Two workflows drive it, and the
tag is created on the PR's merge commit, never pushed by hand.

| Step | Who | What happens |
|---|---|---|
| 1 | you | Run **Prepare release** from the Actions tab with the tag, e.g. `v0.11.0` |
| 2 | `prepare-release.yml` | Opens the release PR `release-prep/<tag>` → `release/<major>.x` |
| 3 | you | Review and merge the release PR with a merge commit |
| 4 | `publish-release.yml` | Builds, tags the merge commit, publishes the Release, Android APK and Docker image; for a stable tag, opens the cask bump PR |
| 5 | you | For a stable release, merge the cask bump PR into `main` |

## What Prepare release checks

It stops before creating anything when:

- the tag is not `vMAJOR.MINOR.PATCH[-prerelease]`, already exists, or is not
  newer than the latest release tag (`scripts/resolve-version.sh validate-next`);
- the tag has no Android version code (a prerelease other than `rcN` or
  `rc.N`, or a MINOR or PATCH of 100 or more), or its code is not above the
  latest release tag's (`scripts/resolve-version.sh validate-next-android`;
  [Release builds](android.md#release-builds));
- `ci.yml` on `main`'s current commit, or the latest completed nightly on `main`,
  is not green (a CI run still in progress, as right after a merge, is waited
  for);
- a `release-prep/<tag>` branch already exists at another commit.

These gates are the release's only test run: `release.yml` builds and does not
test. `ci.yml`'s push run covers every area, the Dockerfile included, on the
exact commit the release PR carries; the nightly is the latest one, which may
be a commit or two behind.

The release PR's head is `main`'s current commit, under a branch name that carries
the version. Because a bot opens it, no CI runs on the PR itself; the gates above are what
stand in for it. If `release/<major>.x` does not exist yet, it is created from
the latest release tag, so the first PR into a new branch shows everything since
the previous release.

## What Publish release does

It runs only for a merged PR whose head is `release-prep/*` in this repository,
and fails before building if the PR was not merged with a merge commit, the tag
belongs on a different `release/*` branch, or the tag already exists. It then
calls `release.yml`, which:

1. builds the server tarballs, the macOS desktop and reader apps, the signed
   Android arm64 APK, and the Docker image from the merge commit;
2. creates the tag and the GitHub Release on that commit, with `SHA256SUMS`
   attached; a tag with a `-` is marked as a prerelease. The notes are
   GitHub's list of pull requests merged since the previous release tag by
   SemVer (`scripts/release-notes.sh`), which the release PR's description
   also shows;
3. pushes the Docker image as `ghcr.io/voilelab/plainshelf:<tag>`, plus
   `latest` for a stable tag.

Once it succeeds, `docs.yml` deploys the documentation site from the released
commit, so the published docs follow the latest release and never run ahead of
a failed one. The same deploy puts the browser-only demo at `/demo/`
(`cmd/plainshelf-wasm/README.md`), so the demo is the released build too.

For a stable tag it then runs `scripts/update-cask.sh` against the assets it
just published and opens a PR from `cask-bump/<tag>` into `main`, labelled
`internal`: `brew` reads the tap from `main`, so users get the release once that
PR merges. A prerelease leaves the casks alone. A bot opens this PR too, so no
CI runs on it; close and reopen it if `main` requires checks.

Apart from the casks, nothing needs to go back to `main`: `release/<major>.x` only ever gains merge
commits, so the next release PR merges cleanly as long as each one is merged
with a merge commit.

A manual run of **Release** (`release.yml`) builds every artifact from the chosen
ref, runs no tests, and publishes nothing. Its APK is unsigned when the signing secrets are not
available to the run.

## Release notes labels

The notes list pull request titles, grouped by label (`.github/release.yml`), so
a PR's title should state its user-visible effect. Every PR into `main` needs at
least one of these labels, which the `Release notes label` check enforces:

| Label | Section | Use for |
|---|---|---|
| `breaking` | Breaking changes | anything a user must act on when upgrading: format, API, config, default; say what in the title |
| `security` | Security | security fixes and hardening |
| `feature` | Features | new user-visible capability |
| `fix` | Fixes | bug fixes |
| `dependencies` | Dependencies | dependency updates; Dependabot sets it |
| `internal` | *(left out)* | CI, tests, refactors and docs with no user-visible effect |

A PR in several sections is listed once, under the first one in this table, so
a breaking feature carries both `breaking` and `feature`.

## One-time setup

- **Organization and repository settings → Actions → General:** enable *Allow
  GitHub Actions to create and approve pull requests*. The organization setting
  must be on before the repository one can be. This also lets any workflow that
  is granted `pull-requests: write` approve a PR.
- **Ruleset on `release/*`:** require a pull request, allow only the *merge*
  merge method, and block deletion. Do not restrict creation: Prepare release
  creates a new `release/<major>.x` itself.
- **Android signing key:** generate the release keystore once and keep it
  outside the repository; [Release builds](android.md#release-builds) explains
  why it can never change.

  ```bash
  keytool -genkeypair -v -keystore plainshelf-release.jks -alias plainshelf \
    -keyalg RSA -keysize 4096 -validity 36500
  base64 -w0 plainshelf-release.jks   # macOS: base64 -i plainshelf-release.jks
  ```

  Add four repository secrets: `ANDROID_KEYSTORE_BASE64` (that output),
  `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`.
  Publish release fails before building the APK without them.
- **Labels:** create the six labels above; the check and the release notes
  match their names exactly.
- **Branch protection on `main`:** make `Release notes label` a required check.
- **Repository settings → Environments → `github-pages`:** if its deployment
  branches are limited, allow `main`: a deploy started by a finished workflow
  runs on the default branch, whichever commit it builds.

## When something fails

- **Prepare release** pushes nothing until every check has passed. If it fails
  after pushing `release-prep/<tag>`, delete that branch and run it again.
- **Publish release** can be re-run from the failed job. The Release step updates
  an existing Release rather than failing on it, but a re-run of the whole
  workflow stops at the tag check once the tag exists; re-run failed jobs only.
