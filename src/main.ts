import './styles/tokens.css'
import './styles/layout.css'
import './styles/chat.css'
import './styles/scenes.css'
import './styles/signal.css'

import { createCapsuleApp } from './app'

const app = createCapsuleApp()

if (__ENABLE_STUDIO__) {
  void Promise.all([import('./styles/studio.css'), import('./studio-rail')]).then(
    ([, { mountStudioRail }]) => {
      mountStudioRail(app)
    },
  )
}
