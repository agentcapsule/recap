import type { SceneKind } from '../scenes/types'

type Palette = readonly [string, string]

const coverPalette: Palette = ['#e4ebf6', '#98a7bd']
export const letterPalette: Palette = ['#e8c7a3', '#b88573']
const portraitBase: Palette = ['#ffcd93', '#e883b4']
const personalityColors = {
  NT: ['#d7b3ff', '#9856ff'],
  NF: ['#92f3bc', '#28bb83'],
  SJ: ['#9dd8ff', '#4588f7'],
  SP: ['#ffe187', '#f9a736'],
} as const

export function portraitPalette(guess?: string): Palette {
  if (!guess || !/^[EI][NS][TF][JP]$/.test(guess)) return portraitBase
  if (guess[1] === 'N') return guess[2] === 'T' ? personalityColors.NT : personalityColors.NF
  return guess[3] === 'J' ? personalityColors.SJ : personalityColors.SP
}

// Restrained optical chapter accents paired with the static 4-act darkroom atmosphere.
// Kept as 6-digit hex pairs so Canvas charts can append alpha suffixes safely.
const palettes: Record<SceneKind, Palette> = {
  opening: coverPalette,
  rhythm: ['#92e2c4', '#5dbac9'],
  clock: ['#a3bdf5', '#8b7ce8'],
  seasons: ['#e8cf90', '#d99860'],
  phrases: ['#98ccef', '#8aa8e8'],
  deepest: ['#eab096', '#d8828a'],
  change: ['#b8b8ed', '#84bede'],
  portrait: portraitBase,
  pushback: ['#e8b09c', '#d48772'],
  letter: letterPalette,
  seal: ['#e4ebf6', '#98a7bd'],
  topics: ['#9cd8d8', '#7faee3'],
  moments: ['#eed7ac', '#deb574'],
  trait: portraitBase,
  wish: ['#edd8ba', '#d9a47e'],
  unfinished: ['#bcc5eb', '#929ed4'],
}

export function createSignalField(stage: HTMLElement, shell: HTMLElement) {
  return {
    setScene(kind: SceneKind, isCover: boolean, guess?: string) {
      const palette = kind === 'portrait' ? portraitPalette(guess) : palettes[kind]
      shell.style.setProperty('--prism', palette[0])
      shell.style.setProperty('--glint', palette[1])
      stage.dataset.cover = isCover ? 'true' : 'false'
    },
  }
}
