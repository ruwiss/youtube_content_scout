# Privacy

ContentScout talks to YouTube only. It does not run its own server, and it does not send your data anywhere else.

## What it stores

On this computer, in the browser:

- Channel list, enable/disable choices, and recent video rows (IndexedDB)
- Filter settings such as day window, sort, and Shorts (IndexedDB)
- Language (`en` or `tr`) in `chrome.storage.local`

Nothing is uploaded. Clearing site data for the extension removes it.

## What it requests

While you are signed in, the extension opens `youtube.com/feed/channels` and calls `youtube.com` browse, player, and RSS endpoints. It uses YouTube's public web client key, not a key of yours and not a Google Cloud project.

It does not read Gmail, Drive, or other Google products. It does not inject ads. It does not run analytics.

## Permissions

- `storage`: settings and language
- `tabs`, `scripting`: open the subscriptions page and collect the channel list
- `https://www.youtube.com/*`: fetch channel pages and video metadata

## Contact

Open an issue at [github.com/ruwiss/youtube_content_scout/issues](https://github.com/ruwiss/youtube_content_scout/issues).
