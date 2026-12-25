const {contextBridge, ipcRenderer, webUtils} = require('electron')
const invoke = (name, ...args) => ipcRenderer.invoke('patpat:' + name, ...args)
contextBridge.exposeInMainWorld('patpat', {
  importMedia: () => invoke('import'),
  importDrop: files => invoke('drop', Array.from(files, file => webUtils.getPathForFile(file))),
  open: () => invoke('open'),
  openRecent: index => invoke('open-recent', index),
  recent: () => invoke('recent'),
  recover: () => invoke('recover'),
  save: doc => invoke('save', doc),
  autosave: doc => invoke('autosave', doc),
  health: () => invoke('health'),
  setup: captions => invoke('setup', captions),
  plan: text => invoke('plan', text),
  silence: id => invoke('silence', id),
  transcribe: (id, language) => invoke('transcribe', id, language),
  waveform: id => invoke('waveform', id),
  render: (doc, preview) => invoke('render', doc, preview),
  subtitles: (doc, format) => invoke('subtitles', doc, format),
  cancel: () => invoke('cancel'),
  onProgress: listener => {
    const cb = (_, percent) => listener(percent)
    ipcRenderer.on('patpat:progress', cb)
    return () => ipcRenderer.removeListener('patpat:progress', cb)
  }
})
