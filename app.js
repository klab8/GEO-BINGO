'use strict';
const $=id=>document.getElementById(id),STORAGE='klab8.geo-bingo.v1',CATS=['自然・地形','道路・交通','地名・行政区画'],SYMBOLS=['△','↝','⌖'],LINES=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]],LIME='#C4F82A',GOOGLE_MAPS='https://www.google.com/maps/';
const mq=matchMedia('(max-width:690px)');
let db={games:{},current:null},prompts=[],byId=new Map(),game=null,selected=null,toastTimer;
const escapeHTML=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function dateKey(d=new Date()){const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(d).map(({type,value})=>[type,value]));return p.year+p.month+p.day}
function dateLabel(k){return k.length===8?k.slice(0,4)+'.'+k.slice(4,6)+'.'+k.slice(6):k}
function entryDate(e){return Number.isFinite(e.time)&&e.time>0?dateLabel(dateKey(new Date(e.time))):'日付未記録'}
function hash(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
function rng(seed){let a=hash(seed);return ()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}
function shuffle(array,rand){const a=[...array];for(let i=a.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function dailyCode(){return 'D-'+dateKey()}
function newCode(level){const bytes=new Uint8Array(3);crypto.getRandomValues(bytes);return 'F-'+({MIX:'M',EASY:'E',NORMAL:'N',HARD:'H'}[level]||'M')+'-'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('').toUpperCase()}
function normalizeCode(s){return String(s).trim().toUpperCase()}
function isCode(s){
 if(/^F-[MENH]-[A-F0-9]{6}$/.test(s))return true;
 if(!/^D-\d{8}$/.test(s))return false;
 const k=s.slice(2),year=Number(k.slice(0,4)),month=Number(k.slice(4,6)),day=Number(k.slice(6));
 if(year<2000||year>2100||month<1||month>12||day<1||day>31)return false;
 const d=new Date(Date.UTC(year,month-1,day));return d.getUTCMonth()===month-1&&d.getUTCDate()===day;
}
function difficulty(code){return code.startsWith('D-')?'MIX':({M:'MIX',E:'EASY',N:'NORMAL',H:'HARD'}[code[2]]||'MIX')}
function generateCard(code){
 const rand=rng('GEO-BINGO-v1:'+code),level=difficulty(code),out=[];
 for(const c of CATS){
  if(level==='MIX')for(const d of ['EASY','NORMAL','HARD'])out.push(shuffle(prompts.filter(p=>p.category===c&&p.difficulty===d),rand)[0].id);
  else out.push(...shuffle(prompts.filter(p=>p.category===c&&p.difficulty===level),rand).slice(0,3).map(p=>p.id));
 }
 return shuffle(out,rand);
}
function validRecord(e){return !!(e&&typeof e.name==='string'&&e.name.trim()&&typeof e.reason==='string'&&e.reason.trim())}
function visited(e){return validRecord(e)&&e.visited===true}
function mapURL(query='',route=false){const q=String(query).trim();if(!q)return GOOGLE_MAPS;const u=new URL(route?'dir/':'search/',GOOGLE_MAPS);u.searchParams.set('api','1');u.searchParams.set(route?'destination':'query',q);return u.href}
function mapLink(q,label='Google Mapsで場所を見る'){return '<a class="maps-btn" target="_blank" rel="noopener noreferrer" href="'+escapeHTML(mapURL(q))+'">'+escapeHTML(label)+'</a>'}
function getGame(code){
 if(!db.games[code])db.games[code]={code,card:generateCard(code),entries:{},drafts:{},selected:null,created:Date.now()};
 const g=db.games[code];g.code=code;if(!Array.isArray(g.card)||g.card.length!==9||new Set(g.card).size!==9||!g.card.every(id=>byId.has(id)))g.card=generateCard(code);
 if(!g.entries||typeof g.entries!=='object'||Array.isArray(g.entries))g.entries={};
 for(const k of Object.keys(g.entries))if(!g.card.includes(Number(k))||!validRecord(g.entries[k]))delete g.entries[k];
 if(!g.drafts||typeof g.drafts!=='object'||Array.isArray(g.drafts))g.drafts={};
 for(const k of Object.keys(g.drafts)){const d=g.drafts[k];if(!g.card.includes(Number(k))||!d||typeof d!=='object')delete g.drafts[k];else{d.name=typeof d.name==='string'?d.name.slice(0,100):'';d.reason=typeof d.reason==='string'?d.reason.slice(0,220):''}}
 if(!g.card.includes(g.selected))g.selected=null;return g;
}
function save(){try{localStorage.setItem(STORAGE,JSON.stringify(db))}catch(e){if(!save.warned){save.warned=true;toast('端末への保存に失敗しました。ブラウザの設定をご確認ください。')}}}
function readStorage(){try{const v=JSON.parse(localStorage.getItem(STORAGE)||'null');if(!v||typeof v!=='object')return;if(v.games&&typeof v.games==='object')for(const c of Object.keys(v.games))if(isCode(c)&&v.games[c]&&typeof v.games[c]==='object')db.games[c]=v.games[c];if(typeof v.current==='string'&&isCode(v.current)&&db.games[v.current])db.current=v.current}catch(e){console.warn('保存データの読み込みに失敗しました',e)}}
function stats(g=game){const done=g.card.map(id=>visited(g.entries[id])),lines=LINES.filter(line=>line.every(i=>done[i]));const days=new Set(g.card.filter((id,i)=>done[i]&&Number.isFinite(g.entries[id].time)&&g.entries[id].time>0).map(id=>dateKey(new Date(g.entries[id].time)))).size;return {count:done.filter(Boolean).length,lines,win:new Set(lines.flat()),perfect:done.every(Boolean),days}}
const dialog=$('dialog');
function toast(msg,type=''){const el=$('toast');(dialog.open?dialog:document.body).append(el);el.textContent=msg;el.className='toast'+(type?' '+type:'');el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,3400)}
function switchGame(code){if(!isCode(code))return;game=getGame(code);db.current=code;selected=game.selected||game.card.find(id=>!visited(game.entries[id]))||game.card[0];game.selected=selected;render();save()}
function header(){
 const s=stats(),isDaily=game.code.startsWith('D-'),isToday=game.code===dailyCode();document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('active',b.dataset.mode===(isDaily?'daily':'free')));
 $('modeLabel').textContent=isDaily?'DAILY CHALLENGE':'FREE EXPLORATION';$('dateLabel').textContent=isDaily?dateLabel(game.code.slice(2)):dateLabel(dateKey(new Date(game.created||Date.now())));
 $('modeTitle').innerHTML=(isDaily?(isToday?'今日のビンゴ':'デイリービンゴ'):'フリービンゴ')+'<span class="period">.</span>';
 $('modeDesc').textContent=s.perfect?'パーフェクト達成。9つの場所を訪れました。':s.lines.length?'ビンゴ達成。次の目的地を見つけよう。':isDaily&&!isToday?'以前のカードを引き続き探索できます。':'日本の地理を、実際に見つけに行こう。';
 $('foundStat').innerHTML=s.count+'<small> / 9</small>';$('bingoStat').innerHTML=s.lines.length+'<small> / 8</small>';$('daysStat').innerHTML=s.days+'<small> 日</small>';$('progressFill').style.width=s.count/9*100+'%';$('cardCode').textContent=game.code;$('difficultyText').textContent=difficulty(game.code);$('newGame').textContent=isDaily?'＋ 新しいフリーカード':'↻ 新しいカード';$('resultBtn').textContent=s.perfect?'PERFECT':'リザルト'
}
function tileStatus(id){const e=game.entries[id];return visited(e)?'✓ '+e.name:game.drafts[id]?.name.trim()?'候補あり':validRecord(e)?'旧版の発見':byId.get(id).category}
function renderBoard(flash=false){
 const s=stats(),board=$('board');board.replaceChildren();
 game.card.forEach((id,i)=>{const p=byId.get(id),done=visited(game.entries[id]),b=document.createElement('button');b.type='button';b.className='tile'+(done?' done':'')+(selected===id?' active':'')+(s.win.has(i)?' win':'')+(!done&&game.drafts[id]?.name.trim()?' saved':'');b.dataset.id=id;b.setAttribute('aria-pressed',String(selected===id));b.setAttribute('aria-label',p.title+'、'+p.difficulty+'、'+(done?'訪問済み':'未訪問'));b.innerHTML='<div class="tile-top"><span class="tile-symbol" aria-hidden="true">'+SYMBOLS[CATS.indexOf(p.category)]+'</span><span class="'+(done?'tile-check':'tile-level')+'">'+(done?'✓':p.difficulty)+'</span></div><div class="tile-title">'+escapeHTML(p.title)+'</div><div class="tile-cat">'+escapeHTML(tileStatus(id))+'</div>';b.onclick=()=>selectTile(id);board.append(b)});
 if(flash)requestAnimationFrame(()=>{const cells=[...board.querySelectorAll('.tile')];for(const line of s.lines){const a=cells[line[0]],b=cells[line[2]];if(!a||!b)continue;const x=a.offsetLeft+a.offsetWidth/2,y=a.offsetTop+a.offsetHeight/2,dx=b.offsetLeft+b.offsetWidth/2-x,dy=b.offsetTop+b.offsetHeight/2-y;const glow=document.createElement('div');glow.className='bingo-glow';glow.style.left=x+'px';glow.style.top=y+'px';glow.style.width=Math.hypot(dx,dy)+'px';glow.style.transform='rotate('+Math.atan2(dy,dx)+'rad)';board.append(glow);setTimeout(()=>glow.remove(),1250)}});
}
function render({flash=false}={}){if(game){header();renderBoard(flash);renderDetail()}}
function selectTile(id,scroll=true){if(!game.card.includes(id))return;selected=id;game.selected=id;save();render();if(scroll&&mq.matches)requestAnimationFrame(()=>$('detailPanel').scrollIntoView({block:'start',behavior:'smooth'}))}
function updateTileDraft(){const t=$('board').querySelector('[data-id="'+selected+'"]');if(t){t.classList.toggle('saved',!!game.drafts[selected]?.name.trim());t.querySelector('.tile-cat').textContent=tileStatus(selected)}}
function renderDetail(){
 const el=$('detail');if(!selected){el.className='detail empty';el.innerHTML='<h2>行きたい場所を探そう。</h2><p>ビンゴカードからお題を選び、実際に訪れた場所を記録します。</p>'+mapLink('','Google Mapsを開く');return}
 el.className='detail';const p=byId.get(selected),e=game.entries[selected],already=visited(e);
 const head='<div class="detail-header"><div class="info-row"><span>'+escapeHTML(p.category)+'</span><span class="chip">'+p.difficulty+'</span></div><h2>'+escapeHTML(p.title)+'</h2><p class="hint"><b>ヒント</b>'+escapeHTML(p.hint)+'</p></div>';
 const safe='<p class="safety">安全に訪問できる公共の場所から確認しよう。立入禁止区域・線路・車道上などに入らず、運転中は操作しないでください。</p>';
 if(already){
  el.innerHTML=head+'<div class="detail-body"><div class="visit-summary"><span class="tag">✓ 訪問済み · '+entryDate(e)+'</span><strong>'+escapeHTML(e.name)+'</strong><p>'+escapeHTML(e.reason)+'</p></div>'+mapLink(e.name)+'<button class="danger-btn" id="removeEntry">訪問記録を取り消す</button><button class="secondary-btn back-board" id="backToBoard">カードに戻る</button></div>';
  $('removeEntry').onclick=()=>{const id=selected,g=game;showConfirm('訪問を取り消す？','このマスの訪問記録を取り消します。場所と理由は行き先候補として残します。',()=>{const old=g.entries[id];g.drafts[id]={name:old.name,reason:old.reason};delete g.entries[id];save();render();toast('訪問記録を取り消しました。')})};
 }else{
  const old=validRecord(e),draft=game.drafts[selected]||{name:old?e.name:'',reason:old?e.reason:''};
  el.innerHTML=head+'<div class="detail-body"><div class="section-form"><h3>行き先を探す</h3><label class="field">場所名・住所（候補）<input id="placeName" maxlength="100" placeholder="場所名や地域＋キーワード" autocomplete="off"></label><div class="button-stack"><a class="maps-btn" id="mapsSearch" target="_blank" rel="noopener noreferrer" href="'+GOOGLE_MAPS+'"><span class="maps-icon" aria-hidden="true"></span><span id="mapsSearchText">Google Mapsを開く</span></a><a class="secondary-btn disabled" id="mapsRoute" target="_blank" rel="noopener noreferrer" aria-disabled="true" tabindex="-1">経路を見る</a></div><p>Google Mapsで場所を確認してから出かけよう。入力した候補は端末に保存されます。</p></div><hr class="separate"><form id="visitForm" class="section-form"><h3>訪問を記録する</h3>'+(old?'<p class="legacy-note">旧版の地図上の記録が残っています。実際に訪れたら訪問として登録できます。</p>':'')+'<label class="field">お題に合う理由・発見メモ<textarea id="placeReason" maxlength="220" placeholder="現地で何を見つけた？" required></textarea></label><label class="check-row"><input id="visitedCheck" type="checkbox" required><span>実際にこの場所を訪れた（自己申告）</span></label><button class="primary-btn" type="submit" id="visitSubmit" disabled>✓ 訪問として登録</button></form>'+safe+'<button class="secondary-btn back-board" id="backToBoard">カードに戻る</button></div>';
  $('placeName').value=draft.name;$('placeReason').value=draft.reason;
  const sync=()=>{const name=$('placeName').value.trim(),reason=$('placeReason').value.trim();$('mapsSearch').href=mapURL(name);$('mapsSearchText').textContent=name?'Google Mapsで検索':'Google Mapsを開く';const route=$('mapsRoute');if(name){route.href=mapURL(name,true);route.classList.remove('disabled');route.removeAttribute('aria-disabled');route.removeAttribute('tabindex')}else{route.removeAttribute('href');route.classList.add('disabled');route.setAttribute('aria-disabled','true');route.tabIndex=-1}$('visitSubmit').disabled=!(name&&reason&&$('visitedCheck').checked)};
  const persist=()=>{const name=$('placeName').value,reason=$('placeReason').value;if(name.trim()||reason.trim())game.drafts[selected]={name,reason};else delete game.drafts[selected];save();updateTileDraft();sync()};
  $('placeName').oninput=persist;$('placeReason').oninput=persist;$('visitedCheck').onchange=sync;$('mapsSearch').onclick=()=>persist();$('mapsRoute').onclick=()=>persist();
  $('visitForm').onsubmit=ev=>{ev.preventDefault();const name=$('placeName').value.trim(),reason=$('placeReason').value.trim();if(!$('visitedCheck').checked||!name||!reason){toast('場所名、メモ、訪問の確認を入力してください。');return}register(name,reason)};$('placeName').addEventListener('keydown',ev=>{if(ev.key==='Enter'){ev.preventDefault();$('mapsSearch').click()}});sync();
 }
 $('backToBoard').onclick=()=>$('cardPanel').scrollIntoView({block:'start',behavior:'smooth'});
}
function register(name,reason){if(!selected||visited(game.entries[selected]))return;const before=stats();game.entries[selected]={name,reason,time:Date.now(),visited:true};delete game.drafts[selected];const after=stats();save();render({flash:after.lines.length>before.lines.length});if(after.perfect){toast('PERFECT！ 全9マスを訪問しました。','success');setTimeout(showResult,850)}else if(after.lines.length>before.lines.length)toast('BINGO！ '+after.lines.length+' ライン成立','success');else toast('訪問を登録しました '+after.count+' / 9','success');if(mq.matches)requestAnimationFrame(()=>$('cardPanel').scrollIntoView({block:'start',behavior:'smooth'}))}
function openDialog(title,content){$('dialogTitle').textContent=title;const b=$('dialogBody');b.className='dialog-body';b.innerHTML=content;if(!dialog.open)dialog.showModal();return b}
function closeDialog(){if(dialog.open)dialog.close();document.body.append($('toast'))}
function showConfirm(title,message,onYes){openDialog(title,'<p>'+escapeHTML(message)+'</p><div class="row"><button class="secondary-btn" id="confirmNo">キャンセル</button><button class="primary-btn" id="confirmYes">取り消す</button></div>');$('confirmNo').onclick=closeDialog;$('confirmYes').onclick=()=>{closeDialog();onYes()}}
function showHelp(){openDialog('遊び方','<p><strong>地図の向こう側へ出かけよう。</strong> お題に合う場所を探し、実際に訪問するビンゴゲームです。</p><ol><li>カードのマスを選び、ヒントを確認。</li><li>Google Mapsで候補地を探す。場所名が分かれば入力して経路を開く。</li><li>安全に訪れる。対象が危険・立入禁止の場合は、公共の観察地点から確認する。</li><li>実際に訪れたら、場所の名前と発見メモを入力し、訪問を登録。</li><li>縦・横・斜めが揃えばビンゴ。全9マスでパーフェクト。</li></ol><h3>モード</h3><p>デイリーは日本時間の午前0時に新しい共通カードが登場します。以前のカードも続けて遊べます。フリーモードなら期限なしで自分のペースで探索できます。</p><h3>記録について</h3><p>位置情報やGPSの取得は行わず、訪問は自己申告で記録します。情報は端末内に保存します。行き先検索・経路表示はGoogle Mapsで確認してください。</p><button class="primary-btn" id="helpOK">探索を始める</button>');$('helpOK').onclick=closeDialog}
function showFree(){
 openDialog('カードを選ぶ','<p>難易度を選び、新しいカードを作成しよう。以前のカードも再開できます。</p><label>難易度<select id="level"><option value="MIX">MIX — バランスよく</option><option value="EASY">EASY — やさしい</option><option value="NORMAL">NORMAL — じっくり</option><option value="HARD">HARD — 探検家向け</option></select></label><button id="createFree" class="primary-btn">新しいカードを生成</button><h3>カードコードから遊ぶ</h3><form id="joinForm" class="field-grid"><input class="dialog-input" id="joinCode" required aria-label="カードコード" placeholder="F-M-1A2B3C / D-YYYYMMDD" maxlength="12"><button class="secondary-btn" type="submit">このカードで遊ぶ</button></form><div id="recentGames"></div>');
 $('level').value=game?.code.startsWith('F-')?difficulty(game.code):'MIX';$('createFree').onclick=()=>{let c=newCode($('level').value);while(db.games[c])c=newCode($('level').value);closeDialog();switchGame(c);window.scrollTo({top:0});toast('新しいカードを生成しました。')};
 $('joinForm').onsubmit=ev=>{ev.preventDefault();const c=normalizeCode($('joinCode').value);if(!isCode(c)){toast('カードコードの形式を確認してください。');return}closeDialog();switchGame(c);window.scrollTo({top:0});toast('カードを開きました。')};
 const recent=Object.keys(db.games).filter(c=>c!==game.code).sort((a,b)=>(db.games[b].created||0)-(db.games[a].created||0));if(recent.length){const box=$('recentGames'),h=document.createElement('h3');h.textContent='以前のカード';box.append(h);const list=document.createElement('div');list.className='discoveries';recent.forEach(c=>{const g=getGame(c),b=document.createElement('button');b.className='discovery';b.innerHTML='<div><strong>'+escapeHTML(c)+'</strong><small>'+stats(g).count+' / 9 訪問</small></div>';b.onclick=()=>{closeDialog();switchGame(c);window.scrollTo({top:0})};list.append(b)});box.append(list)}
}
function records(g){return g.card.flatMap((id,i)=>validRecord(g.entries[id])?[{...g.entries[id],code:g.code,prompt:byId.get(id).title,id,index:i+1}]:[])}
function allRecords(){return Object.keys(db.games).flatMap(c=>records(getGame(c))).sort((a,b)=>(b.time||0)-(a.time||0))}
function focusRecord(item){closeDialog();switchGame(item.code);selectTile(item.id,true)}
function addRecordList(root,list){if(!list.length){const p=document.createElement('p');p.textContent='まだ訪問記録はありません。お題に合う場所を訪れよう。';root.append(p);return}const group=document.createElement('div');group.className='discoveries';list.forEach(item=>{const b=document.createElement('button');b.className='discovery';const badge=document.createElement('span');badge.className='discovery-badge'+(visited(item)?'':' legacy');badge.textContent=visited(item)?'✓':'⌖';const div=document.createElement('div'),title=document.createElement('strong'),desc=document.createElement('small');title.textContent=item.name;desc.textContent=item.prompt+' · '+(visited(item)?entryDate(item):'地図版の発見・未訪問');div.append(title,desc);b.append(badge,div);b.onclick=()=>focusRecord(item);group.append(b)});root.append(group)}
function showCollection(){const list=allRecords(),v=list.filter(visited),legacy=list.filter(item=>!visited(item));const body=openDialog('訪問コレクション','<div class="result-banner"><em>'+v.length+'</em><span>これまでに登録した訪問</span></div><h3>訪問した場所</h3>');addRecordList(body,v);if(legacy.length){const h=document.createElement('h3');h.textContent='旧版の地図上の発見';body.append(h);addRecordList(body,legacy)}}
function showResult(){if(!game)return;const s=stats(),body=openDialog('探索リザルト','<div class="result-banner"><em>'+(s.perfect?'PERFECT':s.lines.length?s.lines.length+' BINGO':s.count+' / 9')+'</em><span>'+s.count+' / 9 訪問　·　'+s.lines.length+' ライン　·　'+s.days+' 日</span></div><button id="saveCard" class="primary-btn">カード画像を保存（PNG）</button><p>カードコード：'+escapeHTML(game.code)+'</p><h3>訪問した場所</h3>');$('saveCard').onclick=exportCard;addRecordList(body,records(game).filter(visited))}
async function copyCard(){try{await navigator.clipboard.writeText(game.code);toast('カードコードをコピーしました。','success')}catch(e){openDialog('カードコード','<p>このコードを共有すると、同じお題で遊べます。</p><input id="manualCode" class="dialog-input" readonly value="'+escapeHTML(game.code)+'">');$('manualCode').select()}}
function roundRect(ctx,x,y,w,h,r){ctx.beginPath();ctx.roundRect(x,y,w,h,r)}
function fillRound(ctx,x,y,w,h,r,fill){ctx.fillStyle=fill;roundRect(ctx,x,y,w,h,r);ctx.fill()}
function wrapped(ctx,s,x,y,w,lineHeight,maxLines=3){let lines=[],line='';for(const ch of String(s)){if(line&&ctx.measureText(line+ch).width>w){lines.push(line);line=ch}else line+=ch}if(line)lines.push(line);if(lines.length>maxLines){lines=lines.slice(0,maxLines);let last=lines[maxLines-1];while(ctx.measureText(last+'…').width>w&&last.length)last=last.slice(0,-1);lines[maxLines-1]=last+'…'}lines.forEach((l,i)=>ctx.fillText(l,x,y+i*lineHeight));return lines.length}
function exportCard(){
 const s=stats(),code=game.code,canvas=document.createElement('canvas');canvas.width=1050;canvas.height=1120;const ctx=canvas.getContext('2d');if(!ctx){toast('画像を生成できませんでした。');return}
 ctx.fillStyle='#f6f7f2';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#151713';ctx.fillRect(0,0,canvas.width,160);const font='system-ui, "Yu Gothic", sans-serif';ctx.font='900 62px '+font;ctx.fillStyle='#fff';ctx.fillText('GEO',42,84);ctx.fillStyle=LIME;ctx.fillText('BINGO',184,84);ctx.font='700 22px '+font;ctx.fillStyle='#d7dbd1';ctx.fillText('KLAB8  /  '+code,45,122);
 ctx.fillStyle='#171a14';ctx.font='900 50px '+font;ctx.fillText(s.perfect?'PERFECT':s.lines.length?s.lines.length+' BINGO':'EXPLORING',42,235);ctx.font='700 24px '+font;ctx.fillStyle='#5c6652';ctx.fillText(s.count+' / 9 訪問   ·   '+s.lines.length+' ライン   ·   '+s.days+' 日',45,278);
 const w=308,h=244,gap=14;game.card.forEach((id,i)=>{const x=42+(i%3)*(w+gap),y=310+Math.floor(i/3)*(h+gap),p=byId.get(id),e=game.entries[id],done=visited(e),win=s.win.has(i);fillRound(ctx,x,y,w,h,14,done?LIME:'#fff');ctx.strokeStyle=win?'#536916':'#d2d8c9';ctx.lineWidth=win?5:2;roundRect(ctx,x,y,w,h,14);ctx.stroke();ctx.fillStyle=done?'#28360c':'#6d7861';ctx.font='800 19px '+font;ctx.fillText(p.difficulty+'  /  '+SYMBOLS[CATS.indexOf(p.category)],x+18,y+38);if(done){ctx.font='900 26px '+font;ctx.fillText('✓',x+w-41,y+37)}ctx.fillStyle='#151713';ctx.font='800 29px '+font;const n=wrapped(ctx,p.title,x+18,y+83,w-36,38,3);if(done){ctx.font='650 19px '+font;ctx.fillStyle='#40500f';wrapped(ctx,e.name,x+18,y+Math.max(166,83+n*38),w-36,25,2)}else{ctx.font='650 19px '+font;ctx.fillStyle='#87907f';ctx.fillText(p.category,x+18,y+h-24)}});
 ctx.fillStyle='#737c6a';ctx.font='700 17px '+font;ctx.fillText('日本の地理を、実際に見つけに行こう。',45,1090);canvas.toBlob(blob=>{if(!blob){toast('画像を生成できませんでした。');return}const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='GEO-BINGO-'+code+'.png';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('カード画像を生成しました。','success')},'image/png');
}
function openToday(){switchGame(dailyCode());window.scrollTo({top:0})}
function bindUI(){$('home').onclick=openToday;document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>b.dataset.mode==='daily'?openToday():showFree());$('collectionBtn').onclick=showCollection;$('helpBtn').onclick=showHelp;$('newGame').onclick=showFree;$('resultBtn').onclick=showResult;$('copyCode').onclick=copyCard;$('dialogClose').onclick=closeDialog;dialog.addEventListener('close',()=>document.body.append($('toast')));dialog.onclick=ev=>{if(ev.target===dialog){const r=dialog.getBoundingClientRect();if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)closeDialog()}};document.addEventListener('visibilitychange',()=>{if(!document.hidden&&game)header();save()});window.addEventListener('pagehide',save)}
async function init(){try{const res=await fetch('./prompts.json');if(!res.ok)throw Error('Prompts unavailable');prompts=await res.json();if(!Array.isArray(prompts)||prompts.length<100)throw Error('Prompt data invalid');byId=new Map(prompts.map(p=>[p.id,p]));readStorage();bindUI();switchGame(db.current||dailyCode());setInterval(()=>{if(game)header()},30000)}catch(e){console.error(e);$('modeTitle').textContent='読み込みエラー';$('detail').textContent='ページを再読み込みしてください。';toast('読み込みに失敗しました。')}}
init();
