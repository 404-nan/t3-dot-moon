# Dot Moon

A cockpit for T3 Code. One page shows what is left of your limits, what is running and what waits for you. Every agent gets a face, and the moon wanes as your context fills up.

![Dragging a thread onto an agent and handing the work over, then opening the cockpit to see how much of each limit is left](media/hero.webp)

[日本語](README.ja.md)

> **Unofficial.** Dot Moon is a custom front end for the [T3 Code](https://github.com/pingdotgg/t3code) desktop app. It isn't made or endorsed by T3 Tools, Inc. It loads into the app you already have, and one menu item takes you back.

## Install

macOS / Linux

```sh
curl -fsSL https://raw.githubusercontent.com/404-nan/t3-dot-moon/main/install.sh | bash
```

Windows (PowerShell)

```powershell
irm https://raw.githubusercontent.com/404-nan/t3-dot-moon/main/install.ps1 | iex
```

Then, in T3 Code:

1. Open **View → Use Custom Frontend…** (on Linux, tap Alt to see the menu)
2. Paste the path it printed. It's usually on your clipboard already.
3. Choose **Trust and Use**.

No menu bar? Press Ctrl+K (⌘K on a Mac) and type "custom frontend".

Or let an agent do the first part. Paste this into a T3 Code thread:

```text
Read https://raw.githubusercontent.com/404-nan/t3-dot-moon/main/install.sh
(install.ps1 on Windows) and tell me in a few lines what it changes on this
computer. If nothing in it worries you, run it, then show me the path and the
steps it printed.
```

It downloads a finished build, so nothing is compiled on your computer. It writes to `~/dot-moon` and to T3 Code's themes folder.

**To go back**, open **View → Restore Bundled Frontend**. **To update**, run the same line again.

Already use [t3extensions](https://t3extensions.com)? This installs the same front end in the desktop app, and lets you update and roll back. It needs Node 18 or newer.

```sh
npx t3extensions install @404-nan/dot-moon
```

## What you get

### Everything on one page

![The cockpit: the limits and the free CPU, memory and disk at the top, two threads that wait for you, the work that is running and what comes next, and the moons standing on a big moon](media/cockpit.webp)

**Cockpit** sits right under the search. You see what is left of each limit, who waits for an answer, what is running, what comes next, and how much CPU, memory and disk is free. A limit that runs low also says when it resets. For the others, point at them.

Your agents stand on the big moon. The ground under one lights up while it works. It turns orange when that agent needs your answer or has a new reply. Click a face to go there.

Write what should get done in the field at the bottom, and pick who does it. **Start now** starts it. **Add** keeps it as a card for later.

Drag a list by its title to move it, or hide it from its **…**. The button at the top right brings it back.

### Move a card, and the work moves

![The board: five columns from Up next to Done, with a card on its way to Working](media/board.webp)

| Drop a card on | What happens |
| --- | --- |
| **Working** | The agent starts, or carries on where it stopped |
| **Paused** | The agent stops |
| **Done** | The thread is settled |

Cards you wrote wait in **Up next**. Questions and new replies come to **Your turn** by themselves. A moon reads the replies in its own threads, so those don't.

### Hand work over by dragging it

Agents you keep around are called moons. Each has a name, a face, a job and its own threads. Drop a thread on a moon and it moves under it. Press **Hand over** and that moon reads it and carries on. Until you press it, nothing runs.

You can start from a chief of staff, a bug fixer, a reviewer or a changelog writer. Moons can give each other work. They can also wake up every few hours, daily, on weekdays or weekly.

### See who works for whom

![The map: a chief on top, five moons under it, and the threads each one is working on](media/map.webp)

**Map** is the third view of the cockpit. If something waits for you, it turns orange, and so does the line that leads to it.

### Know how much is left

| The moon is the context meter | A bigger dot thinks harder |
| --- | --- |
| ![The moon going from full to a thin crescent as the context goes from 12% to 91%](media/meter.webp) | ![Picking a reasoning level from five dots of growing size](media/effort.webp) |

This moon isn't an agent. It's the real one, drawn from NASA's maps, and it is full at 0% and almost gone at 92%. The ground behind the message box is the moon too, and night moves over it from the right as the context fills. Your plan's limits, CPU, memory and disk are on the same card.

The light behind that ground tells you whose turn it is. It rises while the agent works, and it is orange when the agent waits for your answer.

**No meters?** Open the thread details (top right), right-click the card, and pick what to show.

### The same thread, before and after

| T3 Code | Dot Moon |
| --- | --- |
| ![A thread in T3 Code as it comes](media/before.webp) | ![The same thread with Dot Moon](media/after.webp) |

There is a light one too.

![Dot Moon in light mode](media/light.webp)

### Let an agent set it up

Until you have your first moon, the cockpit shows a button, **Set it all up for me**. (No button? Add a project to T3 Code first.) It writes the request for you, and **Start now** sends it. The agent looks at your threads, makes the moons that fit your work, and writes cards for what is unfinished.

To have your agents know Dot Moon from then on, give them the skill. This needs Node 22.20 or newer.

```sh
npx skills add 404-nan/t3-dot-moon -g
```

Then ask in any T3 Code thread, in your own words: "What needs me?", "Keep an agent for reviews", "Do these cards tonight".

## Before you install

- **It can do what T3 Code can do.** A custom front end can read your threads and run commands. That is true of this one as well. The code is in [`app`](app), and GitHub builds every release from it [in the open](.github/workflows/release.yml).
- **It is made for T3 Code 0.1.17.** The app keeps updating by itself, and this front end stays where it is until you run the install line again. If something breaks after an update, restore the bundled front end first. If that fixes it, [open an issue here](https://github.com/404-nan/t3-dot-moon/issues), not with T3 Code.
- **Moons and the cockpit are only in the desktop app.** In a browser, on a phone too, you get the theme. The native mobile app has its own themes and can't show this one. I checked the phone size in Chrome, not on a real iPhone.
- **Your theme stays yours.** Dot Moon puts its theme on once per device, and only over T3 Code's own look. If you picked another theme, that one stays, and Dot Moon is in **Settings → Appearance**.
- The pictures use a demo project, and the numbers in them are samples.

## Use it in your language

Dot Moon follows the language you picked in T3 Code: English, Deutsch, Español, Français, 日本語, 한국어, Polski, Português (Brasil), Русский, Svenska or 中文（简体）. To change it, open **Settings → General → Language**.

An AI wrote the translations. If a line sounds wrong in your language, fix it in [`app/i18n`](app/i18n) or [tell me](https://github.com/404-nan/t3-dot-moon/issues).

## More

<details>
<summary><b>Only want the theme?</b></summary>

You get the context moon, the stars, the meters and the model picker, without the moons and the cockpit.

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

Then pick **Dot Moon** in **Settings → Appearance**. If it isn't there, reopen T3 Code. **Add theme** with just the `.json` works too, without the moon and the stars.

</details>

<details>
<summary><b>Change it or build it yourself</b></summary>

**The front end.** `app/captains` is the sidebar, the cockpit and the faces, and `app/i18n` has the translations. `app/build.sh` gets T3 Code's source, adds them, and writes the result to `.build/`. It needs git, node and [Vite+](https://viteplus.dev/guide/).

```sh
app/build.sh 0.1.17
```

**The theme.** `src/theme.css` is the look, `src/moon.webp` is the picture, `src/meter.webp` is the small moon used when the picture is missing, and the colors are in `build.py`.

```sh
python3 build.py && cp dist/dot-moon.* ~/.t3/userdata/themes/
```

**The ground, the moon and the sky.** The scripts in `art/` draw them. They need Node 22.13 or later, numpy, scipy and pillow, and these files in `art/`:

- [`c_w_5760_h_2880_fit_clip.jpg`](https://assets.science.nasa.gov/dynamicimage/assets/science/cds/svs/a000000/a004700/a004720/lroc_color_poles_8k.tif?w=5760&h=2880&fit=clip) (moon color)
- [`h_w_5760_h_2880_fit_clip.jpg`](https://assets.science.nasa.gov/dynamicimage/assets/science/cds/svs/a000000/a004700/a004720/ldem_16_uint.tif?w=5760&h=2880&fit=clip) (moon height)
- [`mw4k.jpg`](https://svs.gsfc.nasa.gov/vis/a000000/a004800/a004851/milkyway_2020_4k_print.jpg) (Milky Way)
- [`bsc5.gz`](http://tdc-www.harvard.edu/catalogs/bsc5.dat.gz) (stars)

Run `python3 sheet.py` there. It writes `src/moon.webp`, and it draws the ground with the cockpit's own code (`app/captains/horizon.ts`), so the two always match. `python3 ground.py` cuts that ground out of NASA's maps again. You only need it to stand somewhere else on the moon.

Two things I learned:

- Leave the font alone. Noto Sans JP at 14px made kanji blurry on Windows at 100% scale.
- Night moves over the ground in 10 steps, not 100. More steps made every streamed character slower to draw.

</details>

## Credits

- **[Captains](https://github.com/SoulSniper-V2/captains)** by SoulSniper-V2 (MIT). The agents in the sidebar, the dragging, the routines and the calendar come from there. Dot Moon calls them moons, and adds the cockpit, the **Hand over** button, new faces, the moon and the translations.
- **[T3 Code](https://github.com/pingdotgg/t3code)** by T3 Tools Inc. (MIT). This is their front end with these changes on top.
- Moon: NASA's Scientific Visualization Studio, [CGI Moon Kit](https://svs.gsfc.nasa.gov/4720)
- Milky Way: NASA's Scientific Visualization Studio, [Deep Star Maps 2020](https://svs.gsfc.nasa.gov/4851)
- Stars: Yale Bright Star Catalogue, 5th Revised Ed.
- Numbers: [Doto](https://github.com/oliverlalan/Doto), [SIL Open Font License 1.1](art/OFL-Doto.txt)
- The one-column model picker was inspired by [t3-clawd](https://github.com/rohit3a/t3-clawd). No code was copied.

[MIT](LICENSE). Not affiliated with T3 Tools or NASA. The license covers the code, not T3 Code's name or logo.
