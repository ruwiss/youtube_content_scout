/// <reference types="vite/client" />

/** CRXJS: built file name of a content script, for chrome.scripting.executeScript. */
declare module '*?script' {
  const path: string
  export default path
}
