/* ARLEN app: carousel, rail, product detail, bag, account */
/* focus ring only for keyboard users: no black box after mouse/touch tap */
document.addEventListener('pointerdown',function(){document.body.classList.add('pointer');},true);
document.addEventListener('keydown',function(e){if(e.key==='Tab'||e.key.indexOf('Arrow')===0)document.body.classList.remove('pointer');},true);
var stage=document.getElementById('stage'),hotspots=document.getElementById('hotspots'),
 tooltip=document.getElementById('tooltip'),itemsEl=document.getElementById('items'),
 dotsEl=document.getElementById('dots'),live=document.getElementById('live');
var reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
var N=LOOKS.length,pos=0,target=0,detail=false,detailMix=0,bag=[],shownIndex=-1,autoAdvance=false;
var models=[],dots=[];
function money(n){n=Number(n);if(!isFinite(n)||n<0)n=0;return '$'+n.toLocaleString('en-US')}
/* quantity is always a whole number 1-10; 0 means invalid (reject) */
function clampQty(q){q=Math.floor(Number(q));if(!isFinite(q)||q<1)return 0;return Math.min(q,10);}
function pad2(n){return (n<10?'0':'')+n}
function mod(n){return ((n%N)+N)%N}
function curIndex(){return mod(Math.round(target))}

/* ---------- image loading: hero first, everything else warmed ahead ----------
   Views the user is about to ask for (the selected piece's back and other
   colourway, neighbours' backs, detail photos) are fetched and decoded in
   the background before the press, so Front/Back and colour switches are
   instant. swapImg keeps the current picture on screen until the next one
   is decoded, so a switch never flashes blank. */
var conn=navigator.connection||{},
    saveData=!!conn.saveData||/2g/.test(conn.effectiveType||'');
var warmCache=new Map(),warmQueue=[],warmQueued=new Set(),warmActive=0;
function warm(url,prio){
  var e=warmCache.get(url);
  if(e)return e;
  var im=new Image();im.decoding='async';
  if('fetchPriority' in im)im.fetchPriority=prio||'low';
  e={img:im,ready:false,p:null};
  im.src=url;
  e.p=(im.decode?im.decode():new Promise(function(r){im.onload=r;im.onerror=r;}))
    .then(function(){e.ready=true;},function(){e.ready=true;});
  warmCache.set(url,e);return e;
}
function pumpWarm(){
  while(warmActive<2&&warmQueue.length){
    var u=warmQueue.shift();warmQueued.delete(u);
    if(warmCache.has(u))continue;
    warmActive++;
    warm(u).p.then(function(){warmActive--;pumpWarm();});
  }
}
function prefetch(urls,front){
  var add=[];
  urls.forEach(function(u){
    if(u&&!warmCache.has(u)&&!warmQueued.has(u)){warmQueued.add(u);add.push(u);}
  });
  warmQueue=front?add.concat(warmQueue):warmQueue.concat(add);
  pumpWarm();
}
function pruneWarm(keep){
  warmCache.forEach(function(e,url){
    if(e.ready&&keep.indexOf(url)===-1)warmCache.delete(url);
  });
}
function swapImg(img,url,done){
  if(img.getAttribute('src')===url){if(done)done();return;}
  var e=warm(url,'high');
  if(e.ready||!img.getAttribute('src')){img.src=url;if(done)done();return;}
  var token=(img._swapToken=(img._swapToken||0)+1);
  e.p.then(function(){
    if(img._swapToken===token){img.src=url;if(done)done();}
  });
}
function thumbOf(url){return url.replace(/\.svg$/,'-t.svg');}
function itemThumb(it){return it.kind==='s'?thumbOf(it.img):it.img;}

LOOKS.forEach(function(look,i){
  var b=document.createElement('button');
  b.className='model';b.setAttribute('aria-label','Look '+(i+1)+': '+look.title);
  b.innerHTML='<span class="shadow"></span><img src="assets/model-'+(i+1)+'.svg" alt="Male model wearing '+look.title.toLowerCase()+' outfit, full body studio photograph" draggable="false" decoding="async" fetchpriority="'+(i===0?'high':(i===1||i===N-1)?'auto':'low')+'">';
  b.addEventListener('click',function(){
    if(suppressClick)return;
    var o=wrapOffset(i-pos);
    if(detail)return;
    if(Math.abs(o)<0.5)enterDetail();
    else{target=Math.round(pos+o);userPause();}
  });
  stage.insertBefore(b,hotspots);models.push(b);
  var d=document.createElement('button');d.className='dot';d.setAttribute('role','tab');
  d.setAttribute('aria-label','Go to look '+(i+1));d.innerHTML='<i></i>';
  d.addEventListener('click',function(){goTo(i);userPause();});
  dotsEl.appendChild(d);dots.push(d);
});
function wrapOffset(o){o=((o%N)+N)%N;if(o>N/2)o-=N;return o}
function goTo(i){var o=wrapOffset(i-pos);target=Math.round(pos+o)}

function render(){
  var w=stage.clientWidth,h=stage.clientHeight;
  var spacing=Math.min(320,Math.max(150,w*0.30));
  var modelH=models[0].offsetHeight||h*0.76, modelW=modelH*0.42;
  models.forEach(function(m,i){
    var o=wrapOffset(i-pos),ao=Math.abs(o);
    var x=o*spacing,scale=Math.max(.52,1-ao*.155),blur=Math.min(3.2,ao*1.7),
        op=ao>=2.6?0:1-Math.max(0,ao-1.6)*1.0;
    if(detailMix>0){
      /* ease between lineup and detail so entering/leaving a look is one
         smooth move of the same already-decoded picture — no jump, no
         blur flash, feet stay planted (transform-origin is the base) */
      var dx,dscale,dblur,dop;
      if(ao<0.5){dx=0;dscale=1.07;dblur=0;dop=1;}
      else{dx=o*(spacing*1.25);dscale=scale;dblur=4;dop=0;}
      x+=(dx-x)*detailMix;scale+=(dscale-scale)*detailMix;
      blur+=(dblur-blur)*detailMix;op+=(dop-op)*detailMix;
    }
    m.style.transform='translateX(calc(-50% + '+x+'px)) scale('+scale+') perspective(900px) rotateY('+(-o*7)+'deg)';
    m.style.filter=blur>0.15?'blur('+blur+'px)':'none';
    m.style.opacity=op;
    m.style.zIndex=String(20-Math.round(ao*2));
    m.style.pointerEvents=op<0.05?'none':'auto';
    m.style.display=(!detail&&(ao>=2.6||(w<640&&ao>1.6)))?'none':'';
    m.tabIndex=ao<1.5?0:-1;
    var lbl=(ao<0.5&&!detail?'View details for look ':'Look ')+(i+1)+': '+LOOKS[i].title;
    if(m.getAttribute('aria-label')!==lbl)m.setAttribute('aria-label',lbl);
  });
  /* hotspots track the centred model box */
  var look=LOOKS[curIndex()];
  var mh=modelH*(1+0.07*detailMix), mw=modelW*(1+0.07*detailMix);
  var bottom=h*0.08, top=h-bottom-mh;
  hotspots.querySelectorAll('.hotspot').forEach(function(hs,k){
    var p=look.items[k].hot;
    hs.style.left=(w/2+(p[0]/100-0.5)*mw)+'px';
    hs.style.top=(top+p[1]/100*mh)+'px';
  });
  var ci=curIndex();
  if(ci!==shownIndex && Math.abs(pos-target)<0.6){shownIndex=ci;updateRail(ci);}
  dots.forEach(function(d,i){d.classList.toggle('on',i===ci)});
}
function tick(){
  if(!dragging){pos+=(target-pos)*(reduced?1:0.085);if(Math.abs(target-pos)<0.0005)pos=target;}
  var dmTarget=detail?1:0;
  detailMix+=(dmTarget-detailMix)*(reduced?1:0.11);
  if(Math.abs(dmTarget-detailMix)<0.001)detailMix=dmTarget;
  render();requestAnimationFrame(tick);
}

/* ---------- rail ---------- */
function sizesFor(it){return it.sizes?it.sizes:(it.kind==='s'?SHOES:GARMENT)}
function updateRail(ci){
  var look=LOOKS[ci],total=0;
  document.getElementById('lookNo').textContent='Look 0'+(ci+1);
  document.getElementById('lookCol').textContent=look.title;
  document.getElementById('lookTitle').textContent=look.title;
  document.getElementById('lookSub').textContent='Look 0'+(ci+1);
  document.getElementById('railSub').textContent='Look 0'+(ci+1);
  /* auto changes don't announce themselves every few seconds; manual ones do */
  if(autoAdvance){autoAdvance=false;live.textContent='';}
  else live.textContent='Look '+(ci+1)+' of '+N+': '+look.title;
  itemsEl.innerHTML='';
  look.items.forEach(function(it){
    total+=it.price;
    var row=document.createElement('div');row.className='item';
    row.innerHTML='<div class="itemrow"><button class="itemmain" aria-label="View details for '+it.name+', '+money(it.price)+'">'+
      '<img class="thumb'+(it.kind==='s'?' shoe':'')+'" src="'+itemThumb(it)+'" alt="" decoding="async">'+
      '<span class="iteminfo"><span class="nm">'+it.name+'</span><span class="ds" style="display:block">'+it.desc+'</span>'+
      '<span class="pr" style="display:block">'+money(it.price)+'</span></span></button>'+
      '<button class="plus" aria-label="Quick add '+it.name+' — choose a size" aria-expanded="false">+</button></div>'+
      '<div class="sizepanel"><div class="lbl">Select size</div><div class="sizes"></div></div>';
    var plus=row.querySelector('.plus'),panel=row.querySelector('.sizepanel'),sz=row.querySelector('.sizes');
    row.querySelector('.itemmain').addEventListener('click',function(){openProduct(it,ci,this);});
    plus.addEventListener('click',function(){
      var open=panel.classList.toggle('show');
      plus.classList.toggle('open',open);plus.setAttribute('aria-expanded',open);
    });
    sizesFor(it).forEach(function(s){
      var b=document.createElement('button');b.className='size';b.textContent=s;
      b.addEventListener('click',function(){addToBag(it,s);panel.classList.remove('show');plus.classList.remove('open');});
      sz.appendChild(b);
    });
    itemsEl.appendChild(row);
  });
  itemsEl.classList.remove('swap');void itemsEl.offsetWidth;itemsEl.classList.add('swap');
  document.getElementById('lookTotal').textContent=money(total);
  buildHotspots(look);
}
function buildHotspots(look){
  hotspots.innerHTML='';hideTooltip();
  look.items.forEach(function(it){
    var b=document.createElement('button');b.className='hotspot';b.textContent='+';
    b.setAttribute('aria-label','Shop '+it.name+', '+money(it.price));
    b.addEventListener('click',function(e){e.stopPropagation();showTooltip(it,b);});
    hotspots.appendChild(b);
  });
}
var tipItem=null,tipSize=null;
function showTooltip(it,anchor){
  tipItem=it;tipSize=it.kind==='s'?'US 9':'M';
  tooltip.innerHTML='<button class="close" aria-label="Close product details">✕</button>'+
    '<button class="tmain" aria-label="View full details for '+it.name+'"><img class="'+(it.kind==='s'?'shoe':'')+'" src="'+itemThumb(it)+'" alt="" decoding="async">'+
    '<span><h4>'+it.name+'</h4><span class="tp" style="display:block;margin:0">'+money(it.price)+'</span>'+
    '<span class="tview">View details</span></span></button>'+
    '<div class="sizes"></div><button class="addbtn">Add to bag</button>';
  tooltip.querySelector('.tmain').addEventListener('click',function(){hideTooltip();openProduct(it,curIndex(),anchor);});
  var sz=tooltip.querySelector('.sizes');
  sizesFor(it).forEach(function(s){
    var b=document.createElement('button');b.className='size'+(s===tipSize?' sel':'');b.textContent=s;
    b.addEventListener('click',function(){tipSize=s;sz.querySelectorAll('.size').forEach(function(x){x.classList.toggle('sel',x===b)});});
    sz.appendChild(b);
  });
  tooltip.querySelector('.close').addEventListener('click',hideTooltip);
  tooltip.querySelector('.addbtn').addEventListener('click',function(){addToBag(it,tipSize);hideTooltip();});
  tooltip.classList.add('show');
  var sr=stage.getBoundingClientRect(),ar=anchor.getBoundingClientRect();
  var left=ar.left-sr.left+26,top=ar.top-sr.top-40;
  left=Math.max(10,Math.min(left,sr.width-tooltip.offsetWidth-10));
  top=Math.max(10,Math.min(top,sr.height-tooltip.offsetHeight-10));
  tooltip.style.left=left+'px';tooltip.style.top=top+'px';
}
function hideTooltip(){tooltip.classList.remove('show');tipItem=null}
stage.addEventListener('click',function(e){if(!e.target.closest('.tooltip,.hotspot'))hideTooltip();});

/* ---------- detail ---------- */
function enterDetail(){
  /* show the detail-only controls first (still transparent), force a frame,
     then flip the class so they fade in instead of popping */
  hotspots.style.display='block';
  document.getElementById('backBtn').style.display='block';
  void hotspots.offsetWidth;
  detail=true;document.body.classList.add('detail');pauseAuto(true);shownIndex=-1;render();
}
function exitDetail(){
  detail=false;document.body.classList.remove('detail');hideTooltip();userPause();
  setTimeout(function(){
    if(!detail){hotspots.style.display='';document.getElementById('backBtn').style.display='';}
  },420);
}
document.getElementById('backBtn').addEventListener('click',exitDetail);

/* ---------- drag / swipe / wheel / keys ---------- */
var dragging=false,dragX=0,dragPos=0,suppressClick=false,lastX=0,vel=0;
stage.addEventListener('pointerdown',function(e){
  if(detail||e.target.closest('.tooltip,.hotspot'))return;
  dragging=true;dragX=lastX=e.clientX;dragPos=pos;vel=0;suppressClick=false;
  stage.classList.add('dragging');userPause();
});
stage.addEventListener('pointermove',function(e){
  if(!dragging)return;
  var spacing=Math.min(320,Math.max(150,stage.clientWidth*0.30));
  vel=e.clientX-lastX;lastX=e.clientX;
  pos=dragPos-(e.clientX-dragX)/spacing;
  if(Math.abs(e.clientX-dragX)>6)suppressClick=true;
});
function endDrag(){
  if(!dragging)return;dragging=false;stage.classList.remove('dragging');
  target=Math.round(pos-vel/90);userPause();
  setTimeout(function(){suppressClick=false},60);
}
stage.addEventListener('pointerup',endDrag);
stage.addEventListener('pointercancel',endDrag);
window.addEventListener('pointerup',endDrag);
var wheelAcc=0,wheelLock=0;
stage.addEventListener('wheel',function(e){
  if(detail)return;
  var now=Date.now();if(now<wheelLock)return;
  wheelAcc+=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
  if(Math.abs(wheelAcc)>46){target+=wheelAcc>0?1:-1;wheelAcc=0;wheelLock=now+650;userPause();}
},{passive:true});
document.addEventListener('keydown',function(e){
  if(e.key==='Escape'){if(accountOpen){closeAccount();return;}if(productOpen){if(zScale>1.01){resetZoom(true);return;}closeProduct();return;}closeDrawer();if(detail)exitDetail();hideTooltip();return;}
  if(detail||drawerOpen||productOpen||accountOpen)return;
  if(e.target&&e.target.closest&&e.target.closest('#railStage,.railsec'))return;
  if(e.key==='ArrowRight'){target++;userPause();}
  if(e.key==='ArrowLeft'){target--;userPause();}
});
document.getElementById('nextBtn').addEventListener('click',function(){target++;userPause();});
document.getElementById('prevBtn').addEventListener('click',function(){target--;userPause();});

/* ---------- autoplay + progress ----------
   The lineup advances on its own every AUTO_MS, looping through all six
   looks (target just keeps counting; wrapOffset/curIndex fold it back, and
   render() syncs the dots and the "In this look" rail as each look lands).
   Any manual move — swipe, drag, arrows, dots, keys, wheel — resets the
   timer, so the next auto change comes a full idle interval later. Auto
   holds (timer kept at zero, so it resumes with a full interval) while the
   user is dragging, in the detail view, choosing a size in the rail, or
   while product detail / the bag is open, the stage is off-screen, or the
   tab is hidden. It does not pause for mere hover/touch presence, and it
   never runs under prefers-reduced-motion. */
var AUTO_MS=3800,autoStart=Date.now(),stageVisible=true;
function pauseAuto(){autoStart=Date.now();}
function userPause(){autoStart=Date.now();}
document.querySelector('.rail').addEventListener('pointerdown',userPause);
if('IntersectionObserver' in window){
  new IntersectionObserver(function(entries){
    stageVisible=entries[0].isIntersecting;
    if(stageVisible)autoStart=Date.now();
  },{threshold:0.25}).observe(stage);
}
document.addEventListener('visibilitychange',function(){autoStart=Date.now();});
setInterval(function(){
  var fill=document.getElementById('pfill');
  if(reduced||detail||dragging||drawerOpen||productOpen||accountOpen||!stageVisible||
     document.hidden||itemsEl.querySelector('.sizepanel.show')){
    fill.style.width='0';autoStart=Date.now();return;
  }
  var p=(Date.now()-autoStart)/AUTO_MS;
  if(p>=1){autoAdvance=true;target++;autoStart=Date.now();p=0;}
  fill.style.width=(p*100)+'%';
},50);

/* ---------- product detail ---------- */
function detailFor(it){
  if(it.detail)return it.detail;
  var n=it.name.toLowerCase();
  if(it.kind==='s'){
    if(n.indexOf('derby')>-1)return{
      long:'A weighty derby in full-grain leather, with a cushioned insole and chunky lug sole.',
      fabric:'Full-grain leather upper, leather lining, rubber lug outsole',
      fit:'True to size, roomy toe box. Between sizes, take the smaller.',
      features:['Cushioned leather insole','Goodyear-style stitched welt','Chunky lug sole with strong grip'],
      care:'Wipe with a soft cloth. Condition the leather monthly and rest between wears.'};
    if(n.indexOf('minimal')>-1)return{
      long:'A pared-back court sneaker in smooth white leather on a natural rubber cupsole.',
      fabric:'Full-grain leather upper, recycled mesh lining, natural rubber cupsole',
      fit:'True to size. Leather softens and moulds to the foot with wear.',
      features:['Tonal stitching, no visible branding','Padded collar and tongue','Removable cushioned footbed'],
      care:'Wipe clean with a damp cloth. Use a leather protector spray before first wear.'};
    if(n.indexOf('suede low')>-1)return{
      long:'A low suede shoe on a flexible gum sole, cut to sit neatly under wide-leg trousers.',
      fabric:'Italian suede upper, leather lining, natural gum rubber sole',
      fit:'True to size, slightly narrow. Wide feet should size up.',
      features:['Tonal laces and stitching','Soft unlined forefoot','Flexible gum cupsole'],
      care:'Brush suede gently after wear. Keep away from heavy rain; use suede protector spray.'};
    return{
      long:'A retro runner in layered suede and mesh, with dual-density foam cushioning.',
      fabric:'Suede and breathable mesh upper, foam midsole, rubber outsole',
      fit:'True to size. Size up for a looser fit.',
      features:['Dual-density foam cushioning','Reflective heel detail','High-traction rubber outsole'],
      care:'Brush suede panels dry. Wipe mesh with a damp cloth; air-dry away from heat.'};
  }
  if(n.indexOf('sweatshirt')>-1)return{
    long:'A heavyweight crew sweatshirt, garment-washed for a soft, lived-in finish.',
    fabric:'80% cotton, 20% recycled polyester brushed fleece — 400 GSM',
    fit:'Relaxed, dropped shoulder. Take your usual size.',
    features:['Garment-washed for a soft, faded finish','Ribbed cuffs, hem and collar','Side gussets for ease of movement'],
    care:'Machine wash cold, inside out, with similar colours. Hang dry to keep the fit.'};
  if(n.indexOf('tee')>-1)return{
    long:'A heavyweight tee with a structured, boxy drape and a ribbed collar that holds its shape.',
    fabric:'100% heavyweight cotton jersey — 240 GSM, garment-dyed',
    fit:'Boxy, oversized, dropped shoulder. Size down for a regular fit.',
    features:['Dense jersey that is never see-through','Ribbed collar that holds its shape','Pre-shrunk and garment-dyed'],
    care:'Machine wash cold with similar colours. Tumble dry low or hang dry.'};
  if(n.indexOf('sweater')>-1||n.indexOf('knit')>-1)return{
    long:'A fine-gauge crew knit — warm without bulk, with ribbed collar, cuffs and hem.',
    fabric:'55% cotton, 30% recycled wool, 15% nylon fine-gauge knit',
    fit:'Relaxed body, slightly cropped hem.',
    features:['Ribbed collar, cuffs and hem','Fully-fashioned knit — no bulky seams','Naturally breathable and temperature-regulating'],
    care:'Hand wash cold or gentle machine cycle in a laundry bag. Dry flat, reshaped.'};
  if(n.indexOf('denim')>-1||n.indexOf('jean')>-1)return{
    long:'Rigid denim cut extra-wide through the leg, stone washed for a vintage finish.',
    fabric:'100% cotton denim — 13 oz, non-stretch, stone washed',
    fit:'High rise, extra-wide leg. Relaxes about half a size with wear.',
    features:['Five-pocket construction','Button fly with metal shank buttons','Chain-stitched hems'],
    care:'Wash rarely, cold and inside out. Hang dry to preserve the wash and shape.'};
  return{
    long:'A fluid wide-leg trouser with a double front pleat and elasticated back waist.',
    fabric:'62% recycled polyester, 38% viscose twill with a fluid drape',
    fit:'High rise, pleated front, wide tapered leg.',
    features:['Double front pleats','Elasticated back waistband for comfort','Side pockets and a single back welt pocket'],
    care:'Machine wash cold on a gentle cycle. Hang dry; cool iron if needed.'};
}
var pModal=document.getElementById('pModal'),productOpen=false,pItem=null,pSize=null,pQty=1,pOpener=null,pColor=0,pView='front';
function pUpdateAdd(){
  document.getElementById('pQtyVal').textContent=pQty;
  document.getElementById('pAdd').textContent='Add to bag — '+money(pItem.price*pQty);
  document.getElementById('pSizeSel').textContent=pSize?('Size '+pSize):'';
}

/* ---------- product image views + zoom/pan ---------- */
var pMedia=document.querySelector('.pmedia'),pImgEl=document.getElementById('pImg'),
    pViews=[],pViewIdx=0,pViewLabel='',
    zScale=1,zX=0,zY=0,zHover=true;
function zBounds(scale){
  var cs=getComputedStyle(pImgEl),
      bw=(pImgEl.offsetWidth||1)-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight),
      bh=(pImgEl.offsetHeight||1)-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom),
      nw=pImgEl.naturalWidth||bw,nh=pImgEl.naturalHeight||bh,
      k=Math.min(bw/nw,bh/nh),cw=nw*k,ch=nh*k;
  return {mx:Math.max(0,(scale*cw-bw)/2),my:Math.max(0,(scale*ch-bh)/2),bw:bw,bh:bh};
}
function zApply(anim){
  var b=zBounds(zScale),mx=b.mx,my=b.my;
  zX=Math.max(-mx,Math.min(mx,zX));zY=Math.max(-my,Math.min(my,zY));
  pImgEl.classList.toggle('zanim',!!anim);
  pImgEl.style.transform=zScale>1.01?('translate('+zX+'px,'+zY+'px) scale('+zScale+')'):'';
  pMedia.classList.toggle('zoomed',zScale>1.01);
  document.getElementById('pZoomOut').disabled=zScale<=1.01;
}
function resetZoom(anim){zScale=1;zX=0;zY=0;zHover=true;zApply(anim);}
function zSetScale(ns,anim){
  ns=Math.max(1,Math.min(3.5,ns));
  if(ns<=1.01){resetZoom(anim);return;}
  if(zScale>1.01){var r=(ns-1)/(zScale-1);zX*=r;zY*=r;}else{zX=0;zY=0;}
  zScale=ns;zApply(anim);
}
function zZoomAt(ns,cx,cy){
  var mr=pMedia.getBoundingClientRect(),w=pImgEl.offsetWidth||1,h=pImgEl.offsetHeight||1,
      fx=Math.max(0,Math.min(1,(cx-(mr.left+pImgEl.offsetLeft))/w)),
      fy=Math.max(0,Math.min(1,(cy-(mr.top+pImgEl.offsetTop))/h));
  zScale=Math.max(1,Math.min(3.5,ns));zHover=true;
  var b=zBounds(zScale);
  zX=(0.5-fx)*2*b.mx;zY=(0.5-fy)*2*b.my;zApply(true);
}
function pSetView(i){
  if(!pViews.length)return;
  pViewIdx=((i%pViews.length)+pViews.length)%pViews.length;
  var v=pViews[pViewIdx];
  pViewLabel=v.label+' view';
  resetZoom(false);
  swapImg(pImgEl,v.src);pImgEl.className=v.cls||'';
  pImgEl.alt=pItem.name+' — '+v.label.toLowerCase()+' view photograph';
  document.querySelectorAll('#pThumbs button').forEach(function(x,j){
    x.classList.toggle('on',j===pViewIdx);x.setAttribute('aria-pressed',j===pViewIdx?'true':'false');});
  prefetch([pViews[(pViewIdx+1)%pViews.length].src,
            pViews[(pViewIdx-1+pViews.length)%pViews.length].src],true);
}
document.getElementById('pViewPrev').addEventListener('click',function(){pSetView(pViewIdx-1);});
document.getElementById('pViewNext').addEventListener('click',function(){pSetView(pViewIdx+1);});
document.getElementById('pZoomIn').addEventListener('click',function(){
  zHover=true;zSetScale(zScale<=1.01?2.3:zScale*1.45,true);});
document.getElementById('pZoomOut').addEventListener('click',function(){
  zHover=true;zSetScale(zScale/1.45,true);});
document.getElementById('pZoomReset').addEventListener('click',function(){resetZoom(true);});
var zPointers=new Map(),zStartX=0,zStartY=0,zLastX=0,zLastY=0,zMoved=0,zPinchD=0,zPinchS=1,zWasPinch=false;
pMedia.addEventListener('pointerdown',function(e){
  if(e.target.closest('button'))return;
  try{pMedia.setPointerCapture(e.pointerId);}catch(err){}
  zPointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(zPointers.size===1){zStartX=zLastX=e.clientX;zStartY=zLastY=e.clientY;zMoved=0;zWasPinch=false;}
  if(zPointers.size===2){
    var pts=Array.from(zPointers.values());
    zPinchD=Math.hypot(pts[0].x-pts[1].x,pts[0].y-pts[1].y)||1;zPinchS=zScale;zWasPinch=true;zMoved=99;
  }
});
pMedia.addEventListener('pointermove',function(e){
  if(zPointers.has(e.pointerId)){
    zPointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(zPointers.size===2){
      var pts=Array.from(zPointers.values()),
          d=Math.hypot(pts[0].x-pts[1].x,pts[0].y-pts[1].y)||1;
      zHover=false;zSetScale(zPinchS*d/zPinchD,false);return;
    }
    var dx=e.clientX-zLastX,dy=e.clientY-zLastY;
    zLastX=e.clientX;zLastY=e.clientY;zMoved+=Math.abs(dx)+Math.abs(dy);
    if(zScale>1.01&&zMoved>4){
      if(e.pointerType==='mouse')zHover=false;
      pMedia.classList.add('panning');zX+=dx;zY+=dy;zApply(false);
    }
    return;
  }
  /* desktop magnifier: cursor position pans the zoomed image up/down/left/right */
  if(productOpen&&zScale>1.01&&e.pointerType==='mouse'&&zHover&&!e.buttons){
    var mr=pMedia.getBoundingClientRect(),w=pImgEl.offsetWidth||1,h=pImgEl.offsetHeight||1,
        fx=Math.max(0,Math.min(1,(e.clientX-(mr.left+pImgEl.offsetLeft))/w)),
        fy=Math.max(0,Math.min(1,(e.clientY-(mr.top+pImgEl.offsetTop))/h));
    var b=zBounds(zScale);
    zX=(0.5-fx)*2*b.mx;zY=(0.5-fy)*2*b.my;zApply(false);
  }
});
function zPointerEnd(e,cancelled){
  if(!zPointers.has(e.pointerId))return;
  zPointers.delete(e.pointerId);
  pMedia.classList.remove('panning');
  if(cancelled||zPointers.size>0)return;
  var totalDx=e.clientX-zStartX,totalDy=e.clientY-zStartY;
  if(zWasPinch)return;
  if(zMoved<8){
    if(zScale>1.01)resetZoom(true);else zZoomAt(2.3,e.clientX,e.clientY);
  }else if(zScale<=1.01&&pViews.length>1&&Math.abs(totalDx)>48&&Math.abs(totalDx)>Math.abs(totalDy)*1.4){
    pSetView(pViewIdx+(totalDx<0?1:-1));
  }
}
pMedia.addEventListener('pointerup',function(e){zPointerEnd(e,false);});
pMedia.addEventListener('pointercancel',function(e){zPointerEnd(e,true);});
pMedia.addEventListener('pointerleave',function(){zHover=true;});
pMedia.addEventListener('wheel',function(e){
  if(!productOpen)return;
  e.preventDefault();
  zHover=e.pointerType!=='touch';
  zSetScale(zScale*Math.exp(-e.deltaY*0.0016),false);
},{passive:false});
document.addEventListener('keydown',function(e){
  if(!productOpen)return;
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
    var d=e.key==='ArrowRight'?1:-1;
    if(pViews.length>1){e.preventDefault();pSetView(pViewIdx+d);}
    else if(pItem&&pItem.rail){e.preventDefault();
      document.getElementById(d>0?'pNext':'pPrev').click();}
  }
  else if(e.key==='+'||e.key==='='){zHover=true;zSetScale(zScale<=1.01?2.3:zScale*1.45,true);}
  else if(e.key==='-'){zHover=true;zSetScale(zScale/1.45,true);}
  else if(e.key==='0'){resetZoom(true);}
});

function pRailImg(){
  pViewLabel=(pView==='back'?'Back':'Front')+' view';
  resetZoom(false);
  var img=document.getElementById('pImg');
  var url=pView==='back'?pItem.colors[pColor].back:pItem.colors[pColor].img;
  swapImg(img,url);
  img.className='railimg fullphoto';
  /* warm the other three views so Front/Back and colour presses are instant */
  prefetch([pItem.colors[pColor].back,pItem.colors[pColor].img,
            pItem.colors[1-pColor].img,pItem.colors[1-pColor].back],true);
  img.alt=pItem.name+' in '+pItem.colors[pColor].name+', '+pView+' view on a hanger, full garment photograph';
  document.getElementById('pFront').classList.toggle('on',pView==='front');
  document.getElementById('pFront').setAttribute('aria-pressed',pView==='front'?'true':'false');
  document.getElementById('pBack').classList.toggle('on',pView==='back');
  document.getElementById('pBack').setAttribute('aria-pressed',pView==='back'?'true':'false');
  document.getElementById('pColorSel').textContent=pItem.colors[pColor].name;
  document.querySelectorAll('#pSwatches .pswatch').forEach(function(x,i){
    x.classList.toggle('sel',i===pColor);x.setAttribute('aria-pressed',i===pColor?'true':'false');});
}
function openProduct(it,lookIdx,opener){
  pItem=it;pSize=null;pQty=1;pOpener=opener||null;productOpen=true;
  pColor=(it.rail&&it.railIdx===railIdx)?railColor:0;pView='front';
  document.getElementById('toast').classList.remove('show');
  var isRail=!!it.rail,look=isRail?null:LOOKS[lookIdx],d=detailFor(it);
  document.querySelector('.psheet').classList.toggle('shoe',it.kind==='s');
  document.querySelector('.psheet').classList.toggle('rail',isRail);
  document.getElementById('pChip').textContent=isRail?('The Rail — '+pad2(it.railIdx+1)+' / 16'):('Look 0'+(lookIdx+1));
  document.getElementById('pColl').textContent=isRail?it.cat:look.title;
  document.getElementById('pName').textContent=it.name;
  document.getElementById('pPrice').innerHTML=money(it.price)+' <small>incl. taxes</small>';
  document.getElementById('pDesc').textContent=d.long;
  var img=document.getElementById('pImg');
  img.alt=it.name+' — close-up photograph';
  img.className=isRail?'railimg fullphoto':(it.kind==='s'?'wide':'cover');
  var sw=document.getElementById('pSwatches');sw.innerHTML='';
  if(isRail){
    it.colors.forEach(function(c,i){
      var b=document.createElement('button');b.className='pswatch'+(i===pColor?' sel':'');
      b.style.background=c.hex;b.title=c.name;
      b.setAttribute('aria-label','Colour '+c.name);b.setAttribute('aria-pressed',i===pColor?'true':'false');
      b.addEventListener('click',function(){
        pColor=i;
        if(it.railIdx===railIdx){railColor=i;syncRailStage();}
        pRailImg();
      });
      ['pointerenter','pointerdown'].forEach(function(ev){
        b.addEventListener(ev,function(){
          prefetch([c.img,c.back,c.hang],true);
        });
      });
      sw.appendChild(b);
    });
    pRailImg();
    prefetch([it.hang,it.hangBack,it.hangAlt,it.hangAltBack]);
  }
  var thumbs=document.getElementById('pThumbs');thumbs.innerHTML='';
  var n=lookIdx+1;
  if(isRail){pViews=[];}
  else if(it.kind==='s'){pViews=[
    {src:it.img,label:'Side',cls:'wide'},
    {src:'assets/look'+n+'-shoe-front-cut.svg',label:'Front',cls:'wide'},
    {src:'assets/look'+n+'-shoe-back-cut.svg',label:'Back',cls:'wide'},
    {src:'assets/look'+n+'-shoe-top-cut.svg',label:'Top',cls:'wide'},
    {src:'assets/look'+n+'-shoe-sole-cut.svg',label:'Sole',cls:'wide'},
    {src:'assets/model-'+n+'.svg',label:'On model',cls:'onmodel',model:true}];
    pViews.forEach(function(v){v.thumb=thumbOf(v.src);});}
  else if(it.id.charAt(2)==='b'){pViews=[
    {src:'assets/look'+n+'-bottom-full-cut.svg',label:'Full length',cls:'full',thumb:thumbOf('assets/look'+n+'-bottom-full-cut.svg')},
    {src:it.img,label:'Close-up',cls:'cover'},
    {src:'assets/model-'+n+'.svg',label:'On model',cls:'onmodel',model:true,thumb:'assets/model-'+n+'-t.svg'}];}
  else{pViews=[
    {src:it.img,label:'Close-up',cls:'cover'},
    {src:'assets/model-'+n+'.svg',label:'On model',cls:'onmodel',model:true,thumb:'assets/model-'+n+'-t.svg'}];}
  pViews.forEach(function(v,i){
    var b=document.createElement('button');
    b.className=(i===0?'on':'')+(!v.model&&it.kind==='s'?' shoe':'');
    b.setAttribute('aria-label','Show '+v.label.toLowerCase()+' view of '+it.name);
    b.setAttribute('aria-pressed',i===0?'true':'false');
    b.innerHTML='<img src="'+(v.thumb||v.src)+'" alt="" decoding="async"><span>'+v.label+'</span>';
    b.addEventListener('click',function(){pSetView(i);});
    thumbs.appendChild(b);
  });
  document.getElementById('pViewPrev').classList.toggle('show',pViews.length>1);
  document.getElementById('pViewNext').classList.toggle('show',pViews.length>1);
  if(pViews.length){pSetView(0);}
  else{pViewLabel=(pView==='back'?'Back':'Front')+' view';resetZoom(false);}
  var sz=document.getElementById('pSizes');sz.innerHTML='';sz.classList.remove('need');
  document.getElementById('pSizeMsg').classList.remove('show');
  sizesFor(it).forEach(function(s){
    var b=document.createElement('button');b.className='psize';b.textContent=s;
    b.setAttribute('aria-pressed','false');
    b.addEventListener('click',function(){
      pSize=s;
      sz.querySelectorAll('.psize').forEach(function(x){
        x.classList.toggle('sel',x===b);x.setAttribute('aria-pressed',x===b?'true':'false');});
      sz.classList.remove('need');
      document.getElementById('pSizeMsg').classList.remove('show');
      pUpdateAdd();
    });
    sz.appendChild(b);
  });
  document.getElementById('pGuide').innerHTML=isRail
    ? 'Model wears size M, height 185 cm.<details><summary>Size guide</summary><table><tr><th>Size</th><th>Chest (cm)</th><th>Length (cm)</th></tr>'+
      '<tr><td>XS</td><td>90</td><td>66</td></tr><tr><td>S</td><td>96</td><td>68</td></tr><tr><td>M</td><td>102</td><td>70</td></tr>'+
      '<tr><td>L</td><td>108</td><td>72</td></tr><tr><td>XL</td><td>116</td><td>74</td></tr></table></details>'
    : it.kind==='s'
    ? '<details><summary>Size guide</summary><table><tr><th>US</th><th>UK</th><th>Foot (cm)</th></tr>'+
      '<tr><td>8</td><td>7</td><td>26.0</td></tr><tr><td>9</td><td>8</td><td>27.0</td></tr><tr><td>10</td><td>9</td><td>28.0</td></tr>'+
      '<tr><td>11</td><td>10</td><td>29.0</td></tr><tr><td>12</td><td>11</td><td>30.0</td></tr></table></details>'
    : 'Model wears size M, height 185 cm.<details><summary>Size guide</summary><table><tr><th>Size</th><th>Chest (cm)</th><th>Waist (cm)</th></tr>'+
      '<tr><td>S</td><td>96</td><td>76</td></tr><tr><td>M</td><td>102</td><td>82</td></tr><tr><td>L</td><td>108</td><td>88</td></tr>'+
      '<tr><td>XL</td><td>116</td><td>96</td></tr></table></details>';
  document.getElementById('pMeta').innerHTML=
    '<div><dt>Fabric</dt><dd>'+d.fabric+'</dd></div>'+
    '<div><dt>Fit</dt><dd>'+d.fit+'</dd></div>'+
    '<div><dt>Key features</dt><dd><ul class="pfeat">'+d.features.map(function(f){return '<li>'+f+'</li>';}).join('')+'</ul></dd></div>'+
    '<div><dt>Care</dt><dd>'+d.care+'</dd></div>';
  pUpdateAdd();
  pModal.classList.remove('closing');pModal.classList.add('show');
  document.getElementById('pScroll').scrollTop=0;
  document.body.style.overflow='hidden';
  document.getElementById('pClose').focus();
}
function closeProduct(){
  if(!productOpen)return;productOpen=false;resetZoom(false);
  pModal.classList.remove('show');pModal.classList.add('closing');
  setTimeout(function(){pModal.classList.remove('closing');},300);
  document.body.style.overflow='';
  if(pOpener&&pOpener.focus)pOpener.focus();
}
document.getElementById('pClose').addEventListener('click',closeProduct);
pModal.addEventListener('click',function(e){if(e.target===pModal)closeProduct();});
document.getElementById('pMinus').addEventListener('click',function(){if(pQty>1)pQty--;pUpdateAdd();});
document.getElementById('pPlus').addEventListener('click',function(){if(pQty<10)pQty++;pUpdateAdd();});
document.getElementById('pAdd').addEventListener('click',function(){
  if(!pSize){
    var sz=document.getElementById('pSizes');
    sz.classList.remove('need');void sz.offsetWidth;sz.classList.add('need');
    document.getElementById('pSizeMsg').classList.add('show');
    sz.scrollIntoView({behavior:reduced?'auto':'smooth',block:'center'});
    return;
  }
  var it=pItem,size=pSize,qty=pQty,color=it.rail?it.colors[pColor]:null;
  resetZoom(false);
  if(it.rail&&!reduced){
    var src=document.getElementById('pImg'),r=src.getBoundingClientRect(),
        bag=document.getElementById('bagBtn').getBoundingClientRect();
    var fly=document.createElement('img');fly.className='flyimg';fly.src=src.src;fly.alt='';
    fly.style.left=r.left+'px';fly.style.top=r.top+'px';
    fly.style.width=r.width+'px';fly.style.height=r.height+'px';
    document.body.appendChild(fly);
    closeProduct();
    var dx=(bag.left+bag.width/2)-(r.left+r.width/2),dy=(bag.top+bag.height/2)-(r.top+r.height/2);
    var done=false;
    function land(){if(done)return;done=true;fly.remove();addToBag(it,size,qty,true,color);openDrawer();}
    if(fly.animate){
      var anim=fly.animate([
        {transform:'translate(0,0) scale(1)',opacity:1,borderRadius:'14px'},
        {transform:'translate('+(dx*0.55)+'px,'+(dy*0.72-70)+'px) scale(.42)',opacity:.95,offset:.55},
        {transform:'translate('+dx+'px,'+dy+'px) scale(.06)',opacity:.25,borderRadius:'50%'}
      ],{duration:820,easing:'cubic-bezier(.32,.72,.24,1)'});
      anim.onfinish=land;setTimeout(land,1000);
    }else setTimeout(land,60);
    return;
  }
  closeProduct();addToBag(it,size,qty,true,color);openDrawer();
});
document.getElementById('pFront').addEventListener('click',function(){if(pItem&&pItem.rail){pView='front';pRailImg();}});
document.getElementById('pBack').addEventListener('click',function(){
  if(pItem&&pItem.rail){pView='back';pRailImg();}});
['pointerenter','pointerdown'].forEach(function(ev){
  document.getElementById('pBack').addEventListener(ev,function(){
    if(pItem&&pItem.rail)prefetch([pItem.colors[pColor].back],true);});
  document.getElementById('pFront').addEventListener(ev,function(){
    if(pItem&&pItem.rail)prefetch([pItem.colors[pColor].img],true);});
});
document.getElementById('pPrev').addEventListener('click',function(){
  if(pItem&&pItem.rail){var i=(pItem.railIdx+RAIL.length-1)%RAIL.length;selectRail(i);openProduct(RAIL[i],-1,pOpener);}});
document.getElementById('pNext').addEventListener('click',function(){
  if(pItem&&pItem.rail){var i=(pItem.railIdx+1)%RAIL.length;selectRail(i);openProduct(RAIL[i],-1,pOpener);}});

/* ---------- bag ---------- */
var drawer=document.getElementById('drawer'),scrim=document.getElementById('scrim'),drawerOpen=false;
function addToBag(it,size,qty,quiet,color){
  if(!it||typeof it!=='object')return;
  qty=(qty===undefined||qty===null)?1:clampQty(qty);
  if(!qty)return;
  var price=Number(it.price);
  if(!isFinite(price)||price<0)return;
  size=String(size||'');
  var cname=(color&&color.name)?String(color.name):null,found=null;
  bag.forEach(function(x){if(x.id===it.id&&String(x.size)===size&&(x.color||null)===cname)found=x;});
  var added=qty;
  if(found){
    var before=clampQty(found.qty);
    found.qty=Math.min(10,before+qty);
    added=found.qty-before;
  }else{
    bag.push({id:String(it.id||''),name:String(it.name||''),price:price,
      img:String((color&&color.hang)?color.hang:(it.img?itemThumb(it):'')),
      kind:it.kind,sizes:Array.isArray(it.sizes)?it.sizes:null,
      size:size,color:cname,qty:qty});
  }
  renderBag();
  if(!quiet){
    if(added<1)toast('Maximum 10 per item in your bag');
    else toast(String(it.name||'')+' ('+size+(cname?', '+cname:'')+')'+(added>1?' × '+added:'')+' added to bag');
  }
}
document.getElementById('bundleBtn').addEventListener('click',function(){
  LOOKS[curIndex()].items.forEach(function(it){
    addToBag(it,it.kind==='s'?'US 9':'M',1,true);
  });
  renderBag();toast('Full look added to bag');openDrawer();
});
function renderBag(){
  /* Sanitise every line first: even a tampered bag can never render
     NaN, negative totals, fractional/huge quantities, or markup. */
  bag=bag.filter(function(x){return x&&typeof x==='object'&&clampQty(x.qty)>0;});
  bag.forEach(function(x){
    x.qty=clampQty(x.qty);
    var pr=Number(x.price);x.price=(isFinite(pr)&&pr>0)?pr:0;
    x.name=String(x.name||'');x.size=String(x.size||'');
    x.color=x.color?String(x.color):null;
  });
  var count=0,sub=0;
  bag.forEach(function(x){count+=x.qty;sub+=x.price*x.qty;});
  document.getElementById('bagCount').textContent=count;
  var box=document.getElementById('bagItems');
  box.textContent='';
  if(!bag.length){
    var empty=document.createElement('div');empty.className='empty';
    var big=document.createElement('span');big.className='big';
    big.textContent='Your bag is empty';
    empty.appendChild(big);box.appendChild(empty);
  }else{
    bag.forEach(function(x,idx){
      var d=document.createElement('div');d.className='bagitem';
      var img=document.createElement('img');
      img.className=x.kind==='s'?'shoe':x.kind==='r'?'rail':'';
      img.alt='';img.decoding='async';
      /* only our own asset paths may load as bag thumbnails */
      if(/^assets\/[\w.\-\/]+$/.test(String(x.img||'')))img.src=String(x.img);
      d.appendChild(img);
      var bi=document.createElement('div');bi.className='bi';
      var nm=document.createElement('div');nm.className='nm';nm.textContent=x.name;
      bi.appendChild(nm);
      var meta=document.createElement('div');meta.className='meta';
      var sizes=(Array.isArray(x.sizes)&&x.sizes.length)?x.sizes.map(String)
        :(x.kind==='s'?SHOES:GARMENT);
      if(sizes.indexOf(x.size)===-1)x.size=sizes[0];
      var label=document.createElement('label');
      label.appendChild(document.createTextNode('Size '));
      var sel=document.createElement('select');
      sel.setAttribute('aria-label','Size for '+x.name);
      sizes.forEach(function(sz){
        var o=document.createElement('option');
        o.value=sz;o.textContent=sz;if(sz===x.size)o.selected=true;
        sel.appendChild(o);
      });
      sel.addEventListener('change',function(e){x.size=String(e.target.value);});
      label.appendChild(sel);meta.appendChild(label);
      if(x.color){
        var col=document.createElement('span');
        col.textContent='Colour: '+x.color;meta.appendChild(col);
      }
      var qtyWrap=document.createElement('span');qtyWrap.className='qty';
      var minus=document.createElement('button');
      minus.textContent='−';minus.setAttribute('aria-label','Decrease quantity');
      minus.addEventListener('click',function(){
        x.qty=clampQty(x.qty)-1;
        if(x.qty<1)bag.splice(idx,1);
        renderBag();
      });
      var qv=document.createElement('b');qv.textContent=x.qty;
      var plus=document.createElement('button');
      plus.textContent='+';plus.setAttribute('aria-label','Increase quantity');
      if(x.qty>=10){plus.disabled=true;plus.title='Maximum 10 per item';}
      plus.addEventListener('click',function(){
        x.qty=Math.min(10,clampQty(x.qty)+1);
        renderBag();
      });
      qtyWrap.appendChild(minus);qtyWrap.appendChild(qv);qtyWrap.appendChild(plus);
      meta.appendChild(qtyWrap);
      bi.appendChild(meta);
      var remove=document.createElement('button');
      remove.className='remove';remove.textContent='Remove';
      remove.addEventListener('click',function(){bag.splice(idx,1);renderBag();});
      bi.appendChild(remove);
      d.appendChild(bi);
      var prEl=document.createElement('div');prEl.className='pr';
      prEl.textContent=money(x.price*x.qty);
      d.appendChild(prEl);
      box.appendChild(d);
    });
  }
  var ship=sub===0?0:(sub>=250?0:12);
  document.getElementById('subTotal').textContent=money(sub);
  document.getElementById('shipCost').textContent=sub===0?'—':(ship===0?'Free':money(ship));
  document.getElementById('grandTotal').textContent=money(sub+ship);
  document.getElementById('checkoutBtn').disabled=!bag.length;
}
function openDrawer(){drawerOpen=true;drawer.classList.remove('closing');drawer.classList.add('show');scrim.classList.add('show');
  document.getElementById('drawerClose').focus();}
function closeDrawer(){if(!drawerOpen)return;drawerOpen=false;scrim.classList.remove('show');
  drawer.classList.remove('show');drawer.classList.add('closing');
  setTimeout(function(){drawer.classList.remove('closing')},420);}
document.getElementById('bagBtn').addEventListener('click',openDrawer);
document.getElementById('drawerClose').addEventListener('click',closeDrawer);
scrim.addEventListener('click',closeDrawer);
document.getElementById('checkoutBtn').addEventListener('click',function(){
  document.getElementById('demoNote').classList.add('show');
});
var toastTimer=null;
function toast(msg){
  var t=document.getElementById('toast');t.textContent=msg;t.classList.add('show');
  clearTimeout(toastTimer);toastTimer=setTimeout(function(){t.classList.remove('show')},2600);
}

/* ---------- account: sign in / create account / my orders ----------
   Talks to the ARLEN backend API. When the backend is not reachable
   (for example in this preview, with no server running) the forms
   say so plainly — a signed-in state is never simulated. */
var accountOpen=false,authToken=null,authUser=null,authVerified=false,authBusy=false;
var accountModal=document.getElementById('accountModal');
function apiBase(){
  return String(window.ARLEN_API_BASE||'http://localhost:3000/api/v1').replace(/\/+$/,'');
}
function storeSession(){
  try{
    if(authToken&&authUser){
      localStorage.setItem('arlen_token',authToken);
      localStorage.setItem('arlen_user',JSON.stringify(authUser));
    }else{
      localStorage.removeItem('arlen_token');
      localStorage.removeItem('arlen_user');
    }
  }catch(e){}
}
function loadStoredSession(){
  try{
    authToken=localStorage.getItem('arlen_token')||null;
    var u=localStorage.getItem('arlen_user');
    authUser=u?JSON.parse(u):null;
    if(!authToken||typeof authToken!=='string'||authToken.length>4096||
       !authUser||typeof authUser!=='object'||Array.isArray(authUser)){
      authToken=null;authUser=null;
    }
  }catch(e){authToken=null;authUser=null;}
}
function apiError(status,message,network){
  var err=new Error(message||'');err.status=status||0;err.network=!!network;return err;
}
function serverMessage(data){
  if(!data)return '';
  var m=data.message||data.error||'';
  if(Array.isArray(m))m=m.join(' ');
  return typeof m==='string'?m:'';
}
function apiFetch(path,opts){
  opts=opts||{};
  var headers={};
  if(opts.body)headers['Content-Type']='application/json';
  if(opts.auth&&authToken)headers['Authorization']='Bearer '+authToken;
  var ctl=('AbortController' in window)?new AbortController():null;
  var timer=ctl?setTimeout(function(){ctl.abort();},10000):null;
  return fetch(apiBase()+path,{
    method:opts.method||'GET',headers:headers,
    body:opts.body?JSON.stringify(opts.body):undefined,
    signal:ctl?ctl.signal:undefined
  }).then(function(res){
    if(timer)clearTimeout(timer);
    return res.text().then(function(text){
      var data=null;
      try{data=text?JSON.parse(text):null;}catch(e){}
      if(!res.ok)throw apiError(res.status,serverMessage(data));
      return data;
    });
  },function(){
    if(timer)clearTimeout(timer);
    throw apiError(0,'',true);
  });
}
var CONNECT_MSG="Couldn't connect to the store server. Please try again later.";
function authFailMessage(err,isSignup){
  if(err&&err.network)return CONNECT_MSG;
  if(err&&err.message)return err.message;
  if(err&&err.status===401)return 'Incorrect email or password.';
  if(err&&err.status===409)return 'An account with this email already exists.';
  if(err&&err.status===400)return isSignup?'Please check your details and try again.':'Please check your email and password.';
  return 'Something went wrong. Please try again.';
}
function renderAccountHeader(){
  var first=(authVerified&&authUser&&authUser.name)?String(authUser.name).trim().split(/\s+/)[0]:'';
  document.getElementById('accountLabel').textContent=first||'Account';
}
function showAuthError(msg){
  var el=document.getElementById('authError');
  el.textContent=msg||'';el.classList.toggle('show',!!msg);
}
function setFieldError(id,msg){
  var input=document.getElementById(id),err=document.getElementById(id+'Err');
  if(err){err.textContent=msg||'';err.classList.toggle('show',!!msg);}
  if(input){
    input.classList.toggle('invalid',!!msg);
    if(msg)input.setAttribute('aria-invalid','true');else input.removeAttribute('aria-invalid');
  }
  return !msg;
}
function validEmail(v){return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);}
function validateSignin(){
  var email=document.getElementById('siEmail').value.trim();
  var pw=document.getElementById('siPassword').value;
  var ok=true,first=null;
  if(!setFieldError('siEmail',(email.length<=254&&validEmail(email))?'':'Please enter a valid email address.')){ok=false;first=first||'siEmail';}
  if(!setFieldError('siPassword',!pw?'Please enter your password.':(pw.length>128?'Password is too long.':''))){ok=false;first=first||'siPassword';}
  if(first)document.getElementById(first).focus();
  return ok?{email:email,password:pw}:null;
}
function validateSignup(){
  var name=document.getElementById('suName').value.trim();
  var email=document.getElementById('suEmail').value.trim();
  var phone=document.getElementById('suPhone').value.trim();
  var pw=document.getElementById('suPassword').value;
  var ok=true,first=null;
  if(!setFieldError('suName',!name?'Please enter your name.':(name.length>100?'Name must be 100 characters or fewer.':''))){ok=false;first=first||'suName';}
  if(!setFieldError('suEmail',(email.length<=254&&validEmail(email))?'':'Please enter a valid email address.')){ok=false;first=first||'suEmail';}
  if(!setFieldError('suPhone',(!phone||(phone.length<=20&&/^\+?[0-9\s\-()]{6,20}$/.test(phone)))?'':'Please enter a valid phone number.')){ok=false;first=first||'suPhone';}
  if(!setFieldError('suPassword',(pw.length>=8&&pw.length<=128)?'':'Password must be between 8 and 128 characters.')){ok=false;first=first||'suPassword';}
  if(first)document.getElementById(first).focus();
  if(!ok)return null;
  var body={name:name,email:email,password:pw};
  if(phone)body.phone=phone;
  return body;
}
function setAuthTab(signup){
  document.getElementById('tabSignin').classList.toggle('on',!signup);
  document.getElementById('tabSignup').classList.toggle('on',signup);
  document.getElementById('tabSignin').setAttribute('aria-selected',String(!signup));
  document.getElementById('tabSignup').setAttribute('aria-selected',String(!!signup));
  document.getElementById('signinForm').hidden=!!signup;
  document.getElementById('signupForm').hidden=!signup;
  showAuthError('');
}
function showAccountView(){
  var signedIn=!!(authVerified&&authUser);
  document.getElementById('authView').hidden=signedIn;
  document.getElementById('accountView').hidden=!signedIn;
  document.getElementById('accountTitle').textContent=signedIn?'Your account':'Welcome';
  if(signedIn){
    document.getElementById('acctName').textContent=authUser.name||'';
    document.getElementById('acctEmail').textContent=authUser.email||'';
  }
}
function openAccount(){
  accountOpen=true;showAuthError('');showAccountView();
  accountModal.classList.add('show');
  document.getElementById('accountClose').focus();
  if(authVerified&&authUser)loadOrders();
  else if(authToken)verifySession();
}
function closeAccount(){
  if(!accountOpen)return;accountOpen=false;
  accountModal.classList.remove('show');
  document.getElementById('accountBtn').focus();
}
function signOut(message){
  authToken=null;authUser=null;authVerified=false;storeSession();renderAccountHeader();
  setAuthTab(false);showAccountView();
  if(message)toast(message);
}
function onAuthSuccess(data,created){
  var token=data&&(data.accessToken||data.token);
  var user=data&&data.user;
  if(!token||!user)throw apiError(0,'Something went wrong. Please try again.');
  authToken=token;authUser=user;authVerified=true;storeSession();renderAccountHeader();
  document.getElementById('siPassword').value='';
  document.getElementById('suPassword').value='';
  showAccountView();loadOrders();
  var first=user.name?String(user.name).trim().split(/\s+/)[0]:'';
  toast(created?'Account created. Welcome'+(first?', '+first:''):'Welcome back'+(first?', '+first:''));
}
function submitAuth(isSignup){
  if(authBusy)return;
  showAuthError('');
  var body=isSignup?validateSignup():validateSignin();
  if(!body)return;
  authBusy=true;
  var btns=[document.getElementById('signinSubmit'),document.getElementById('signupSubmit')];
  var labels=btns.map(function(b){return b.textContent;});
  btns.forEach(function(b){b.disabled=true;});
  btns[isSignup?1:0].textContent=isSignup?'Creating account…':'Signing in…';
  apiFetch(isSignup?'/auth/register':'/auth/login',{method:'POST',body:body})
    .then(function(data){onAuthSuccess(data,isSignup);})
    .catch(function(err){showAuthError(authFailMessage(err,isSignup));})
    .then(function(){
      authBusy=false;
      btns.forEach(function(b,i){b.disabled=false;b.textContent=labels[i];});
    });
}
function fmtOrderMoney(o){
  var v=(o.total!=null?o.total:(o.totalAmount!=null?o.totalAmount:o.grandTotal));
  if(v==null&&o.totalCents!=null)v=o.totalCents/100;
  var n=Number(v);
  if(!isFinite(n))return '';
  return '$'+(n%1?n.toFixed(2):n.toLocaleString('en-US'));
}
function loadOrders(){
  if(!authVerified||!authUser)return;
  var list=document.getElementById('ordersList'),msg=document.getElementById('ordersMsg');
  list.innerHTML='';msg.textContent='Loading your orders…';
  apiFetch('/orders/mine',{auth:true}).then(function(data){
    var orders=Array.isArray(data)?data:((data&&(data.orders||data.data))||[]);
    if(!orders.length){msg.textContent='No orders yet.';return;}
    msg.textContent='';
    orders.forEach(function(o){
      var row=document.createElement('div');row.className='orderrow';
      var left=document.createElement('div'),right=document.createElement('div');
      right.className='oright';
      var code=document.createElement('div');code.className='ocode';
      code.textContent=o.code||o.orderCode||(o.id!=null?'Order #'+o.id:'Order');
      var status=document.createElement('div');status.className='ostatus';
      status.textContent=String(o.status||'').replace(/_/g,' ');
      left.appendChild(code);if(o.status)left.appendChild(status);
      var total=document.createElement('div');total.className='ototal';
      total.textContent=fmtOrderMoney(o);
      var date=document.createElement('div');date.className='odate';
      var d=new Date(o.createdAt||o.date||'');
      date.textContent=isNaN(d)?'':d.toLocaleDateString('en-US',{day:'numeric',month:'short',year:'numeric'});
      right.appendChild(total);if(date.textContent)right.appendChild(date);
      row.appendChild(left);row.appendChild(right);list.appendChild(row);
    });
  }).catch(function(err){
    if(err&&err.status===401){signOut('Please sign in again.');return;}
    msg.textContent=(err&&err.network)?CONNECT_MSG:'Could not load your orders. Please try again later.';
  });
}
document.getElementById('accountBtn').addEventListener('click',openAccount);
document.getElementById('accountClose').addEventListener('click',closeAccount);
accountModal.addEventListener('click',function(e){if(e.target===accountModal)closeAccount();});
document.getElementById('tabSignin').addEventListener('click',function(){setAuthTab(false);});
document.getElementById('tabSignup').addEventListener('click',function(){setAuthTab(true);});
document.getElementById('signinForm').addEventListener('submit',function(e){e.preventDefault();submitAuth(false);});
document.getElementById('signupForm').addEventListener('submit',function(e){e.preventDefault();submitAuth(true);});
document.getElementById('signoutBtn').addEventListener('click',function(){signOut('Signed out');});
['siEmail','siPassword','suName','suEmail','suPhone','suPassword'].forEach(function(id){
  document.getElementById(id).addEventListener('input',function(){setFieldError(id,'');showAuthError('');});
});
document.querySelectorAll('.pwtoggle').forEach(function(b){
  b.addEventListener('click',function(){
    var input=document.getElementById(b.dataset.pw);
    var show=input.type==='password';
    input.type=show?'text':'password';
    b.textContent=show?'Hide':'Show';
    b.setAttribute('aria-label',show?'Hide password':'Show password');
    input.focus();
  });
});
/* A stored session is unverified until the server confirms it:
   the header stays "Account" and the account view stays hidden
   while the backend is unreachable. Only a 401 clears it. */
var verifyBusy=false;
function verifySession(){
  if(!authToken||authVerified||verifyBusy)return;
  verifyBusy=true;
  apiFetch('/auth/me',{auth:true}).then(function(data){
    var user=data&&(data.user||data);
    if(user&&typeof user==='object'&&(user.email||user.name)){
      authUser=user;authVerified=true;storeSession();renderAccountHeader();
      if(accountOpen){showAccountView();loadOrders();}
    }
  }).catch(function(err){
    if(err&&err.status===401)signOut('');
  }).then(function(){verifyBusy=false;});
}
loadStoredSession();renderAccountHeader();verifySession();


/* ---------- the rail ---------- */
var railStage=document.getElementById('railStage'),railIdx=0,railView='front',railColor=0,
    railGarments=[],railTicks=[],railHover=false,railVisible=false,railActivated=false,
    railLastTouch=Date.now(),railSuppress=false;
function railTouch(){railLastTouch=Date.now();}
RAIL.forEach(function(it,i){
  var b=document.createElement('button');b.className='rgarment';
  b.setAttribute('aria-label','Piece '+(i+1)+' of 16: '+it.name+', '+money(it.price));
  /* no src yet: garments load only when the rail nears the viewport,
     and only the visible window (selected +/- 3) is fetched */
  b.innerHTML='<img alt="'+it.name+' hanging on the rail, front view" draggable="false" decoding="async">';
  b.addEventListener('click',function(){
    if(railSuppress)return;railTouch();
    if(i===railIdx)openProduct(it,-1,b);
    else selectRail(i);
  });
  railStage.insertBefore(b,railStage.querySelector('.railfb'));
  railGarments.push(b);
  var t=document.createElement('button');t.className='rtick';t.setAttribute('role','tab');
  t.setAttribute('aria-label','Go to piece '+(i+1)+': '+it.name);t.innerHTML='<i></i>';
  t.addEventListener('click',function(){railTouch();selectRail(i);});
  document.getElementById('railTicks').appendChild(t);railTicks.push(t);
  var card=document.createElement('button');card.className='rcard';card.dataset.cat=it.cat;
  card.setAttribute('aria-label','View details for '+it.name+', '+money(it.price));
  card.innerHTML='<img class="full" src="'+it.grid+'" alt="'+it.name+' on a hanger, front view" loading="lazy" decoding="async" fetchpriority="low">'+
    '<span class="cat">'+it.cat+'</span><span class="nm">'+it.name+'</span>'+
    '<span class="pr">'+money(it.price)+'</span>';
  card.addEventListener('click',function(){railTouch();selectRail(i);openProduct(it,-1,card);});
  document.getElementById('railGrid').appendChild(card);
});
function railOffset(i){var o=i-railIdx,n=RAIL.length;if(o>n/2)o-=n;if(o<-n/2)o+=n;return o;}
/* One physical rail: every hanger hook sits on the same bar. The bar runs
   near-horizontal with a slight perspective rise to the right; garments
   slide along it, neighbours receding smaller behind the selected piece.
   Hook centre in each cutout photo is at ~50% x, and the bar crosses the
   hook loop near the top of the 448x596 cutout canvas. */
var RAIL_SLOPE=-0.026; /* bar rise per px to the right */
/* measured hook-top and collar y (image px, 448x596 cutouts) so the bar sits
   inside every hook curve and the collar shadow lands on the neckline */
var HOOK_F=[9,9,9,9,15,15,15,15,23,22,22,23,24,24,24,25],
    HOOK_B=[9,8,8,8,23,21,23,24,27,26,27,27,32,30,32,32],
    COL_F=[136,135,129,116,141,145,142,138,151,143,144,151,149,148,151,141],
    COL_B=[136,138,132,121,150,149,147,152,154,134,149,155,159,158,158,151];
function railBarY(W,mobile,x){return (mobile?86:98)+(x-W/2)*RAIL_SLOPE;}
function layoutRail(){
  var W=railStage.clientWidth,mobile=W<560;
  var bar=document.getElementById('railBar');
  if(bar){bar.style.top=(railBarY(W,mobile,W/2)-3)+'px';
    bar.style.transform='rotate('+(Math.atan(RAIL_SLOPE)*180/Math.PI)+'deg)';}
  railStage.style.setProperty('--barY',railBarY(W,mobile,W/2)+'px');
  /* posts meet the rod ends */
  var pl=railStage.querySelector('.railpost.l'),pr=railStage.querySelector('.railpost.r');
  if(pl)pl.style.top=railBarY(W,mobile,20)+'px';
  if(pr)pr.style.top=railBarY(W,mobile,W-20)+'px';
  var selW=mobile?Math.min(222,W*0.60):Math.min(352,W*0.40);
  var cx=W*0.5;
  /* offset -> [dx as fraction of W, width scale, opacity, z, brightness]
     even spacing along the rod, neighbours receding symmetrically and
     overlapping only at the sleeves, like clothes on a real rail */
  var dx1=mobile?.295:.262,dx2=mobile?.50:.462,dx3=mobile?.66:.615;
  var table={'0':[0,1,1,40,1],'1':[dx1,.80,1,31,.995],'2':[dx2,.645,.98,22,.975],
    '3':[dx3,.52,.9,14,.95],'-1':[-dx1,.80,1,30,.995],'-2':[-dx2,.645,.98,21,.975],
    '-3':[-dx3,.52,.9,13,.95]};
  railGarments.forEach(function(g,i){
    var o=railOffset(i),ao=Math.abs(o),t=table[String(o)];
    var dx,w,op,z,br;
    if(t){dx=t[0]*W;w=selW*t[1];op=t[2];z=t[3];br=t[4];}
    else{ /* waiting further along the rail, out of sight */
      dx=(o>0?1:-1)*W*(dx3+0.15*(ao-3));w=selW*0.46;op=0;z=6;br=.95;}
    var gx=cx+dx;
    /* every hook curve seats on the rod: in the normalised hang images the
       rod crosses the hook loop 9% of garment width below the image top */
    g.style.width=w+'px';
    g.style.left=(gx-w*0.5)+'px';
    g.style.top=(railBarY(W,mobile,gx)-w*0.09)+'px';
    g.style.transformOrigin='50% 7%';
    g.style.filter=br<1?'brightness('+br+')':'none';
    g.style.opacity=op;g.style.zIndex=z;
    g.style.pointerEvents=ao<=2?'auto':'none';
    g.classList.toggle('sel',o===0);
    g.tabIndex=ao<=1?0:-1;
    g.setAttribute('aria-hidden',ao>=3?'true':'false');
  });
}
/* the selected garment on the stage follows the colourway chosen in the
   detail view, in both front and back views */
function railStageImg(it){
  if(railView==='back')return (railColor===1&&it.hangAltBack)?it.hangAltBack:it.hangBack;
  return (railColor===1&&it.hangAlt)?it.hangAlt:it.hang;
}
function syncRailStage(){
  var it=RAIL[railIdx],img=railGarments[railIdx].querySelector('img');
  if(railActivated)swapImg(img,railStageImg(it));
  img.alt=it.name+' in '+it.colors[railColor].name+' hanging on the rail, '+railView+' view';
  /* the other views of this piece stay decoded and ready */
  prefetch([it.hang,it.hangBack,it.hangAlt,it.hangAltBack],true);
}
function selectRail(i){
  railIdx=((i%RAIL.length)+RAIL.length)%RAIL.length;railView='front';railColor=0;
  var it=RAIL[railIdx];
  layoutRail();
  railGarments.forEach(function(g,k){
    var img=g.querySelector('img'),ao=Math.abs(railOffset(k));
    var want=(k===railIdx)?railStageImg(it):RAIL[k].hang;
    img.alt=RAIL[k].name+' hanging on the rail, '+(k===railIdx?railView:'front')+' view';
    if(railActivated&&(ao<=3||img.getAttribute('src'))){
      if(k===railIdx)swapImg(img,want);
      else if(img.getAttribute('src')!==want)img.src=want;
    }
  });
  if(railActivated){
    /* Back first, then the other colourway: by the time the user presses
       Front/Back or changes colour, every view is already decoded. */
    prefetch([it.hangBack,it.hangAlt,it.hangAltBack],true);
    var n1=RAIL[(railIdx+1)%RAIL.length],n2=RAIL[(railIdx+RAIL.length-1)%RAIL.length],
        n3=RAIL[(railIdx+2)%RAIL.length],n4=RAIL[(railIdx+RAIL.length-2)%RAIL.length];
    if(!saveData){
      prefetch([n1.hang,n1.hangBack,n2.hang,n2.hangBack,n3.hangBack,n4.hangBack,
        it.colors[0].img,it.colors[0].back,n1.model,n2.model]);
    }
    pruneWarm([it.hang,it.hangBack,it.hangAlt,it.hangAltBack,
      n1.hang,n1.hangBack,n2.hang,n2.hangBack,
      it.colors[0].img,it.colors[0].back,it.colors[1].img,it.colors[1].back,
      it.model,n1.model,n2.model]);
  }
  document.getElementById('railFront').classList.add('on');
  document.getElementById('railFront').setAttribute('aria-pressed','true');
  document.getElementById('railBack').classList.remove('on');
  document.getElementById('railBack').setAttribute('aria-pressed','false');
  document.getElementById('railCount').textContent=pad2(railIdx+1)+' / 16';
  document.getElementById('railCat').textContent=it.cat;
  document.getElementById('railName').textContent=it.name;
  document.getElementById('railPrice').textContent=money(it.price);
  document.getElementById('railDesc').textContent=it.desc;
  var swap=document.getElementById('railInfoSwap');
  swap.classList.remove('swap');void swap.offsetWidth;swap.classList.add('swap');
  railTicks.forEach(function(t,k){t.classList.toggle('on',k===railIdx);});
  var model=document.getElementById('railModel');
  model.alt='Model wearing the '+it.name+' with charcoal trousers and white sneakers';
  if(railActivated)swapImg(model,it.model,function(){
    model.classList.remove('swap');void model.offsetWidth;model.classList.add('swap');
  });
  document.getElementById('modelNow').textContent='Now wearing';
  document.getElementById('modelName').textContent=it.name;
  document.getElementById('modelPrice').textContent=money(it.price);
  live.textContent='The Rail, piece '+(railIdx+1)+' of 16: '+it.name+', '+money(it.price);
}
function setRailView(v){
  railView=v;railTouch();layoutRail();
  syncRailStage();
  document.getElementById('railFront').classList.toggle('on',v==='front');
  document.getElementById('railFront').setAttribute('aria-pressed',v==='front'?'true':'false');
  document.getElementById('railBack').classList.toggle('on',v==='back');
  document.getElementById('railBack').setAttribute('aria-pressed',v==='back'?'true':'false');
}
document.getElementById('railFront').addEventListener('click',function(){setRailView('front');});
document.getElementById('railBack').addEventListener('click',function(){setRailView('back');});
document.getElementById('railPrev').addEventListener('click',function(){railTouch();selectRail(railIdx-1);});
document.getElementById('railNext').addEventListener('click',function(){railTouch();selectRail(railIdx+1);});
document.getElementById('railView').addEventListener('click',function(){railTouch();openProduct(RAIL[railIdx],-1,this);});
document.getElementById('modelView').addEventListener('click',function(){railTouch();openProduct(RAIL[railIdx],-1,this);});
/* touching a control warms exactly what it is about to show */
['pointerenter','pointerdown'].forEach(function(ev){
  document.getElementById('railBack').addEventListener(ev,function(){
    var it=RAIL[railIdx];
    prefetch([railColor===1?it.hangAltBack:it.hangBack],true);});
  document.getElementById('railFront').addEventListener(ev,function(){
    var it=RAIL[railIdx];
    prefetch([railColor===1?it.hangAlt:it.hang],true);});
  document.getElementById('railNext').addEventListener(ev,function(){
    var it=RAIL[(railIdx+1)%RAIL.length];
    prefetch([it.hang,it.hangBack,it.model],true);});
  document.getElementById('railPrev').addEventListener(ev,function(){
    var it=RAIL[(railIdx+RAIL.length-1)%RAIL.length];
    prefetch([it.hang,it.hangBack,it.model],true);});
  ['railView','modelView'].forEach(function(id){
    document.getElementById(id).addEventListener(ev,function(){
      var it=RAIL[railIdx];
      prefetch([it.colors[railColor].img,it.colors[railColor].back],true);});
  });
});
railStage.addEventListener('keydown',function(e){
  if(e.key==='ArrowRight'){e.preventDefault();railTouch();selectRail(railIdx+1);}
  if(e.key==='ArrowLeft'){e.preventDefault();railTouch();selectRail(railIdx-1);}
});
var railDragX=null;
railStage.addEventListener('pointerdown',function(e){
  if(e.target.closest('.railfb,.railnav'))return;
  railDragX=e.clientX;railTouch();railStage.classList.add('dragging');
});
railStage.addEventListener('pointermove',function(e){
  if(railDragX!==null&&Math.abs(e.clientX-railDragX)>8)railSuppress=true;
});
function railDragEnd(e){
  if(railDragX===null)return;
  var dx=e.clientX-railDragX;railDragX=null;railStage.classList.remove('dragging');
  if(Math.abs(dx)>48){railTouch();selectRail(railIdx+(dx<0?1:-1));}
  setTimeout(function(){railSuppress=false;},80);
}
railStage.addEventListener('pointerup',railDragEnd);
railStage.addEventListener('pointercancel',railDragEnd);
var railWheelAcc=0,railWheelLock=0;
railStage.addEventListener('wheel',function(e){
  if(Math.abs(e.deltaX)<=Math.abs(e.deltaY))return; /* vertical scroll stays with the page */
  e.preventDefault();
  var now=Date.now();if(now<railWheelLock)return;
  railWheelAcc+=e.deltaX;
  if(Math.abs(railWheelAcc)>42){
    railTouch();selectRail(railIdx+(railWheelAcc>0?1:-1));
    railWheelAcc=0;railWheelLock=now+600;
  }
},{passive:false});
railStage.addEventListener('pointerenter',function(){railHover=true;});
railStage.addEventListener('pointerleave',function(){railHover=false;railTouch();});
document.querySelectorAll('#railChips .chip').forEach(function(chip){
  chip.addEventListener('click',function(){
    railTouch();
    document.querySelectorAll('#railChips .chip').forEach(function(c){c.classList.toggle('on',c===chip);});
    document.querySelectorAll('#railGrid .rcard').forEach(function(card){
      var show=chip.dataset.f==='All'||card.dataset.cat===chip.dataset.f;
      card.classList.toggle('hide',!show);
      if(show){card.classList.remove('pop');void card.offsetWidth;card.classList.add('pop');}
    });
  });
});
/* The rail's images stay unfetched while the hero loads. They activate
   when the section nears the viewport — or quietly in the background once
   the page has loaded and gone idle, whichever comes first. */
function activateRail(){
  if(railActivated)return;railActivated=true;
  selectRail(railIdx);
}
if('IntersectionObserver' in window){
  var railIO=new IntersectionObserver(function(entries){
    entries.forEach(function(en){
      if(en.target===railStage)railVisible=en.isIntersecting;
      if(en.isIntersecting)en.target.classList.add('in');
    });
  },{threshold:0.18});
  document.querySelectorAll('.railsec .reveal').forEach(function(el){railIO.observe(el);});
  railIO.observe(railStage);
  var nearIO=new IntersectionObserver(function(entries){
    entries.forEach(function(en){
      if(en.isIntersecting){activateRail();nearIO.disconnect();}
    });
  },{rootMargin:'700px 0px'});
  nearIO.observe(document.getElementById('therail'));
}else{
  document.querySelectorAll('.railsec .reveal').forEach(function(el){el.classList.add('in');});
  railVisible=true;activateRail();
}
setInterval(function(){
  if(reduced||railHover||!railVisible||productOpen||drawerOpen||accountOpen)return;
  if(Date.now()-railLastTouch>5200){selectRail(railIdx+1);railLastTouch=Date.now();}
},600);
window.addEventListener('resize',layoutRail);
window.addEventListener('load',layoutRail);
if('ResizeObserver' in window)new ResizeObserver(layoutRail).observe(railStage);
selectRail(0);
setTimeout(layoutRail,350);
/* once the hero is in and the page is idle, warm what comes next:
   the other looks' thumbnails, then the rail itself */
window.addEventListener('load',function(){
  var idle=window.requestIdleCallback||function(f){setTimeout(f,600);};
  idle(function(){
    if(!saveData){
      var thumbs=[];
      LOOKS.forEach(function(l){l.items.forEach(function(it){thumbs.push(itemThumb(it));});});
      prefetch(thumbs);
    }
    setTimeout(activateRail,900);
  },{timeout:3000});
});

/* ---------- open straight on the lineup: the first frame is the finished
   page (heading, all looks, no hotspots) — no detail-view flash on entry ---------- */
updateRail(0);shownIndex=0;renderBag();tick();
window.addEventListener('resize',render);
