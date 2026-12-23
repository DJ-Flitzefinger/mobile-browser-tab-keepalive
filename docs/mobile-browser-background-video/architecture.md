# Mobile Browser Background Video 1.0.0

The userscript runs at `document-start` with `@grant none`. The manager first checks the metadata URL patterns. The script then checks `ENABLED`, the frame policy and the hostname. A suffix matches either the entire hostname or a subdomain separated by a dot.

## Visibility

By default, getters on `Document.prototype` return `visible` for `visibilityState` and `webkitVisibilityState`, and `false` for `hidden` and `webkitHidden`. Each property has its own fallback on the document instance. If both definitions fail, that property stays unchanged. The script neither cancels visibility events nor calls the player's playback methods. Other scripts on the page cannot rely on these values to determine whether the app is in the foreground.

## Optional activity

When enabled, a timeout emits a mouse movement after 1.5 seconds. An interval repeats it at the configured rate, subject to the minimum interval. A pointer movement follows when the browser exposes `PointerEvent`. Both events target the window near the center of the viewport. The script uses no persistent storage.

## Verification

From the repository root, run `node mobile-browser-background-video/tests/run.js` to exercise the [userscript](../../mobile-browser-background-video/mobile-browser-background-video.user.js) in an isolated JavaScript context. The tests cover the domain list, frames, visibility overrides, fallback and optional timers. Verify actual playback on a device by starting media, switching apps, returning and checking that its position has advanced.
