/* =====================================================================
   Blog: public posts for everyone, and personal posts that only people
   with the passphrase can read.

   Personal posts, for friends:
     1. You send a friend an invite link (made in the editor). Opening it once
        stores the key on their device.
     2. From then on, tapping the three secret stars in the background, in
        order, reveals the personal posts. No typing.
   On a device without the key, the stars open a passphrase box instead.
   A direct link to a personal post (#pp-…) works on a set-up device and
   asks for the passphrase anywhere else.

   Why this is private even though the repository is public:
     - A random content key encrypts the personal posts
       (content.blog.vault.posts) and every personal photo
       (images/p/<random>.bin) with AES-GCM.
     - The passphrase, stretched with PBKDF2 (310,000 rounds), locks that
       content key (content.blog.vault.wrapped).
     - So the repository only ever holds scrambled bytes. Changing the
       passphrase re-locks the key without touching the posts or photos.
   ===================================================================== */
(function(){
  'use strict';
  const S=()=>window.SITE;
  const KEY_STORE='jn-vault-key';
  const ITER=310000;
  const ls={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}},del(k){try{localStorage.removeItem(k)}catch(e){}}};
  const enc=new TextEncoder(),dec=new TextDecoder();
  const b64=buf=>{const b=buf instanceof Uint8Array?buf:new Uint8Array(buf);let s='';for(let i=0;i<b.length;i+=0x8000)s+=String.fromCharCode.apply(null,b.subarray(i,i+0x8000));return btoa(s)};
  const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const rand=n=>crypto.getRandomValues(new Uint8Array(n));
  const hex=n=>[...rand(n)].map(x=>x.toString(16).padStart(2,'0')).join('');
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const editing=()=>document.body.classList.contains('editing');
  const blog=()=>S()&&S().content&&S().content.blog;

  /* ---------- Encryption ---------- */
  const CRYPTO={
    async kek(pass,salt,iter){
      const base=await crypto.subtle.importKey('raw',enc.encode(String(pass).normalize('NFC')),'PBKDF2',false,['deriveKey']);
      return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:iter,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    },
    importCK(raw){return crypto.subtle.importKey('raw',raw,{name:'AES-GCM'},false,['encrypt','decrypt'])},
    async seal(key,bytes){const iv=rand(12);return{iv:b64(iv),ct:b64(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,bytes))}},
    async open(key,box){return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(box.iv)},key,unb64(box.ct)))},
    async sealFile(key,bytes){const iv=rand(12),ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,bytes));const out=new Uint8Array(12+ct.length);out.set(iv);out.set(ct,12);return out},
    async openFile(key,bytes){return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},key,bytes.slice(12)))}
  };

  /* ---------- The vault: what's unlocked right now ---------- */
  const state={ck:null,ckRaw:null,posts:null,lastCt:null,photoURLs:{},revealed:false};
  async function useKey(raw){
    const v=blog().vault;if(!v)throw new Error('no vault');
    const ck=await CRYPTO.importCK(raw);
    const posts=JSON.parse(dec.decode(await CRYPTO.open(ck,v.posts)));
    Object.assign(state,{ck,ckRaw:raw,posts,lastCt:v.posts.ct});
  }
  async function unlockWithPass(pass,remember){
    const v=blog().vault;if(!v)throw new Error('no vault');
    const kek=await CRYPTO.kek(pass,unb64(v.kdf.salt),v.kdf.iter);
    const raw=await CRYPTO.open(kek,v.wrapped);        // fails if the passphrase is wrong
    await useKey(raw);
    if(remember)ls.set(KEY_STORE,b64(raw));
  }
  /* Editor only: lock the posts under a content key and passphrase.
     A passphrase change uses a brand-new key, so old passphrases and remembered devices stop working. */
  async function setKey(raw,ck,pass){
    const salt=rand(16),kek=await CRYPTO.kek(pass,salt,ITER),b=blog();
    b.vault={v:1,kdf:{alg:'PBKDF2-SHA256',salt:b64(salt),iter:ITER},wrapped:await CRYPTO.seal(kek,raw),
      posts:await CRYPTO.seal(ck,enc.encode(JSON.stringify(state.posts||[])))};
    const remembered=!!ls.get(KEY_STORE);
    Object.assign(state,{ck,ckRaw:raw,lastCt:b.vault.posts.ct});
    if(remembered)ls.set(KEY_STORE,b64(raw));
  }
  async function createVault(pass){
    state.posts=[];const raw=rand(32);await setKey(raw,await CRYPTO.importCK(raw),pass);
  }
  /* Editor only: write the unlocked posts back into content, encrypted */
  async function sealPosts(){
    const v=blog().vault;v.posts=await CRYPTO.seal(state.ck,enc.encode(JSON.stringify(state.posts)));state.lastCt=v.posts.ct;
  }
  function lock(){
    Object.values(state.photoURLs).forEach(u=>URL.revokeObjectURL(u));
    Object.assign(state,{ck:null,ckRaw:null,posts:null,lastCt:null,photoURLs:{},revealed:false});
    ls.del(KEY_STORE);
  }
  /* Keep the unlocked posts in step with content (after Discard, Restore draft, or a reload) */
  let refreshing=false;
  function refresh(){
    const b=blog();if(!b||refreshing)return;
    const v=b.vault;
    if(!v){if(state.ck)lock();return}
    if(!state.ck){
      const k=ls.get(KEY_STORE);if(!k)return;
      refreshing=true;useKey(unb64(k)).catch(()=>ls.del(KEY_STORE)).finally(()=>{refreshing=false;if(state.posts)render()});
      return;
    }
    if(v.posts.ct!==state.lastCt){refreshing=true;useKey(state.ckRaw).catch(lock).finally(()=>{refreshing=false;render()})}
  }

  /* ---------- Photos ---------- */
  const isSecret=p=>/\.bin$/.test(p||'');
  async function photoURL(path){
    if(!isSecret(path))return S().photoURL(path);
    if(state.photoURLs[path])return state.photoURLs[path];
    if(!state.ck)return '';
    const r=await fetch(path);if(!r.ok)throw new Error(r.status);
    const bytes=await CRYPTO.openFile(state.ck,new Uint8Array(await r.arrayBuffer()));
    return state.photoURLs[path]=URL.createObjectURL(new Blob([bytes],{type:'image/jpeg'}));
  }
  const cachePhoto=(path,url)=>{state.photoURLs[path]=url};

  /* ---------- Reading ---------- */
  function fmtDate(d){if(!d)return'';const t=new Date(d+'T12:00:00');return isNaN(t)?d:t.toLocaleDateString('en-US',{year:'numeric',month:'long',day:'numeric'})}
  const newestFirst=list=>list.map((p,i)=>[p,i]).sort((a,b)=>String(b[0].date||'').localeCompare(String(a[0].date||'')));
  /* ---------- Post formatting (a small, safe subset of Markdown) ----------
     ## Heading   ### Smaller heading   **bold**   *italic*   `code`
     - bullet   1. numbered   > quote   [text](https://…)   [photo 2] = that photo here
     Everything is escaped first, so a post can never add code to the page. */
  function inline(raw){
    const keep=[];const stash=h=>`\u0000${keep.push(h)-1}\u0000`;
    let h=esc(raw);
    h=h.replace(/`([^`\n]+)`/g,(m,c)=>stash(`<code>${c}</code>`));
    h=h.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g,(m,t,u)=>stash(`<a href="${u}" target="_blank" rel="noopener">${t}</a>`));
    h=h.replace(/\*\*(?=\S)([^*\n]*?\S)\*\*/g,'<strong>$1</strong>');
    h=h.replace(/(^|[^*\w])\*(?=\S)([^*\n]*?\S)\*(?![*\w])/g,'$1<em>$2</em>');
    h=h.replace(/(^|[^\w])_(?=\S)([^_\n]*?\S)_(?!\w)/g,'$1<em>$2</em>');
    return h.replace(/\u0000(\d+)\u0000/g,(m,n)=>keep[+n]);
  }
  const figHTML=(ph,j)=>`<figure class="b-fig"><img alt="${esc(ph.caption||'')}" data-j="${j}">${ph.caption?`<figcaption>${esc(ph.caption)}</figcaption>`:''}</figure>`;
  function renderPost(text,photos){
    const lines=String(text||'').replace(/\r\n?/g,'\n').split('\n'),used=new Set();let out='',i=0;
    const take=re=>{const items=[];while(i<lines.length&&re.test(lines[i])){items.push(lines[i].replace(re,''));i++}return items};
    while(i<lines.length){
      const ln=lines[i],t=ln.trim();
      if(!t){i++;continue}
      let m;
      if((m=/^\[photo\s+(\d+)\]$/i.exec(t))){const j=+m[1]-1;if(photos&&photos[j]){out+=figHTML(photos[j],j);used.add(j)}i++;continue}
      if((m=/^(#{1,6})\s+(.*)$/.exec(t))){out+=m[1].length<=2?`<h2>${inline(m[2])}</h2>`:`<h3>${inline(m[2])}</h3>`;i++;continue}
      if(/^\s*[-*•]\s+/.test(ln)){out+=`<ul>${take(/^\s*[-*•]\s+/).map(x=>`<li>${inline(x)}</li>`).join('')}</ul>`;continue}
      if(/^\s*\d+[.)]\s+/.test(ln)){out+=`<ol>${take(/^\s*\d+[.)]\s+/).map(x=>`<li>${inline(x)}</li>`).join('')}</ol>`;continue}
      if(/^\s*>\s?/.test(ln)){out+=`<blockquote>${take(/^\s*>\s?/).map(inline).join('<br>')}</blockquote>`;continue}
      const para=[];
      while(i<lines.length&&lines[i].trim()&&!/^(#{1,6}\s|\s*[-*•]\s+|\s*\d+[.)]\s+|\s*>|\[photo\s+\d+\]\s*$)/i.test(lines[i])){para.push(lines[i].trim());i++}
      if(para.length)out+=`<p>${para.map(inline).join('<br>')}</p>`;else i++;
    }
    (photos||[]).forEach((ph,j)=>{if(!used.has(j))out+=figHTML(ph,j)});
    return out;
  }
  /* A plain-text preview: the summary if there is one, otherwise the first couple of sentences */
  function excerpt(p){
    if(p.summary)return p.summary;
    /* the first paragraph of ordinary text (not a heading, list, quote or photo line) */
    const blocks=String(p.body||'').replace(/\r\n?/g,'\n').split('\n').filter(l=>!/^\s*(#{1,6}\s|\[photo\s+\d+\]\s*$)/i.test(l)).join('\n')
      .split(/\n\s*\n/).map(b=>b.trim())
      .filter(b=>b&&!/^(#{1,6}\s|[-*•]\s|\d+[.)]\s|>|\[photo\s+\d+\]$)/i.test(b));
    const plain=(blocks[0]||'').replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/\*\*|`/g,'').replace(/(^|\W)[*_](\S[^*_]*?)[*_](?=\W|$)/g,'$1$2').replace(/\s+/g,' ').trim();
    if(plain.length<=200)return plain;
    const cut=plain.slice(0,220),end=Math.max(cut.lastIndexOf('. '),cut.lastIndexOf('? '),cut.lastIndexOf('! '));
    return end>80?cut.slice(0,end+1):cut.replace(/\s+\S*$/,'')+'…';
  }
  const itemHTML=(p,i,kind)=>{
    const thumb=p.photos&&p.photos.length?`<span class="b-thumb" data-kind="${kind}" data-i="${i}" aria-hidden="true"></span>`:'';
    const ex=excerpt(p);
    return `<li class="${thumb?'has-thumb':''}"><div class="b-text"><a class="b-title" href="#${kind==='personal'?'pp':'p'}-${esc(p.id)}">${esc(p.title||'Untitled')}</a>`+
      `${p.date?`<span class="b-date">${esc(fmtDate(p.date))}</span>`:''}${ex?`<span class="b-sum">${esc(ex)}</span>`:''}`+
      `${editing()?`<button class="mini b-edit" type="button" data-edit-post="${kind}" data-i="${i}">Edit</button>`:''}</div>${thumb}</li>`;
  };
  function fillThumbs(root){
    root.querySelectorAll('.b-thumb').forEach(el=>{
      const list=el.dataset.kind==='public'?(blog().posts||[]):(state.posts||[]),p=list[+el.dataset.i];
      if(!p||!p.photos||!p.photos[0])return;
      photoURL(p.photos[0].src).then(u=>{if(u)el.style.backgroundImage=`url("${u}")`;else el.remove()}).catch(()=>el.remove());
    });
  }

  function render(){
    const b=blog(),list=document.getElementById('blogList');if(!b||!list)return;
    refresh();
    const pub=b.posts||[];
    let h=pub.length?`<ul class="blog-list">${newestFirst(pub).map(([p,i])=>itemHTML(p,i,'public')).join('')}</ul>`:`<p class="b-empty" data-edit="blog.empty"></p>`;
    if(state.posts&&(state.revealed||editing())){
      h+=`<div class="b-personal" id="blogPersonal"><h3 data-edit="blog.personalHeading"></h3>`+
        (state.posts.length?`<ul class="blog-list">${newestFirst(state.posts).map(([p,i])=>itemHTML(p,i,'personal')).join('')}</ul>`:'<p class="b-empty">No personal posts yet.</p>')+
        (editing()?'':`<p class="b-actions"><button class="b-lock b-hide" type="button">Hide</button><button class="b-lock b-forget" type="button">Forget this device</button></p>`)+`</div>`;
    }
    if(editing())h+='<div class="b-tools" id="blogTools"></div>';
    list.innerHTML=h;
    S().renderText(list);
    fillThumbs(list);
    showRoute(false);
    document.dispatchEvent(new CustomEvent('blog:rendered'));
  }

  let lastRoute='',promptedFor='';
  function showRoute(fromNav){
    const b=blog();if(!b)return;
    const main=document.getElementById('aboutMain'),view=document.getElementById('postView');
    const h=decodeURIComponent(location.hash.slice(1)),m=/^(pp?)-(.+)$/.exec(h);
    let post=null,kind='';
    if(m){kind=m[1]==='p'?'public':'personal';post=(kind==='public'?(b.posts||[]):(state.posts||[])).find(p=>p.id===m[2])}
    if(m&&kind==='personal'&&!state.posts&&b.vault&&promptedFor!==h&&!refreshing&&!ls.get(KEY_STORE)){promptedFor=h;ask()}
    if(!post){view.hidden=true;view.innerHTML='';main.hidden=false;if(fromNav&&lastRoute)scrollTo(0,0);lastRoute='';return}
    main.hidden=true;view.hidden=false;
    view.innerHTML=`<a class="b-back" href="#">← ${esc(b.heading||'Writing')}</a>`+
      `<h1>${esc(post.title||'Untitled')}</h1>${post.date?`<p class="b-date">${esc(fmtDate(post.date))}</p>`:''}`+
      `${kind==='personal'?`<p class="b-tag">${esc(b.personalHeading||'Personal')}</p>`:''}`+
      `<div class="b-body">${renderPost(post.body,post.photos)}</div>`;
    view.querySelectorAll('img[data-j]').forEach(img=>{
      const ph=post.photos[+img.dataset.j];
      photoURL(ph.src).then(u=>{if(u)img.src=u}).catch(()=>{img.closest('figure').classList.add('b-missing')});
    });
    if(h!==lastRoute)scrollTo(0,0);
    lastRoute=h;
  }
  addEventListener('hashchange',()=>{showRoute(true)});

  /* ---------- The secret: tap three particular background stars, in order ---------- */
  const secretStars=()=>{const v=blog()&&blog().stars;return Array.isArray(v)&&v.length===3?v:[1,4,2]};
  function reveal(){
    if(!blog()||!blog().vault)return;
    if(!state.posts){if(ls.get(KEY_STORE)&&refreshing){setTimeout(reveal,150);return}ask();return}
    state.revealed=true;render();
    setTimeout(()=>document.getElementById('blogPersonal')?.scrollIntoView({behavior:'smooth',block:'start'}),50);
  }
  let seq=[],seqTimer;
  document.addEventListener('star:tap',e=>{
    if(editing())return;
    seq.push(e.detail);seq=seq.slice(-3);clearTimeout(seqTimer);seqTimer=setTimeout(()=>seq=[],6000);
    const want=secretStars();
    if(seq.length===3&&seq.every((v,i)=>v===want[i])){seq=[];reveal()}
  });
  document.addEventListener('click',e=>{
    if(e.target.closest('.b-hide')){state.revealed=false;if(/^#pp-/.test(location.hash))location.hash='';render();return}
    if(e.target.closest('.b-forget')){lock();if(/^#pp-/.test(location.hash))location.hash='';render()}
  });

  /* ---------- Invite links: #invite=<key> sets up this device, then cleans the address bar ---------- */
  const toB64url=b=>b64(b).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  const fromB64url=s=>unb64(s.replace(/-/g,'+').replace(/_/g,'/')+'==='.slice((s.length+3)%4));
  function inviteLink(){return state.ckRaw?`${location.origin}${location.pathname}#invite=${toB64url(state.ckRaw)}`:''}
  function note(t){const el=document.getElementById('toast');if(!el)return;el.textContent=t;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),5000)}
  let inviteDone=false;
  async function takeInvite(){
    const m=/^#invite=([A-Za-z0-9_-]+)$/.exec(location.hash);if(!m||inviteDone||!blog())return;inviteDone=true;
    history.replaceState(null,'',location.pathname+location.search);
    if(!blog().vault){note('These posts aren’t published yet. Try the link again in a minute.');inviteDone=false;history.replaceState(null,'',location.pathname+location.search+m[0]);return}
    try{
      await useKey(fromB64url(m[1]));ls.set(KEY_STORE,b64(state.ckRaw));state.revealed=true;render();
      note('You’re in. Next time, tap the secret stars to open these posts.');
      setTimeout(()=>document.getElementById('blogPersonal')?.scrollIntoView({behavior:'smooth',block:'start'}),50);
    }catch(err){note('This invite link doesn’t work any more. Ask Jenifer for a new one.')}
  }
  document.addEventListener('site:ready',takeInvite);

  /* ---------- Passphrase box ---------- */
  const modal=document.createElement('div');
  modal.className='vault-modal';modal.hidden=true;
  modal.innerHTML=`<form class="vault-box cut" role="dialog" aria-modal="true" aria-labelledby="vmTitle">
      <h3 id="vmTitle">Passphrase</h3>
      <input type="password" id="vmPass" autocomplete="current-password" aria-label="Passphrase" required>
      <label class="vm-remember"><input type="checkbox" id="vmRemember"> Remember on this device</label>
      <p class="vm-msg" aria-live="polite"></p>
      <div class="vm-row"><button type="button" class="hbtn vm-cancel">Cancel</button><button type="submit" class="hbtn solid">Open</button></div>
    </form>`;
  document.body.append(modal);
  const msg=t=>modal.querySelector('.vm-msg').textContent=t;
  function ask(){modal.hidden=false;msg('');const i=modal.querySelector('#vmPass');i.value='';i.focus()}
  function closeAsk(){modal.hidden=true}
  modal.querySelector('.vm-cancel').addEventListener('click',closeAsk);
  modal.addEventListener('keydown',e=>{if(e.key==='Escape')closeAsk()});
  modal.addEventListener('click',e=>{if(e.target===modal)closeAsk()});
  modal.querySelector('form').addEventListener('submit',async e=>{
    e.preventDefault();
    const btn=modal.querySelector('[type=submit]');btn.disabled=true;msg('Opening…');
    try{
      await unlockWithPass(modal.querySelector('#vmPass').value,modal.querySelector('#vmRemember').checked);
      state.revealed=true;closeAsk();render();
      if(!/^#pp-/.test(location.hash))document.getElementById('blogPersonal')?.scrollIntoView({behavior:'smooth',block:'start'});
    }catch(err){msg('That’s not it.')}
    finally{btn.disabled=false}
  });

  window.BLOG={renderPost,excerpt,state,CRYPTO,createVault,setKey,sealPosts,unlockWithPass,lock,photoURL,cachePhoto,render,fmtDate,b64,unb64,hex,isSecret,ask,inviteLink,secretStars};
  if(S())S().renderBlog=render;
})();
