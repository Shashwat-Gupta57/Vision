<div align="center">

<img src="vision/icons/icon128.png" alt="Vision icon" width="96">

# Vision

**All your Google Photos accounts in one place.**

A Chrome extension that joins several accounts into one library, inside the normal Google Photos website.

[**Website**](https://vision.talken.in) · [**Download**](https://github.com/Shashwat-Gupta57/Vision/releases/latest/download/vision.zip) · [Install](docs/install.md) · [User guide](docs/usage.md) · [How it works](docs/how-it-works.md) · [Troubleshooting](docs/troubleshooting.md) · [Changelog](CHANGELOG.md)

</div>

## Features

| | |
|---|---|
| **One timeline** | Scroll past the end of one account and the next, older one continues, with dates and a justified grid like Google's. |
| **One date slider** | Jump to any month in any account. |
| **Vision window** | Every account mixed by date, with favourites, videos, screenshots and likely duplicates. |
| **Select and download** | Pick photos from any of your accounts and download them. |
| **On this day** | Photos from today's date in earlier years, across your timeline's accounts. |
| **Combined search** | Matches from your other accounts appear below Google's results. |
| **Merged people** | Same-named people become one entry, with a badge showing which accounts they're missing from. Unnamed faces are listed too. |
| **Merged albums** | Albums from your other accounts appear below Google's. Same-named albums become one. |
| **Combined storage** | Total used across your accounts. Click it to see each one. |
| **Same-tab viewer** | Optional: step through photos across accounts without leaving the page. |

## Install

1. [Download vision.zip](https://github.com/Shashwat-Gupta57/Vision/releases/latest/download/vision.zip) and unzip it somewhere permanent.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the unzipped `vision` folder.
4. Sign in to all your accounts at [photos.google.com](https://photos.google.com) in the same Chrome profile.
5. Click the Vision icon, tick 2 or more accounts and press **Save**.
6. Open Google Photos on the account with your **newest** photos.

You need desktop Chrome 123 or newer. See the [install guide](docs/install.md) for updating and removing. For phones, see [Android (experimental)](docs/android.md).

<img src="docs/images/settings.png" alt="Vision settings popup with a list of accounts to merge" width="320">

## Good to know

- Vision's own requests only read your library. Editing, sharing and deleting happen in Google's own page, signed in as the account that owns the photo.
- The timeline under Google's own photos assumes your accounts cover **different dates**. For overlapping dates, use the Vision window.
- People are matched by name only.
- It has no server and no tracking. See [privacy](docs/privacy.md).

## Disclaimer

Vision is an unofficial project and is not affiliated with or endorsed by Google. Google Photos is a trademark of Google LLC. Vision uses the Google Photos website's undocumented requests, so a change by Google can break it, and using it may go against Google's terms. Use it at your own risk.

## Development

There is no build step and there are no dependencies. See [development](docs/development.md).

## Credits

Request formats were learned from [Google Photos Toolkit](https://github.com/xob0t/Google-Photos-Toolkit) and [google-photos-web-cli](https://github.com/andrewfurman/google-photos-web-cli).

## License

Copyright (C) 2026 Shashwat Gupta. Licensed under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0-only).
