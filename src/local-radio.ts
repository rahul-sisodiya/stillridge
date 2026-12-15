export class LocalRadio {
  private files: File[] = []
  private index = 0
  private url: string | undefined
  private request = 0

  constructor(private player: HTMLAudioElement, onChange: () => void, private onError: (message: string) => void) {
    for (const event of ['play', 'pause', 'volumechange']) player.addEventListener(event, onChange)
    player.addEventListener('ended', () => this.skip())
    player.addEventListener('error', () => {
      if (this.url) { onChange(); onError('This MP3 could not be played.') }
    })
  }

  get tracks() { return this.files }
  get current() { return this.index }
  get title() { return this.files[this.index]?.name.replace(/\.mp3$/i, '') || 'Local MP3s' }
  get playing() { return !this.player.paused && !this.player.ended }
  get muted() { return this.player.muted }
  set muted(muted: boolean) { this.player.muted = muted }

  add(files: FileList) {
    const accepted = Array.from(files).filter(file => /\.mp3$/i.test(file.name) || file.type === 'audio/mpeg')
    if (!accepted.length) { this.onError('Choose an MP3 file from your device.'); return false }
    const first = this.files.length
    this.files.push(...accepted)
    this.select(first)
    return true
  }

  select(index: number) {
    const file = this.files[index]
    if (!file) return
    this.pause()
    if (this.url) URL.revokeObjectURL(this.url)
    this.index = index
    this.url = URL.createObjectURL(file)
    this.player.src = this.url
    void this.play()
  }

  async play() {
    if (!this.url) return
    const request = ++this.request
    try { await this.player.play() }
    catch (error) {
      if (request !== this.request) return
      const blocked = error instanceof DOMException && error.name === 'NotAllowedError'
      this.onError(blocked ? 'Press Play in Local MP3s to start listening.' : 'This MP3 could not be played.')
    }
  }

  pause() { this.request++; this.player.pause() }

  skip() {
    if (this.files.length) this.select((this.index + 1) % this.files.length)
  }
}
