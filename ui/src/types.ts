export type Move = { who?: string; from: [number, number]; to: [number, number]; at?: number[]; how?: string }
export type Layer = { what?: string; speed?: number; to?: string }
export type Camera = { move?: string; from?: number[]; to?: number[]; at?: number[]; ease?: string }

export type Shot = {
  id: string
  num?: string | number
  name?: string
  title?: string
  sound?: string
  secs?: number
  gap?: boolean
  images?: string[]
  cleans?: string[]
  lines?: string[]
  at?: number[]
  board?: string
  clip?: string
  clip_base?: string
  clip_from?: number
  clip_len?: number
  size?: string
  angle?: string
  lens?: string
  camera?: Camera
  moves?: Move[]
  layers?: Layer[]
  staging?: string
  acting?: string
  into?: string
  why?: string
  rather?: string
}

export type Earlier = { was?: string; who?: string; when?: string; why?: string }

export type Line = {
  id: string
  kind: 'say' | 'cut' | 'pause' | 'sound' | string
  scene?: string
  text?: string
  speaker?: string
  shots?: string[]
  parts?: [string, string][]
  earlier?: Earlier[]
  translation?: string
  why?: string
  say_as?: string
  take?: number
  track?: string
  secs?: number
  t0?: number
  t1?: number
  gap?: boolean
  audio?: boolean
}

export type SceneMeta = {
  id: string
  prev?: { id: string; name: string } | null
  next?: { id: string; name: string } | null
  films?: string[]
  film?: { id: string; v: number; a?: number }
  news?: string[]
  shots?: number
  lines?: number
  drawn?: number
  asks?: string[]
  board_version?: number
  board_versions?: number[]
  view?: { w: number; h: number }
  picture_part?: number[]
  lock?: string
}

export type SceneScript = {
  title: string
  lang: string
  lines: Line[]
  shots: Shot[]
  scene?: SceneMeta
  bilingual?: boolean
  translation?: string
  wording_item?: string
  previews?: Record<string, string>
  clip_previews?: Record<string, string>
  boards?: { id: string; title?: string }[]
  tracks?: { id: string; title?: string }[]
  replaces?: { tracks?: string; board?: string; boards?: string[] }
  scenes?: unknown[]
}

export type Verdict = { verdict?: string }
export type Wording = { own?: string; say_as?: string; take?: number; earlier?: string[]; pause_before?: number }

export type ScriptResponse = {
  script: SceneScript
  version?: number
  agent?: string
  moved?: Record<string, unknown>
  verdicts: Record<string, Verdict>
  wording: Record<string, Wording>
  voice?: boolean
  sigs?: Record<string, string>
  verdict_sigs?: Record<string, string>
  history?: Record<string, unknown>
}

export type Reply = {
  author?: string
  text?: string
  at?: string
  kind?: string
  status?: string
  wording?: string
  choices?: string[]
  chosen?: string | null
  attach?: unknown
  see?: string
  say_as?: string
  [key: string]: unknown
}

export type Note = {
  id: number
  num?: number
  version?: number
  t?: number
  t2?: number | null
  text?: string
  author?: string
  created?: string
  status?: string
  fixed_in?: number | null
  replies?: Reply[]
  image?: string | null
  line_id?: string
  line?: string
  kind?: string
  proposal?: boolean
  wording?: string
  mine?: boolean
  item?: string
  shot?: string
  pic?: string
  into?: number
  lang?: string
  home?: string
  drawing?: import('./drawing').Shape[]
  discarded?: { why?: string; at?: string; by?: string; was?: string; item?: boolean; queued?: boolean }
  [key: string]: unknown
}

export type SceneInfo = {
  id: string
  title: string
  secs?: number
  script?: string
  boards?: string[]
  films?: string[]
  news?: number
  check?: number
  shots?: number
  lines?: number
  drawn?: number
  words?: string
  pictures?: string
  film?: string
  first?: string
  small?: string
  changed?: number
  seen?: boolean
  lock?: string
  board_version?: number
  board_versions?: number[]
}

export type SceneMap = {
  title: string
  parts: { id: string; title: string; scenes: SceneInfo[] }[]
}

export type FilmData = {
  shots: [number, string][]
  lines: [number, number][]
  texts: string[]
}

export type FilmResponse = { vi: FilmData | null; en: FilmData | null }
export type WaveData = { rate: number; peaks: number[] }
export type PeaksInfo = { peaks: string; dur: number }
export type PeaksResponse = { peaks: Record<string, PeaksInfo> }
export type NotesResponse = { notes: Note[]; mtime: number }

export type ListAnswer = { title?: string; choice?: string; at?: string; by?: string; taken?: string | null; queued?: boolean; version?: number }

export type ListItem = {
  id: string
  title: string
  text?: string
  kind?: string
  version?: number | null
  time?: number
  choices?: string[]
  answer?: ListAnswer | null
  total?: number
  open?: number
  fixed?: number
  seen?: boolean
  thumb?: boolean
  picture?: string
  small?: string
  questions?: { what?: string; id: string }[]
  discarded?: { why?: string; at?: string }
}

export type ListAsk = {
  id: string
  note: number
  reply: number
  choices: string[]
  title: string
  question?: string
  at?: string
  kind?: string
  version?: number
  thumb?: boolean
  t?: number | null
  line?: string | null
  shot?: string | null
  pic?: string | null
  of?: string | null
  attach?: { kind?: string; file?: string }[]
  page?: string
  picture?: string
  small?: string
}

export type ListData = {
  items: ListItem[]
  older: ListItem[]
  main: ListItem | null
  asks: ListAsk[]
  replaced: ListItem[]
  discarded: ListItem[]
  film?: SceneMap | null
}

export type SheetFile = { name: string; url: string; mtime: number; size: number }
export type SheetsResponse = { sheets: SheetFile[] }
