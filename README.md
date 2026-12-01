# Vision

A Chrome extension that shows several Google Photos accounts as one library, inside the normal Google Photos website.

<img src="gphotos-merge/icons/icon128.png" alt="Vision icon" width="96">

## Features

- **One timeline:** scroll past the end of one account and the next, older account continues, under month and day headings, in a justified grid like Google's.
- **One date slider:** jump to any month in any account.
- **Combined search:** matches from your other accounts appear below Google's results.
- **Merged faces:** people with the same name in several accounts become one entry. A small info badge shows which accounts someone is missing from. Unnamed faces are listed for each account.
- **Merged albums:** albums from your other accounts appear below Google's, and same-named albums become one.
- **Optional same-tab viewer:** off by default, so photos open in Google Photos in a new tab. Turn it on in settings to step through photos across accounts. **Edit, share or delete** then opens Google's own page for the account that owns the photo.
- **Combined storage:** total used across all accounts, above the current account's own figure.

Vision itself only reads. Editing, sharing and deleting happen in Google's own page, signed in as the account that owns the photo. Name faces and manage albums in the account that owns them.

## Download and install

1. Open [Releases](https://github.com/Shashwat-Gupta57/Vision/releases) and download the zip from the latest release. If there is no release yet, use **Code → Download ZIP** at the top of this page.
2. Unzip it somewhere permanent. Chrome loads the extension from that folder, so don't delete it afterwards.
3. Open `chrome://extensions` in Chrome and turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose the folder that contains `manifest.json`. In the Code ZIP, that is `gphotos-merge`.

## Set up

1. Sign in to all your accounts at [photos.google.com](https://photos.google.com) in the same Chrome profile.
2. Click the Vision icon, tick 2 or more accounts, and press **Save**.
3. Open or reload Google Photos on the account with your **newest** photos.

The first load reads the dates of all your photos, so the slider takes a moment to fill in. To turn Vision off, untick every account and save.

## Update

1. Download the new zip and replace the files in the same folder. Keeping the same folder keeps your settings.
2. Open `chrome://extensions` and click the reload arrow on Vision.
3. Reload Google Photos.

## Limits

- The timeline assumes your accounts cover **different dates**. Accounts are placed one after another and are not mixed by date.
- People are matched by name only. Unnamed faces can't be matched across accounts.
- Days use your computer's time zone.
- Desktop Chrome only.

## Privacy and risk

- Vision sends requests only to Google, using the accounts you are already signed in to. It has no server and no tracking.
- It stores your chosen account emails and the date and shape of each photo in Chrome's local extension storage.
- Vision is unofficial and is not affiliated with Google. It uses the Google Photos website's undocumented requests, so a Google change can break it, and using it may go against Google's terms. Use it at your own risk.

## Development

There is no build step and there are no dependencies. Run the checks with Node:

```bash
cd gphotos-merge
npm test
```

Request formats were learned from [Google Photos Toolkit](https://github.com/xob0t/Google-Photos-Toolkit) and [google-photos-web-cli](https://github.com/andrewfurman/google-photos-web-cli).
