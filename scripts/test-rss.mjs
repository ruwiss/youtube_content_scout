import { parseChannelRssXml } from '../src/innertube/rss.ts'

const xml = `<?xml version="1.0"?>
<feed>
  <entry>
    <yt:videoId>abcdefghijk</yt:videoId>
    <title>Hello &amp; World</title>
    <published>2026-08-11T16:00:06+00:00</published>
    <media:group>
      <media:thumbnail url="https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg"/>
      <media:community>
        <media:statistics views="12345"/>
      </media:community>
    </media:group>
  </entry>
</feed>`

const rows = parseChannelRssXml(xml)
if (rows.length !== 1) throw new Error(`expected 1 entry, got ${rows.length}`)
if (rows[0].videoId !== 'abcdefghijk') throw new Error('videoId')
if (rows[0].title !== 'Hello & World') throw new Error(`title ${rows[0].title}`)
if (rows[0].viewCount !== 12345) throw new Error(`views ${rows[0].viewCount}`)
if (rows[0].publishedAt !== Date.parse('2026-08-11T16:00:06+00:00')) throw new Error('published')
console.log('rss parse ok')
