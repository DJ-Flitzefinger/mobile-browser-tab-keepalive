# Mobile Browser Background Video

**Version 1.0.0** · [Install from Greasy Fork](https://greasyfork.org/en/scripts/563528-mobile-browser-background-video)

Some sites pause a video or song as soon as their tab becomes hidden. On selected sites this userscript makes the page report that it is visible. It leaves playback controls and the media itself alone.

## Quick start

1. Install Tampermonkey in a compatible browser.
2. Install [Mobile Browser Background Video](https://greasyfork.org/en/scripts/563528-mobile-browser-background-video) and reload the player tab.
3. Start playback, then switch tabs or apps. No settings are required.

The script cannot keep a browser process alive or make a site support background playback. A site may still pause for other reasons, and your device can suspend the browser.

## Companion scripts

| Script | What it does | Install |
| --- | --- | --- |
| Mobile Browser Tab KeepAlive | Experiments with media activity to reduce browser reloads. | [Greasy Fork](https://greasyfork.org/en/scripts/612627-mobile-browser-tab-keepalive) · [Guide](../../README.md) |
| YouTube Resume After Reload | Restores playback position after a YouTube tab reloads. | [Greasy Fork](https://greasyfork.org/en/scripts/612624-youtube-resume-after-reload) · [GitHub](https://github.com/DJ-Flitzefinger/youtube-resume-after-reload) |
| **Mobile Browser Background Video** (this project) | Lets supported pages continue playing their own media in the background. | [Greasy Fork](https://greasyfork.org/en/scripts/563528-mobile-browser-background-video) |

All three scripts work independently. Other tools that override the same page visibility properties can affect what a site or another script sees.

## Sites and settings

The script includes YouTube, Vimeo, Twitch, Spotify, Netflix and other sites. See the [full list](../../mobile-browser-background-video/mobile-browser-background-video.user.js) under `HOST_SUFFIXES`. A domain must match both the header's `@match` rules and the runtime list. Embedded players use the domain of the frame.

The defaults in `CFG` allow embedded players and override the standard and WebKit visibility properties. The script leaves visibility events alone. Optional synthetic pointer activity is off by default because it can trigger hover effects and tooltips. If enabled, it repeats every 60 seconds by default, with a minimum interval of 5 seconds.

## Development

Read [the architecture guide](architecture.md) and [changelog](CHANGELOG.md). From the repository root, run `node mobile-browser-background-video/tests/run.js` for simulated browser tests. The script is licensed under [GPL-3.0-or-later](../../LICENSE).
