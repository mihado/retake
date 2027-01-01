// AudioWorklet tap for the crackle test: sends lossless PCM blocks of the page's sound output (no ScriptProcessor drops).
class RetakeCapture extends AudioWorkletProcessor {
  constructor() {
    super()
    this.buf = new Float32Array(1024)
    this.pos = 0
    this.on = false
    this.port.onmessage = (e) => { this.on = !!e.data.on }
  }
  process(inputs) {
    const input = inputs[0]
    if (input && input[0]) {
      const ch = input[0]
      for (let i = 0; i < ch.length; i++) {
        this.buf[this.pos++] = ch[i]
        if (this.pos >= this.buf.length) {
          if (this.on) { const out = this.buf; this.port.postMessage(out, [out.buffer]); this.buf = new Float32Array(1024) }
          this.pos = 0
        }
      }
    }
    return true
  }
}
registerProcessor('retake-capture', RetakeCapture)
