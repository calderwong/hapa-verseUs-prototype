export function loadAudioSource(audio,url,signal){
 return new Promise((resolve,reject)=>{
  let timer;
  const cleanup=()=>{clearTimeout(timer);audio.removeEventListener('loadedmetadata',ready);audio.removeEventListener('error',failed);signal?.removeEventListener('abort',aborted)};
  const ready=()=>{cleanup();Number.isFinite(audio.duration)?resolve(audio.duration):reject(Error('Audio duration unavailable'))};
  const failed=()=>{cleanup();reject(Error('Performance audio could not be decoded'))};
  const aborted=()=>{cleanup();reject(new DOMException('Playback cancelled','AbortError'))};
  audio.addEventListener('loadedmetadata',ready,{once:true});audio.addEventListener('error',failed,{once:true});signal?.addEventListener('abort',aborted,{once:true});
  timer=setTimeout(()=>{cleanup();reject(Error('Audio preparation timed out'))},10000);
  if(signal?.aborted){aborted();return}audio.src=url;audio.load();
 });
}
