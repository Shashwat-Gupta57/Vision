# Troubleshooting

First try this: open `chrome://extensions`, click the reload arrow on Vision, then reload Google Photos.

| Problem | Try this |
|---|---|
| Nothing changes in Google Photos | Tick at least 2 accounts in the popup and save. Make sure the account you have open is one of them. |
| An account isn't in the list | Sign in to it at photos.google.com in the same Chrome profile, then press **Refresh list**. |
| "Not found in the last check" | Sign in to that account again, then press **Refresh list**. |
| "skipped: not signed in", or "no connection, or signed out" | That account was signed out. Sign in again and reload. |
| "No selected account has older photos than this one" | Open the account with your newest photos instead. |
| Slider missing or slow to fill | Vision is reading your photo dates. Wait on the first load after installing or updating. |
| An old photo I added or deleted isn't reflected | The whole account is read again once a week. Scrolling to that month shows its current photos. |
| "couldn't understand Google's answer" | Reload the page. If it keeps happening, please report it. |
| "Vision was updated, reload this page" | Reload Google Photos. |
| Two sliders, or Google's date bubble still shows | Google probably changed its page. Please report it. |
| "Could not load" a month | Scroll away and back to retry, or reload the page. |
| A photo shows on the wrong day | Vision uses the time zone Google has for the photo. Check the photo's date and time in Google Photos. |
| "This search has no words or known name" | Type the search instead of clicking a suggestion. |
| A person isn't merged | Give them the same name in each account, then reload. |
| "could not read combined storage" | Vision could not confirm the numbers against Google's own, so it hides the total. |
| Download starts fewer files than selected | The message says why. Some browsers don't let extensions download. |
| A downloaded photo lacks its location | Google may remove location data from these downloads. Download from Google Photos itself or Google Takeout instead. |
| Video won't play in the same-tab viewer | Use **Open in new tab**. |
| "signed out" | Sign in to that account again and reload. |

## Report a problem

[Open an issue](https://github.com/Shashwat-Gupta57/Vision/issues) with your Vision version (shown in `chrome://extensions`), your Chrome version, the exact message and the steps.

Issues are public. Hide faces, photos and email addresses in screenshots, and don't post photo or album links.
