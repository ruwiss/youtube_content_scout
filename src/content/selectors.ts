export const SELECTORS = {
  channelCard:
    'ytd-channel-renderer, ytd-grid-channel-renderer, ytd-rich-item-renderer, yt-lockup-view-model',
  channelLink: 'a#main-link, a#channel-info, a[href*="/@"], a[href*="/channel/"]',
  channelName:
    '#text-container yt-formatted-string#text, #channel-title, #info-section #text, yt-formatted-string#text',
  channelAvatar: 'img#img, #avatar img, img.yt-core-image',
  subscribers: '#subscribers, #video-count, #metadata, #metadata-line',
  continuation: 'ytd-continuation-item-renderer, paper-spinner, tp-yt-paper-spinner',
} as const
