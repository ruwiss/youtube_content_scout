# ContentScout

ContentScout is a Chrome extension that ranks recent uploads from your YouTube subscriptions by view count and view velocity. It is for people who follow hundreds of channels and want the videos that are taking off, not the full subscription feed.

It scans your subscription list from `youtube.com` while you are signed in, then fetches videos through the YouTube Data API v3 with an API key you provide. The key and the index stay on this computer.

English is the default. Switch to Turkish from the dashboard rail.

**Repo:** [github.com/ruwiss/youtube_content_scout](https://github.com/ruwiss/youtube_content_scout)

## What it does

ContentScout scans `/feed/channels` for your subscriptions, then refreshes recent uploads for the enabled channels through the Data API. You can:

- Filter by day window (1, 3, 5, 7, or all stored rows), minimum views, minimum views per hour, and minimum/maximum duration
- Hide Shorts (default), filter by channel tag, and search
- Sort by:
  - pace (lifetime views per hour)
  - total views
  - newest
  - outlier (views divided by the channel's median views)
  - sub-ratio (views divided by subscriber count)
  - momentum (real views per hour between the last two refreshes; needs at least two refreshes)
- Mark videos as hidden (not interested), saved (idea list), or watched, and open the Saved and Hidden views
- See a "New" badge on videos first seen since your previous visit
- Group channels with tags and see channel stats: last upload, average and median views, subscribers
- Disable channels, including inactive ones, so they stay out of refreshes
- Import and export the channel list as JSON
- Export the current video list as CSV or JSON
- Track channels you are not subscribed to in the Custom tab, grouped into folders (one per niche, for example). Each folder refreshes on its own; deleting a folder moves its channels instead of deleting them
- Save thumbnails you like from YouTube (hover button or right-click), from a video card, or by pasting a link, and rank them by how well the video did

The filters only act on what is already stored. Refresh videos to pull the last two weeks from enabled channels.

### Saved thumbnails

The image file itself is stored, so it survives the uploader swapping the cover or deleting the video. Each one keeps the video link and a score:

`score = current views / the channel's typical views when you saved it`

Typical views is the median of the channel's last 50 uploads of the same format (Shorts and long videos are kept apart), skipping uploads younger than a week. 1× is an average video for that channel. The score is marked "early" while the video is under a week old. Views are re-read when you open the tab if they are over a day old. Views also depend on the topic and title, so read the score as a hint about the cover, not proof.

Saving costs 4 to 5 units; updating views costs 1 unit per 50 thumbnails.

## Get a YouTube Data API key

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create or select a project
2. Enable **YouTube Data API v3** for that project
3. Create an API key under Credentials
4. Restrict the key to the YouTube Data API v3 (recommended)
5. Paste the key into ContentScout Settings and use the test button to check it

The default quota is 10,000 units per day and resets at midnight Pacific time. A refresh costs about 2 units per channel, plus about 1 unit per 50 channels for subscriber counts. The dashboard shows an estimate before you refresh.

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
5. Open ContentScout, add your API key in Settings, then scan subscriptions

## How sync works

| Piece | Behavior |
| --- | --- |
| Subscription scan | Reads `youtube.com/feed/channels` in a signed-in tab; result reused for about 7 days |
| Video refresh | YouTube Data API v3, called from the extension with credentials omitted |
| Workers | Up to 14 in parallel (adaptive, 3 to 18); backs off on HTTP 429 and retries failed channels |
| Quota | About 2 units per channel plus 1 per 50 channels; estimate shown before refresh |
| Video rows | Stay until you hit Refresh; rows older than 14 days are dropped |
| Storage | IndexedDB and `chrome.storage.local` in the browser |
| Network | `youtube.com` (subscription scan, video titles), `i.ytimg.com` (thumbnails) and `googleapis.com` (Data API) |

Two content scripts run on `youtube.com`: the subscription scanner, injected only for a scan, and the save-thumbnail button.

## Privacy

No analytics and no first-party server. See [PRIVACY.md](PRIVACY.md).

## FAQ

### Does ContentScout need a YouTube API key?

Yes. Video refresh uses the YouTube Data API v3, which requires a key. It returns structured, documented data (views, duration, subscriber counts) and does not depend on scraping private web endpoints. The key is free within the default daily quota. The subscription list itself still comes from your signed-in YouTube session.

### Where does the API key go?

It is stored in `chrome.storage.local` and sent only to `https://www.googleapis.com/youtube/v3` as a request parameter, with cookies omitted. ContentScout has no server and never sees it.

### Where does subscription data go?

Only onto this machine. ContentScout does not upload your channel list.

### What if I run out of quota?

Refreshes stop until the quota resets at midnight Pacific time. Disabling inactive channels lowers the cost of each refresh.

### How is this different from YouTube's subscription feed?

YouTube's feed is chronological and mixed. ContentScout ranks the same subscriptions by how fast a video is picking up views, and lets you drop channels from the catalogue.

### English or Turkish?

English by default. The UI, Chrome store strings, and number formats switch together.

## License

[MIT](LICENSE)
