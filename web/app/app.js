// Etch demo app. All balances and trades are test data kept in this browser.
const MARKETS=[
 {id:'h100-250',type:'hour',gpu:'H100',q:'Above $2.50 an hour',ends:'2027-01-31',p:.44},
 {id:'a100-100',type:'hour',gpu:'A100',q:'Above $1.00 an hour',ends:'2027-01-31',p:.37},
 {id:'4090-040',type:'hour',gpu:'RTX 4090',q:'Above $0.40 an hour',ends:'2027-01-31',p:.58},
 {id:'5090-5000',type:'card',gpu:'RTX 5090',q:'Above $5,000',ends:'2027-06-30',p:.71,card:'rtx-5090',strike:5000},
 {id:'5080-2000',type:'card',gpu:'RTX 5080',q:'Above $2,000',ends:'2027-03-31',p:.34,card:'rtx-5080',strike:2000},
 {id:'3090-1500',type:'card',gpu:'RTX 3090',q:'Above $1,500',ends:'2027-03-31',p:.62,card:'rtx-3090-24',strike:1500}];
const GPUS=[{id:'4090',name:'RTX 4090',mem:'24 GB',rate:35},{id:'5090',name:'RTX 5090',mem:'32 GB',rate:60},{id:'a100',name:'A100',mem:'80 GB',rate:90},{id:'h100',name:'H100',mem:'80 GB',rate:240}];
const TYPES={hour:'Hourly rental price',card:'Used card price'},B=400,FEE=.01,KEY='etch-demo-v1';
const fresh=()=>({usd:1000,cr:0,q:{},pos:{},rent:[]});
let S=fresh();try{const s=JSON.parse(localStorage.getItem(KEY));if(s&&typeof s.usd==='number')S=Object.assign(fresh(),s)}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}};
const $=(s,r=document)=>r.querySelector(s),esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const usd=n=>'$'+n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}),cents=p=>Math.round(p*100)+'¢',cr=n=>Math.floor(n).toLocaleString('en-US');
const day=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'});
const closes=d=>{const t=new Date(d+'T12:00:00Z');t.setUTCDate(t.getUTCDate()-7);return t.toISOString().slice(0,10)};
// prices move as people buy and sell (a standard market-maker formula)
const qOf=m=>S.q[m.id]||[B*Math.log(m.p/(1-m.p)),0];
const cost=q=>B*Math.log(Math.exp(q[0]/B)+Math.exp(q[1]/B));
const price=m=>{const q=qOf(m),a=Math.exp(q[0]/B),b=Math.exp(q[1]/B);return a/(a+b)};
const sharesFor=(m,side,money)=>{const q=qOf(m),i=side==='y'?0:1,o=1-i;return B*Math.log(Math.exp((cost(q)+money)/B)-Math.exp(q[o]/B))-q[i]};
const sellValue=(m,side,sh)=>{const q=qOf(m).slice(),c=cost(q);q[side==='y'?0:1]-=sh;return c-cost(q)};
const posOf=id=>S.pos[id]||{y:0,n:0,cy:0,cn:0};
let toastT;const toast=t=>{const e=$('#toast');e.textContent=t;e.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>e.classList.remove('on'),2600)};
const settleRentals=()=>{const now=Date.now();S.rent.forEach(r=>{if(!r.end&&now>=r.start+r.hours*36e5){r.end=r.start+r.hours*36e5;r.used=r.rate*r.hours}})};
const usedOf=r=>Math.min(r.rate*r.hours,Math.ceil((((r.end||Date.now())-r.start)/36e5)*r.rate));
const heldCr=()=>S.rent.filter(r=>!r.end).reduce((a,r)=>a+r.rate*r.hours,0);
const head=()=>{$('#busd').textContent=usd(S.usd);$('#bcr').textContent=cr(S.cr)};
let filter='all',side='y',hist={};
function row(m){const p=price(m);return `<a class="tr" href="#/market/${m.id}"><b>${m.gpu}</b><span>${m.q}</span><span>${day(m.ends)}</span><em class="num">${cents(p)}</em><em class="num">${cents(1-p)}</em></a>`}
function vMarkets(){const g=['hour','card'].filter(t=>filter==='all'||filter===t);
 return `<h1>Markets</h1><p class="sub">Buy Yes or No on where a GPU price will be on the end date. Right shares pay $1.</p>
 <div class="chips">${[['all','All markets'],['hour',TYPES.hour],['card',TYPES.card]].map(c=>`<button data-f="${c[0]}" class="${filter===c[0]?'on':''}">${c[1]}</button>`).join('')}</div>
 <div class="tb"><div class="tr h"><span>GPU</span><span>Question</span><span>Ends</span><span style="text-align:center">Yes</span><span style="text-align:center">No</span></div>
 ${g.map(t=>`<div class="tr g"><span>${TYPES[t]}</span></div>`+MARKETS.filter(m=>m.type===t).map(row).join('')).join('')}</div>
 <p class="nt">Example markets. Questions, dates and starting prices are not final.</p>`}
function chart(h,strike){const W=640,H=220,pad=64,v=h.map(x=>x.price),lo=Math.min(strike,...v),hi=Math.max(strike,...v),r=(hi-lo)||1,a=lo-r*.12,b=hi+r*.12;
 const X=i=>(h.length<2?0:i/(h.length-1)*(W-pad)).toFixed(1),Y=p=>((1-(p-a)/(b-a))*(H-22)).toFixed(1),ln=h.map((x,i)=>(i?'L':'M')+X(i)+' '+Y(x.price)).join(''),last=h[h.length-1];
 const f=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
 return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Used price over the last 30 days"><line x1="0" x2="${W-pad}" y1="${Y(strike)}" y2="${Y(strike)}" stroke="#070A1C" stroke-dasharray="3 4"/><path d="${ln}" fill="none" stroke="#011EFE" stroke-width="2.5" stroke-linejoin="round"/><circle cx="${X(h.length-1)}" cy="${Y(last.price)}" r="4.5" fill="#011EFE"/><g font-family="SG" font-size="13" fill="#565D7A"><text x="${W-pad+10}" y="${+Y(last.price)+4}" fill="#011EFE" font-weight="500">$${last.price.toLocaleString('en-US')}</text><text x="${W-pad+10}" y="${+Y(strike)+4}">$${strike.toLocaleString('en-US')}</text><text x="0" y="${H-2}">${f(h[0].date)}</text><text x="${W-pad}" y="${H-2}" text-anchor="end">${f(last.date)}</text></g></svg>`}
function source(m){if(m.type==='hour')return `<div class="box"><p>The price source for hourly rental markets has not been named yet, so there is no chart. This market is an example.</p></div>`;
 const h=hist[m.card];if(h===undefined){fetch('/api/tape?card='+m.card).then(r=>r.ok?r.json():Promise.reject()).then(d=>{hist[m.card]=d.history&&d.history.length>1?d.history:null}).catch(()=>{hist[m.card]=null}).finally(()=>{if(location.hash==='#/market/'+m.id)render()});return `<div class="box"><p>Loading the price history.</p></div>`}
 if(!h)return `<div class="box"><p>The price history could not be loaded right now. Prices come from <a href="https://gpusold.com" style="text-decoration:underline">GPU Sold</a>.</p></div>`;
 const last=h[h.length-1];return `<div class="box"><p style="margin-bottom:14px"><b class="big num" style="color:var(--ink)">$${last.price.toLocaleString('en-US')}</b>used price, ${day(last.date)}</p>${chart(h,m.strike)}<p style="margin-top:12px;font-size:14px">Real prices for the last 30 days from <a href="https://gpusold.com" style="text-decoration:underline">GPU Sold</a>. The dotted line is this market's price.</p></div>`}
function vMarket(m){const p=price(m),ps=posOf(m.id);
 return `<a class="back" href="#/markets">Back to markets</a><div class="mk"><div><h1>${m.gpu} ${m.q.charAt(0).toLowerCase()+m.q.slice(1)} by ${day(m.ends)}</h1>
 <div class="meta"><span><b>${TYPES[m.type]}</b>Market type</span><span><b>${day(closes(m.ends))}</b>Trading closes</span><span><b>${day(m.ends)}</b>End date</span></div>${source(m)}
 <div class="rules"><div><span>If Yes is right</span>Each Yes share pays $1. No shares pay nothing.</div><div><span>If No is right</span>Each No share pays $1. Yes shares pay nothing.</div><div><span>Trading fee</span>1% when you buy or sell.</div><div><span>If no price is published</span>The market is cancelled and every share pays 50¢.</div></div></div>
 <div class="pan"><div class="yn"><button data-s="y" class="${side==='y'?'on':''}">Yes<b class="num">${cents(p)}</b></button><button data-s="n" class="no ${side==='n'?'on':''}">No<b class="num">${cents(1-p)}</b></button></div>
 <label for="amt">Amount in dollars</label><div class="inp"><span>$</span><input id="amt" inputmode="decimal" autocomplete="off" placeholder="0.00"></div><div class="quick">${[10,50,100].map(n=>`<button data-a="${n}">$${n}</button>`).join('')}<button data-a="max">Max</button></div>
 <div class="sum"><div>Shares<b class="num" id="sh">0</b></div><div>Average price<b class="num" id="av">0¢</b></div><div>Fee<b class="num" id="fe">$0.00</b></div><div>Pays if right<b class="num" id="py">$0.00</b></div></div>
 <button class="btn" id="buy" disabled>Buy ${side==='y'?'Yes':'No'}</button><p class="err" id="err"></p>
 ${ps.y>0.005||ps.n>0.005?`<div class="pos">${[['y','Yes'],['n','No']].filter(x=>ps[x[0]]>0.005).map(x=>`<div><span>You hold <b class="num">${ps[x[0]].toFixed(2)}</b> ${x[1]}, worth <b class="num">${usd(sellValue(m,x[0],ps[x[0]])*(1-FEE))}</b></span><button class="btn o sm" data-sell="${x[0]}">Sell</button></div>`).join('')}</div>`:''}</div></div>`}
function vRent(){settleRentals();const act=S.rent.filter(r=>!r.end),free=S.cr;
 return `<h1>Rentals</h1><p class="sub">Rent a GPU with Etch Credits. Credits are set aside when you start, and what you don't use comes back when you stop.</p>
 <div class="gp">${GPUS.map(g=>`<div><h2>${g.name}</h2><span>${g.mem}</span><b class="num">${g.rate}</b><i>credits an hour, about ${usd(g.rate/100)}</i><div class="hrs" data-g="${g.id}">${[1,4,24].map((h,i)=>`<button data-h="${h}" class="${i?'':'on'}">${h} h</button>`).join('')}</div><button class="btn" data-rent="${g.id}">Rent</button></div>`).join('')}</div>
 <p class="nt">Demo. No real GPU starts yet. Prices are examples. You have ${cr(free)} credits. <a href="#/portfolio" style="text-decoration:underline">Get credits</a></p>
 <div class="sec"><h2>Running now</h2>${act.length?`<div class="row h"><span>GPU</span><span>Running for</span><span>Credits used</span><span>Set aside</span><span></span></div>`+act.map(r=>`<div class="row"><b>${esc(r.name)}</b><span class="num" data-run="${r.start}"></span><span class="num" data-used="${r.id}"></span><span class="num">${cr(r.rate*r.hours)}</span><button class="btn o sm" data-stop="${r.id}">Stop</button></div>`).join(''):`<p class="empty">Nothing is running.</p>`}</div>`}
function vPortfolio(){settleRentals();const ps=MARKETS.flatMap(m=>[['y','Yes'],['n','No']].filter(x=>posOf(m.id)[x[0]]>0.005).map(x=>({m,s:x[0],l:x[1],sh:posOf(m.id)[x[0]],c:posOf(m.id)['c'+x[0]]}))),done=S.rent.filter(r=>r.end).slice(-6).reverse();
 return `<h1>Portfolio</h1><p class="sub">Markets use dollars. Rentals use Etch Credits. 100 credits is $1.</p>
 <div class="two"><div class="card"><span>Dollars</span><b class="big num">${usd(S.usd)}</b><button class="btn" id="faucet">Get 1,000 test dollars</button></div>
 <div class="card k"><span>Etch Credits</span><b class="big num">${cr(S.cr)}</b><form id="conv"><div class="inp"><span>$</span><input id="camt" inputmode="decimal" autocomplete="off" placeholder="Dollars to swap" aria-label="Dollars to swap for credits"></div><button class="btn">Swap for credits</button></form><small>Swapping credits back to dollars comes later.${heldCr()?` ${cr(heldCr())} more credits are set aside for running rentals.`:''}</small></div></div>
 <div class="sec"><h2>Your shares</h2>${ps.length?`<div class="row h"><span>Market</span><span>Side</span><span>Shares</span><span>Worth now</span><span></span></div>`+ps.map(x=>`<div class="row"><a href="#/market/${x.m.id}"><b>${x.m.gpu}</b> <span>${x.m.q}</span></a><span>${x.l}</span><span class="num">${x.sh.toFixed(2)}</span><span class="num">${usd(sellValue(x.m,x.s,x.sh)*(1-FEE))} <span>paid ${usd(x.c)}</span></span><button class="btn o sm" data-sell="${x.s}" data-m="${x.m.id}">Sell</button></div>`).join(''):`<p class="empty">You hold no shares. <a href="#/markets" style="text-decoration:underline">See the markets</a></p>`}</div>
 <div class="sec"><h2>Past rentals</h2>${done.length?`<div class="row h"><span>GPU</span><span>Ran for</span><span>Credits used</span><span>Returned</span><span></span></div>`+done.map(r=>`<div class="row"><b>${esc(r.name)}</b><span class="num">${dur(r.end-r.start)}</span><span class="num">${cr(r.used)}</span><span class="num">${cr(r.rate*r.hours-r.used)}</span><span></span></div>`).join(''):`<p class="empty">No rentals yet.</p>`}</div>
 <p class="nt" style="margin-top:36px"><button id="reset" style="text-decoration:underline;color:var(--mut)">Reset the demo</button></p>`}
const dur=ms=>{const s=Math.max(0,Math.floor(ms/1000)),h=Math.floor(s/3600),m=Math.floor(s%3600/60);return (h?h+' h ':'')+m+' min '+(s%60)+' s'};
function sell(m,s){const ps=posOf(m.id),sh=ps[s];if(!(sh>0))return;const got=sellValue(m,s,sh)*(1-FEE),q=qOf(m).slice();q[s==='y'?0:1]-=sh;S.q[m.id]=q;ps[s]=0;ps['c'+s]=0;S.pos[m.id]=ps;S.usd+=got;save();toast('Sold '+sh.toFixed(2)+' '+(s==='y'?'Yes':'No')+' for '+usd(got));render()}
function quote(m){const a=parseFloat($('#amt').value),ok=a>0&&isFinite(a),e=$('#err'),b=$('#buy');let sh=0;if(ok)sh=sharesFor(m,side,a*(1-FEE));
 $('#sh').textContent=ok?sh.toFixed(2):'0';$('#av').textContent=ok?cents(a/sh):'0¢';$('#fe').textContent=usd(ok?a*FEE:0);$('#py').textContent=usd(ok?sh:0);
 const over=ok&&a>S.usd+1e-9;e.textContent=over?'You only have '+usd(S.usd)+'.':'';b.disabled=!ok||over;return {a,sh,ok:ok&&!over}}
function render(){settleRentals();head();const h=location.hash||'#/markets',v=$('#view');document.querySelectorAll('.tabs a').forEach(a=>a.classList.toggle('on',h.startsWith(a.getAttribute('href'))||(a.getAttribute('href')==='#/markets'&&h.startsWith('#/market'))));
 const m=h.startsWith('#/market/')&&MARKETS.find(x=>x.id===h.slice(9));
 if(m){v.innerHTML=vMarket(m);const am=$('#amt');am.oninput=()=>quote(m);
  v.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{const keep=am.value;side=b.dataset.s;render();$('#amt').value=keep;quote(m)});
  v.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>{am.value=b.dataset.a==='max'?(Math.floor(S.usd*100)/100).toFixed(2):b.dataset.a;quote(m)});
  $('#buy').onclick=()=>{const q=quote(m);if(!q.ok)return;const st=qOf(m).slice();st[side==='y'?0:1]+=q.sh;S.q[m.id]=st;const ps=posOf(m.id);ps[side]+=q.sh;ps['c'+side]+=q.a;S.pos[m.id]=ps;S.usd-=q.a;save();toast('Bought '+q.sh.toFixed(2)+' '+(side==='y'?'Yes':'No')+' for '+usd(q.a));render()};
  v.querySelectorAll('[data-sell]').forEach(b=>b.onclick=()=>sell(m,b.dataset.sell))}
 else if(h.startsWith('#/rent')){v.innerHTML=vRent();
  v.querySelectorAll('.hrs button').forEach(b=>b.onclick=()=>{b.parentNode.querySelectorAll('button').forEach(o=>o.classList.toggle('on',o===b))});
  v.querySelectorAll('[data-rent]').forEach(b=>b.onclick=()=>{const g=GPUS.find(x=>x.id===b.dataset.rent),hrs=+$('.hrs[data-g="'+g.id+'"] .on').dataset.h,need=g.rate*hrs;if(S.cr<need){toast('You need '+cr(need)+' credits. You have '+cr(S.cr)+'.');return}S.cr-=need;S.rent.push({id:Date.now().toString(36),name:g.name,rate:g.rate,hours:hrs,start:Date.now()});save();toast(g.name+' started. '+cr(need)+' credits set aside.');render()});
  v.querySelectorAll('[data-stop]').forEach(b=>b.onclick=()=>{const r=S.rent.find(x=>x.id===b.dataset.stop);if(!r||r.end)return;r.end=Date.now();r.used=usedOf(r);const back=r.rate*r.hours-r.used;S.cr+=back;save();toast('Stopped. '+cr(back)+' credits came back.');render()});tick()}
 else if(h.startsWith('#/portfolio')){v.innerHTML=vPortfolio();
  $('#faucet').onclick=()=>{S.usd+=1000;save();toast('Added 1,000 test dollars');render()};
  $('#conv').onsubmit=e=>{e.preventDefault();const a=Math.round(parseFloat($('#camt').value)*100)/100;if(!(a>0)){toast('Enter an amount in dollars');return}if(a>S.usd+1e-9){toast('You only have '+usd(S.usd));return}S.usd-=a;S.cr+=Math.round(a*100);save();toast('Swapped '+usd(a)+' for '+cr(a*100)+' credits');render()};
  $('#reset').onclick=()=>{S=fresh();save();toast('Demo reset');render()};
  v.querySelectorAll('[data-sell]').forEach(b=>b.onclick=()=>sell(MARKETS.find(x=>x.id===b.dataset.m),b.dataset.sell))}
 else{v.innerHTML=vMarkets();v.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>{filter=b.dataset.f;render()})}}
function tick(){document.querySelectorAll('[data-run]').forEach(e=>e.textContent=dur(Date.now()-+e.dataset.run));document.querySelectorAll('[data-used]').forEach(e=>{const r=S.rent.find(x=>x.id===e.dataset.used);if(r)e.textContent=cr(usedOf(r))})}
setInterval(()=>{if((location.hash||'').startsWith('#/rent')){const n=S.rent.filter(r=>!r.end).length;settleRentals();if(S.rent.filter(r=>!r.end).length!==n){S.rent.filter(r=>r.end&&!r.paid).forEach(r=>r.paid=1);save();render()}else tick()}},1000);
addEventListener('hashchange',()=>{side='y';render();scrollTo(0,0)});render();
