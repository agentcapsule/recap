export function soundtrack() {
  let audio: AudioContext | undefined
  let master: GainNode
  let timer = 0
  let playing = false
  let step = 0
  const chords = [
    [50, 57, 64, 69, 73],
    [45, 52, 61, 64, 71],
    [47, 54, 62, 66, 69],
    [43, 50, 57, 62, 66],
  ]
  function ring() {
    const ctx = audio!
    const chord = chords[step++ % chords.length]
    chord.forEach((m, i) => {
      const t = ctx.currentTime + i * 0.31
      const tone = ctx.createOscillator(),
        amp = ctx.createGain()
      tone.frequency.value = 440 * Math.pow(2, (m - 69) / 12)
      amp.gain.setValueAtTime(0, t)
      amp.gain.linearRampToValueAtTime(0.046, t + 0.64)
      amp.gain.exponentialRampToValueAtTime(0.0001, t + 7)
      tone.connect(amp).connect(master)
      tone.start(t)
      tone.stop(t + 7.1)
    })
  }
  return async () => {
    if (!audio) {
      audio = new AudioContext()
      master = audio.createGain()
      master.connect(audio.destination)
    }
    if (!playing) {
      await audio.resume()
      master.gain.value = 0.62
      ring()
      timer = window.setInterval(ring, 4400)
    } else {
      clearInterval(timer)
      await audio.suspend()
    }
    playing = !playing
    return playing
  }
}
