# Privacy

ContentScout talks to YouTube and the YouTube Data API only. It does not run its own server, and it does not send your data anywhere else.

## What it stores

On this computer, in the browser:

- Channel list, tags, enable/disable choices, video marks (hidden, saved, watched), and recent video rows (IndexedDB)
- Filter and sort settings
- Language (`en` or `tr`) in `chrome.storage.local`
- Your YouTube Data API key and a daily quota estimate, in `chrome.storage.local`

Nothing is uploaded to the developer. Clearing site data for the extension removes it.

## What it requests

- `youtube.com`: while you are signed in, the extension opens `youtube.com/feed/channels` to read your subscription list. The content script is injected into `youtube.com` only for this.
- `googleapis.com`: video, channel, and subscriber data are requested from `https://www.googleapis.com/youtube/v3` directly from the extension. Your API key is sent as a request parameter, with cookies omitted. Google handles these requests under its own terms and privacy policy.

The key is yours, from your own Google Cloud project. It is not sent to any other host. Restricting it to the YouTube Data API in Google Cloud Console is recommended.

It does not read Gmail, Drive, or other Google products. It does not inject ads. It does not run analytics.

## Permissions

- `storage`, `unlimitedStorage`: settings, API key, language, and the local index
- `tabs`, `scripting`: open the subscriptions page and collect the channel list
- `https://www.youtube.com/*`: scan subscriptions

## Contact

Open an issue at [github.com/ruwiss/youtube_content_scout/issues](https://github.com/ruwiss/youtube_content_scout/issues).
