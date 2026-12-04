import { NexusReplies } from './nexus-replies.js';
import { h } from '../presentation/dom.js';
import { replayBoard, pieceMentions, CREDIT_REMINDER } from '../nexus/playtest.js';
import { normalizeTesterEmail, TESTER_CREDIT_NOTICE } from '../nexus/tester-credit.js';
import { readTesterCookie, rememberTesterEmail } from './tester-cookie.js';

/** A read-only historical board. Reconstructed from the replay, never applied to the live authority. */
export function boardReview(app, replay, message, back) {
 const anchor = replay.playtest?.anchors.find(a => a.id === message.anchorId);
 if (!anchor) throw Error('This message has no saved board position.');
 const state = replayBoard(replay, anchor), profile = replay.manifest.profile;
 const info = h('p', {class:'small'}, 'Select a piece to inspect its saved details.');
 const grid = h('div', {class:'chat-board', style:`--columns:${profile.board.columns}`, 'aria-label':`Saved board at Tick ${anchor.tick}`});
 const pieces = pieceMentions(state), tagged = new Set(message.mentions.map(m=>m.id));
 for (let row=profile.board.rows;row>=1;row--) for(let col=1;col<=profile.board.columns;col++) {
  const at = pieces.filter(p=>p.position?.row===row&&p.position?.column===col);
  grid.append(h('div',{class:'chat-square'}, h('small',{},`R${row} C${col}`),...at.map(p=>h('button',{class:`chat-piece seat-${p.owner}${tagged.has(p.id)?' tagged':''}`,title:p.label,onclick:()=>{
   const saved=state.parties[p.id];const members=Object.values(saved.slots).map(id=>state.members[id]).filter(m=>m?.alive);
   info.textContent=`${p.label} · R${row} C${col} · facing ${saved.facing} · ${members.length} members · ${members.map(m=>`${m.archetype} ${m.hp/profile.geometry.scale} HP`).join(', ')}`;
  }},`${p.owner} ${state.parties[p.id].mount||'Pawn'}${tagged.has(p.id)?' @':''}`))));
 }
 app._sheet(h('section',{class:'card-sheet chat-review'},h('h2',{},`Board at Tick ${anchor.tick}`),h('p',{},message.text),h('p',{class:'small dim'},'Saved replay position · read only. Your live game continues unchanged.'),grid,info,
  h('details',{},h('summary',{},'Position and public plans'),h('pre',{},JSON.stringify({stateHash:anchor.stateHash,historyCount:anchor.historyCount,plans:anchor.plans??anchor.locked,choices:anchor.choices},null,2))),
  h('button',{onclick:()=>app._closeSheet()},'Return to game')),back);
}
export function replayReview(app, replay) {
 if (!replay?.playtest?.messages?.length || replay.kind!=='hapa-versus-replay') throw Error('This replay has no playtesting chat.');
 app._sheet(h('section',{class:'card-sheet'},h('h2',{},'Playtesting conversation'),h('p',{class:'small'},'Choose a message to open the board at its saved replay position.'),
  ...replay.playtest.messages.map(m=>h('p',{},h('button',{onclick:()=>boardReview(app,replay,m)},`${m.role==='user'?'Player':'Avatar'}: ${m.text}`))),h('button',{onclick:()=>app._closeSheet()},'Close')));
}
export class PlaytestUI {
 constructor(app, host, snap) {
  Object.assign(this,{app,host,closed:false,data:snap.playtest??{anchors:[],messages:[]},credit:snap.testerCredit??{},mentions:[],anchor:null,picking:false});
  if(app.table?.opponent)this.replies=new NexusReplies(app.table.opponent);
  this.seen=new Set(this.data.messages.map(m=>m.id));
  this.indicator=h('button',{class:'chat-credit','aria-label':'Tester email status',onclick:()=>this.emailPanel()},'');
  this.history=h('div',{class:'chat-history','aria-label':'Recent chat history',role:'log'});
  this.note=h('p',{class:'small',role:'status'});
  this.tags=h('div',{class:'chat-tags'});this.menu=h('div',{class:'chat-mentions',hidden:true});
  this.input=h('textarea',{rows:2,maxlength:2000,'aria-label':'Chat message',placeholder:'Comment on the game… type @ to tag a piece',onfocus:()=>this.capture(),oninput:()=>{if (/@[^\s]*$/.test(this.input.value))this.showMentions();},onkeydown:e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();this.send();}}});
  this.sendButton=h('button',{type:'submit'},'Send');
  this.el=h('aside',{class:'playtest-chat','aria-label':'Playtesting chat'},this.indicator,h('div',{class:'chat-title'},h('strong',{},'Chat'),h('button',{'aria-label':'Collapse chat',onclick:()=>{const hidden=!this.body.hidden;this.body.hidden=hidden;this.el.classList.toggle('collapsed',hidden);}},'−')));
  this.body=h('div',{class:'chat-body'},this.history,h('p',{class:'small dim'},'Messages and board positions are saved with this game for playtesting. The avatar sees the latest 12 messages. Replies may be mistaken.'),this.tags,this.menu,
   h('form',{onsubmit:e=>{e.preventDefault();this.send();}},this.input,h('div',{class:'row'},h('button',{type:'button',onclick:()=>this.showMentions()},'@ Piece'),h('button',{type:'button',onclick:async()=>{await this.capture();if(this.anchor){this.picking=true;this.note.textContent='Click a piece on the table to tag it. Esc cancels.';}}},'Pick on board'),this.sendButton)),this.note);
  this.el.append(this.body);app.el.world.append(this.el);
  for(const e of ['pointerdown','wheel','contextmenu','keydown'])this.el.addEventListener(e,event=>event.stopPropagation());
  this.off=host.onEvent(e=>{if(this.closed)return;if(e.kind==='playtest')this.update(e.playtest);if(e.kind==='testerCredit'){this.credit=e.testerCredit;app.nexusTelemetry.testerCredit=this.credit;this.drawCredit();}});
  this.drawCredit();this.update(this.data);
  const last=this.data.messages.filter(m=>m.role==='avatar').at(-1);if(last)this.replies?.show(last);
  host.call('playtest.get').then(data=>{if(!this.closed){this.update(data);const reminder=data.messages.find(m=>m.id==='credit-reminder');if(reminder&&!this.credit.captured){if(!this.replies?.message)this.replies?.show(reminder);this.indicator.classList.add('credit-highlight');}}}).catch(e=>this.note.textContent=e.message);
  if(app.table?.opponent){const opponent=app.table.opponent, say=opponent.say.bind(opponent);opponent.say=line=>{if(line?.kind==='greeting'&&!this.credit.captured){const text=`${line.text} ${CREDIT_REMINDER}`;line={...line,text,plan:{...line.plan,text}};}return say(line);};}
  if(app.table?.opponent)app.table.opponent.ask=(text)=>{this.body.hidden=false;this.input.value=text;this.input.focus();this.send();};
 }
 drawCredit(){this.indicator.textContent=this.credit.captured?'✓ Email attached · tester credit':'○ No email · Add email';this.indicator.setAttribute('aria-label',this.indicator.textContent);this.indicator.classList.toggle('attached',!!this.credit.captured);if(this.credit.captured)this.indicator.classList.remove('credit-highlight');}

 update(data){if(this.closed)return;this.data=data;this.app.session.replay.playtest={schema:data.schema,anchors:data.anchors,messages:data.messages};this.sendButton.disabled=!!data.pending;this.note.textContent=data.pending?'Saved · waiting for the avatar’s reply…':'';this.replies?.setPending(data.pending);
  this.history.replaceChildren(...data.messages.slice(-30).map(m=>h('article',{class:`chat-line ${m.role}`},h('b',{},m.role==='user'?'You':this.app.table?.name??'Avatar'),h('span',{class:'small dim'},` · ${m.producer==='model'?'model reply':m.producer==='host-notice'?'notice':'player'}${m.latencyMs?` · ${(m.latencyMs/1000).toFixed(1)}s`:''}`),h('p',{},m.text),m.role==='avatar'?h('button',{class:'linkish small',onclick:()=>this.replies?.show(m)},'Read answer'):null,
   h('button',{class:'linkish small',onclick:()=>{try{boardReview(this.app,this.app.session.replay,m,this.input);}catch(e){this.note.textContent=e.message;}}},`View board · Tick ${data.anchors.find(a=>a.id===m.anchorId)?.tick??'?'}`))));this.history.scrollTop=this.history.scrollHeight;
  for(const m of data.messages){if(!this.seen.has(m.id)&&m.role==='avatar')this.replies?.show(m,{fresh:true});this.seen.add(m.id);}
 }
 async capture(){if(this.anchor||this.capturing||this.closed)return this.capturing;if(this.app.playback||this.app.resolving){this.note.textContent='Let this move finish playing, then write your comment.';return;}
  this.capturing=this.host.call('playtest.anchor').then(r=>{if(!this.closed){this.anchor=r.anchor;this.pieces=r.pieces;this.note.textContent=`Commenting on Tick ${r.anchor.tick}.`;}}).catch(e=>{this.note.textContent=e.message;}).finally(()=>{this.capturing=null;});return this.capturing;}
 async showMentions(){await this.capture();if(!this.anchor)return;this.menu.hidden=false;const q=(/@([^\s]*)$/.exec(this.input.value)?.[1]??'').toLowerCase();this.menu.replaceChildren(...this.pieces.filter(p=>p.label.toLowerCase().includes(q)).map(p=>h('button',{type:'button',onclick:()=>this.tag(p.id)},`@${p.label}`)));}
 tag(id){const p=this.pieces?.find(p=>p.id===id);if(!p){this.note.textContent='That piece is not in the saved position. Send this comment or clear it to start a new position.';return;}if(this.mentions.length>=8&&!this.mentions.includes(id))return;
  if(!this.mentions.includes(id))this.mentions.push(id);this.input.value=this.input.value.replace(/@[^\s]*$/,'')+`@${id} `;this.menu.hidden=true;this.picking=false;this.note.textContent=`Tagged ${p.label} at Tick ${this.anchor.tick}.`;this.tags.replaceChildren(...this.mentions.map(id=>h('button',{type:'button',onclick:()=>{this.mentions=this.mentions.filter(x=>x!==id);this.input.value=this.input.value.replaceAll(`@${id}`,'');this.tags.querySelector(`[data-piece="${id}"]`)?.remove();},'data-piece':id},`@${id} ×`)));this.input.focus();}
 async send(){if(this.closed||this.sending||this.data.pending||!this.input.value.trim())return;await this.capture();if(!this.anchor)return;
  const payload={id:this.retryId??crypto.randomUUID(),text:this.input.value.trim(),anchorId:this.anchor.id,mentions:this.mentions.filter(id=>this.input.value.includes(`@${id}`))};this.retryId=payload.id;this.sending=true;this.sendButton.disabled=true;this.note.textContent='Saving your comment…';
  try{const data=await this.host.call('playtest.send',payload);if(this.closed)return;this.input.value='';this.anchor=null;this.mentions=[];this.tags.replaceChildren();this.retryId=null;this.update(data);}
  catch(e){this.note.textContent=`${e.message} Your draft is kept; Send retries the same message.`;}
  finally{this.sending=false;this.sendButton.disabled=!!this.data.pending;}
 }
 emailPanel(){if(this.credit.captured){this.note.textContent='Email attached privately to this game, including earlier chat. It is not shown to other players.';return;}
  this.indicator.classList.remove('credit-highlight');const email=h('input',{type:'email',required:true,maxlength:254,value:readTesterCookie(),'aria-label':'Email for this game',autocomplete:'email'}),remember=h('input',{type:'checkbox',checked:true,'aria-label':'Remember email on this browser'}),note=h('p',{role:'status'});
  const save=h('button',{type:'submit',class:'primary'},'Attach email');
  this.app._sheet(h('form',{class:'card-sheet',onsubmit:async e=>{e.preventDefault();if(!email.reportValidity())return;save.disabled=true;note.textContent='Saving email with this game…';try{const value=normalizeTesterEmail(email.value);this.credit=await this.host.call('playtest.email',{email:value,notice:TESTER_CREDIT_NOTICE});rememberTesterEmail(value,remember.checked);this.app.nexusTelemetry.testerCredit=this.credit;this.drawCredit();this.app._closeSheet();this.note.textContent='Email saved for credit on this whole game and its chat.';}catch(e){note.textContent=e.message;}finally{save.disabled=false;}}},h('h2',{},'Add email for tester credit'),h('p',{},'Optional: let Calder keep your email privately with this game and all its playtesting comments, including earlier messages, to recognize your help later. This is not a mailing-list signup or verified identity.'),email,h('label',{},remember,' Remember for 180 days'),note,save,h('button',{type:'button',onclick:()=>this.app._closeSheet()},'Keep playing anonymously')),this.indicator);
 }
 dispose(){this.closed=true;this.replies?.dispose();this.off?.();this.el.remove();}
}
