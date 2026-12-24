# Dot Moon

A T3 Code theme with a moon that wanes as your context fills up.

![A new thread in T3 Code with Dot Moon](media/hero.webp)

[日本語](README.ja.md)

## The moon is the context meter

At 0% it is full. At 92% it is almost gone. The big moon behind the thread goes dark with it.

![The moon going from full to a thin crescent](media/wane.webp)

## What else changes

- Threads that need you (input, approval, a request) move to the top of the sidebar and get the only bright label. Failed ones come next.
- Replies are 16px with more space between lines. The moon fades out behind the text.
- CPU, memory and disk are rows of dots.
- The model picker is one column. You pick how hard it thinks by the size of a dot.
- Dark and light are both included.

| Before | After |
| --- | --- |
| ![The stock T3 Code theme](media/before.webp) | ![Dot Moon](media/chat.webp) |

| Light | Model picker |
| --- | --- |
| ![Dot Moon in light mode](media/light.webp) | <img src="media/picker.webp" alt="Model picker" width="300"> |

## Install

There are two files: the theme and its picture. Put both in T3 Code's themes folder.

macOS / Linux

```sh
mkdir -p ~/.t3/userdata/themes && cd ~/.t3/userdata/themes &&
curl -fLO https://raw.githubusercontent.com/404-nan/t3-dot-moon/main/dist/dot-moon.json &&
curl -fLO https://raw.githubusercontent.com/404-nan/t3-dot-moon/main/dist/dot-moon.webp
```

Windows (PowerShell)

```powershell
$d="$HOME\.t3\userdata\themes"; mkdir -Force $d | Out-Null
"json","webp" | % { iwr "https://raw.githubusercontent.com/404-nan/t3-dot-moon/main/dist/dot-moon.$_" -OutFile "$d\dot-moon.$_" }
```

Then open **Settings → Appearance** and pick **Dot Moon**. If it isn't there, reopen T3 Code.

Or paste this into a T3 Code thread:

> Download dot-moon.json and dot-moon.webp from https://github.com/404-nan/t3-dot-moon/tree/main/dist into ~/.t3/userdata/themes, then set the theme to dot-moon.

You can also use **Add theme** with just the `.json`. You get everything except the big moon and the stars.

**No meters?** Open the thread details (top right), right-click the card, and turn on context and machine load under **Show in thread details**.

## Good to know

- Tested on T3 Code 0.1.17, in the web app. A few parts depend on T3 Code's internal class names, so an update can put them back to the stock look. Open an issue if you see that.
- On a phone, open your T3 Code server's web app in the browser and Dot Moon works there too. The native mobile app uses its own themes, so it can't show this one. Checked at iPhone size in Chrome, not on a real iPhone.
- The screenshots use a demo project. The waning animation was made by changing the meter's value by hand.

## Change it

`src/theme.css` is the look, `src/moon.webp` is the picture, `src/meter.webp` is the small moon used when the picture is missing, and the colors are in `build.py`.

```sh
python3 build.py && cp dist/dot-moon.* ~/.t3/userdata/themes/
```

`art/` has the scripts that draw the moon and the sky. They need numpy, scipy and pillow, and these files in `art/`:

- [`c_w_5760_h_2880_fit_clip.jpg`](https://assets.science.nasa.gov/dynamicimage/assets/science/cds/svs/a000000/a004700/a004720/lroc_color_poles_8k.tif?w=5760&h=2880&fit=clip) (moon color)
- [`h_w_5760_h_2880_fit_clip.jpg`](https://assets.science.nasa.gov/dynamicimage/assets/science/cds/svs/a000000/a004700/a004720/ldem_16_uint.tif?w=5760&h=2880&fit=clip) (moon height)
- [`mw4k.jpg`](https://svs.gsfc.nasa.gov/vis/a000000/a004800/a004851/milkyway_2020_4k_print.jpg) (Milky Way)
- [`bsc5.gz`](http://tdc-www.harvard.edu/catalogs/bsc5.dat.gz) (stars)

Run `python3 sheet.py` there, then copy `sheet.webp` to `src/moon.webp`.

Two things we learned:

- Leave the font alone. Noto Sans JP at 14px made kanji blurry on Windows at 100% scale.
- The big moon follows the context in 10 steps, not 100. More steps made every streamed character slower to draw.

## Credits

- Moon: NASA's Scientific Visualization Studio, [CGI Moon Kit](https://svs.gsfc.nasa.gov/4720)
- Milky Way: NASA's Scientific Visualization Studio, [Deep Star Maps 2020](https://svs.gsfc.nasa.gov/4851)
- Stars: Yale Bright Star Catalogue, 5th Revised Ed.
- Numbers: [Doto](https://github.com/oliverlalan/Doto), [SIL Open Font License 1.1](art/OFL-Doto.txt)
- The one-column model picker was inspired by [t3-clawd](https://github.com/rohit3a/t3-clawd). No code was copied.

MIT. Not affiliated with T3 or NASA.
