// Procedural ambience: desert wind and jetpack thrust. No audio files.
// Off by default, and only starts after a user gesture.
export function createAudio() {
  let context = null
  let master = null
  let windGain = null
  let jetGain = null
  let enabled = false

  function noiseBuffer(seconds) {
    const length = Math.floor(context.sampleRate * seconds)
    const buffer = context.createBuffer(1, length, context.sampleRate)
    const data = buffer.getChannelData(0)
    let last = 0
    for (let i = 0; i < length; i += 1) {
      // Brown noise: soft and low, like wind over sand.
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02
      data[i] = last * 3.5
    }
    return buffer
  }

  function build() {
    context = new (window.AudioContext || window.webkitAudioContext)()
    master = context.createGain()
    master.gain.value = 0
    master.connect(context.destination)

    const source = context.createBufferSource()
    source.buffer = noiseBuffer(6)
    source.loop = true
    const low = context.createBiquadFilter()
    low.type = 'lowpass'
    low.frequency.value = 520
    windGain = context.createGain()
    windGain.gain.value = 0.5
    source.connect(low).connect(windGain).connect(master)

    const lfo = context.createOscillator()
    lfo.frequency.value = 0.07
    const depth = context.createGain()
    depth.gain.value = 260
    lfo.connect(depth).connect(low.frequency)
    lfo.start()
    source.start()

    const jet = context.createBufferSource()
    jet.buffer = noiseBuffer(3)
    jet.loop = true
    const band = context.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = 900
    band.Q.value = 0.7
    jetGain = context.createGain()
    jetGain.gain.value = 0
    jet.connect(band).connect(jetGain).connect(master)
    jet.start()
  }

  function setEnabled(next) {
    enabled = next
    if (!enabled && !context) return
    if (enabled && !context) {
      try { build() } catch { enabled = false; return }
    }
    context.resume?.()
    master.gain.setTargetAtTime(enabled ? 0.55 : 0, context.currentTime, 0.4)
  }

  return {
    setEnabled,
    isEnabled: () => enabled,
    thrust(on) {
      if (!context || !enabled) return
      jetGain.gain.setTargetAtTime(on ? 0.5 : 0, context.currentTime, 0.12)
    },
  }
}
