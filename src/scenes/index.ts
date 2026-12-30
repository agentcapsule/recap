import type { CompiledSceneDef } from '../core/SceneRunner'
import type { SceneId } from '../data/adapter'
import { openingScene } from './opening'
import { rhythmScene } from './rhythm'
import { clockScene } from './clock'
import { tracksScene } from './tracks'
import { phrasesScene } from './phrases'
import { projectScene } from './project'
import { shiftScene } from './shift'
import { portraitScene } from './portrait'
import { letterScene } from './letter'
import { sealScene } from './seal'

export const SCENES: Record<SceneId, CompiledSceneDef> = {
  '01': openingScene,
  '02': rhythmScene,
  '03': clockScene,
  '04': tracksScene,
  '05': phrasesScene,
  '06': projectScene,
  '07': shiftScene,
  '08': portraitScene,
  '09': letterScene,
  '10': sealScene,
}
