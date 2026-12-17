import { library, digest } from '../../src/storage/assets'
import { backup, readBackup } from '../../src/storage/backup'
import { png as drawPNG } from '../../src/export/png'
import { layout } from '../../src/render/layout'
import { parseScript } from '../../src/domain/script'
const engine = { library, backup, readBackup, drawPNG, layout, parseScript, digest }
declare global {
  interface Window {
    engine: typeof engine
  }
}
window.engine = engine
