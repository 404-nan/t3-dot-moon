# Dot Moon

See every agent you run in [T3 Code](https://github.com/pingdotgg/t3code) on one page, and which ones are waiting for you.

![Dragging a thread onto an agent that stands on the moon](media/hero.webp)

- **What needs you comes first.** Under it is every agent that's running, subagents and the cloud included, then what comes next.
- **Agents you keep have a face.** Drag a thread onto one to hand it over.
- **The moon is your context meter.** It wanes as the context fills up.

It's free and [open source](LICENSE). It loads into the desktop app you already have, and you can switch back at any time.

[日本語](README.ja.md) | Unofficial. Not affiliated with, endorsed by or maintained by T3 Tools, Inc.

## Install

macOS / Linux

```sh
curl -fsSL https://raw.githubusercontent.com/404-nan/t3-dot-moon/main/install.sh | bash
```

Windows (PowerShell)

```powershell
irm https://raw.githubusercontent.com/404-nan/t3-dot-moon/main/install.ps1 | iex
```

Or [have an agent read it first and run it](#other-ways-to-install). Then, in T3 Code:

1. Open **View → Use Custom Frontend…** (no menu bar? Tap Alt, or press Ctrl+K and type "custom frontend")
2. Paste the path it printed. It's usually on your clipboard already.
3. Choose **Trust and Use**. T3 Code shows this warning for every custom front end.
4. Open **Cockpit**, right under the search.

To update, run the same line again. See also [what to know first](#before-you-install) and [how to go back](#go-back-or-remove-it).

## What you get

### Everything on one page

![The cockpit: the limits at the top, what waits for you, the running work with its agents under it, and what comes next. The moons stand on a big moon below](media/cockpit.webp)

At the top is what's left of your limits, and how much CPU, memory and disk is free. Point at a limit to see when it resets.

The agents you keep stand on the big moon. The ground under one lights up while it works, and turns orange when it needs your answer or has a new reply. Click a face to go there.

Write what should get done at the bottom, and pick who does it. **Add** (Enter) keeps it as a card for later. **Start now** (Ctrl+Enter, or ⌘+Enter on a Mac) starts it.

Drag a list by its title to move it. The button at the top right hides any part, and brings it back.

### Every agent that's running

![Waiting for you and Working now, side by side. Under each thread are its agents: subagents of subagents, most of a swarm, the steps of a workflow, one in the cloud and a goal](media/agents.webp)

**Working now** lists everything under what started it: subagents and the ones they started, up to a whole swarm, the agents of a workflow, agents in the cloud, a goal, the next round of a loop, a pull request it's watching, and the commands it waits for. Each agent shows its title, which AI it is and how long it has been going.

A filled dot is running, a ring waits its turn, and a round arrow is a goal or a loop. When one needs your answer, its dot turns orange and the whole row moves to **Waiting for you**. The same goes for one that should be working but has given no sign of life for 20 minutes. It says **Silent for 25m**, so you don't have to check on anything. What doesn't fit shares one row of dots. Click it to see them all. The cards on the board and the map show the same agents.

An agent in the cloud has no thread in T3 Code, so an agent here has to wait for it. [The skill](#let-an-agent-set-it-up) teaches yours to do that with Claude Code, Codex, Cursor, Devin and Jules. Click the row to open its session.

T3 Code reports background work, the cloud included, only after the agent that started it has stopped to wait. It doesn't report loops that run on a fixed interval, so those don't show.

### Open what they're building

![A thread about a tide chart on the left, and the page it's building open on the right](media/pages.webp)

When a thread has a page running, its address shows under the limits. Click it, and the page opens beside that thread. In the desktop app, **Annotate preview** above the page is T3 Code's own way to point at something and say what to change.

### Hand work over by dragging it

![A thread was dropped on docs, one of four agents standing on the moon. A note asks whether docs should take over the work too](media/handover.webp)

The sidebar draws your moons as a tree. The one that passes work on is at the top, or else the first in your order, and dotted lines branch down to the others. A dot runs along the branch while a moon works. When you have something to do, the branch turns orange, moves up and says what, such as **Allow** or **Answer**. Press that to go straight there. Press a moon's name to open it and the threads it started.

Agents you keep around are called moons. Each has a name, a face, a job and its own threads. Drag a thread onto a moon, from the sidebar, the cockpit or the **Work** panel beside a chat (in a window at least 1,360 pixels wide), and it moves under that moon. A note then asks whether the moon should take over the work too. Press **Hand over** in it, and the moon reads the thread and carries on. The note leaves after ten seconds, and nothing runs until you press it.

You can start from a chief of staff, a bug fixer, a reviewer or a changelog writer. Moons can give each other work, and run on a schedule.

The chief of staff only passes work on. You ask for three things in one message, it starts three threads, and you can write to it again right away. Their replies come straight to you. For any other moon that should work like this, switch on **Its threads answer me directly** when you make or edit it.

### Move a card, and the work moves

![The board: five columns from Up next to Done, with a card on its way to Working](media/board.webp)

| Drop a card on | What happens |
| --- | --- |
| **Working** | The agent starts, or carries on where it stopped |
| **Paused** | The agent stops |
| **Done** | The thread is settled |

While you hold a card, each column that can take it says what will happen, and the others fade. Work that's running can only be paused, and a question goes on when you answer it in its thread.

Cards you wrote wait in **Up next**. Questions and new replies come to **Your turn** by themselves. A moon reads the replies in its own threads, so those don't, unless they answer you directly.

### See who works for whom

![The map: a chief on top, five moons under it, and the threads each one is working on](media/map.webp)

**Map** is the third view of the cockpit. What waits for you is orange, and so is the line that leads to it.

### Know how much is left

| The moon is the context meter | A bigger dot thinks harder |
| --- | --- |
| ![The moon going from full to a thin crescent as the context goes from 12% to 91%](media/meter.webp) | ![Picking a reasoning level from five dots of growing size](media/effort.webp) |

This moon isn't an agent. It's the real one, drawn from NASA's maps, full at 0% and almost gone at 92%. Your limits, CPU, memory and disk are on the same card. No card? Open the thread details (top right), right-click the box, and pick what to show.

### The same thread, before and after

| T3 Code | Dot Moon |
| --- | --- |
| ![A thread in T3 Code as it comes](media/before.webp) | ![The same thread with Dot Moon](media/after.webp) |

Replies, and the messages an agent sends while it works, are 16px instead of 14px, with more room between the lines.

The ground behind the message box is the moon too. Night moves over it from the right as the context fills. The light behind it rises while the agent works, and turns orange when the agent waits for you. The stars stay beside the text, and the ground fades out toward the edges. There is a light one too.

![The cockpit in light mode](media/light.webp)

### On your phone

<img src="media/phone.webp" width="520" alt="Two threads on a phone. One waits for an approval, with an orange light over the ground. The other has finished">

Open T3 Code in your phone's browser and the theme is there too. The light turns orange when an agent needs you. Moons and the cockpit stay in the desktop app.

### Let an agent set it up

Add a project to T3 Code first. Until you have your first moon, the cockpit shows a button, **Set it all up for me**. It writes the request, and **Start now** sends it. The agent looks at your threads, makes moons that fit your work, and writes cards for what's unfinished.

To have your agents know Dot Moon from then on, add the skill. It needs Node 22.20 or newer.

```sh
npx skills add 404-nan/t3-dot-moon -g
```

Then ask in any thread: "What needs me?", "Keep an agent for reviews", "Do these cards tonight".

## Before you install

- **It can do what T3 Code can do.** A custom front end can read your threads and run commands, this one too. The code is in [`app`](app), and [GitHub builds every release from it](.github/workflows/release.yml). To check that, run `gh attestation verify dot-moon.tgz -R 404-nan/t3-dot-moon` on the file from [the release](https://github.com/404-nan/t3-dot-moon/releases/latest).
- **Nothing is compiled on your computer.** The line downloads a finished build, and writes to `~/dot-moon` and T3 Code's themes folder.
- **It is made for T3 Code 0.1.17.** The app updates by itself. This front end doesn't, until you run the install line again. If something breaks after an update, [go back to the bundled front end](#go-back-or-remove-it) first. If that fixes it, [open an issue here](https://github.com/404-nan/t3-dot-moon/issues), not with T3 Code.
- **Moons and the cockpit are only in the desktop app.** In a browser, on a phone too, you get the theme. The native mobile app can't show it. I checked the phone size in Chrome, not on a real iPhone.
- **Your theme stays yours.** Dot Moon puts its theme on once per device, and only over T3 Code's own look. If you picked another one, Dot Moon is in **Settings → Appearance**.
- The pictures show a demo project with sample numbers.

## Go back, or remove it

1. In **Settings → Appearance**, pick **T3 Code**.
2. With Settings still open, choose **View → Restore Bundled Frontend**. From the cockpit you'd land on "Page not found", because the bundled one has no such page.

Your threads stay, moons too: they are ordinary threads. To delete the files as well, on macOS and Linux:

```sh
rm -rf ~/dot-moon ~/.t3/userdata/themes/dot-moon.*
```

In PowerShell:

```powershell
Remove-Item -Recurse -Force "$HOME\dot-moon", "$HOME\.t3\userdata\themes\dot-moon.*"
```

## Other ways to install

Let an agent run the line. Paste this into a T3 Code thread:

```text
Read https://raw.githubusercontent.com/404-nan/t3-dot-moon/main/install.sh
(install.ps1 on Windows) and tell me in a few lines what it changes on this
computer. If nothing in it worries you, run it, then show me the path and the
steps it printed.
```

Already use [t3extensions](https://t3extensions.com)? This installs the same front end in the desktop app, and lets you update and roll back. It needs Node 18 or newer.

```sh
npx t3extensions install @404-nan/dot-moon
```

## Use it in your language

Dot Moon follows the language you picked in T3 Code: English, Deutsch, Español, Français, 日本語, 한국어, Polski, Português (Brasil), Русский, Svenska or 中文（简体）.

An AI wrote the translations. If a line sounds wrong, fix it in [`app/i18n`](app/i18n) or [tell me](https://github.com/404-nan/t3-dot-moon/issues).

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

Then pick **Dot Moon** in **Settings → Appearance**. If it isn't there, reopen T3 Code.

</details>

<details>
<summary><b>Change it or build it yourself</b></summary>

**The front end.** `app/captains` is the sidebar, the cockpit and the faces, and `app/i18n` has the translations. `app/build.sh` gets T3 Code's source, adds them, and writes the result to `.build/`. It needs git, node and [Vite+](https://viteplus.dev/guide/).

```sh
app/build.sh 0.1.17
```

**The theme.** `src/theme.css` is the look, `src/moon.webp` is the picture, and the colors are in `build.py`.

```sh
python3 build.py && cp dist/dot-moon.* ~/.t3/userdata/themes/
```

**The ground, the moon and the sky.** The scripts in `art/` draw them. They need Node 22.13 or later, numpy, scipy and pillow, and these files in `art/`:

- [`c_w_5760_h_2880_fit_clip.jpg`](https://assets.science.nasa.gov/dynamicimage/assets/science/cds/svs/a000000/a004700/a004720/lroc_color_poles_8k.tif?w=5760&h=2880&fit=clip) (moon color)
- [`h_w_5760_h_2880_fit_clip.jpg`](https://assets.science.nasa.gov/dynamicimage/assets/science/cds/svs/a000000/a004700/a004720/ldem_16_uint.tif?w=5760&h=2880&fit=clip) (moon height)
- [`mw4k.jpg`](https://svs.gsfc.nasa.gov/vis/a000000/a004800/a004851/milkyway_2020_4k_print.jpg) (Milky Way)
- [`bsc5.gz`](http://tdc-www.harvard.edu/catalogs/bsc5.dat.gz) (stars)

Run `python3 sheet.py` there to write `src/moon.webp`. It draws the ground with the cockpit's own code (`app/captains/horizon.ts`), so the two match. To stand somewhere else on the moon, `python3 ground.py` cuts that ground out of NASA's maps.

Two things I learned. Leave the font alone: Noto Sans JP at 14px made kanji blurry on Windows at 100% scale. And move the night in 10 steps, not 100: more made every streamed character slower to draw.

</details>

## Credits

- **[Captains](https://github.com/SoulSniper-V2/captains)** by SoulSniper-V2 (MIT). The agents in the sidebar, the dragging, the routines and the calendar come from there. Dot Moon calls them moons, and adds the cockpit, the **Hand over** button, new faces, the moon and the translations.
- **[T3 Code](https://github.com/pingdotgg/t3code)** by T3 Tools Inc. (MIT). This is their front end with these changes on top.
- Moon and Milky Way: NASA's Scientific Visualization Studio, [CGI Moon Kit](https://svs.gsfc.nasa.gov/4720) and [Deep Star Maps 2020](https://svs.gsfc.nasa.gov/4851)
- Stars: Yale Bright Star Catalogue, 5th Revised Ed.
- Numbers: [Doto](https://github.com/oliverlalan/Doto), [SIL Open Font License 1.1](art/OFL-Doto.txt)
- The one-column model picker was inspired by [t3-clawd](https://github.com/rohit3a/t3-clawd). No code was copied.

[MIT](LICENSE). Not affiliated with T3 Tools or NASA. The license covers the code, not T3 Code's name or logo.
