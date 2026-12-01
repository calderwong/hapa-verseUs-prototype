/**
 * Install original EMBER Tarot WEBP faces into the ignored local rendition directory.
 * `npm run art:ember -- /path/to/EMBER_Original_Art_Web320.zip` (offline)
 * `npm run art:ember -- --download` (fetch the reviewed public ZIP)
 * No private node content or owner tokens are transmitted by this script.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { resolve, dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { createHash } from 'node:crypto';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const target = join(root, 'public/renditions');
const archiveURL = 'https://raw.githubusercontent.com/calderwong/hapa-ecosystem-explorer/main/tarot/ember-original/EMBER_Original_Art_Web320.zip';
const arg = process.argv[2];
if (!arg || ['--help','-h'].includes(arg)) {
  console.log('Usage: npm run art:ember -- <archive.zip|extracted-folder|--download>');
  console.log('A public 156-card WEBP archive is available in the Hapa Ecosystem Explorer. Nothing is downloaded without --download.');
  process.exit(arg ? 0 : 1);
}
const complete=JSON.parse(readFileSync(join(root,'fixtures/hapa/ember-original-complete.verseus-bundle.json'),'utf8'));
const expected=new Map(complete.definitions.map(x=>x.definition).filter(d=>d.id.startsWith('ember-original.')).map(d=>[d.id,d]));
if(expected.size!==156)throw new Error('Expected exactly 156 original EMBER definitions');
const images=new Map();
function take(name,bytes) {
  if(!name.startsWith('art/') || !name.endsWith('.webp'))return;
  const id=basename(name,'.webp'),def=expected.get(id);
  if(!def)return;
  if(bytes.length<30 || bytes.toString('ascii',0,4)!=='RIFF' || bytes.toString('ascii',8,12)!=='WEBP')
    throw new Error('Not a WEBP original EMBER asset: '+id);
  images.set(id,bytes);
}
if(arg==='--download'||arg.endsWith('.zip')){
  let zip;
  if(arg==='--download'){
    const res=await fetch(archiveURL,{redirect:'follow'});
    if(!res.ok)throw new Error('Art archive fetch failed: HTTP '+res.status);
    const size=Number(res.headers.get('content-length')||0);
    if(size>20_000_000)throw new Error('Art archive unexpectedly large');
    zip=Buffer.from(await res.arrayBuffer());
  } else zip=readFileSync(resolve(arg));
  let offset=0;
  while(offset+30<=zip.length && zip.readUInt32LE(offset)===0x04034b50){
    const flags=zip.readUInt16LE(offset+6),method=zip.readUInt16LE(offset+8),
      compressed=zip.readUInt32LE(offset+18),uncompressed=zip.readUInt32LE(offset+22),
      nameLength=zip.readUInt16LE(offset+26),extraLength=zip.readUInt16LE(offset+28);
    if(flags & 8)throw new Error('Archive uses a ZIP descriptor not supported by the EMBER art installer');
    const nameAt=offset+30,bodyAt=nameAt+nameLength+extraLength,end=bodyAt+compressed;
    if(end>zip.length)throw new Error('Incomplete ZIP payload');
    const name=zip.toString('utf8',nameAt,nameAt+nameLength),slice=zip.subarray(bodyAt,end);
    const body=method===0?slice:method===8?inflateRawSync(slice):null;
    if(!body || body.length!==uncompressed)throw new Error('Unsupported or corrupt ZIP member: '+name);
    take(name,body);
    offset=end;
  }
} else if(existsSync(resolve(arg)) && statSync(resolve(arg)).isDirectory()) {
  const { readdirSync }=await import('node:fs');
  const parent=existsSync(join(resolve(arg),'art'))?join(resolve(arg),'art'):resolve(arg);
  for(const name of readdirSync(parent).filter(x=>x.endsWith('.webp')))take('art/'+name,readFileSync(join(parent,name)));
} else throw new Error('Supply an extracted art folder, original WEBP ZIP, or --download');
const missing=[...expected.keys()].filter(id=>!images.has(id));
if(missing.length)throw new Error('Incomplete EMBER art archive: '+images.size+'/156; missing '+missing.slice(0,4).join(', '));
const cardDir=join(target,'ember-original');mkdirSync(cardDir,{recursive:true});
const defs={};const digests={};
for(const [id,bytes] of [...images.entries()].sort((a,b)=>a[0]<b[0]?-1:1)){
  writeFileSync(join(cardDir,id+'.webp'),bytes);
  const d=expected.get(id);
  defs[id]={file:'ember-original/'+id+'.webp',title:d.title,deck:d.tarot.deck,sourceCardId:id};
  digests[id]=createHash('sha256').update(bytes).digest('hex');
}
const indexFile=join(target,'index.json');
const old=existsSync(indexFile)?JSON.parse(readFileSync(indexFile,'utf8')):{source:null,entries:{}};
old.entries??={};
old.definitions={...(old.definitions??{}),...defs};
old.emberOriginalArt={count:images.size,sourceArchive:archiveURL,creator:'EMBER 🔥',sha256:digests};
writeFileSync(indexFile,JSON.stringify(old,null,2)+'\n');
console.log('Installed '+images.size+' independent EMBER card faces into '+cardDir);
console.log('This is optional presentation media. No rules, Card hashes or replays were changed.');
