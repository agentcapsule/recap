import type { SceneContext } from '../../core/SceneTypes'
import { mountGuide } from '../shared/guide'
import html from './home.html?raw'

export function mountHome(scene: SceneContext<'01'>) {
  scene.query('#sheet').insertAdjacentHTML('beforeend', html)
  scene.on(scene.query('#home-import'), 'click', () => document.getElementById('json-file-input')?.click())
  mountGuide(scene, scene.query('#home-guide'))
}
