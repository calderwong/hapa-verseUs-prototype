import {validatePlan,expressions,gestures,winks,gestureAt} from './drive-contract.mjs';
export const SCORE_VERSION='hapa.avatar-performance-score.v2';
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
const fail=message=>{throw Error('Invalid performance score: '+message)};
const object=x=>x&&typeof x==='object'&&!Array.isArray(x);
const finite=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;
const exact=(x,keys)=>object(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const weights=name=>expressions.map(e=>Number(e===name));

/** Compile authored times or measured word anchors; never infer timing by word count.
 * Audio digest, duration and exact transcript bind every reusable performance.
 */
export function compileScore(input,{expectedPlan,expectedAudio}={}){
 if(!exact(input,['version','plan','audio','alignment','words','cues'])||input.version!==SCORE_VERSION)fail('version/fields');
 const plan=validatePlan(input.plan),audio=input.audio;
 if(!exact(audio,['sha256','duration'])||!/^[a-f0-9]{64}$/.test(audio.sha256)||!finite(audio.duration,.1,120))fail('audio binding');
 if(expectedPlan&&Object.keys(plan).some(k=>plan[k]!==expectedPlan[k]))fail('plan differs from generated speech');
 if(expectedAudio&&(audio.sha256!==expectedAudio.sha256||Math.abs(audio.duration-expectedAudio.duration)>.025))fail('audio differs from generated speech');
 if(!['none','manual','forced-alignment'].includes(input.alignment))fail('alignment provenance');
 if(!Array.isArray(input.words)||input.words.length>200||(input.words.length&&input.alignment==='none'))fail('word alignment required');
 let end=0,charEnd=0;
 const words=input.words.map(w=>{
  if(!exact(w,['text','start','end','charStart','charEnd'])||!Number.isInteger(w.charStart)||!Number.isInteger(w.charEnd)||w.charStart<charEnd||w.charEnd<=w.charStart||w.charEnd>plan.text.length||plan.text.slice(w.charStart,w.charEnd)!==w.text||!w.text.trim()||!finite(w.start,end,audio.duration)||!finite(w.end,w.start+.001,audio.duration))fail('word span/timing');
  end=w.end;charEnd=w.charEnd;return {...w};
 });
 if(!Array.isArray(input.cues)||input.cues.length>64)fail('cue limit');
 const ids=new Set(),channels=new Map();
 const cues=input.cues.map(c=>{
  if(!exact(c,['id','type','at','duration','value'])||typeof c.id!=='string'||!/^[-a-zA-Z0-9_]{1,64}$/.test(c.id)||ids.has(c.id))fail('cue identity/fields');ids.add(c.id);
  let at=c.at;
  if(object(at)){
   if(!exact(at,['word','edge','offset'])||!Number.isInteger(at.word)||!words[at.word]||!['start','end'].includes(at.edge)||!finite(at.offset,-2,2))fail('word anchor');
   at=words[at.word][at.edge]+at.offset;
  }
  if(!finite(at,0,audio.duration)||!finite(c.duration,.1,10)||at+c.duration>audio.duration+.000001)fail('cue outside audio');
  if(c.type==='expression'){if(!expressions.includes(c.value)||c.duration>2)fail('expression')}
  else if(c.type==='turn'){if(!finite(c.value,-.6,.6)||c.duration>2)fail('turn')}
  else if(c.type==='gesture'){if(!gestures.includes(c.value)||c.duration<.8)fail('gesture')}
  else if(c.type==='wink'){if(!winks.includes(c.value)||c.duration>1)fail('wink')}
  else fail('unsupported channel');
  const cue={...c,at,anchor:object(c.at)?{...c.at}:null};
  (channels.get(c.type)||channels.set(c.type,[]).get(c.type)).push(cue);return cue;
 });
 for(const list of channels.values()){
  list.sort((a,b)=>a.at-b.at);for(let i=1;i<list.length;i++)if(list[i].at<list[i-1].at+list[i-1].duration-1e-8)fail('overlapping '+list[i].type+' cues');
 }
 cues.sort((a,b)=>a.at-b.at||(a.id<b.id?-1:a.id>b.id?1:0));
 return {version:SCORE_VERSION,plan,audio:{...audio},alignment:input.alignment,words,cues};
}

/** Pure audio-clock sampler: pause/seek/replay are deterministic, with no timers. */
export function sampleScore(score,time,{reduced=false,stopped=false}={}){
 if(!Number.isFinite(time))fail('playback clock');
 const ended=time>=score.audio.duration,still=stopped||ended;
 if(still)return {expression:'neutral',weights:weights('neutral'),turn:0,gesture:{a:'ready',b:'ready',t:0},gestureName:'rest',wink:{left:0,right:0},cueIds:[]};
 time=Math.max(0,time);let expression=score.plan.expression,expressionWeights=weights(expression),turn=score.plan.turn;
 const cueIds=[];let gesture=null,gestureName='rest',wink={left:0,right:0};
 for(const cue of score.cues){
  if(cue.at>time)continue;
  const t=Math.min(1,(time-cue.at)/cue.duration),e=smooth(t);
  if(cue.type==='expression'){const target=weights(cue.value);expressionWeights=expressionWeights.map((v,i)=>v+(target[i]-v)*e);expression=cue.value}
  if(cue.type==='turn')turn+=(cue.value-turn)*e;
  if(time<cue.at+cue.duration){
   cueIds.push(cue.id);
   if(cue.type==='gesture'){gesture=gestureAt(cue.value,time-cue.at,cue.duration);gestureName=cue.value}
   if(cue.type==='wink'&&cue.value!=='none')wink[cue.value]=Math.sin(Math.PI*t);
  }
 }
 if(!score.cues.some(c=>c.type==='gesture')){gesture=gestureAt(score.plan.gesture,time,score.audio.duration);gestureName=score.plan.gesture}
 if(!score.cues.some(c=>c.type==='wink')&&score.plan.wink!=='none'&&time>.8&&time<1.24)wink[score.plan.wink]=Math.sin((time-.8)/.44*Math.PI);
 // Settle before the final sample rather than snapping when audio ends.
 const settle=smooth((time-(score.audio.duration-.3))/.3);
 if(settle){expressionWeights=expressionWeights.map((v,i)=>v+(Number(i===0)-v)*settle);turn*=1-settle}
 if(reduced){turn=0;gesture=null;gestureName='rest';wink={left:0,right:0}}
 return {expression,weights:expressionWeights,turn,gesture:gesture||{a:'ready',b:'ready',t:0},gestureName,wink,cueIds};
}
