# Changelog

## 5.0.0 (2026-12-01)

Added

- **Vision window:** a Vision button opens every account together, mixed by date, from whichever account is open. It has tabs for all photos, favourites, videos, screenshots, on this day and duplicates.
- **Duplicates:** lists likely copies across accounts. It never deletes anything.
- **Select and download:** tick photos that Vision shows and download them.
- **Phone layout:** smaller rows, larger touch targets and a settings page that fits.
- **Viewer:** swipe, zoom, download and faster stepping. It stays off by default.
- Automatic tests of the page itself, run on GitHub for every change.

Changed

- New permission: `downloads`, used only when you press Download.

## 4.2.0 (2026-12-01)

Added

- **On this day:** photos from today's date in earlier years, from the accounts in your timeline.
- **Storage by account:** click the combined total to see each account.
- Day headings in search, people and album results.
- A notice when Google's answers stop making sense, with a link to report it.

Improved

- A new photo no longer makes Vision read the whole account again. It reads recent months, and the whole account once a week.
- People and albums show at once from a cache and are checked again in the background. Their names and titles are now stored on your computer (see [privacy](docs/privacy.md)).
- Tabs left open for long renew their session by themselves.
- Photos are placed on the day they were taken where they were taken, not in your computer's time zone.
- Clearer error messages.

## 4.1.2 (2026-12-01)

- Added `vision.crx` and an experimental Android guide. The extension's code is unchanged.
- Licensed under AGPL-3.0, with the license included in the downloads.

## 4.1.1 (2026-12-01)

First public release.

- Renamed the extension folder to `vision`. If you loaded the old `gphotos-merge` folder, remove it in `chrome://extensions`, load `vision` and choose your accounts again.
- Set the minimum Chrome version to 123.
- Added documentation.

## 4.1

- Justified photo grid with real photo shapes and video lengths.
- The same-tab viewer is off by default.
- Fixed the combined storage display being cut off.

## 4.0

- Merged albums.
- Optional same-tab viewer, with Google's own editor for the owning account.

## 3.1

- Small info popup showing which accounts a person is missing from.

## 3.0

- Merged people across accounts, and unnamed faces from other accounts.
- Combined storage.
- Renamed to Vision.

## 2.1

- Month and day headings for photos from other accounts.

## 2.0

- Combined search, one date slider across accounts, and a settings popup.

## 1.0

- One timeline across accounts, with an account picker.
