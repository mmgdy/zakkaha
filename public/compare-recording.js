import {signature,recordingScore} from './recitation-runtime/recording.mjs'
let clip
self.onmessage=({data})=>{
  if(data.clip){clip=data.clip;return}
  self.postMessage({key:data.key,score:recordingScore(clip,signature(data.audio))})
}
