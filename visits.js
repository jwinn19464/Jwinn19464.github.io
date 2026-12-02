/* Visit counter (GoatCounter: no cookies, no personal data).
   Counted: page views, which study-aid sections are opened, and clicks on outside links.
   Your own visits are skipped on any browser where:
   - you have used the site editor (it remembers your GitHub token or voice check), or
   - you opened the site once with #toggle-goatcounter at the end of the address.
   Study aids shown inside their page are not counted as a second page view. */
(function(){
  var skip=false;
  try{
    var L=localStorage;
    skip=L.getItem('skipgc')==='t'||!!L.getItem('jn-gh-token')||!!L.getItem('jn-voiceprint')||!!sessionStorage.getItem('jn-gh-token');
    if(skip)L.setItem('skipgc','t');
  }catch(e){}
  if(location.hash==='#toggle-goatcounter')skip=false;
  if(skip)return;
  var framed=window.top!==window;
  if(!framed){
    var s=document.createElement('script');
    s.async=true;s.src='https://gc.zgo.at/count.js';
    s.setAttribute('data-goatcounter','https://jwinn19464.goatcounter.com/count');
    document.head.appendChild(s);
  }
  function gc(){try{var g=framed?window.top.goatcounter:window.goatcounter;return g&&g.count?g:null;}catch(e){return null;}}
  function send(o,tries){var g=gc();if(g){g.count(o);return;}if((tries||0)<20)setTimeout(function(){send(o,(tries||0)+1);},500);}
  /* study-aid sections, e.g. "Study aid mcwns: learn-wep" */
  var m=location.pathname.match(/teaching\/([^/]+)\/study-aid\.html$/);
  if(m){
    var last='';
    var section=function(){var h=(location.hash||'').slice(1)||'start';if(h===last||h==='toggle-goatcounter')return;last=h;
      send({path:'Study aid '+m[1]+': '+h,title:document.title+' · '+h,event:true});};
    window.addEventListener('hashchange',section);
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){setTimeout(section,300);});else setTimeout(section,300);
  }
  /* clicks on links that leave the site, e.g. "Outbound: linkedin.com" */
  document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href]');if(!a)return;
    try{var u=new URL(a.href,location.href);if(u.host&&u.host!==location.host&&/^https?:$/.test(u.protocol))send({path:'Outbound: '+u.host.replace(/^www\./,'')+u.pathname.replace(/\/$/,''),title:a.textContent.trim().slice(0,80),event:true});}catch(err){}},true);
})();
