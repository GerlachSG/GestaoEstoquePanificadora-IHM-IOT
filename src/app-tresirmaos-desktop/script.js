/* =====================================================================
ARQUIVO: script.js — Painel Kiosk "Três Irmãos" v2.2
---------------------------------------------------------------------
SOMENTE LEITURA: a API Azure é anônima (sem login), então este painel
faz apenas GET. Nenhum botão escreve no banco — assim a URL anônima
exposta no kiosk não permite alteração de dados por quem toca a tela.
Segurança real das URLs: arquivo config.local.js local, fora do git
(.gitignore), servido só na rede interna do estoque + restrição
de CORS/IP no Function App (recomendado).
Sem PIN por decisão de produto: painel é só visualização.
===================================================================== */
'use strict';

/* ---------------- UTILITÁRIOS ---------------- */
function $(s){ return document.querySelector(s); }
function pad(n){ return String(n).padStart(2,'0'); }
function clamp(v,a,b){ return Math.min(b,Math.max(a,v)); }
var LEVEL_HEX={0:'#D9D9D9',3:'#FE9D5D',2:'#FCFF3C',1:'#FF2A1F'};
var LEVEL_NAME={0:'OK',3:'ATENÇÃO',2:'ALERTA',1:'CRÍTICO'};
function parseISO(s){
  if(!s) return null;
  if(typeof s==='string'){
    var br=s.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?$/);
    if(br) return new Date(Date.UTC(+br[3],+br[2]-1,+br[1],+(br[4]||0),+(br[5]||0),+(br[6]||0)));
  }
  var d=new Date(s); return isNaN(d.getTime())?null:d;
}
function dateMs(s){ var d=parseISO(s); return d?d.getTime():0; }
function asArray(value){
  if(Array.isArray(value)) return value;
  if(value && Array.isArray(value.data)) return value.data;
  if(value && Array.isArray(value.items)) return value.items;
  if(value && Array.isArray(value.resources)) return value.resources;
  return [];
}
function diffDays(a,b){ return Math.ceil((b-a)/86400000); }
function horasAte(s){ var d=parseISO(s); return d?(d.getTime()-Date.now())/3600000:null; }
function fmtH(h){ if(h===null) return '—'; if(h<0) return 'VENCIDO'; if(h<48) return Math.round(h)+'h'; return Math.round(h/24)+'d'; }
function fmtCob(c){ if(!isFinite(c)) return '—'; if(c<1) return Math.round(c*24)+'h'; return c.toFixed(1)+'d'; }
function timeAgo(ts){ var s=Math.max(0,Math.round((Date.now()-ts)/1000)); if(s<60) return s+'s'; var m=Math.floor(s/60); if(m<60) return m+'min'; var h=Math.floor(m/60); if(h<24) return h+'h'; return Math.floor(h/24)+'d'; }
function anoMes(d){ d=d||new Date(); return d.getFullYear()+'-'+pad(d.getMonth()+1); }
var LVL_SVG={
  1:'<svg width="32" height="32" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="1" y="1" width="30" height="30" rx="2" fill="#FF2A1F" stroke="black" stroke-width="2"/><path d="M18.2572 9.87636V22H15.6939V12.3094H15.6229L12.8465 14.0498V11.7766L15.8478 9.87636H18.2572Z" fill="black"/></svg>',
  2:'<svg width="38" height="34" viewBox="0 0 38 34" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M19.0149 8.57144e-07C18.9787 0.000450686 18.9427 0.00460817 18.9074 0.0124042C18.0621 0.0201974 17.2734 0.460775 16.8476 1.19848L8.57968 15.5208L0.311734 29.843H0.312263C-0.59255 31.4101 0.581313 33.4441 2.39062 33.4442H18.9265H35.4629C37.2722 33.4441 38.4466 31.4101 37.5418 29.843L29.2739 15.5208L21.0054 1.19848C20.6177 0.526741 19.9261 0.0968154 19.159 0.02119C19.1207 0.00986803 19.0812 0.00293272 19.0412 0.000517665H19.0402C19.0319 0.000152509 19.0236 -1.94281e-05 19.0154 1.74036e-06L19.0149 8.57144e-07Z" fill="black"/><path d="M18.9904 1.0579C18.4887 1.03419 18.0157 1.29263 17.7646 1.72768L9.49669 16.05L1.22875 30.3722C0.712077 31.2671 1.35774 32.3857 2.39091 32.3857H18.9268H35.4632C36.4964 32.3857 37.142 31.2671 36.6254 30.3722L28.3574 16.05L20.089 1.72768C19.8606 1.33197 19.4467 1.07961 18.9904 1.0579Z" fill="black"/><path d="M35.463 31.0435H18.9268H2.39062L10.6587 16.7211L18.9268 2.39862L27.1949 16.7211L35.463 31.0435Z" fill="#FCFF3C"/><path d="M14.9827 25.5V23.653L19.2982 19.6572C19.6652 19.302 19.973 18.9824 20.2217 18.6982C20.4742 18.4141 20.6656 18.1358 20.7959 17.8635C20.9261 17.5873 20.9912 17.2893 20.9912 16.9696C20.9912 16.6145 20.9103 16.3086 20.7485 16.0521C20.5867 15.7916 20.3657 15.5923 20.0855 15.4542C19.8053 15.3121 19.4876 15.2411 19.1324 15.2411C18.7614 15.2411 18.4378 15.3161 18.1616 15.466C17.8853 15.616 17.6722 15.8311 17.5222 16.1113C17.3723 16.3915 17.2973 16.725 17.2973 17.1117H14.8643C14.8643 16.3185 15.0438 15.6298 15.403 15.0457C15.7621 14.4617 16.2653 14.0098 16.9125 13.6901C17.5597 13.3704 18.3056 13.2106 19.1502 13.2106C20.0184 13.2106 20.7742 13.3645 21.4174 13.6724C22.0647 13.9762 22.5678 14.3985 22.927 14.9392C23.2861 15.4798 23.4657 16.0994 23.4657 16.798C23.4657 17.2558 23.3749 17.7076 23.1934 18.1536C23.0158 18.5996 22.6981 19.0948 22.2403 19.6395C21.7825 20.1801 21.1372 20.8293 20.3045 21.587L18.5345 23.3215V23.4044H23.6255V25.5H14.9827Z" fill="black"/></svg>',
  3:'<svg width="38" height="34" viewBox="0 0 38 34" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M18.8391 33.4442C18.8753 33.4437 18.9113 33.4395 18.9466 33.4317C19.7919 33.424 20.5806 32.9834 21.0064 32.2457L29.2743 17.9234L37.5423 3.60111L37.5417 3.60111C38.4466 2.03407 37.2727 7.24284e-05 35.4634 -4.02369e-06L18.9275 -5.46931e-06L2.39108 -6.91496e-06C0.581775 8.06649e-05 -0.59261 2.03407 0.312209 3.60111L8.58015 17.9234L16.8486 32.2457C17.2363 32.9174 17.9279 33.3473 18.695 33.423C18.7333 33.4343 18.7728 33.4412 18.8128 33.4436L18.8138 33.4436C18.8221 33.444 18.8304 33.4442 18.8386 33.4441L18.8391 33.4442Z" fill="black"/><path d="M18.8641 32.3863C19.3658 32.41 19.8388 32.1515 20.0899 31.7165L28.3578 17.3942L36.6257 3.07191C37.1424 2.17709 36.4968 1.05847 35.4636 1.05843L18.9277 1.05842L2.39128 1.05842C1.35811 1.05847 0.712455 2.17709 1.22912 3.0719L9.49706 17.3942L17.7655 31.7165C17.9939 32.1122 18.4078 32.3645 18.8641 32.3863Z" fill="black"/><path d="M2.39102 2.40066L18.9272 2.40066L35.4634 2.40067L27.1953 16.7231L18.9272 31.0455L10.6591 16.7231L2.39102 2.40066Z" fill="#FE9D5D"/><path d="M19.5414 19.1658C18.6576 19.1658 17.8704 19.0139 17.1799 18.7101C16.4934 18.4023 15.9509 17.9801 15.5523 17.4435C15.1578 16.9029 14.9546 16.2795 14.9427 15.5732H17.5232C17.539 15.8691 17.6357 16.1296 17.8132 16.3545C17.9947 16.5754 18.2354 16.7471 18.5353 16.8694C18.8352 16.9917 19.1725 17.0529 19.5474 17.0529C19.938 17.0529 20.2832 16.9838 20.5831 16.8457C20.883 16.7076 21.1178 16.5162 21.2874 16.2716C21.4571 16.027 21.5419 15.7449 21.5419 15.4253C21.5419 15.1017 21.4512 14.8156 21.2697 14.5671C21.0921 14.3145 20.8356 14.1172 20.5003 13.9752C20.1688 13.8332 19.7742 13.7621 19.3165 13.7621H18.1861V11.88H19.3165C19.7032 11.88 20.0445 11.813 20.3405 11.6788C20.6403 11.5446 20.8731 11.3592 21.0388 11.1225C21.2046 10.8818 21.2874 10.6016 21.2874 10.282C21.2874 9.9782 21.2144 9.71187 21.0684 9.48302C20.9264 9.25022 20.7252 9.06872 20.4647 8.93851C20.2083 8.8083 19.9084 8.7432 19.5651 8.7432C19.2179 8.7432 18.9003 8.80633 18.6122 8.93259C18.3242 9.05491 18.0934 9.23049 17.9198 9.45934C17.7461 9.68819 17.6534 9.9565 17.6416 10.2643H15.1854C15.1972 9.56588 15.3965 8.95035 15.7832 8.41767C16.1698 7.885 16.6907 7.46873 17.3457 7.16886C18.0046 6.86504 18.7484 6.71313 19.577 6.71313C20.4134 6.71313 21.1454 6.86504 21.7727 7.16886C22.4001 7.47268 22.8874 7.88303 23.2346 8.39992C23.5858 8.91286 23.7594 9.48893 23.7555 10.1281C23.7594 10.8068 23.5483 11.373 23.1222 11.8268C22.7 12.2805 22.1496 12.5686 21.4709 12.6909V12.7856C22.3626 12.9 23.0413 13.2097 23.5069 13.7148C23.9764 14.2159 24.2092 14.8433 24.2053 15.5969C24.2092 16.2874 24.01 16.9009 23.6075 17.4376C23.209 17.9742 22.6586 18.3964 21.9562 18.7041C21.2539 19.0119 20.449 19.1658 19.5414 19.1658Z" fill="black"/></svg>'
};
function lvlBadge(l){ return l>0?'<span class="lvl lvl-'+l+'" role="img" aria-label="Nível '+l+' · '+LEVEL_NAME[l]+'">'+LVL_SVG[l]+'</span>':''; }
function pillBg(l){ return 'background:'+LEVEL_HEX[l]; }
function fmtKg(n){ n=+n; if(!isFinite(n)) return '—'; return (Math.round(n*10)/10).toString().replace('.',',')+'kg'; }
function fmtLote(id,nome){
  var s=String(id==null?'':id), m=s.match(/^([^-]+)-(.+)-(\d+)$/);
  if(!m) return s.toUpperCase();
  var slug=m[2].replace(/_/g,' ');
  return (m[1].toUpperCase()+': '+String(nome||slug).toUpperCase()+' #'+m[3]);
}
function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

/* ---------------- CONFIG (.env local, nunca no código) ---------------- */
var ENV={
  EXPO_PUBLIC_AZURE_API_URL:'', EXPO_PUBLIC_AZURE_API_KEY:'',
  EXPO_PUBLIC_IOT_API_URL:'', EXPO_PUBLIC_IOT_BYPASS_HEADER:'true',
  EXPO_PUBLIC_POLL_IOT_MS:'30000', EXPO_PUBLIC_POLL_AZURE_MS:'600000',
  EXPO_PUBLIC_CACHE_TTL_CURTO_MIN:'5', EXPO_PUBLIC_CACHE_TTL_LONGO_MIN:'10',
  EXPO_PUBLIC_TEMP_MIN:'-12', EXPO_PUBLIC_TEMP_MAX:'-8',
  EXPO_PUBLIC_TEMP_ATENCAO:'2', EXPO_PUBLIC_TEMP_ALERTA:'3', EXPO_PUBLIC_TEMP_URGENTE:'4',
  EXPO_PUBLIC_UMID_MIN:'55', EXPO_PUBLIC_UMID_MAX:'75',
  EXPO_PUBLIC_UMID_ATENCAO:'5', EXPO_PUBLIC_UMID_ALERTA:'10', EXPO_PUBLIC_UMID_URGENTE:'15'
};
if(window.PAINEL_CONFIG){ for(var k in window.PAINEL_CONFIG){ ENV[k]=window.PAINEL_CONFIG[k]; } }
function loadEnvFile(){
  return Promise.resolve();
}
function isCfg(v){ return !!v && v.trim()!=='' && v.indexOf('your-')===-1 && v.indexOf('00000000-0000')===-1; }

/* ---------------- STORAGE / CACHE / HISTÓRICO ---------------- */
var store={ mem:{},
  get:function(k,d){ try{ var v=localStorage.getItem(k); return v!==null?JSON.parse(v):(k in this.mem?this.mem[k]:d); }catch(e){ return (k in this.mem)?this.mem[k]:d; } },
  set:function(k,v){ try{ localStorage.setItem(k,JSON.stringify(v)); }catch(e){ this.mem[k]=v; } }
};
var Cache={
  read:function(k){ return store.get('ti3:cache:'+k,null); },
  write:function(k,data){ store.set('ti3:cache:'+k,{t:Date.now(),data:data}); },
  through:function(k,ttlMin,fetcher,force){
    var e=this.read(k);
    if(!force && e && (Date.now()-e.t)<ttlMin*60000) return Promise.resolve({data:e.data,src:'cache',since:e.t,fresh:true});
    return fetcher().then(function(data){ Cache.write(k,data); return {data:data,src:'live',since:Date.now(),fresh:true}; })
      .catch(function(err){ if(e) return {data:e.data,src:'cache',since:e.t,fresh:false}; throw err; });
  }
};
var History={
  pts:null,
  load:function(){ if(!this.pts) this.pts=store.get('ti3:hist',[])||[]; return this.pts; },
  save:function(){ store.set('ti3:hist',this.pts); },
  push:function(tC,uP){ var a=this.load(), now=Date.now(), last=a[a.length-1];
    if(last && now-last.t<5000) return; a.push({t:now,tC:tC,uP:uP});
    if(a.length>20000) a.splice(0,a.length-20000); this.save(); },
  within:function(ms){ var cut=Date.now()-ms; return this.load().filter(function(p){ return p.t>=cut; }); },
  stats:function(ms){ var p=this.within(ms); if(p.length<2) return null;
    var v=p.map(function(x){ return x.tC; });
    var b=[+ENV.EXPO_PUBLIC_TEMP_MIN,+ENV.EXPO_PUBLIC_TEMP_MAX];
    return { min:Math.min.apply(null,v), max:Math.max.apply(null,v),
      avg:v.reduce(function(a,c){ return a+c; },0)/v.length,
      exc:v.filter(function(x){ return x<b[0]||x>b[1]; }).length }; }
};

/* ---------------- HTTP (somente GET) ---------------- */
function fetchT(url,opt,ms){
  var ctl=new AbortController(); var to=setTimeout(function(){ ctl.abort(); },ms||8000);
  opt=opt||{}; opt.signal=ctl.signal;
  return fetch(url,opt).finally(function(){ clearTimeout(to); });
}
var Azure={
  configured:function(){ return isCfg(ENV.EXPO_PUBLIC_AZURE_API_URL); },
  headers:function(){ var h={'Accept':'application/json'}; if(ENV.EXPO_PUBLIC_AZURE_API_KEY) h['x-api-key']=ENV.EXPO_PUBLIC_AZURE_API_KEY; return h; },
  get:function(path){
    if(!this.configured()) return Promise.reject(new Error('Azure não configurado no .env'));
    return fetchT(ENV.EXPO_PUBLIC_AZURE_API_URL.replace(/\/$/,'')+path,{headers:this.headers()}).then(function(r){
      if(!r.ok) throw new Error('Azure HTTP '+r.status); return r.json(); });
  }
};
var IoT={
  configured:function(){ return isCfg(ENV.EXPO_PUBLIC_IOT_API_URL); },
  medidas:function(){
    if(!this.configured()) return Promise.reject(new Error('IoT não configurado no .env'));
    var h={'Accept':'application/json'}; if(ENV.EXPO_PUBLIC_IOT_BYPASS_HEADER==='true') h['Bypass-Tunnel-Reminder']='true';
    return fetchT(ENV.EXPO_PUBLIC_IOT_API_URL.replace(/\/$/,'')+'/api/medidas',{headers:h},6000).then(function(r){
      if(!r.ok) throw new Error('IoT HTTP '+r.status); return r.json(); });
  }
};

/* ---------------- NÍVEIS ISO ---------------- */
function levelFromDev(dev,th){ if(dev<=0) return 0; if(dev<=th[0]) return 3; if(dev<=th[1]) return 2; return 1; }
function tempLevel(t){ var mn=+ENV.EXPO_PUBLIC_TEMP_MIN, mx=+ENV.EXPO_PUBLIC_TEMP_MAX;
  var dev=t<mn?mn-t:(t>mx?t-mx:0);
  return levelFromDev(dev,[+ENV.EXPO_PUBLIC_TEMP_ATENCAO,+ENV.EXPO_PUBLIC_TEMP_ALERTA]); }
function umidLevel(u){ var mn=+ENV.EXPO_PUBLIC_UMID_MIN, mx=+ENV.EXPO_PUBLIC_UMID_MAX;
  var dev=u<mn?mn-u:(u>mx?u-mx:0);
  return levelFromDev(dev,[+ENV.EXPO_PUBLIC_UMID_ATENCAO,+ENV.EXPO_PUBLIC_UMID_ALERTA]); }

/* ---------------- ESTADO ---------------- */
var STATE={ data:null, azureFails:0, lastAzureLive:0, lastIotOk:0, azureRefreshing:false,
  chartRange:21600000, invView:'stock', invPage:0, tarPage:0,
  modal:false, modalTimer:null, lastTouch:0, cardAtt:{} };

function toast(msg){ var d=document.createElement('div'); d.className='toast'; d.textContent=msg;
  $('#toasts').appendChild(d); setTimeout(function(){ d.style.opacity='0'; d.style.transition='opacity .4s';
  setTimeout(function(){ d.remove(); },400); },4200); }

/* ---------------- GRÁFICO ---------------- */
function drawChart(){
  var cv=$('#tempChart'); if(!cv) return; var wrap=cv.parentElement;
  var w=wrap.clientWidth||600, h=wrap.clientHeight||220, dpr=window.devicePixelRatio||1;
  if(cv.width!==Math.round(w*dpr)||cv.height!==Math.round(h*dpr)){ cv.width=Math.round(w*dpr); cv.height=Math.round(h*dpr); }
  var ctx=cv.getContext('2d'); ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,w,h);
  var padL=48,padR=12,padT=10,padB=20, iw=w-padL-padR, ih=h-padT-padB;
  ctx.strokeStyle='rgba(255,255,255,.09)'; ctx.strokeRect(padL,padT,iw,ih);
  var pts=History.within(STATE.chartRange);
  if(pts.length<2){ ctx.fillStyle='#9CA3AF'; ctx.font='600 14px Inter'; ctx.textAlign='center';
    ctx.fillText('Coletando histórico da câmara…',w/2,h/2); return; }
  var t1=Date.now(), t0=t1-STATE.chartRange;
  var band=[+ENV.EXPO_PUBLIC_TEMP_MIN,+ENV.EXPO_PUBLIC_TEMP_MAX];
  var vals=pts.map(function(p){ return p.tC; });
  var yMin=Math.min.apply(null,vals.concat([band[0]]))-1.5, yMax=Math.max.apply(null,vals.concat([band[1]]))+1.5;
  function X(t){ return padL+((t-t0)/(t1-t0))*iw; }
  function Y(v){ return padT+ih-((v-yMin)/(yMax-yMin))*ih; }
  ctx.fillStyle='rgba(217,217,217,.10)'; ctx.fillRect(padL,Y(band[1]),iw,Y(band[0])-Y(band[1]));
  ctx.strokeStyle='rgba(217,217,217,.4)'; ctx.setLineDash([4,4]); ctx.beginPath();
  ctx.moveTo(padL,Y(band[1])); ctx.lineTo(padL+iw,Y(band[1])); ctx.moveTo(padL,Y(band[0])); ctx.lineTo(padL+iw,Y(band[0])); ctx.stroke(); ctx.setLineDash([]);
  function out(v){ return v<band[0]||v>band[1]; }
  ctx.fillStyle='rgba(255,42,31,.15)';
  for(var i=1;i<pts.length;i++){ var a=pts[i-1], b=pts[i];
    if(out(a.tC)||out(b.tC)) ctx.fillRect(X(a.t),padT,Math.max(1,X(b.t)-X(a.t)),ih); }
  ctx.fillStyle='#9CA3AF'; ctx.font='700 10px "JetBrains Mono"'; ctx.textAlign='right';
  [yMax,(yMax+yMin)/2,yMin].forEach(function(v){ ctx.fillText(v.toFixed(1)+'°',padL-6,Y(v)+3); });
  ctx.textAlign='center';
  for(var g=0;g<=4;g++){ var tt=t0+(t1-t0)*g/4, dd=new Date(tt);
    var lbl=STATE.chartRange<=86400000 ? pad(dd.getHours())+':'+pad(dd.getMinutes()) : pad(dd.getDate())+'/'+pad(dd.getMonth()+1);
    ctx.fillText(lbl,padL+iw*g/4,h-6); }
  ctx.beginPath(); pts.forEach(function(p,idx){ if(idx){ ctx.lineTo(X(p.t),Y(p.tC)); } else { ctx.moveTo(X(p.t),Y(p.tC)); } });
  var lc=LEVEL_HEX[tempLevel(pts[pts.length-1].tC)];
  ctx.strokeStyle=lc; ctx.lineWidth=2.2; ctx.lineJoin='round'; ctx.stroke();
  ctx.lineTo(X(pts[pts.length-1].t),padT+ih); ctx.lineTo(X(pts[0].t),padT+ih); ctx.closePath();
  var gr=ctx.createLinearGradient(0,padT,0,padT+ih); gr.addColorStop(0,'rgba(255,255,255,.15)'); gr.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=gr; ctx.fill();
  var lp=pts[pts.length-1]; ctx.beginPath(); ctx.arc(X(lp.t),Y(lp.tC),4.5,0,7);
  ctx.fillStyle=lc; ctx.fill(); ctx.strokeStyle='#212121'; ctx.lineWidth=2; ctx.stroke();
}

/* ---------------- AGREGAÇÕES (Cosmos via Azure Functions) ---------------- */
function normItemKey(value){
  return String(value==null?'':value).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'');
}
function resolveCatalogItem(catalogo,item){
  catalogo=asArray(catalogo);
  var wanted=normItemKey(item);
  for(var i=0;i<catalogo.length;i++){
    var candidateId=normItemKey(catalogo[i].id), candidateName=normItemKey(catalogo[i].displayName);
    if(wanted===candidateId||wanted===candidateName) return catalogo[i].id;
  }
  return item;
}
function buildInventario(cat,lotes,movs){
  cat=asArray(cat); lotes=asArray(lotes); movs=asArray(movs);
  var hoje=new Date(); hoje.setUTCHours(0,0,0,0);
  var per={}; lotes.filter(function(l){ return l.status==='ativo'; }).forEach(function(l){
    var id=resolveCatalogItem(cat,l.item), peso=+l.pesoKg||0, vd=parseISO(l.validade);
    per[id]=per[id]||{total:0,venc:0,exp7:0}; per[id].total+=peso;
    if(vd){ var d=diffDays(hoje,vd); if(d<0) per[id].venc+=peso; else if(d<=7) per[id].exp7+=peso; } });
  var diasSet={}; movs.forEach(function(m){ var d=parseISO(m.dataHora); if(d) diasSet[anoMes(d)+'-'+d.getDate()]=1; });
  var dias=Object.keys(diasSet).length||1;
  var cons={}; movs.forEach(function(m){ var d=dateMs(m.dataHora); if((m.tipoMov==='saida_venda'||m.tipoMov==='perda_quebra') && d && Date.now()-d<14*86400000){
    var movementItem=resolveCatalogItem(cat,m.item);
    cons[movementItem]=(cons[movementItem]||0)+(+m.quantidade||0); } });
  var levelPriority={1:0,2:1,3:2,0:3};
  return cat.map(function(c){ var p=per[c.id]||{total:0,venc:0,exp7:0};
    var valido=Math.max(0,p.total-p.venc), proj=valido-p.exp7;
    var mn=+c.min||0, mx=+c.max||1, lvl=0;
    if(valido<mn||p.venc>0) lvl=1; else if(valido<=mn*1.5||proj<mn) lvl=2; else if(valido<=mn*2) lvl=3;
    var cday=(cons[c.id]||0)/Math.max(1,Math.min(dias,14));
    return {id:c.id,nome:c.displayName,atual:valido,max:mx,min:mn,venc:p.venc,
      pct:clamp(valido/mx*100,0,100),minPct:clamp(mn/mx*100,0,100),lvl,cob:cday>0?valido/cday:Infinity,cons:cday};
  }).sort(function(a,b){
    var emptyStockA=a.atual<=0?0:1, emptyStockB=b.atual<=0?0:1;
    return emptyStockA-emptyStockB||levelPriority[a.lvl]-levelPriority[b.lvl]||
      a.atual-b.atual||a.nome.localeCompare(b.nome);
  });
}
function buildFefo(lotes,catNome){
  return lotes.filter(function(l){ return l.status==='ativo'; })
    .sort(function(a,b){ return dateMs(a.validade)-dateMs(b.validade); })
    .map(function(l){ var h=horasAte(l.validade), lvl=0;
      if(h!==null){ if(h<24) lvl=1; else if(h<72) lvl=2; else if(h<168) lvl=3; }
      l.h=h; l.lvl=lvl; l.nome=l.displayName||catNome[l.item]||l.item; return l; });
}
/* Alertas = lotes críticos + tarefas pendentes. Status NORMAL não aparece. */
function buildAlertas(lotes,tarefas,catNome){
  var A=[];
  lotes.filter(function(l){ return l.status==='ativo'; }).forEach(function(l){
    var h=horasAte(l.validade); if(h===null) return;
    var lvl,act;
    if(h<0){ lvl=1; act='DESCARTAR'; }
    else if(h<24){ lvl=1; act=h<12?'VENCE HOJE':'VENCE AMANHÃ'; }
    else if(h<72){ lvl=2; act='VENCE EM '+Math.max(1,Math.round(h/24))+' DIAS'; }
    else if(h<168){ lvl=3; act='VENCE EM '+Math.round(h/24)+' DIAS'; }
    else return;
    A.push({kind:'lote',id:l.id,item:catNome[l.item]||l.item,lvl:lvl,act:act,
      bandLbl:'LOTE',bandVal:fmtLote(l.id,catNome[l.item]),txt:false,ts:dateMs(l.validade)});
  });
  (tarefas||[]).forEach(function(t){
    var lvl=String(t.severidade||'').toLowerCase()==='urgente'?1:2;
    var tp=String(t.tipo||'').toLowerCase();
    var act=tp==='descarte'?'DESCARTAR':(tp==='reposicao'||tp==='reposição')?'REPOR':(tp==='manutencao'||tp==='manutenção')?'MANUTENÇÃO':'VERIFICAR';
    var hasLote=!!t.loteId;
    var prodKey=t.produtoAlvo||t.produto;
    A.push({kind:'tarefa',id:t.id,item:catNome[prodKey]||prodKey||t.local||'—',lvl:lvl,act:act,
      bandLbl:hasLote?'LOTE':'INSTRUÇÃO',bandVal:hasLote?fmtLote(t.loteId,catNome[prodKey]):(t.instrucao||'—'),
      txt:!hasLote,ts:new Date(t.criadoEm||Date.now()).getTime()});
  });
  A.sort(function(a,b){ return a.lvl-b.lvl||a.ts-b.ts; });
  return A;
}

/* ---------------- RENDER ---------------- */
function renderCamara(m){
  if(!m) return;
  var tC=parseFloat(m.temperaturaMedia), uP=parseFloat(m.umidadeMedia);
  var lt=tempLevel(tC), lu=umidLevel(uP);
  var bt=$('#box-t'), bu=$('#box-u');
  bt.style.background=LEVEL_HEX[lt]; bu.style.background=LEVEL_HEX[lu];
  bt.classList.toggle('pulse',lt===1); bu.classList.toggle('pulse',lu===1);
  $('#val-t').innerHTML=tC.toFixed(1)+'°C <small>('+LEVEL_NAME[lt]+')</small>';
  $('#val-u').innerHTML=uP.toFixed(0)+'% <small>('+LEVEL_NAME[lu]+')</small>';
  $('#lvl-t').innerHTML=lvlBadge(lt); $('#lvl-u').innerHTML=lvlBadge(lu);
  STATE.cardAtt.cam=Date.now();
  drawChart();
}
function invPages(){
  var D=STATE.data; if(!D) return [];
  var per=STATE.invView==='stock'?5:6;
  var list=STATE.invView==='stock'?D.inv:D.fefo;
  var n=Math.max(1,Math.ceil(list.length/per));
  var out=[]; for(var p=0;p<n;p++){ out.push(list.slice(p*per,p*per+per)); } return out;
}
function renderInv(){
  var D=STATE.data, box=$('#inv-list'); if(!D) return;
  var pages=invPages(); if(STATE.invPage>=pages.length) STATE.invPage=0;
  var slice=pages[STATE.invPage]||[];
  var viewTag=$('#inv-view-tag'); if(viewTag) viewTag.textContent=STATE.invView==='stock'?'ESTOQUE':'FEFO';
  if(STATE.invView==='stock'){
    box.innerHTML=slice.length?slice.map(function(i){ return ''+
      '<div class="inv-item" data-action="item" data-id="'+esc(i.id)+'">'+
        '<div class="inv-head">'+
          '<span class="inv-name">'+lvlBadge(i.lvl)+'<em>'+esc(i.nome)+'</em></span>'+
          '<span class="inv-val">'+fmtKg(i.atual).replace('kg','')+'kg <small>/ '+fmtKg(i.max)+'</small></span>'+
        '</div>'+
        '<div class="bar">'+
          '<div class="bar-fill" style="width:'+i.pct+'%;background:'+LEVEL_HEX[i.lvl]+'"></div>'+
          '<div class="bar-min" style="left:'+i.minPct+'%"></div>'+
          '<div class="bar-tag" style="left:0;width:'+i.minPct+'%">MIN</div>'+
          '<div class="bar-tag" style="left:'+i.minPct+'%;right:0">IDEAL</div>'+
        '</div>'+
      '</div>'; }).join(''):'<div class="loading">Nenhum item no catálogo.</div>';
  }else{
    box.innerHTML=slice.length?slice.map(function(l){ return ''+
      '<div class="fifo-row" data-action="lote" data-id="'+esc(l.id)+'">'+
        '<span class="fifo-cd" style="background:'+LEVEL_HEX[l.lvl]+'">'+fmtH(l.h)+'</span>'+
        '<span class="fifo-mid"><b>'+esc(l.nome)+'</b><span>'+esc(l.id)+' · val '+(parseISO(l.validade)?parseISO(l.validade).toLocaleDateString('pt-BR'):'—')+'</span></span>'+
        '<span class="fifo-kg">'+fmtKg(l.pesoKg)+'</span>'+
      '</div>'; }).join(''):'<div class="loading">Nenhum lote ativo.</div>';
  }
  $('#inv-pg').textContent='pág '+(STATE.invPage+1)+'/'+pages.length;
  $('#inv-dots').innerHTML=pages.map(function(_,p){ return '<i class="'+(p===STATE.invPage?'on':'')+'"></i>'; }).join('');
}
function tarPages(){
  var D=STATE.data; if(!D||!D.alertas.length) return [];
  var per=3, n=Math.max(1,Math.ceil(D.alertas.length/per)), out=[];
  for(var p=0;p<n;p++){ out.push(D.alertas.slice(p*per,p*per+per)); } return out;
}
function renderTar(){
  var D=STATE.data, box=$('#tar-list'); if(!D) return;
  var pages=tarPages(); if(STATE.tarPage>=pages.length) STATE.tarPage=0;
  var slice=pages[STATE.tarPage]||[];
  box.innerHTML=slice.length?slice.map(function(a){ return ''+
    '<div class="alr" data-action="alerta" data-kind="'+a.kind+'" data-id="'+esc(a.id)+'">'+
      '<div class="alr-top">'+
        '<div class="alr-item"><span>ITEM</span><b>'+esc(a.item)+'</b></div>'+
        '<div class="alr-act">'+esc(a.act)+'</div>'+
      '</div>'+
      '<div class="alr-band '+(a.txt?'txt':'')+'" style="background:'+LEVEL_HEX[a.lvl]+'">'+
        '<span>'+a.bandLbl+'</span><b>'+esc(a.bandVal)+'</b>'+
      '</div>'+
    '</div>'; }).join(''):'<div class="loading">Nenhum alerta ativo — operação em dia.</div>';
  $('#tar-pg').textContent=pages.length?('pág '+(STATE.tarPage+1)+'/'+pages.length):'sem alertas';
  $('#tar-dots').innerHTML=pages.map(function(_,p){ return '<i class="'+(p===STATE.tarPage?'on':'')+'"></i>'; }).join('');
}
function renderHeader(){
  var online=navigator.onLine, sl=$('#sync-line');
  if(!Azure.configured()&&!IoT.configured()){ sl.className='sync warn';
    sl.innerHTML='<b>Sem backend configurado</b> — configure config.local.js usando config.example.js como modelo'; }
  else if(!Azure.configured()){ sl.className='sync warn';
    sl.innerHTML='<b>Azure não configurado no .env</b>'; }
  else if(STATE.azureFails>=2||!online){ sl.className='sync bad';
    sl.innerHTML='<b>MODO CACHE</b> — sem Azure desde '+new Date(STATE.lastAzureLive||Date.now()).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}); }
  else { sl.className='sync';
    sl.innerHTML=IoT.configured()?
      '<b>Azure Conectado — Telemetria Ativa</b>':
      '<b>Azure Conectado</b>'; }
  var off=!online||STATE.azureFails>=2;
  $('#off-banner').classList.toggle('hidden',!off);
  if(off) $('#off-txt').textContent='REDE INSTÁVEL — exibindo último cache local válido';
  ['cam','inv','tar'].forEach(function(kk){ var el=$('#meta-'+kk), ts=STATE.cardAtt[kk];
    if(el) el.textContent=ts?('há '+timeAgo(ts)):''; });
}

/* ---------------- CARGA (Azure + cache TTL) ---------------- */
function refreshAzure(force){
  var ttlC=+ENV.EXPO_PUBLIC_CACHE_TTL_CURTO_MIN||5, ttlL=+ENV.EXPO_PUBLIC_CACHE_TTL_LONGO_MIN||10;
  var specs=[['catalogo',ttlL,'/api/catalogo'],['produtos',ttlL,'/api/produtos'],
             ['lotes_ativos',ttlC,'/api/lotes?status=ativo'],['tarefas',ttlC,'/api/tarefas']];
  var out={}, stale=false;
  return Promise.allSettled(specs.map(function(sp){
    return Cache.through(sp[0],sp[1],function(){ return Azure.get(sp[2]); },force).then(function(r){
      out[sp[0]]=r.data; if(r.src==='live') STATE.lastAzureLive=Date.now(); if(!r.fresh) stale=true;
    }).catch(function(){ out[sp[0]]=[]; stale=true; });
  })).then(function(){
    var am=anoMes();
    return Cache.through('movs_'+am,ttlC,function(){ return Azure.get('/api/movimentacoes?anoMes='+am+'&limit=40'); },force)
      .catch(function(){ stale=true; return null; }).then(function(r2){
      var movs=r2?asArray(r2.data):[]; if(r2&&r2.src==='live') STATE.lastAzureLive=Date.now();
      if(r2&&!r2.fresh) stale=true;
      var catalogo=asArray(out.catalogo), produtos=asArray(out.produtos);
      var lotes=asArray(out.lotes_ativos || out.lotes);
      lotes=lotes.map(function(l){
        var catalogItem=resolveCatalogItem(catalogo,l.item);
        var catalogEntry=catalogo.find(function(c){ return c.id===catalogItem; });
        l.catalogoId=catalogEntry ? catalogEntry.id : l.item;
        l.displayName=catalogEntry ? catalogEntry.displayName : (l.displayName || l.item);
        return l;
      });
      var catNome={}; catalogo.forEach(function(c){ catNome[c.id]=c.displayName; });
      produtos.forEach(function(p){ catNome[p.id]=p.nome; });
      lotes.forEach(function(l){
        var catalogItem=resolveCatalogItem(catalogo,l.item);
        if(catNome[catalogItem]) catNome[l.item]=catNome[catalogItem];
      });
      var tarefas=asArray(out.tarefas).filter(function(t){
        var st=String(t.status||'').toLowerCase();
        return !st || st==='pendente' || st==='aberto' || st==='aberta';
      });
      STATE.data={ inv:buildInventario(catalogo,lotes,movs),
        fefo:buildFefo(lotes,catNome),
        alertas:buildAlertas(lotes,tarefas,catNome),
        lotes:lotes, tarefas:tarefas, catNome:catNome };
      STATE.azureFails=stale?STATE.azureFails+1:0;
      STATE.cardAtt.inv=Date.now(); STATE.cardAtt.tar=Date.now();
      renderInv(); renderTar();
      return {stale:stale};
    });
  });
}
function pollIoT(){
  return IoT.medidas().then(function(m){
    History.push(parseFloat(m.temperaturaMedia),parseFloat(m.umidadeMedia));
    STATE.lastIotOk=Date.now(); renderCamara(m);
  }).catch(function(){
    STATE.cardAtt.cam=STATE.cardAtt.cam||Date.now();
    var last=History.within(600000).pop();
    if(last){ $('#val-t').innerHTML=last.tC.toFixed(1)+'°C <small>(CACHE)</small>';
      $('#val-u').innerHTML=last.uP.toFixed(0)+'% <small>(CACHE)</small>'; }
    else { $('#val-t').textContent='OFFLINE'; $('#val-u').textContent='OFFLINE'; }
    $('#box-t').style.background=LEVEL_HEX[3]; $('#box-u').style.background=LEVEL_HEX[3];
  });
}

/* ---------------- MODAIS (somente leitura) ---------------- */
function openModal(html){ $('#dialog').innerHTML=html; $('#overlay').classList.remove('hidden');
  STATE.modal=true; resetModalTimer(); }
function closeModal(){ $('#overlay').classList.add('hidden'); STATE.modal=false;
  if(STATE.modalTimer) clearTimeout(STATE.modalTimer); }
function resetModalTimer(){ if(STATE.modalTimer) clearTimeout(STATE.modalTimer);
  STATE.modalTimer=setTimeout(closeModal,45000); }
function dlg(title,body){ return '<div class="dlg-h"><h3>'+title+'</h3>'+
  '<button type="button" class="dlg-x" data-action="close-modal">✕</button></div>'+
  '<div class="dlg-b">'+body+'</div>'+
  '<div class="dlg-f"><button type="button" class="btn btn-gray" data-action="close-modal">Fechar</button></div>'; }
function modalCam(){
  var st=History.stats(STATE.chartRange);
  var lbl={3600000:'1 hora',21600000:'6 horas',86400000:'24 horas',604800000:'7 dias'}[STATE.chartRange]||'período';
  var box=function(v,t){ return '<div class="stat-big"><b>'+(st?v.toFixed(1)+'°':'—')+'</b><span>'+t+'</span></div>'; };
  openModal(dlg('Câmara Fria · Temperatura',
    '<div class="pg-title">Últimas '+lbl+'</div>'+
    '<div class="stat-big-grid">'+box(st&&st.min,'mín')+box(st&&st.avg,'média')+box(st&&st.max,'máx')+'</div>'));
}
function modalInvOpt(){
  var pages=invPages();
  openModal(dlg('Matéria-Prima · Opções',
    '<div class="opt-grid">'+
      '<button type="button" class="btn btn-gray '+(STATE.invView==='stock'?'sel':'')+'" data-action="inv-view" data-v="stock">Estoque Atual</button>'+
      '<button type="button" class="btn btn-yel '+(STATE.invView==='fefo'?'sel':'')+'" data-action="inv-view" data-v="fefo">Próximas Validades (FEFO)</button>'+
    '</div>'+
    '<div class="pg-title">Páginas da visão atual ('+pages.length+')</div>'+
    '<div class="pg-grid">'+(pages.map(function(_,i){ return '<button type="button" class="btn '+(i===STATE.invPage?'btn-yel':'btn-gray')+'" data-action="inv-page" data-p="'+i+'">'+(i+1)+'</button>'; }).join('')||'<span class="loading" style="flex:none">Sem páginas</span>')+'</div>'));
}
function modalTarPages(){
  var pages=tarPages();
  openModal(dlg('Alertas · '+pages.length+' página(s)',
    '<div class="pg-title">Selecionar página específica</div>'+
    '<div class="pg-grid">'+(pages.map(function(_,i){
      return '<button type="button" class="btn btn-gray" data-action="tar-page" data-p="'+i+'">'+(i+1)+'</button>';
    }).join('')||'<span class="loading" style="flex:none">Nenhum alerta ativo</span>')+'</div>'));
}
function modalItem(id){
  var D=STATE.data, i=D.inv.find(function(x){ return x.id===id; }); if(!i) return;
  var lotes=(D.lotes||[]).filter(function(l){ return l.item===id&&l.status==='ativo'; })
    .sort(function(a,b){ return dateMs(a.validade)-dateMs(b.validade); });
  openModal(dlg('Matéria-Prima · '+esc(i.nome),
    '<dl class="kv">'+
      '<dt>Estoque válido</dt><dd><b>'+fmtKg(i.atual)+'</b> de '+fmtKg(i.max)+' (mín '+fmtKg(i.min)+')</dd>'+
      '<dt>Consumo médio</dt><dd>'+fmtKg(i.cons)+'/dia · cobertura ~'+fmtCob(i.cob)+'</dd>'+
      '<dt>Status ISO</dt><dd><span class="pill" style="'+pillBg(i.lvl)+'">NÍVEL '+i.lvl+' · '+LEVEL_NAME[i.lvl]+'</span>'+(i.venc>0?' · <b style="color:var(--st-urgente)">'+fmtKg(i.venc)+' vencidos</b>':'')+'</dd>'+
    '</dl>'+
    '<table class="tbl"><tr><th>Lote (FEFO)</th><th>Validade</th><th>Peso</th></tr>'+
      (lotes.map(function(l){ var validade=parseISO(l.validade); return '<tr><td style="font-family:\'JetBrains Mono\'">'+esc(fmtLote(l.id))+'</td><td>'+(validade?validade.toLocaleDateString('pt-BR'):'—')+' ('+fmtH(horasAte(l.validade))+')</td><td>'+fmtKg(l.pesoKg)+'</td></tr>'; }).join('')||'<tr><td colspan="3">Sem lotes ativos</td></tr>')+
    '</table>'));
}
function modalLote(id){
  var D=STATE.data, l=(D.lotes||[]).find(function(x){ return x.id===id; }); if(!l) return;
  var h=horasAte(l.validade);
  var lvl=h<24?1:h<72?2:h<168?3:0;
  openModal(dlg('Lote · '+esc(fmtLote(l.id)),
    '<dl class="kv">'+
      '<dt>Item</dt><dd>'+esc(D.catNome[l.item]||l.item)+'</dd>'+
      '<dt>Peso</dt><dd>'+fmtKg(l.pesoKg)+'</dd>'+
      '<dt>Origem</dt><dd>'+esc(l.origem)+(l.loteFornecedor?' · fornecedor '+esc(l.loteFornecedor):'')+'</dd>'+
      '<dt>Validade</dt><dd>'+(parseISO(l.validade)||new Date()).toLocaleString('pt-BR')+' · <b style="color:'+LEVEL_HEX[lvl]+'">'+fmtH(h)+'</b></dd>'+
      '<dt>Criado em</dt><dd>'+(parseISO(l.dataCriacao)||new Date()).toLocaleString('pt-BR')+'</dd>'+
    '</dl>'));
}
function modalTarefa(id){
  var D=STATE.data, t=(D.tarefas||[]).find(function(x){ return x.id===id; }); if(!t) return;
  openModal(dlg('Tarefa · '+esc(t.tipo),
    '<dl class="kv">'+
      '<dt>Severidade</dt><dd><span class="pill" style="'+pillBg(String(t.severidade||'').toLowerCase()==='urgente'?1:2)+'">'+esc(String(t.severidade||'').toUpperCase())+'</span></dd>'+
      '<dt>Alvo</dt><dd>'+esc(D.catNome[t.produto]||t.produto||'—')+(t.loteId?' · lote '+esc(fmtLote(t.loteId)):'')+(t.local?' · '+esc(t.local):'')+'</dd>'+
      '<dt>Quantidade</dt><dd>'+(t.quantidadeRequerida?fmtKg(t.quantidadeRequerida):'—')+'</dd>'+
      '<dt>Criada em</dt><dd>'+(parseISO(t.criadoEm)||new Date()).toLocaleString('pt-BR')+' por '+esc(t.criadoPor||'sistema')+'</dd>'+
    '</dl>'+
    '<p style="background:rgba(255,255,255,.06);border:1px solid var(--line);border-radius:10px;padding:12px;font-size:14.5px;font-weight:600;line-height:1.5">'+esc(t.instrucao||'')+'</p>'));
}

/* ---------------- EVENTOS (delegação única — funciona em touch) ---------------- */
document.addEventListener('click',function(e){
  if(e.target.id==='overlay'){ closeModal(); return; }
  var el=e.target.closest?e.target.closest('[data-action]'):null;
  if(!el){ if(STATE.modal) resetModalTimer(); return; }
  STATE.lastTouch=Date.now();
  var a=el.getAttribute('data-action'), id=el.getAttribute('data-id');
  if(a==='range'){ STATE.chartRange=+el.getAttribute('data-ms');
    document.querySelectorAll('.rbtn').forEach(function(b){ b.classList.toggle('on',b===el); }); drawChart(); }
  else if(a==='refresh-azure'&&!STATE.azureRefreshing){
    STATE.azureRefreshing=true; el.disabled=true; el.textContent='Atualizando...';
    refreshAzure(true).then(function(result){
      toast(result.stale?'Falha ao atualizar Azure; mantendo o último cache disponível.':'Dados do Azure atualizados.');
    }).catch(function(err){
      toast('Falha ao atualizar Azure: '+err.message);
    }).finally(function(){
      STATE.azureRefreshing=false; el.disabled=false; el.textContent='Atualizar';
    });
  }
  else if(a==='inv-opt'){ modalInvOpt(); }
  else if(a==='cam-opt'){ modalCam(); }
  else if(a==='inv-view'){ STATE.invView=el.getAttribute('data-v'); STATE.invPage=0; renderInv(); closeModal(); }
  else if(a==='inv-page'){ STATE.invPage=+el.getAttribute('data-p'); renderInv(); closeModal(); }
  else if(a==='tar-pages'){ modalTarPages(); }
  else if(a==='tar-page'){ STATE.tarPage=+el.getAttribute('data-p'); renderTar(); closeModal(); }
  else if(a==='item'){ modalItem(id); }
  else if(a==='lote'){ modalLote(id); }
  else if(a==='alerta'){ if(el.getAttribute('data-kind')==='lote'){ modalLote(id); } else { modalTarefa(id); } }
  else if(a==='close-modal'){ closeModal(); }
});
window.addEventListener('resize',drawChart);

/* ---------------- RELÓGIO / ROTAÇÃO / STATUS ---------------- */
function tickClock(){ var d=new Date();
  $('#clk-date').textContent=pad(d.getDate())+'/'+pad(d.getMonth()+1)+'/'+d.getFullYear();
  $('#clk-time').textContent=pad(d.getHours())+':'+pad(d.getMinutes())+':'+pad(d.getSeconds()); }
function fadeSwap(boxId,fn){ var b=$(boxId); b.classList.add('fade-out');
  setTimeout(function(){ fn(); b.classList.remove('fade-out'); },450); }
setInterval(tickClock,1000);
setInterval(function(){ if(STATE.modal||Date.now()-STATE.lastTouch<20000) return;
  var n=invPages().length; if(n>1){ STATE.invPage=(STATE.invPage+1)%n; fadeSwap('#inv-list',renderInv); } },10000);
setInterval(function(){ if(STATE.modal||Date.now()-STATE.lastTouch<20000) return;
  var n=tarPages().length; if(n>1){ STATE.tarPage=(STATE.tarPage+1)%n; fadeSwap('#tar-list',renderTar); } },12000);
setInterval(function(){ renderHeader(); },5000);
window.addEventListener('error',function(ev){
  var sl=$('#sync-line'); if(sl){ sl.className='sync bad'; sl.innerHTML='<b>ERRO NO PAINEL</b> — '+esc(ev.message); }
});

/* ---------------- BOOT ---------------- */
loadEnvFile().then(function(){
  tickClock();
  return pollIoT();
}).then(function(){
  return refreshAzure();
}).then(function(){
  renderHeader();
  setInterval(pollIoT,+ENV.EXPO_PUBLIC_POLL_IOT_MS||30000);
  setInterval(refreshAzure,+ENV.EXPO_PUBLIC_POLL_AZURE_MS||600000);
}).catch(function(err){
  var sl=$('#sync-line'); sl.className='sync bad'; sl.innerHTML='<b>Falha ao iniciar</b> — '+esc(err.message);
});