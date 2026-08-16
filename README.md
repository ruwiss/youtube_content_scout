# ContentScout

ContentScout is a Chrome extension that ranks recent uploads from your YouTube subscriptions by view count and view velocity. It is for people who follow hundreds of channels and want the videos that are taking off, not the full subscription feed.

It does not use the YouTube Data API and does not ask for a Google Cloud key. While you are signed in, it reads `youtube.com` and keeps the index in IndexedDB on this computer.

English is the default. Switch to Turkish from the popup or the dashboard rail.

**Repo:** [github.com/ruwiss/youtube_content_scout](https://github.com/ruwiss/youtube_content_scout)

## What it does

ContentScout scans `/feed/channels`, then pulls recent uploads with YouTube Innertube browse (RSS as a fallback). You can:

- Filter 1, 3, 5, or 7 days, or show every stored row
- Sort by pace (views per hour), total views, or newest
- Hide Shorts (default)
- Turn individual channels off so they stay out of sync

The day chips only filter what is already stored. Refresh videos to pull the last two weeks from enabled channels.

## Install from source

```bash
pnpm install
pnpm icons
pnpm build
```

1. Open `chrome://extensions`
2. Turn on Developer mode
3. Load unpacked and choose the `dist/` folder
4. Sign in on YouTube
5. Open ContentScout, then scan subscriptions

## How sync works

| Piece | Behavior |
| --- | --- |
| Workers | About 14 in parallel; drops on HTTP 429 |
| Channel list | Reused for about 7 days |
| Video rows | Stay until you hit Refresh |
| Storage | IndexedDB in the browser |
| Network | `youtube.com` only |

The Innertube key in the source is YouTube's public web client key, not a personal credential.

## Privacy

No analytics and no first-party server. See [PRIVACY.md](PRIVACY.md).

## FAQ

### Does ContentScout need a YouTube API key?

No. It uses the signed-in YouTube session in Chrome and YouTube's public web client endpoints.

### Where does subscription data go?

Only onto this machine (IndexedDB plus the language setting in `chrome.storage.local`). ContentScout does not upload your channel list.

### How is this different from YouTube's subscription feed?

YouTube's feed is chronological and mixed. ContentScout ranks the same subscriptions by how fast a video is picking up views, and lets you drop channels from the catalogue.

### English or Turkish?

English by default. The UI, Chrome store strings, and number formats switch together.

## License

[MIT](LICENSE)
