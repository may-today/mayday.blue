// A local audio file to edit against. It never leaves the browser: the
// element plays it and the decoded peaks draw the waveform lane. The file and
// its peaks are kept in IndexedDB (audio-store.ts) so they come back next time.

/** Peak samples kept per second of audio; enough for the deepest zoom. */
export const PEAKS_PER_SECOND = 100

export interface LoadedAudio {
  name: string
  file: Blob
  url: string
  durationMs: number
  /** Max absolute amplitude per 1/PEAKS_PER_SECOND s, 0 to 1. */
  peaks: Float32Array
}

export type StoredAudio = Omit<LoadedAudio, 'url'>

export const loadAudioFile = async (file: File): Promise<LoadedAudio> => {
  const buffer = await file.arrayBuffer()
  const context = new AudioContext()
  try {
    const decoded = await context.decodeAudioData(buffer)
    const window = Math.max(1, Math.floor(decoded.sampleRate / PEAKS_PER_SECOND))
    const count = Math.ceil(decoded.length / window)
    const peaks = new Float32Array(count)
    for (let channel = 0; channel < decoded.numberOfChannels; channel += 1) {
      const data = decoded.getChannelData(channel)
      for (let index = 0; index < count; index += 1) {
        let max = peaks[index] ?? 0
        const end = Math.min(data.length, (index + 1) * window)
        for (let sample = index * window; sample < end; sample += 1) {
          const value = Math.abs(data[sample] ?? 0)
          if (value > max) {
            max = value
          }
        }
        peaks[index] = max
      }
    }
    return {
      durationMs: Math.round(decoded.duration * 1000),
      file,
      name: file.name,
      peaks,
      url: URL.createObjectURL(file),
    }
  } finally {
    await context.close()
  }
}

export const restoreAudio = (stored: StoredAudio): LoadedAudio => ({
  ...stored,
  url: URL.createObjectURL(stored.file),
})
