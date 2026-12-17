/**
 * Saved cover images, one storage key each, as data URLs. Kept out of the
 * metadata list so reading the list never loads megabytes of image data.
 */
const key = (videoId: string) => `store.thumbImage.${videoId}`

export async function readThumbImage(videoId: string): Promise<string | undefined> {
  const r = await chrome.storage.local.get(key(videoId))
  return r[key(videoId)] as string | undefined
}

export async function writeThumbImage(videoId: string, dataUrl: string): Promise<void> {
  await chrome.storage.local.set({ [key(videoId)]: dataUrl })
}

export async function removeThumbImage(videoId: string): Promise<void> {
  await chrome.storage.local.remove(key(videoId))
}
