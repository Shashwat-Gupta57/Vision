# Android (experimental)

Vision is built and tested on desktop Chrome. Android has not been tested yet, so expect rough edges.

Chrome for Android does not support extensions. These steps use **Microsoft Edge Canary**, a test version of Edge that can install an extension from a file. Its menus can change between updates.

## Install

1. Install **Edge Canary** from the Play Store.
2. Download [vision.crx](https://github.com/Shashwat-Gupta57/Vision/releases/latest/download/vision.crx) to your phone. If Edge refuses to download it, use another browser.
3. In Edge Canary, open **Settings → About Microsoft Edge** and tap the version number until developer options turn on (about 7 taps).
4. Back in **Settings**, open **Developer options → Extension install by crx**, choose `vision.crx` and confirm.
5. Sign in to all your accounts at [photos.google.com](https://photos.google.com) in Edge Canary. Turn on **Desktop site** in the menu.
6. Open Vision from Edge's extensions menu, tick 2 or more accounts and press **Save**.
7. Reload Google Photos on the account with your newest photos.

## Good to know

- Keep **Desktop site** on. Google's phone layout has not been tested.
- Photos may open in the Google Photos app, possibly in the wrong account. If so, turn on **Open photos in the same tab** in Vision's popup.
- Buttons, the slider and photo rows are sized for a computer.
- Home-screen web apps may not run extensions. If Vision is missing there, use a normal browser tab.
- To update, install the new `vision.crx` the same way.

If it fails, [open an issue](https://github.com/Shashwat-Gupta57/Vision/issues) with your Android and Edge versions and the exact message. Hide faces, photos and email addresses.
