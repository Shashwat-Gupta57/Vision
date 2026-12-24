# Open source

All of Vision's code is public at [github.com/Shashwat-Gupta57/Vision](https://github.com/Shashwat-Gupta57/Vision). You don't have to trust this page: you can read what runs in your browser, line by line. There is no build step, so the files in the repository are the files Chrome loads.

## What the license lets you do

Vision is licensed under the [GNU Affero General Public License v3.0](../LICENSE) (AGPL-3.0-only). In short:

- **Use it** for anything, free of charge.
- **Read and change it** however you like.
- **Share it**, changed or not, as long as you pass on the source code under the same license and keep the copyright notice.
- **Run a changed version as an online service** only if you offer its users the source code too.

It comes with no warranty. This is a summary, and the license text is what counts.

## Check it yourself

1. Open the [vision folder](https://github.com/Shashwat-Gupta57/Vision/tree/main/vision) on GitHub. The extension is a handful of plain JavaScript, HTML and CSS files.
2. Look at `manifest.json` for the permissions it asks for.
3. In Chrome, open Google Photos, press F12 and choose **Network** to watch every request the page makes.

## Help out

- **Something broken?** [Open an issue](https://github.com/Shashwat-Gupta57/Vision/issues) with the exact message and the steps. Hide faces, photos and email addresses in screenshots.
- **Have an idea?** Open an issue and describe what you were trying to do.
- **Want to change the code?** Start with [development](development.md), run the checks and open a pull request.

## Credits

The formats of Google's requests were learned from [Google Photos Toolkit](https://github.com/xob0t/Google-Photos-Toolkit) and [google-photos-web-cli](https://github.com/andrewfurman/google-photos-web-cli), both under the MIT license.
