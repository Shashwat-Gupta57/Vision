# Vision website

The site at https://vision.talken.in/. Plain HTML, CSS and JavaScript, with no dependencies.

- `web` branch: this source
- `gh-pages` branch: what GitHub Pages serves, always the same commit

## Preview

Run `python -m http.server` here and open http://localhost:8000.

## Docs page

`docs/index.html` is generated from `docs/` and `CHANGELOG.md` on the `main` branch. Don't edit it by hand. This folder must sit inside a checkout of `main`, as a worktree named `web`:

```
node build-docs.mjs
```

The text around the documents is in `docs.template.html`.

## Publish

Run `node build-docs.mjs`, which also gives changed scripts and styles a new address so Cloudflare can't serve old ones. Commit on `web`, then:

```
git push origin web web:gh-pages
```

When version 5 is released, update the "Next, a window onto all of it" section in `index.html`, the note in `docs.template.html` and `FROM_V5` in `build-docs.mjs`.

## Photos

From Unsplash, under the [Unsplash License](https://unsplash.com/license):

- `106.webp`: [Arvee Marie](https://unsplash.com/photos/YnfGtpt2gf4)
- `164.webp`: [Linh Nguyen](https://unsplash.com/photos/agkblvPff5U)
- `49.webp`: [Margaret Barley](https://unsplash.com/photos/Qo51KwK1dKg)
- `174.webp`: [Linh Nguyen](https://unsplash.com/photos/YYegjUYIVeg)
- `76.webp`: [Alexander Shustov](https://unsplash.com/photos/OxzhYtL-00Y)
- `946.webp`: [Padurariu Alexandru](https://unsplash.com/photos/2UE1givDiPM)
- `133.webp`: [Dietmar Becker](https://unsplash.com/photos/8Zt0xOOK4nI)
- `146.webp`: [Florian Klauer](https://unsplash.com/photos/GG0jOrmwqtw)
- `159.webp`: [Shyamanta Baruah](https://unsplash.com/photos/kxqvE41_07k)
- `124.webp`: [Anton Sulsky](https://unsplash.com/photos/fj0tFloTPGQ)
- `128.webp`: [Matteo Minelli](https://unsplash.com/photos/hlnucYOsL-c)
- `167.webp`: [petradr](https://unsplash.com/photos/WqK_xV_hbug)
- `75.webp`: [Jassy Onyae](https://unsplash.com/photos/1gBUXhf0PtA)
- `63.webp`: [Justin Leibow](https://unsplash.com/photos/ZJsseAxEcqM)
- `40.webp`: [Ryan Mcguire](https://unsplash.com/photos/N-1XGL54pQg)
- `200.webp`: [Elias Carlsson](https://unsplash.com/photos/wSb8d-ke5-4)
- `913.webp`: [Mikkel Schmidt](https://unsplash.com/photos/SR68yPh06As)
- `918.webp`: [David Marcu](https://unsplash.com/photos/CaQ_KITtnVY)
- `943.webp`: [Paul Earle](https://unsplash.com/photos/l98YXp1X8dA)
- `976.webp`: [Ales Krivec](https://unsplash.com/photos/hLxqYJspAkE)
- `947.webp`: [Anthony DELANOIX](https://unsplash.com/photos/vNAZubsDWMg)
- `74.webp`: [Isaak Dury](https://unsplash.com/photos/YhZbnxqtooM)
- `901.webp`: [Marcelo Quinan](https://unsplash.com/photos/R3pUGn5YiTg)
- `896.webp`: [Jenna Beekhuis](https://unsplash.com/photos/Bm0Ja6LZWl4)

The typeface is [Mona Sans](https://github.com/github/mona-sans), under the SIL Open Font License 1.1.
