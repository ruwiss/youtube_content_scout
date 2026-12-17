# Privacy

ContentScout talks to YouTube and the YouTube Data API only. It does not run its own server, and it does not send your data anywhere else.

## What it stores

On this computer, in the browser:

- Channel list, tags, enable/disable choices, video marks (hidden, saved, watched), and recent video rows (IndexedDB)
- Custom channel folders
- Thumbnails you save: the image, video link, title, channel, and view figures
- Filter and sort settings
- Language (`en` or `tr`) in `chrome.storage.local`
- Your YouTube Data API key and a daily quota estimate, in `chrome.storage.local`

Nothing is uploaded to the developer. Clearing site data for the extension removes it.

## What it requests

- `youtube.com`: while you are signed in, the extension opens `youtube.com/feed/channels` to read your subscription list. The scanning script is injected only for this.
- `youtube.com`, save-thumbnail button: a small script on YouTube pages shows a button over the cover you hover. It reads that video's link, title and image address, and only passes them to the extension when you click. Saving asks `youtube.com/oembed` for the title, without cookies.
- `i.ytimg.com`: thumbnail images, without cookies when saving.
- `googleapis.com`: video, channel, and subscriber data are requested from `https://www.googleapis.com/youtube/v3` directly from the extension. Your API key is sent as a request parameter, with cookies omitted. Google handles these requests under its own terms and privacy policy.

The key is yours, from your own Google Cloud project. It is not sent to any other host. Restricting it to the YouTube Data API in Google Cloud Console is recommended.

It does not read Gmail, Drive, or other Google products. It does not inject ads. It does not run analytics.

## Permissions

- `storage`, `unlimitedStorage`: settings, API key, language, and the local index
- `scripting`: collect the channel list from the subscriptions page
- `contextMenus`: the right-click "Save thumbnail" entry
- `https://www.youtube.com/*`: scan subscriptions, show the save-thumbnail button

## Contact

Open an issue at [github.com/ruwiss/youtube_content_scout/issues](https://github.com/ruwiss/youtube_content_scout/issues).
