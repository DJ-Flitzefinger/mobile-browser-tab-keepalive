# Mobile Browser Tab KeepAlive

**Version 1.0.0** · Userscript for mobile browsers · No root required

Does your browser reload tabs when you switch back from another app? Mobile Browser Tab KeepAlive uses a small media stream in one YouTube or Vimeo tab to help the browser stay active in the background. You can start with the default settings.

**KeepAlive is experimental.** Some phones aggressively stop background apps to save battery or free memory. KeepAlive tries to influence how the phone’s firmware treats the browser by playing a tiny hidden video, registering a media session and, optionally, playing a very quiet audio loop. It makes no changes to the firmware. You may see fewer reloads on one phone and no improvement on another.

This is the successor to [MIUI Browser Tab KeepAlive][previous-project], which is now deprecated. The earlier project focused on Xiaomi phones. The new name reflects that the same approach can work on other Android devices too.

> **Upgrading from MIUI Browser Tab KeepAlive?** Disable it in Tampermonkey before installing the new script. Both can run on the same page. [How to switch](#coming-from-miui-browser-tab-keepalive)

**Filling out a form? Save a draft before switching apps.** Even if the browser stays open, it can discard a single tab. None of these scripts saves or recovers text you enter in a form. The recovery script below restores playback positions on YouTube only.

## Quick Start

Install [Tampermonkey](https://addons.mozilla.org/firefox/addon/tampermonkey/) in your mobile browser, then install [Mobile Browser Tab KeepAlive from Greasy Fork][gf-keepalive]. [View the source][keepalive-file]

KeepAlive works on its own. For the best chance of keeping videos playing and picking up where you left off on YouTube, we recommend **installing both optional helpers and using [Profile 2](#profile-2)**.

- **YouTube Resume After Reload** saves your place in the tab’s URL. If YouTube reloads with that URL intact, it can restore your playback position. [Install from Greasy Fork][gf-resume] · [GitHub repository][gh-resume]
- **Mobile Browser Background Video** helps supported sites keep playing audio or video when you switch tabs or apps. [Install from Greasy Fork][gf-background] · [Guide][background-guide] · [Source][background-source]

**Start KeepAlive**

1. Open YouTube or Vimeo. Reload any tabs that were already open on either site.
2. In one tab, **play a video briefly, then pause it**.
3. For **Profile 2**, hold the circle in the bottom-right corner for about half a second until the lock turns red. This adds a very quiet audio loop that may help keep the browser active.

A short tap on the circle starts **Profile 1** (white lock, no audio loop). Tap either lock to switch KeepAlive off. Results vary by device, and tabs can still reload.

---

## Table of Contents

- [How It Works](#how-it-works)
- [Optional Helper Scripts](#optional-helper-scripts)
- [Requirements](#requirements)
- [Installation](#installation)
- [Coming from MIUI Browser Tab KeepAlive](#coming-from-miui-browser-tab-keepalive)
- [Using KeepAlive](#using-keepalive)
  - [The Master Tab](#the-master-tab)
  - [Switching On](#switching-on)
  - [Switching Off](#switching-off)
  - [Profile 2](#profile-2)
  - [Moving KeepAlive to Another Tab](#moving-keepalive-to-another-tab)
  - [After a Page Reload](#after-a-page-reload)
  - [What the Button Shows](#what-the-button-shows)
- [Troubleshooting](#troubleshooting)
- [Limitations](#limitations)
- [Settings for Experimenting](#settings-for-experimenting)
- [Tested Devices](#tested-devices)
- [Feedback](#feedback)
- [Development](#development)
- [License](#license)
- [Support](#support)

---

## How It Works

When Android stops a background browser process, or the browser discards an individual tab, returning to that tab triggers a full reload. Unsaved forms, scroll positions and video positions can be lost. This happens even while the browser itself still appears to be open.

Choose one YouTube or Vimeo tab as the **master tab**. Profile 1 plays a muted video generated from a small canvas and registers a media session with the browser. Profile 2 adds a quiet audio loop. Android may give a browser with an active media session more time in the background. The result depends on the firmware, browser, available memory and battery settings.

The script runs in supported player tabs. Another tab, such as a form, could benefit indirectly if the browser stays alive. KeepAlive cannot tell the browser which tabs to retain, read the contents of an unrelated form or restore a discarded page.

## Optional Helper Scripts

- **[YouTube Resume After Reload][gf-resume]** saves the video position in the tab’s URL. If YouTube reloads with that URL intact, the script can seek back to the saved point. You can use it without KeepAlive. It does not restore Vimeo positions, form entries or the state of other websites.
- **[Mobile Browser Background Video][gf-background]** helps supported players continue playback when a page becomes hidden. While a supported page plays audible media, KeepAlive’s Profile 2 pauses its own audio and tries to resume when that playback stops. See the [Background Video guide][background-guide] for supported sites and settings.

## Requirements

- A mobile browser that can run [Tampermonkey](https://www.tampermonkey.net/).
- A tab with YouTube or Vimeo, opened directly. KeepAlive shows its button on `youtube.com`, `youtu.be`, `vimeo.com` and their subdomains, including `m.youtube.com`. An embedded player on another site does not show the button.

KeepAlive targets Firefox for Android. It is not tied to a device brand. Other browsers and platforms that run Tampermonkey may work, but they are untested. That includes Firefox derivatives, Edge, Yandex Browser, Kiwi Browser, Lemur Browser and browsers on iOS.

## Installation

1. Install Tampermonkey from your browser’s extension store.
2. If you have the [previous script][previous-project], disable it in Tampermonkey.
3. Open [Mobile Browser Tab KeepAlive on Greasy Fork][gf-keepalive] and choose **Install this script**. Check the name and version **1.0.0** in Tampermonkey, then confirm the installation.
4. Reload open YouTube and Vimeo tabs. Look for the circle in the bottom-right corner.

## Coming from MIUI Browser Tab KeepAlive

Version 3.2.0 is the final version under the old name. The [previous repository][previous-project] holds the project history. The new series starts at 1.0.0 with the same two KeepAlive profiles. Tampermonkey treats it as a separate script, so switching requires a manual installation.

1. Save any custom settings and disable MIUI Browser Tab KeepAlive in Tampermonkey.
2. Install [Mobile Browser Tab KeepAlive][gf-keepalive].
3. Reload all open YouTube and Vimeo tabs and switch KeepAlive on in one tab.
4. Once the new script works, you can remove the disabled copy.

Settings do not transfer automatically. If you customized the old script, reapply your changes in the new one.

---

## Using KeepAlive

### The Master Tab

One tab runs KeepAlive for the whole browser. This is the master tab. You can dedicate a tab to this role and leave its video paused. Other YouTube and Vimeo tabs show a dashed circle while the master tab is alive.

### Switching On

1. Open a supported page and wait for the circle to appear.
2. Play the page video for a moment, then pause it.
3. Tap the circle. A white lock shows that KeepAlive is on.
4. Check Android’s media card in the notification area. It should switch from the video title to **KeepAlive Profil 1**. The spelling follows the script.

Step 2 gives the browser a reason to show its media card, and KeepAlive then takes that card over. Always do it first. The handover between the page’s player and KeepAlive works more reliably that way. On the test device, tabs stayed alive reliably only while the card was shown.

If the lock appears with an amber border and dot, touch the page anywhere outside the lock. See [What the Button Shows](#what-the-button-shows).

### Switching Off

Tap the lock in the master tab. An empty circle means KeepAlive is off.

Closing the master tab also stops KeepAlive. No other tab takes over. The dashed circle in other tabs clears within about two minutes.

### Profile 2

Profile 2 runs the same silent video as Profile 1 and adds a very quiet audio loop. It may help if tabs still reload with Profile 1 or flash black for a moment when you return.

Hold the circle or the white lock still for about half a second until the lock turns red. To return to Profile 1, tap the red lock to stop, then tap the empty circle.

Things to know about Profile 2:

- It pauses its audio while a player with sound runs in any supported tab, and resumes afterwards.
- It can interfere with other apps that play audio.
- Android’s media card can show a progress bar that runs for 4 seconds and then stays at the end. That is the length of the audio loop. The loop keeps repeating.

### Moving KeepAlive to Another Tab

Open another supported tab. It shows a dashed circle. Tap the circle for Profile 1 or hold it for Profile 2. The previous master tab stops when it receives the update.

### After a Page Reload

After a reload the master tab recognizes itself and starts again. The browser may block that start until you touch the page. The lock then appears with an amber border and dot. Touch the page anywhere outside the lock. A tap on the lock itself switches KeepAlive off.

A reload starts a new page, and Android’s media card may disappear. Play and pause the page video again to bring it back.

### What the Button Shows

| Appearance | Meaning |
| --- | --- |
| Empty circle | KeepAlive is off in this tab and no live master tab is known. |
| Dashed circle with a dimmed lock | KeepAlive runs in another tab. Tap or hold to move it to this tab. |
| White lock | Profile 1 is active in this tab. |
| Red lock | Profile 2 is active in this tab. |
| Amber border and dot | Something is missing. Playback is blocked or has failed, or coordination between tabs is disturbed. A lock may still be visible. |

The button describes KeepAlive’s own streams. It does not show whether Android displays the media card, so check the card yourself. The button’s tooltip and screen reader label are in German. You can also toggle KeepAlive with Enter or Space when the button has keyboard focus.

---

## Troubleshooting

| Symptom | What to try |
| --- | --- |
| No circle | Check Tampermonkey’s permissions, open the site directly and reload. Make sure only one copy of the script is installed. |
| Amber border or dot | Touch the page anywhere outside the lock. After a reload the browser may block playback until then. If the warning stays, check that Tampermonkey can use script storage. KeepAlive keeps working in this tab in the meantime. |
| No Android media card | Play the page video for a moment and pause it, then switch KeepAlive on. Also check the browser’s media and notification settings. |
| The media card shows a 4-second progress bar that stops | This is the audio loop of Profile 2. The loop keeps repeating. |
| Dashed circle remains after the master tab was closed | Wait about two minutes. No tab takes over automatically, so switch KeepAlive on again where you want it. |
| Two circles or overlapping controls | Disable MIUI Browser Tab KeepAlive in Tampermonkey and reload all YouTube and Vimeo tabs. |
| Moving KeepAlive to another tab seems delayed | Bring both tabs to the foreground in turn and wait a few seconds. |
| Tabs flash black for a moment when you return | A brief black screen can occur when the browser rebuilds graphics. Check whether the page reloaded and try Profile 2. |
| Tabs still reload | Try Profile 2. Review the browser’s battery settings and the [device-specific guidance](https://dontkillmyapp.com/). For YouTube playback only, try [YouTube Resume After Reload][gf-resume]. |

## Limitations

- KeepAlive has no form backup or page recovery feature. Use the site’s own save or draft option for important work.
- Android can stop the browser, and the browser can discard individual tabs. A visible lock or media card cannot guarantee that a tab survives.
- The button cannot detect whether Android displays the media card.
- KeepAlive notices players in supported tabs. It cannot detect playback in a separate Android app or control the system’s audio focus. If another app takes over audio, Android’s media card can change and the browser may lose any benefit from the session.
- A browser may delay background timers or block playback. After a page reload the automatic restart may wait for your first touch.
- Profile 2 uses an audio element at very low volume. The loop may be audible on some devices.

---

## Settings for Experimenting

Start with the defaults. If tabs still reload, change one setting at a time and compare the results on your device.

Open **Mobile Browser Tab KeepAlive** in Tampermonkey’s editor. The `PROFILE_1`, `PROFILE_2` and `GENERAL_SETTINGS` objects are near the top. Edit a value, save the script and reload the affected tabs. Keep at least one stream enabled in each profile. A script update replaces your changes.

Tampermonkey’s editor may show warning triangles next to some settings. They are style hints about the spaces before the aligned comments and do not affect the script.

Times ending in `Ms` are in milliseconds. The two profiles share the same defaults except for `AudioKeepAlive`.

### Video

| Setting | Profile 1 | Profile 2 | Purpose |
| --- | --- | --- | --- |
| `VideoKeepAlive` | `true` | `true` | Play the hidden canvas stream. |
| `CanvasStreamFps` | `0.2` | `0.2` | Requested capture rate in frames per second, limited to 0.01–60. |

The helper video is always muted. The canvas stream has no audio track.

### Audio

| Setting | Profile 1 | Profile 2 | Purpose |
| --- | --- | --- | --- |
| `AudioKeepAlive` | `false` | `true` | Play the generated audio loop alongside the video. |
| `AudioFrequencyHz` | `8` | `8` | Requested tone frequency. The loop uses whole cycles to reduce clicks. |
| `AudioPcmAmplitude` | `8192` | `8192` | Peak sample amplitude from 1 to 32767. |
| `AudioVolume` | `0.00025` | `0.00025` | Output volume, limited to 0.000001–1. |
| `AudioSampleRate` | `8000` | `8000` | Samples per second, limited to 4000–48000. |
| `AudioLoopDurationSeconds` | `4` | `4` | Loop length in seconds, limited to 4–30. Firefox ignores media shorter than 3 seconds for its media controls. |
| `AudioYieldToExternalPause` | `false` | `false` | With `false`, restart the audio after the system or another app pauses it. With `true`, leave it paused until you return to the tab or touch the lock. |

### Media session and recovery

| Setting | Profile 1 | Profile 2 | Purpose |
| --- | --- | --- | --- |
| `MediaSession` | `true` | `true` | Publish the profile and site to the browser’s media controls. |
| `MediaSessionReclaim` | `true` | `true` | Restart the streams with a short pause and play when reclaiming the session, and run the scheduled attempts below. With `false`, KeepAlive makes a single attempt without that pulse when the last player stops. |
| `MediaSessionReclaimDelayMs` | `250` | `250` | First scheduled attempt after the immediate one when the last player stops. |
| `MediaSessionReclaimRetryMs` | `1500` | `1500` | Second scheduled attempt, measured from the same event. |
| `MediaSessionReclaimFinalRetryMs` | `5000` | `5000` | Last scheduled attempt, measured from the same event. |
| `RetryWatchdog` | `true` | `true` | Check the streams at regular intervals and retry unexpected stops. The progress watchdog needs this setting too. |
| `RetryDelayMs` | `1200` | `1200` | Delay before the first retry after an interruption. It doubles with each further failure. |
| `RetryMaxDelayMs` | `30000` | `30000` | Upper limit for the retry delay. |
| `RetryIntervalMs` | `5000` | `5000` | Interval between watchdog checks. |
| `ProgressWatchdog` | `true` | `true` | Replace a stream whose playback position no longer advances. |
| `ProgressStallTicks` | `3` | `3` | Watchdog checks without progress before a replacement, limited to 2–20. |

### General

| Setting | Default | Purpose |
| --- | --- | --- |
| `LongPressMs` | `550` | Time to hold the button for Profile 2. |
| `MoveLimitPx` | `14` | Allowed finger movement during a press. |
| `CoordinationPollIntervalMs` | `5000` | How often a tab rechecks which tab is the master. |
| `CoordinationRetryMaxMs` | `60000` | Longest wait between attempts to reach script storage while it fails. |
| `RealMediaHeartbeatIntervalMs` | `4000` | How often a tab repeats its report of ongoing page playback. |
| `RealMediaStaleAfterMs` | `12000` | Expire old reports after at least twice the heartbeat interval. |
| `IgnoreMutedRealMedia` | `true` | Muted page players do not pause Profile 2’s audio. |
| `OwnerHeartbeatIntervalMs` | `30000` | How often the master tab confirms that it is alive. Other tabs use this for the dashed circle. With `0`, they show it for as long as a master tab is recorded. |

If you experiment, change one setting at a time and compare under the same conditions. Resolve an amber warning before you tune timers.

---

## Tested Devices

The author tested Mobile Browser Tab KeepAlive 1.0.0 on one phone and reported that it worked well. The detailed observations below describe the earlier MIUI releases.

| Device | System | Browser | Result |
| --- | --- | --- | --- |
| Xiaomi Mi 11 Ultra | HyperOS | Firefox for Android | Reported for the predecessor: KeepAlive worked. Other apps taking audio focus can still lead to reloads. |
| Xiaomi phone | HyperOS | Firefox for Android with Tampermonkey 5.5.1 and the add-on Video Background Play Fix | With MIUI version 3.2.0, Profile 1 kept paused YouTube tabs at their positions for hours while Android showed the KeepAlive media card and no other app played audio. |

On the second device, Firefox released the graphics context of a test canvas about 30 seconds after it went to the background with Profile 1, in each of three runs. The tab itself was kept. With Profile 2 this was reported not to happen. The [architecture guide](docs/architecture.md#12-observations-on-the-test-device) has more detail.

Reports from other devices and browsers are welcome.

## Feedback

When you report a result, include your device, system, browser and script versions, the profile you used and the steps that lead to the behavior. Mention whether a page player or another app was playing audio.

- [GitHub repository](./)
- [Reddit discussion](https://www.reddit.com/r/Xiaomi/comments/1qlm81b/fixno_rootadb_miuihyperos_keeps_killing_your/) of the predecessor

## Development

This repository contains the source, documentation and tests.

| Path | Contents |
| --- | --- |
| [`mobile-browser-tab-keepalive.user.js`][keepalive-file] | The userscript. |
| [`docs/architecture.md`](docs/architecture.md) | How the script works inside. |
| [`docs/CHANGELOG.md`](docs/CHANGELOG.md) | Changes by version. |
| `tests/` | KeepAlive simulations. Run `node tests/run.js`. |
| [`docs/mobile-browser-background-video/`][background-guide] | Background Video guide, architecture and changelog. |
| [`mobile-browser-background-video/`](mobile-browser-background-video/) | Separate userscript and tests. Run `node mobile-browser-background-video/tests/run.js`. |

## License

[GNU General Public License v3 or later](LICENSE) (`GPL-3.0-or-later`).

## Support

[Buy me a coffee](https://paypal.me/DJFlitzefinger) if you found this script helpful!

[previous-project]: https://github.com/DJ-Flitzefinger/miui-browser-tab-keepalive
[keepalive-file]: ./mobile-browser-tab-keepalive.user.js
[gf-keepalive]: https://greasyfork.org/en/scripts/612627-mobile-browser-tab-keepalive
[gf-resume]: https://greasyfork.org/en/scripts/612624-youtube-resume-after-reload
[gh-resume]: https://github.com/DJ-Flitzefinger/youtube-resume-after-reload
[gf-background]: https://greasyfork.org/en/scripts/563528-mobile-browser-background-video
[background-guide]: docs/mobile-browser-background-video/README.md
[background-source]: mobile-browser-background-video/mobile-browser-background-video.user.js
