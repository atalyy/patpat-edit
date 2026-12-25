const { z } = require('zod')

const id = z.uuid()
const time = z.number().finite().min(0).max(86400)
const caption = z.object({
  start: time, end: time, text: z.string().max(300).regex(/^[^\r\n\u0000-\u001f]*$/u)
}).refine(item => item.end > item.start)
const slice = z.object({ id, asset: id, start: time, end: time })
  .refine(item => item.end - item.start >= 0.039)
const settings = z.object({
  profile: z.enum(['original', 'tiktok', 'reels', 'shorts', 'youtube', 'square', 'portrait']),
  fit: z.enum(['crop', 'fit', 'blur']),
  fps: z.union([24,25,30,50,60].map(n => z.literal(n))),
  quality: z.union([18,22,27].map(n => z.literal(n))),
  resolution: z.union([0,480,720,1080,1440,2160].map(n => z.literal(n)))
})
const project = z.object({
  version: z.literal(1), id, name: z.string().trim().min(1).max(120),
  media: z.array(z.object({ id, cues: z.array(caption).max(20000) })).max(120),
  clips: z.array(slice).max(400), settings
}).superRefine((doc, context) => {
  const ids = new Set(doc.media.map(entry => entry.id))
  if (ids.size !== doc.media.length || new Set(doc.clips.map(entry => entry.id)).size !== doc.clips.length ||
      doc.clips.some(clip => !ids.has(clip.asset))) {
    context.addIssue({code:'custom', message:'Invalid timeline references.'})
  }
})

function projectCues(doc) {
  const assets = new Map(doc.media.map(asset => [asset.id, asset.cues]))
  let offset = 0
  const cues = []
  for (const clip of doc.clips) {
    const seconds = Math.max(1,Math.floor((clip.end-clip.start)*doc.settings.fps+0.5))/doc.settings.fps
    for (const cue of assets.get(clip.asset)) {
      const start = Math.max(cue.start, clip.start)
      const end = Math.min(cue.end, clip.end, clip.start + seconds)
      if (end - start >= 0.01 && cue.text.trim()) {
        cues.push({start: offset + start - clip.start, end: offset + end - clip.start, text:cue.text})
      }
    }
    offset += seconds
  }
  return cues.sort((left,right) => left.start - right.start)
}
module.exports = {project, id, time, caption, projectCues}
