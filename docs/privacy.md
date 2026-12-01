# Privacy

Vision has no server, no analytics and no ads. The developer receives nothing.

## What it connects to

Only Google, using the accounts you are already signed in to in Chrome:

- `photos.google.com`, to list photos, people, albums, search results and storage
- the Google image addresses that Google Photos returns, to show pictures and videos

Vision never asks for or stores your password. It reads the page tokens Google Photos gives your browser, keeps them in memory while the page is open, and sends them only to Google.

## What it stores

In Chrome's local extension storage on your computer, and nowhere else:

- the email addresses of signed-in accounts it found, and which ones you ticked
- for each merged account, the days that have photos and the shape (width to height) of each photo
- for each merged account, the names of people and titles of albums, with the IDs, access keys and cover picture addresses needed to show them
- your viewer setting, and whether you hid "On this day" today

It does not store the photos themselves. Unticking an account and saving deletes what was cached about it. Removing the extension deletes everything.

## Permissions

| Permission | Why |
|---|---|
| `storage` | Save the settings and cache listed above |
| `downloads` | Save the photos you select, only when you press **Download** |
| `https://photos.google.com/*` | Read your accounts and add to the Google Photos page |

## What it can change

Vision's own requests only read. When you click **Edit, share or delete**, Google's own page opens and anything you do there is real.
