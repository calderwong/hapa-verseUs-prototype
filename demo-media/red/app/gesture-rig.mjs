// Private Red study: source-space joints, hand-drawn isolation envelopes.
// The limb is skinned in layers; original GPT Image assets remain untouched.
export const rigs = {
 ready:{c:[207,820],e:[190,1000],w:[350,1060],h:[438,1090], fore:[[90,925],[215,905],[350,1004],[449,1003],[555,1045],[565,1140],[470,1175],[380,1150],[310,1110],[170,1100],[100,1040]]},
 'pinch-enter':{c:[210,825],e:[190,1005],w:[286,923],h:[323,845],fore:[[105,940],[237,890],[243,830],[345,733],[390,737],[400,850],[380,936],[317,974],[276,1067],[175,1094],[110,1040]]},
 'pinch-hold':{c:[215,822],e:[185,990],w:[229,802],h:[230,727],fore:[[90,940],[117,870],[152,759],[152,715],[238,592],[283,595],[299,662],[301,755],[281,815],[297,956],[260,1044],[195,1082],[133,1050]]},
 'pinch-accent':{c:[200,785],e:[222,953],w:[316,716],h:[333,637],fore:[[117,889],[158,819],[245,739],[270,677],[257,620],[340,506],[387,509],[404,565],[403,652],[381,705],[359,745],[352,866],[339,942],[272,1010],[216,1043],[154,1008]]},
 'thumb-enter':{c:[204,820],e:[175,978],w:[311,930],h:[380,884],fore:[[90,915],[202,881],[298,877],[340,817],[386,777],[413,740],[436,747],[435,782],[406,814],[450,813],[467,850],[465,924],[446,956],[382,978],[328,976],[270,1036],[213,1055],[151,1047],[109,1032]]},
 'thumb-hold':{c:[207,810],e:[171,973],w:[245,812],h:[290,746],fore:[[78,925],[128,850],[193,778],[253,678],[283,652],[283,587],[290,569],[315,573],[333,603],[330,663],[369,669],[384,696],[389,775],[371,812],[310,839],[278,851],[281,961],[246,1005],[171,1060],[123,1030]]},
 bridge:{c:[207,810],e:[171,973],w:[239,817],h:[280,748],fore:[[78,925],[128,850],[196,778],[225,687],[261,668],[281,650],[304,647],[324,662],[343,669],[347,704],[351,779],[335,813],[284,838],[278,859],[281,961],[246,1005],[171,1060],[123,1030]]}
};
rigs.curl={...rigs['pinch-hold'],w:[229,816],h:[236,750]};
rigs['thumb-half']={...rigs['thumb-hold']};
export const labels={curl:'Curl fingers','thumb-half':'Open thumb',ready:'Ready at waist','pinch-enter':'Gather and lift','pinch-hold':'Pinched fingers','pinch-accent':'Emphasis','thumb-enter':'Lower thumbs up','thumb-hold':'Thumbs up',bridge:'Relax fingers'};
export const lerp=(a,b,t)=>a+(b-a)*t;
export const mixPoint=(a,b,t)=>a.map((v,i)=>lerp(v,b[i],t));
export const smooth=t=>t*t*(3-2*t);
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const angle=(a,b)=>Math.atan2(b[1]-a[1],b[0]-a[0]);
function mixAngle(a,b,t){let d=b-a;while(d>Math.PI)d-=2*Math.PI;while(d< -Math.PI)d+=2*Math.PI;return a+d*t}
function joint(a,b,pa,pb,out,t){const q=mixAngle(angle(a[pa],a[pb]),angle(b[pa],b[pb]),t),l=lerp(distance(a[pa],a[pb]),distance(b[pa],b[pb]),t);return [out[0]+Math.cos(q)*l,out[1]+Math.sin(q)*l]}
export function poseBetween(a,b,t){const c=[207,820],e=mixPoint(a.e,b.e,t),w=joint(a,b,'e','w',e,t),h=joint(a,b,'w','h',w,t);return {c,e,w,h}}
function bone(p,a,b,c,d){const l=distance(a,b),dx=(b[0]-a[0])/l,dy=(b[1]-a[1])/l,x=p[0]-a[0],y=p[1]-a[1],u=(x*dx+y*dy)/l,v=-x*dy+y*dx,n=distance(c,d),nx=(d[0]-c[0])/n,ny=(d[1]-c[1])/n;return [c[0]+u*n*nx-v*ny,c[1]+u*n*ny+v*nx]}
export function inside(p,poly){let yes=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])yes=!yes}return yes}
function segmentDistance(p,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy)));return distance(p,[a[0]+t*dx,a[1]+t*dy])}
export function deform(p,r,q){
 const upper=bone(p,r.c,r.e,q.c,q.e),lower=bone(p,r.e,r.w,q.e,q.w),hand=bone(p,r.w,r.h,q.w,q.h);
 const v=[r.h[0]-r.w[0],r.h[1]-r.w[1]],l=Math.hypot(...v),handT=smooth(Math.max(0,Math.min(1,((p[0]-r.w[0])*v[0]/l+(p[1]-r.w[1])*v[1]/l+45)/90)));
 const du=segmentDistance(p,r.c,r.e),df=segmentDistance(p,r.e,r.w),wu=1/(1+(du/32)**4),wf=1/(1+(df/32)**4),foreT=wf/(wu+wf);
 return mixPoint(mixPoint(upper,lower,foreT),hand,handT);
}
export const sequence=[['ready',.7],['pinch-enter',.55],['pinch-hold',.65],['pinch-hold',.55],['pinch-accent',.4],['pinch-hold',.45],['curl',.3],['bridge',.3],['thumb-half',.3],['thumb-hold',.3],['thumb-hold',.9],['thumb-half',.25],['bridge',.25],['curl',.3],['pinch-hold',.3],['pinch-accent',.4],['pinch-hold',.45],['pinch-enter',.6],['ready',.7],['ready',.5]];
// Entries hold destination plus travel time; the first entry is the initial hold.
export const duration=sequence.reduce((sum,s)=>sum+s[1],0);
export function sample(time){time=Math.max(0,Math.min(duration,time));let cursor=0,prev=sequence[0][0];for(const [next,seconds] of sequence){if(time<=cursor+seconds)return {a:prev,b:next,t:smooth((time-cursor)/seconds)};cursor+=seconds;prev=next}return {a:prev,b:prev,t:0}}
