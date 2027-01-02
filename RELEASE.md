# Release checklist

A release is a tag. CI builds every platform from it and drafts a GitHub
Release; publishing the draft is the last step and is done by hand. The order:

## 0. Before you tag

- Every recipe in `engines/` pins a published build: its `artifact` is not
  `null`. A line with none is listed in the kit and cannot be downloaded, and
  a packaged kit runs no other engine — your home server would have nothing to
  play. `npm test` fails a recipe whose tag does not match its commits and
  patches; a null artifact it allows, so look. Moving a build is below.
- Bump `version` in `package.json`. The tag must be `v` followed by exactly
  that version; the workflow refuses anything else.
- Commit. `git status` clean.

## 1. Dry run

Actions > Release > Run workflow, on the branch you are about to tag. It
typechecks, tests and packages on all three runners without publishing.
Download the three artifacts from the run. The macOS one holds a zip beside
the DMG: it is what installed Macs update from, so it must be there.

## 2. Try each artifact on a clean profile

The app carries no engine: the first window for your home server downloads one. So
each check below also checks the download, from this repository's releases,
against the pins the artifact was built with.

- macOS, on this Mac: mount the DMG, drag the app to Applications. It has no
  Developer ID: the first launch is refused, then System Settings > Privacy &
  Security > Open Anyway opens it. Open a server window; it should load.
  Zanaris Kit > Check for Updates… should answer that this is the newest
  version.
  Then File > New Window For > Home server: the window says the world is not
  downloaded; press Download, watch it count up, and wait for the login
  screen. Log in as a new name, log out, and confirm the `.sav` appeared under
  `~/Library/Application Support/zanaris-kit/homeserver/worlds/274/data/players/main/`.
  **Look for other characters.** A world with no game map logs in and plays
  exactly like a populated one, minus every NPC, ground item and door; 0.1.0
  shipped that way. The tutorial guide should be standing in front of you, and
  `world.log` should carry `Loading game map` and `N/… static NPCs added`.
  Turn Cheats on in the Home server tool, accept the restart, log in again
  and confirm `::tele 0,50,50,22,18` moves the character to 3222, 3218. The
  engine wants one comma-separated argument, `level,mapx,mapz,localx,localz`;
  a space-separated pair parses as one coordinate and silently does nothing.
  Then in Builds, Use each other line: it downloads, the world restarts on it,
  the strip names its revision, and Characters starts empty. Log in once on
  each. Switch back and your first character is there.
- Windows, in a VM or on a spare machine: run the installer, pass SmartScreen
  with More info > Run anyway, same checks. Saves live under
  `%APPDATA%\zanaris-kit\homeserver\worlds\<rev>\`.
- Linux, on Ubuntu: `chmod +x` the AppImage and run it, same checks. Saves
  live under `~/.config/zanaris-kit/homeserver/worlds/<rev>/`.

## 3. Tag

Tag what `main` is on GitHub now, not what this checkout last heard it was,
and tag it here, never from GitHub's web page: a release drafted there with a
new tag skips step 0's version bump, and publishing it puts an empty release
in front of every installed kit.

```sh
git fetch origin
version=v$(git show origin/main:package.json | node -p "JSON.parse(require('fs').readFileSync(0)).version")
git tag "$version" origin/main
git push origin "$version"
```

Wait for the Release workflow. Once the checks pass it makes one draft
release named after the version, and each system's build uploads into it:
the DMG, the Mac zip, the installer and the AppImage. Check that the draft
holds all four, and that there is only the one draft for the tag. It also
attaches electron-builder's `latest*.yml` and `.blockmap` files, which the
kit does not read; they do no harm.

## 4. Publish

Open the draft, write the notes, and publish it as a full release, not a
prerelease: the kit's update check reads `releases/latest`, which skips
prereleases. From that moment every older installed kit shows an update
button in its tab bar within six hours, or at its next launch. From 0.9.6 it
also looks when it is brought to the front or wakes, if it last looked half
an hour ago, and the Zanaris window shows the button in its top bar; 0.9.5
and older wait for the six-hourly check, which a Mac that sleeps pushes back.

Publishing also starts the Mirror to R2 workflow, which copies the release
to `https://cdn.zanaris.rs` (below). Check that its run is green, or that it
says the R2 secrets are not set.

## 5. Update from the previous release

On each system with the previous release installed, open it, or use Check
for Updates…: it shows **Update <new version>** in the tab bar. Download,
then Restart to Update. The kit that comes back should be the new version —
the About panel says so — and `<userData>/updates/` should be gone, which
on a Mac takes the old app with it. An update is the only way the
Windows and Linux hand-offs are ever exercised: nothing in CI can run them.

## If a build fails

Fix on a branch, dry-run again, then delete the draft and delete and re-push
the tag, only if the draft was never published. A published release is never
rebuilt: bump the version and release again. 0.9.0 was published with its
files split between two drafts and withdrawn, and the first release is 0.9.1.
0.9.2 was drafted in GitHub's web page on a commit still at 0.9.1, so the
workflow refused its tag and the release went out with no files; it was
deleted, and the next release is 0.9.3.

## Moving a build

A build line moves in one pull request, and reaches players in the next
release.

1. In `engines/<id>.json`, set both commits to the upstream heads to ship — the
   head of that revision's branch in `LostCityRS/Engine-TS` and
   `LostCityRS/Content` — and set `artifact` to `null`. Both must be on the
   public repositories, or CI cannot fetch them:

   ```sh
   git ls-remote https://github.com/LostCityRS/Engine-TS.git | grep "$(node -p "require('./engines/lostcity-274.json').engine.commit")"
   git ls-remote https://github.com/LostCityRS/Content.git   | grep "$(node -p "require('./engines/lostcity-274.json').content.commit")"
   ```
2. `npm run stage:engine -- <id>` here first. It stops on a patch that no longer
   fits, and its boot check stops on an engine that took the patch but did not
   behave — a world that answers on a routable address, refuses `POST
   /shutdown`, or loads no map. Delete a patch upstream has merged rather than
   carrying it twice; every recipe naming that directory moves with it.
3. Open the pull request. The Engines workflow stages every recipe on it.
4. Actions > Engines > Run workflow, on the pull request's branch, with the
   recipe's id. It stages the recipe again and publishes the archive as a
   prerelease under a tag naming both commits and the patch set. A tag that
   exists already is refused: a published build is never replaced.
5. `npm run pin:engine -- <id>` writes GitHub's size and digest for it into the
   recipe. Commit that, let CI go green, merge.
6. Players get it with the next kit release. Until they update, their kit
   runs the build it pinned, which stays published.

A new line is the same, starting from a new `engines/<id>.json`: an id of lower
case, digits and dashes, a name, the revision, and a note if players should
read one before choosing it.

## Mirror to R2

Every published release is copied to the Cloudflare R2 bucket served at
`https://cdn.zanaris.rs`, so its files can be downloaded without GitHub. The
workflow is `.github/workflows/mirror.yml`; the work is
`scripts/mirror-r2.mjs`.

- Each asset of the release, the `latest*.yml` and `.blockmap` files
  included, goes to `kit/<version>/<name>`, where `<version>` is the tag
  without its `v`: tag `v0.9.7` is `kit/0.9.7/`. These keys are immutable,
  served with `Cache-Control: public, max-age=31536000, immutable`, and carry
  their sha512 as metadata. A key already holding the same bytes is skipped;
  one holding other bytes fails the run, and nothing is replaced.
- When the release is the repository's latest (what `releases/latest`
  answers, so never a prerelease or an older tag), its `latest.yml`,
  `latest-mac.yml` and `latest-linux.yml` go to `kit/latest/`, and then
  `kit/latest.json`, both with `Cache-Control: public, max-age=300`.
  `kit/latest.json` is
  `{ version, published, assets: [{ name, url, size, sha512 }] }`, the URL
  under the CDN base and the sha512 in base64, as the `latest*.yml` files
  write it.
- The kit's own update check still reads GitHub; the mirror changes nothing
  an installed kit does.

### Setting it up

In the repository's Settings > Secrets and variables > Actions:

| Kind | Name | Value |
|---|---|---|
| Secret | `R2_ACCOUNT_ID` | the Cloudflare account id |
| Secret | `R2_ACCESS_KEY_ID` | an R2 API token's access key id, Object Read & Write on the bucket |
| Secret | `R2_SECRET_ACCESS_KEY` | that token's secret access key |
| Variable | `R2_BUCKET` | optional, default `zanaris-cdn` |
| Variable | `CDN_BASE` | optional, default `https://cdn.zanaris.rs` |

Until all three secrets are set, the workflow prints a notice and succeeds
without uploading anything, so releases work as before.

### Mirroring a release already out

A release runs the workflow file from its own tag, so a tag made before the
workflow existed (v0.9.6 and older), or published before the secrets were
set, is mirrored by hand: Actions > Mirror to R2 > Run workflow, on `main`,
with the tag, such as `v0.9.6`. It downloads the release's assets with the
workflow's token and mirrors them as above, moving `kit/latest` only if that
tag is the latest release. Running it twice is harmless.

From a checkout, with the secrets in the environment and the AWS CLI
installed (`--dry-run` needs neither):

```sh
npm run mirror:r2 -- v0.9.6 --dry-run   # downloads and hashes, prints the keys and kit/latest.json, uploads nothing
npm run mirror:r2 -- v0.9.6
```
