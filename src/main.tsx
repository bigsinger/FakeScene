import { createRoot } from 'react-dom/client'
import { app } from './domain/model'
import { studio } from './state/studio'
import { App } from './ui/App'
import './ui/style.css'

document.title = app.name + ' · 社交场景模拟器'
const root = createRoot(document.getElementById('root')!)
studio
  .start()
  .then(() => root.render(<App />))
  .catch(() => root.render(<p role="alert">无法加载本地素材，请检查静态文件是否完整并重新加载。</p>))
