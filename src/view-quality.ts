export const viewQuality={
  Low:{chunks:5,far:2600,shadow:512,shadowRefresh:.125,pixelRatio:1},
  Medium:{chunks:8,far:3400,shadow:1024,shadowRefresh:.086,pixelRatio:1.32},
  High:{chunks:11,far:4400,shadow:1536,shadowRefresh:.065,pixelRatio:1.55},
} as const
export type ViewQuality=keyof typeof viewQuality
