export const VERSION='hapa.avatar-drive.v1';
export const expressions=['neutral','smile','concern','surprise'];
export const gestures=['rest','pinch','thumbs-up','emphasis'];
export const winks=['none','left','right'];
export const responseSchema={type:'object',additionalProperties:false,required:['version','text','expression','turn','gesture','wink'],properties:{version:{type:'string',enum:[VERSION]},text:{type:'string',minLength:1,maxLength:420},expression:{type:'string',enum:expressions},turn:{type:'number',minimum:-.6,maximum:.6},gesture:{type:'string',enum:gestures},wink:{type:'string',enum:winks}}};
export function validatePlan(p){
 if(!p||typeof p!=='object'||Array.isArray(p))throw Error('Expected one performance object');
 const keys=Object.keys(responseSchema.properties);if(Object.keys(p).length!==keys.length||keys.some(k=>!Object.hasOwn(p,k)))throw Error('Unexpected or missing performance fields');
 if(p.version!==VERSION||typeof p.text!=='string'||!p.text.trim()||p.text.length>420||/[\x00-\x08\x0b-\x1f]/.test(p.text)||/\[\[|\]\]|[<>*]|\p{Extended_Pictographic}/u.test(p.text))throw Error('Invalid speech text or version');
 if(!expressions.includes(p.expression)||!gestures.includes(p.gesture)||!winks.includes(p.wink)||!Number.isFinite(p.turn)||Math.abs(p.turn)>.6)throw Error('Unsupported puppet control');return {...p,text:p.text.trim()};
}
export function parsePlan(text){const cleaned=text.trim().replace(/^```(?:json)?\s*/,'').replace(/\s*```$/,'');return validatePlan(JSON.parse(cleaned));}
export const routes={rest:['ready'],pinch:['ready','pinch-enter','pinch-hold'],'thumbs-up':['ready','thumb-enter','thumb-hold'],emphasis:['ready','pinch-enter','pinch-hold','pinch-accent']};
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
// Audio time is authoritative. Each reply has one intentional gesture with
// anticipation, hold, and return; no model-specified frame coordinates.
export function gestureAt(name,time,duration){const route=routes[name];if(!route||!Number.isFinite(time)||!Number.isFinite(duration)||duration<=0)throw Error('Invalid gesture timing');if(route.length===1)return {a:'ready',b:'ready',t:0};
 const travel=Math.min(1.5,duration*.25),start=Math.min(.25,duration*.05),end=Math.max(start+travel,duration-travel-.15);
 let path=route,elapsed=time-start;if(time>=end){path=[...route].reverse();elapsed=time-end;}else if(elapsed>=travel)return {a:route.at(-1),b:route.at(-1),t:0};
 const local=Math.max(0,Math.min(path.length-1,elapsed/travel*(path.length-1))),i=Math.min(path.length-2,Math.floor(local));return {a:path[i],b:path[i+1],t:smooth(local-i)};
}
export function speechEnvelope(samples){let sq=0;for(const n of samples)sq+=n*n;return Math.min(.85,Math.max(0,(Math.sqrt(sq/samples.length)-.012)*4));}
