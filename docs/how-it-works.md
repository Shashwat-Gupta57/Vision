# How it works

Vision is a small program that runs inside the Google Photos page in your own browser. It asks Google for each account's photos the same way the website does, then draws them together on the page you already have open.

## Where everything happens

There is no Vision server. Your browser talks to Google, Google answers, and Vision arranges the answers on your screen. You are already signed in to your accounts in Chrome, so Vision never sees a password. Each account is only ever asked about its own library.

Your photos stay where they are. Vision does not copy, move or merge them between accounts, and it does not add storage.

## How it finds your accounts

Google numbers the accounts you are signed in to: 0, 1, 2 and so on. When you open the popup for the first time, or press **Refresh list**, Vision checks those numbers until it runs out of accounts. You then choose which ones to join.

It remembers accounts by email address, not by number, because Google can renumber them when you sign in again. If a number now belongs to a different account, Vision looks for the right one instead of showing you someone else's photos. If it can't find it, it skips that account and says so.

Vision does nothing until you have ticked at least 2 accounts, and nothing on accounts you left unticked.

## Two ways to join by date

- **The timeline** puts accounts one after another: when the newest account ends, the next one begins. It sits below Google's own grid, so everything Google offers for the current account still works.
- **The Vision window** mixes every account by date, so photos from the same week sit side by side whichever account holds them.

A photo is placed on the day it was taken, where it was taken. A photo from late evening in Tokyo stays on that day even if you look at it in London.

## How the grid stays fast

Before it shows anything, Vision reads the date and shape of each photo, not the photo itself. From that it works out where every photo will go and how tall every month will be. The pictures load only when you scroll near them. That is why the slider can jump to any month at once, even in a library of many thousands.

## What it remembers

Reading a whole library takes a moment, so Vision keeps the dates and shapes on your computer and reads as little as it can after that:

| When | What it reads |
|---|---|
| Nothing new since the last look, within a day | Nothing |
| New photos, or a day has passed | Recent months only |
| Once a week | The whole account again, to catch old photos you added or deleted |

People and albums appear at once from the last visit and are checked again in the background. The [privacy page](privacy.md) lists exactly what is stored. Removing the extension deletes all of it.

## How it decides what belongs together

| Joined | By |
|---|---|
| People | The same name. Capitals and extra spaces don't matter. Vision never compares faces itself. |
| Albums | The same title. Albums without a title stay separate. |
| Copies | The same file key from Google and the same size |
| Possible copies | Taken at the same moment, with the same size, in different accounts |

Two different people with the same name become one entry, so give them different names in Google Photos. Bursts from a single account are not listed as possible copies.

## How storage is added up

Google's page shows the storage of one account. Vision asks for the same figure for the others and adds them. First it checks its own reading of the current account against the number Google is showing. If they don't agree, it hides the total instead of showing a wrong one.

## What it can and can't change

| Vision itself | Google's own page |
|---|---|
| Lists photos, people, albums, search results and storage | Edits, deletes, archives and shares |
| Shows pictures and videos | Names and merges faces |
| Downloads the photos you select | Creates and changes albums |

Vision's own requests only read. When you choose **Edit, share or delete**, it opens Google's page for that photo, signed in as the account that owns it. Anything you do there is real.

## When something goes wrong

- **An account can't be read.** The others still work, and Vision names the one it skipped and why.
- **The tab was open for hours.** Vision renews its session with Google once by itself and tries again. If the account turns out to be a different one, it stops and asks you to reload.
- **Google's answer makes no sense.** Vision shows a notice with a link to report it, instead of showing an empty page as if you had no photos.

## Where it can break

Google does not offer an official way to do this. Vision uses the same undocumented requests as the Google Photos website, so a change at Google can break any part of it until it is updated. Using it may also go against Google's terms. Vision is not affiliated with Google, and you use it at your own risk.
