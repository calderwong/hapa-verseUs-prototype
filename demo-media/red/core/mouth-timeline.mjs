// Exact-audio, reviewable speech-derived cues. The source does not export raw phonemes.
export const MOUTH_TIMELINE_VERSION='hapa.avatar-mouth-timeline.v1';
const numeric=x=>typeof x==='number'&&Number.isFinite(x),shapes='ABCDEFGHX';
export function compileMouthTimeline(input,{text,audio}={}){
 if(input?.version!==MOUTH_TIMELINE_VERSION||input.review!=='candidate'||typeof input.text!=='string'||!input.text.length||input.text.length>420||text!==undefined&&input.text!==text)throw Error('Mouth cues do not match the transcript');
 const a=input.audio;if(!a||!/^[a-f0-9]{64}$/.test(a.sha256)||!numeric(a.duration)||a.duration<.1||a.duration>120||audio&&(a.sha256!==audio.sha256||Math.abs(a.duration-audio.duration)>.025))throw Error('Mouth cues do not match the audio');
 if(!Array.isArray(input.mouthCues)||!input.mouthCues.length||input.mouthCues.length>2000)throw Error('Unsupported mouth-cue count');
 let end=0;const cues=input.mouthCues.map(c=>{if(!c||Object.keys(c).sort().join(',')!=='end,shape,start'||typeof c.shape!=='string'||c.shape.length!==1||!shapes.includes(c.shape)||!numeric(c.start)||!numeric(c.end)||c.start<0||c.end<=c.start||Math.abs(c.start-end)>.0001||c.end>a.duration+.0001)throw Error('Invalid mouth cue or missing audio coverage');end=c.end;return {...c}});
 if(Math.abs(end-a.duration)>.03)throw Error('Mouth cues do not cover the complete audio');
 return {version:MOUTH_TIMELINE_VERSION,text:input.text,audio:{...a},mouthCues:cues,review:'candidate',approximations:cues.some(c=>c.shape==='H')?['H uses mid-open artwork; raised-tongue art is not qualified']:[]};
}
const blank=()=>Array(9).fill(0);
function pose(shape,expressions){const w=blank();let open=0;switch(shape){
 case 'A':w[0]=1;break;
 case 'B':w[4]=.8;w[1]=.2;open=.13;break;
 case 'C':w[1]=1;open=.38;break;
 case 'D':w[2]=1;open=.66;break;
 case 'E':w[3]=.75;w[1]=.25;open=.28;break;
 case 'F':w[3]=1;open=.22;break;
 case 'G':w[8]=1;open=.1;break;
 case 'H':w[1]=1;open=.38;break;
 default: [w[0],w[5],w[6],w[7]]=expressions;
 }return {weights:w,open}}
const ease=t=>t*t*(3-2*t);
export function sampleMouthTimeline(timeline,time,expressions=[1,0,0,0]){
 if(!numeric(time)||!Array.isArray(expressions)||expressions.length!==4||expressions.some(v=>!numeric(v)||v<0)||Math.abs(expressions.reduce((s,v)=>s+v,0)-1)>.001)throw Error('Invalid mouth sample');
 const cues=timeline.mouthCues,rest=pose('X',expressions);let index=cues.findIndex(c=>time>=c.start&&time<c.end);
 if(index<0)return {shape:'X',activeShapes:['X'],open:0,jaw:0,articulation:rest.weights,source:'speech-cue-candidate'};
 const cue=cues[index];let first=cue.shape,second=cue.shape,mix=0;
 // Bound each blend by adjacent cue lengths so short lip closures retain a plateau.
 const window=(a,b)=>Math.min(.04,(a.end-a.start)*.25,(b.end-b.start)*.25);
 if(index>0&&time<cue.start+window(cues[index-1],cue)){const width=window(cues[index-1],cue);first=cues[index-1].shape;second=cue.shape;mix=ease((time-(cue.start-width))/(2*width))}
 else if(index<cues.length-1&&time>cue.end-window(cue,cues[index+1])){const width=window(cue,cues[index+1]);first=cue.shape;second=cues[index+1].shape;mix=ease((time-(cue.end-width))/(2*width))}
 const a=pose(first,expressions),b=pose(second,expressions),open=a.open+(b.open-a.open)*mix;
 return {shape:cue.shape,activeShapes:first===second?[first]:[first,second],open,jaw:open*.14,articulation:a.weights.map((v,i)=>v+(b.weights[i]-v)*mix),source:'speech-cue-candidate'};
}
