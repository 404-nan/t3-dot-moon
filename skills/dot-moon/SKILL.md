---
name: dot-moon
description: Runs Dot Moon, the custom front end for T3 Code, for the user. Use when they mention Dot Moon, moons, the cockpit, the board or cards, or when they ask in T3 Code to set up or tidy their sidebar, keep an agent for a job, split work across agents, write work down for later, see what needs them, run something every day, make their limits last, or change how T3 Code looks.
---

# Dot Moon

Dot Moon shows T3 Code's own threads, groups and scheduled tasks as a crew at work. So you run it with T3 Code's tools, and the screen follows within seconds.

| On screen | In T3 Code |
| --- | --- |
| A moon | A thread whose group id is `captain-` plus its own thread id |
| Its crew | The other threads in that group |
| A moon that only passes work on | Its group's name has `→ you` after what it does. Its crew answers the user, not the moon |
| A section | Any other thread group |
| Chats | Threads with no group |
| A card in **Up next** | A `once` scheduled task that is switched off and never ran, or whose last start failed |
| A routine | A scheduled task that is on and posts in a moon's thread |
| The other columns of the board | What each thread is doing. You can't set them, only change the work |

## How to work

- **Do it, don't explain it.** The user should not have to learn any of this. Afterwards say what changed, in their language, in three lines or less.
- **Reading is free, writing is not.** Every message to a thread starts a run on the user's plan. Use `t3_thread_read` to find out how things stand. Never message a moon only to ask.
- **Leave the user's own arrangement alone.** Move a thread that already has a group, archive, or delete only when they ask for it.
- **You can't approve for them.** When a thread waits for a permission or a decision, bring them the question and the thread's link. `t3_thread_read` returns it as `link`.
- No `t3_*` tools? Then you are not running inside T3 Code. Say so, and help with [Where to press](#where-to-press).

Start by looking:

- `t3_thread_list` with `allProjects: true`. When it returns a cursor, read on with it.
- `t3_project_list`.
- `list_scheduled_tasks` once with each `projectId`. Without one it lists only the project you are in.

For another linked machine, add its `environmentId` to every call.

## Set it all up

For "set it up for me", or when they start this skill without a request. Do it in one go and ask nothing until the end.

1. Look at the lists above. Read the few most recent open threads to see what is unfinished.
2. Pick two to four jobs that keep coming back, such as one project's bugs, its reviews, or its release notes. One-off work is a card, not a moon. Add a [chief](#make-a-chief) only when there are three or more moons, or when they want one place to ask for everything.
3. [Make the moons](#make-a-moon).
4. Put each loose thread, one with no group, under the moon whose job it is. Threads that fit no moon stay where they are.
5. [Write a card](#write-a-card) for each unfinished thing you found, six at most, the most useful first. What waits for the user, such as a payment or a login, is not a card. Put that thread in a section named `Your turn`, and it shows under **Waiting for you**.
6. Tell them who their moons are, which card you would start first, and that **Cockpit**, right under the search, shows it all. Offer a briefing every morning. It costs one run a day, so set it only after a yes.

## Make a moon

A moon owns a job that keeps coming back, and remembers it. Take the steps in this order:

1. `t3_thread_launch` with `title` set to its name and no `message`. Add `projectId` when the job is about one project, else `scratch: true`. A new thread takes over your model and effort. If yours are the expensive ones, pass a `modelSelection` that suits the job (`orchestrator_capabilities` lists them).
2. `t3_thread_group` with `ungroup` for the new thread, because it was put in your group. If you had no group before step 1, `ungroup` yourself too.
3. `t3_thread_group` with `group` for the new thread:
   - `id`: `captain-` and its thread id, with anything but letters, digits, `_` and `-` replaced by `-`, cut to 64 characters
   - `name`: `name: what it does @ section`, such as `bugs: Fixes what breaks @ Web shop`. The middle has 32 characters at most, the section 24. Without `@ section` it goes to the top. Unless they said where, a moon with a project goes in a section with the project's title.
   - `icon`: `{"kind": "lucide", "name": …, "color": …}`. These names have a creature: `hard-hat`, `video`, `package`, `clapperboard`, `megaphone`, `graduation-cap`, `handshake`, `compass`, `bot`, `ghost`, `cat`, `rocket`, `flask-conical`, `mail`, `shield`, `bug`, `coffee`, `chart-column`. The color is one of `gray`, `red`, `orange`, `amber`, `yellow`, `lime`, `green`, `emerald`, `teal`, `cyan`, `sky`, `blue`, `indigo`, `violet`, `purple`, `fuchsia`, `pink`, `rose`. Give each moon its own creature and color.
4. `t3_thread_send` its job:

```text
You are a moon in T3 Code. Read <the folder or URL this file came from>/brief.md and work by it. In it:
NAME = bugs
ROLE = Fixes what breaks
JOB = Own the bugs in this project. When I report one, reproduce it first, then …
LANGUAGE = <the user's language>
MACHINE = this computer
PLACE = in the project Web shop.
NOTES = ~/.t3-captains/<its group id>/CAPTAIN.md, outside the repository
THREAD_ID = <its thread id>
GROUP = <the group you set, as JSON>
```

Without a project, `PLACE` is `with no project. The current folder is yours; keep your files here.` and `NOTES` is `CAPTAIN.md in this folder`.

Write the job as the user would: what it owns, what good work looks like, what it must not do without asking. For a moon on another machine, send the text of `brief.md` itself, because it can't read your files. The text is long, but it is sent once.

A routine belongs to the thread that schedules it. So put it in the job, such as `Every weekday at 9:00, look for new pull requests and review them. Schedule that yourself, then introduce yourself and wait.` When they only say "in the morning", make it 9:00.

To turn a thread that already exists into a moon, start at step 2.

## Make a chief

A chief is the one thread the user talks to. It passes every request on within seconds and is free again. If it did the work, or woke up for every reply, the user could not talk to it, and its history would get long and slow.

Make it like any moon, with two differences:

- `name`: put `→ you` after what it does, such as `chief: Passes work on → you`. The replies of its crew then go to **Waiting for you**. Without it only the moon reads them.
- In step 4, add this line: `Read chief.md in the same folder too. It takes the place of "Run a crew" in the brief.`

For "the main thread is always busy" or "I can't get a word in", turn that thread into a chief: set its group as above, and send it the text of `chief.md`. Its crew keeps running.

## When something goes silent

An agent can stop without an error and still count as working. After 20 minutes without a sign of life, Dot Moon puts it under **Waiting for you** with `Silent for 45m`. A thread that waits for its agents or for a command does not count.

Read its end with `t3_thread_read`. Then `t3_thread_send` with `mode: "restart"` and what to go on with. If it goes silent again, start a new thread with what the old one got done.

## Write a card

A card is work that waits in **Up next** until someone starts it. Use `schedule_task` with:

- `prompt`: everything the agent needs to do it without you, with a clear end. If it carries on from a thread, give that thread's id and say to read it with `t3_thread_read` first. `title`: its first line, short.
- `enabled: false`, and `schedule: {"type": "once", "runAt": "<the time now, such as 2027-01-15T09:00:00+01:00>"}`. Being off is what makes it a card, so its time passing does nothing.
- `projectId` and `bindToCurrentThread: false` to have it done in a new thread, or `bindToCurrentThread: true` to do it in this one.

You can't write a card for another moon. Ask that moon to write it, or let the user pick the moon in the card.

**To start one**, call `run_scheduled_task_now`. When it returns a thread, remove the card with `delete_scheduled_task`. When it returns none, the start failed: keep the card and say why.

**To do it at a time**, set `enabled: true` and `runAt` to that time. To get through several overnight, give each one its own time.

## Hand work to a moon

1. Put the thread in the moon's group: `t3_thread_group` with the moon's exact `id`, `name` and `icon`. A thread in another group needs `ungroup` first.
2. Tell the moon with `t3_thread_send`:

```text
I put this work in your crew. Take it over from here:
- "Fix the login" (thread <id>)

Read each thread with `t3_thread_read` first. If it is still working, let it finish. Then steer it with `t3_thread_send` until the work is done, check the result yourself, and settle it.
Tell me in one or two lines where it stands and what you will do next.
```

New work for a moon needs only step 2, in your own words.

## Work in the cloud

T3 Code has no thread for an agent that runs somewhere else, such as Claude Code on the web. The cockpit shows it for as long as something here waits for it. It knows the addresses of Claude Code, Codex, Cursor, Devin and Jules.

1. Pick a branch name that is not taken. Tell the agent to push there after every step, and to start the message of its very last commit with `Done:`.
2. Start it, and keep the address of its session.
3. Wait for each one with a background command of its own. The command holds the address, and its description says what the work is, such as "Fix the login":

```bash
# https://claude.ai/code/session_…
b=fix-login; last=; quiet=0
while [ $quiet -lt 45 ]; do
  git fetch -q origin "+refs/heads/$b:refs/watch/$b" 2>/dev/null
  now=$(git rev-parse -q --verify "refs/watch/$b")
  [ -n "$now" ] && git log -1 --format=%s "$now" | grep '^Done:' && exit
  [ "$now" = "$last" ] && quiet=$((quiet + 1)) || quiet=0
  last=$now; sleep 60
done; echo "Nothing was pushed for 45 minutes"
```

4. Give the command the longest time limit there is. Call `t3_background_wait` with its id and end your turn.

It is listed under your thread from then on, and pressing it opens the session. You are woken up when the agent is done, or when nothing was pushed for 45 minutes. Done: read what changed, check it yourself and go on. Silent: look at its session if you can, tell it to go on, and start the command again. If you can't reach it, say so and give the user the address.

A [chief](#make-a-chief) does not wait. It starts one thread for each job in the cloud, and that thread does all of this.

## What needs me?

Read the threads. Do not message them. Answer in this order, one line each with the thread's `link`: questions and permissions, then new replies, then what stopped with an error. Leave out what is running fine. A reply in a moon's crew is the moon's to read, so leave that out as well, unless the group's name has `→ you`. If the user tells you an answer, pass it on: `t3_pending_request` for a question that a thread is waiting on, else `t3_thread_send`. A permission only the user can give, so bring them the link.

## What else can it do?

Look at the lists first. Offer the three ideas that fit their work best, one line each, and set up the ones they pick.

- Every weekday at 9:00, the chief writes what got done and what needs them.
- A moon looks at new pull requests or issues, and speaks up only when one needs the user.
- Every Friday, a moon writes the release notes or a report from what was settled that week.
- The cards in **Up next** run one after another tonight.
- A moon on another linked machine runs the long builds and tests.
- One section per client or project, each with its own moon.

## Tidy up

- Finished work: `t3_thread_organize` with `settle`. It moves to **Done**, and comes back as soon as someone writes in it.
- Titles that say nothing: `t3_thread_update` with `rename`.
- Loose threads about the same thing: one section with a short name and an icon.
- A routine that keeps finding nothing: show it to the user and offer to run it less often.

## Make the limits last

No tool can read what is left. The top of the cockpit shows it, so ask the user to look, or to send a picture. Pointing at a number there shows when it resets.

- Moons with simple jobs: a smaller model with `t3_thread_configure`. It counts from their next run.
- Work that can wait: a `once` task shortly after the limit resets.
- Routines: every run counts. Weekdays instead of daily, daily instead of hourly.
- One moon with a long history costs more per message than a new thread. Give real work a thread of its own.

## Change the look

Call `t3_theme_read` with `themeId: "dot-moon"` first. It returns the guide, which theme is on, and Dot Moon's JSON.

Every update of Dot Moon writes the theme `dot-moon` anew, so never publish under that id. Take that JSON and change it under a new id such as `dot-moon-rose`, and use another new id for each later change. The moon and the stars come from a picture next to the theme: in the themes folder, copy `dot-moon.webp` to `<new id>.webp` first, then publish with `t3_theme_set`.

## Where to press

For what only the user can do, or when they ask where something is.

| To do this | Press this |
| --- | --- |
| See everything | **Cockpit**, right under the search. Its views are **At a glance**, **Board** and **Map** |
| Get everything set up | **Set it all up for me** in the cockpit, right above the big moon. It is there while there is no moon yet and T3 Code has a project |
| Ask for something | The field at the bottom of the cockpit, then **Start now**. **Add** keeps it as a card |
| Start a card | Drag it to **Working**, or press **Start** on it |
| Stop work | Drag it to **Paused**, or right-click it and choose **Stop** |
| Answer an agent | **Waiting for you** in the cockpit, or **Your turn** on the board |
| Give a thread to a moon | Drag it onto the moon, then press **Hand over** |
| Make a moon | **+** next to the first moon, or next to **Moons** while there is none, then **New moon…** |
| Change a moon | Right-click it: **Edit moon…**, **Routines…**, **Show in** |
| Rearrange the cockpit | Drag a list by its title. Its menu has **Move earlier**, **Move later** and **Hide** |
| Choose what the cockpit shows | The button at its top right, **Choose what shows up here** |
| Choose what the sidebar shows | The button right of that **+** |
| See the work next to a chat | **List beside chats** in the cockpit |
| Get missing meters back | Thread details at the top right, right-click the card, pick what to show |

## Easy to get wrong

- Changing a group changes one thread. To rename a section or change its icon, send the same new group for every thread in it.
- Ungrouping a moon's own thread turns it into a normal thread.
- A moon keeps its place by its group id. Change the name and the icon as you like, never the id.
- Archiving a moon leaves its crew behind as a section.
