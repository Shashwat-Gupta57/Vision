# Development

Plain JavaScript and CSS. No build step, no dependencies.

## Files

| File | Purpose |
|---|---|
| `vision/manifest.json` | Extension definition |
| `vision/lib.js` | Requests to Google, response parsing, merging and layout maths. Shared by the page and the popup |
| `vision/content.js`, `content.css` | Everything added to the Google Photos page |
| `vision/background.js` | Starts downloads, for Google's photo hosts only |
| `vision/options.*` | Settings popup |
| `vision/check.js` | Checks for `lib.js` and `background.js` (not shipped) |
| `tests/` | Page tests: a fake Google Photos driven in headless Chrome (not shipped) |

## Run

1. Load the `vision` folder with **Load unpacked** in `chrome://extensions`.
2. After a change, reload the extension and the Google Photos tab.
3. Run the checks with Node 22 or newer. The page tests also need Chrome (set `CHROME` to its path if it isn't found):

```bash
cd vision
npm test
npm run test:page
```

The page tests use a fake page, so also try changes in the real Google Photos. Both run on GitHub for every push.

## How it works

1. `content.js` reads the page tokens of each ticked account from `photos.google.com/u/N/`.
2. It sends the same `batchexecute` requests the website uses, with the browser's own session.
3. Google Photos is a single-page app, so every 500 ms `place()` checks the address and puts the right section at the bottom of Google's scroll area.
4. The timeline has one block per month. Its height is calculated from cached photo shapes, and its photos load only while it is near the screen.

Requests used, all read-only:

| ID | Purpose |
|---|---|
| `lcxiM` | Library by date taken |
| `EzkLib` | Search by text or by person |
| `yQelMe` | Face groups |
| `Z5xsfc` | Albums |
| `snAcKc` | Album contents |
| `EzwWhf` | Storage |

These are undocumented. When Google changes a format, start with the parsers in `lib.js`.

## Release

1. Update `version` in `vision/manifest.json` and add an entry to `CHANGELOG.md`.
2. Run the checks, commit and push.
3. Build `vision.zip` and `vision.crx` from the commit, then publish both. The names must stay the same, because the download links depend on them:

```bash
git archive --format=zip -o vision.zip HEAD LICENSE vision ':(exclude)vision/check.js' ':(exclude)vision/package.json'
unzip -q vision.zip -d build && cp build/LICENSE build/vision/
chrome --pack-extension="$PWD/build/vision" --pack-extension-key="$PWD/vision.pem"   # writes build/vision.crx
gh release create vX.Y.Z vision.zip build/vision.crx --title "Vision X.Y.Z" --notes-file notes.md
```

### Signing key

`vision.pem` is the private key that signs `vision.crx`. The maintainer keeps it in the project root. Git ignores `*.pem`, so it is not in the repository.

- Always sign with the same key, or the `.crx` installs as a different extension.
- Never commit, upload or share it. Anyone who has it can sign packages as Vision.
- Keep a backup somewhere private. `git clean -x` deletes ignored files, including this one.
- If you fork Vision, leave out `--pack-extension-key` the first time and Chrome creates a key for you.
