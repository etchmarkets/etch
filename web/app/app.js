// Etch app. Two modes: demo (test data kept in this browser) and testnet (contracts on Robinhood Chain testnet,
// switched on when /app/chain.js carries contract addresses).
const CFG=window.ETCH_CHAIN||{},CH=!!(CFG.cards&&CFG.usd&&CFG.credits&&CFG.gpu);let ME=null,LOAD=CH;
let MARKETS=[
 {id:'h100-250',type:'hour',gpu:'H100',q:'Above $2.50 an hour',ends:'2027-01-31',p:.44},
 {id:'a100-100',type:'hour',gpu:'A100',q:'Above $1.00 an hour',ends:'2027-01-31',p:.37},
 {id:'4090-040',type:'hour',gpu:'RTX 4090',q:'Above $0.40 an hour',ends:'2027-01-31',p:.58},
 {id:'5090-5000',type:'card',gpu:'RTX 5090',q:'Above $5,000',ends:'2027-06-30',p:.71,card:'rtx-5090',strike:5000},
 {id:'5080-2000',type:'card',gpu:'RTX 5080',q:'Above $2,000',ends:'2027-03-31',p:.34,card:'rtx-5080',strike:2000},
 {id:'3090-1500',type:'card',gpu:'RTX 3090',q:'Above $1,500',ends:'2027-03-31',p:.62,card:'rtx-3090-24',strike:1500}];
// one end date, several prices: each level is its own Yes or No market
[['rtx-5080','RTX 5080',[[1700,.82],[1800,.42],[1900,.15]]],['rtx-5090','RTX 5090',[[6000,.9],[6500,.68],[7000,.22]]],['rtx-4090-24','RTX 4090',[[3000,.86],[3250,.42],[3500,.13]]],['rx-9070-xt','RX 9070 XT',[[900,.72],[950,.45],[1000,.2]]]].forEach(([card,gpu,l])=>l.forEach(([k,p])=>MARKETS.push({id:gpu.toLowerCase().replace(/^rtx /,'').replace(/ /g,'')+'-'+k+'-jan',type:'card',gpu,q:'Above $'+k.toLocaleString('en-US'),ends:'2027-01-31',p,card,strike:k,set:card+'-jan'})));
let GPUS=[{id:'4090',name:'RTX 4090',mem:'24 GB',rate:35},{id:'5090',name:'RTX 5090',mem:'32 GB',rate:60},{id:'a100',name:'A100',mem:'80 GB',rate:90},{id:'h100',name:'H100',mem:'80 GB',rate:240}];
const TYPES={hour:'Hourly rental price',card:'Used card price'},B=400,FEE=.01,KEY='etch-demo-v1';
const fresh=()=>({usd:1000,cr:0,q:{},pos:{},rent:[]});
let S=fresh();try{const s=JSON.parse(localStorage.getItem(KEY));if(s&&typeof s.usd==='number')S=Object.assign(fresh(),s)}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}};
const $=(s,r=document)=>r.querySelector(s),esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const usd=n=>'$'+n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}),cents=p=>Math.round(p*100)+'¢',cr=n=>Math.floor(n).toLocaleString('en-US');
const day=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'});
const now=()=>Date.now()/1000,stOf=m=>!CH?'open':m.status===2?'void':m.status===1?(now()>=m.finalAt?'final':'review'):now()>=m.closeT?'closed':'open';
const closes=d=>{const t=new Date(d+'T12:00:00Z');t.setUTCDate(t.getUTCDate()-7);return t.toISOString().slice(0,10)};
// prices move as people buy and sell (a standard market-maker formula)
const qOf=m=>S.q[m.id]||[B*Math.log(m.p/(1-m.p)),0];
const cost=q=>B*Math.log(Math.exp(q[0]/B)+Math.exp(q[1]/B));
const priceD=m=>{const q=qOf(m),a=Math.exp(q[0]/B),b=Math.exp(q[1]/B);return a/(a+b)};
const sharesForD=(m,side,money)=>{const q=qOf(m),i=side==='y'?0:1,o=1-i;return B*Math.log(Math.exp((cost(q)+money)/B)-Math.exp(q[o]/B))-q[i]};
const sellValueD=(m,side,sh)=>{const q=qOf(m).slice(),c=cost(q);q[side==='y'?0:1]-=sh;return c-cost(q)};
// on testnet the pool is a constant-product one, the same maths as the contract
const price=m=>CH?m.np/(m.yp+m.np):priceD(m);
const sharesFor=(m,side,money)=>{if(!CH)return sharesForD(m,side,money);const a=side==='y'?m.yp:m.np,o=side==='y'?m.np:m.yp;return a+money-a*o/(o+money)};
const sellValue=(m,side,sh)=>{if(!CH)return sellValueD(m,side,sh);const a=side==='y'?m.yp:m.np,o=side==='y'?m.np:m.yp,b=a+sh+o;return (b-Math.sqrt(b*b-4*sh*o))/2};
const posOf=id=>S.pos[id]||{y:0,n:0,cy:0,cn:0};
let toastT;const toast=t=>{const e=$('#toast');e.textContent=t;e.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>e.classList.remove('on'),2600)};
const settleRentals=()=>{if(CH)return;const now=Date.now();S.rent.forEach(r=>{if(!r.end&&now>=r.start+r.hours*36e5){r.end=r.start+r.hours*36e5;r.used=r.rate*r.hours}})};
const usedOf=r=>Math.min(r.rate*r.hours,Math.ceil((((r.end||Date.now())-r.start)/36e5)*r.rate));
const heldCr=()=>S.rent.filter(r=>!r.end).reduce((a,r)=>a+r.rate*r.hours,0);
const head=()=>{document.querySelectorAll('.busd').forEach(e=>e.textContent=usd(S.usd));document.querySelectorAll('.bcr').forEach(e=>e.textContent=cr(S.cr));if(CH){const w=$('#wal');w.hidden=false;w.textContent=ME?ME.slice(0,6)+'…'+ME.slice(-4):'Connect wallet'}};
let filter='all',side='y',hist={};
const NAV=[['overview','Overview'],'Markets',['markets','Markets'],['portfolio','Portfolio'],['prices','GPU prices'],['payback','Payback'],'GPUs',['rent','Marketplace'],['instances','My instances'],['computers','Computers',1],['serverless','Serverless',1],'Models',['playground','Playground',1],['catalog','Catalog',1],['outputs','Outputs',1],'Account',['billing','Billing'],['api','API keys',1],['ssh','SSH keys',1]];
$('#nav').innerHTML=NAV.map(n=>typeof n==='string'?`<h2>${n}</h2>`:`<a class="i" href="#/${n[0]}">${EA.ic[n[0]]}${n[1]}${n[2]?'<em>Soon</em>':''}</a>`).join('');$('#sart').innerHTML=EA.side;
const gi=on=>`<div class="gi${on?' on':''}">${EA.off}${EA.on}</div>`;
function mcard(m){const p=price(m);return `<a class="mc" href="#/market/${m.id}"><h3>${m.gpu}</h3><p>${m.q}</p><div class="pb"><i style="width:${(p*100).toFixed(1)}%"></i></div><div class="mcp"><span>Yes<b class="num">${cents(p)}</b></span><span>No<b class="num">${cents(1-p)}</b></span></div><small>Ends ${day(m.ends)}</small></a>`}
function row(m){const p=price(m);return `<a class="tr" href="#/market/${m.id}"><b>${m.gpu}</b><span>${m.q}</span><span>${day(m.ends)}</span><em class="num">${cents(p)}</em><em class="num">${cents(1-p)}</em></a>`}
const setOf=m=>m.set?MARKETS.filter(x=>x.set===m.set).sort((a,b)=>a.strike-b.strike):[];
function ladders(){loadBoard();const ids=[...new Set(MARKETS.filter(m=>m.set).map(m=>m.set))];if(!ids.length)return '';
 return `<div class="sec" style="margin-top:28px"><h2>Price levels for January</h2><div class="lg">${ids.map(i=>{const l=MARKETS.filter(m=>m.set===i).sort((a,b)=>a.strike-b.strike),b=BOARD&&BOARD.cards.find(c=>c.id===l[0].card);return `<div class="ld"><div class="lh"><h3>${l[0].gpu}</h3><span>${b?'Used price now '+money(b.price):'Ends '+day(l[0].ends)}</span></div>${l.map(lrow).join('')}</div>`}).join('')}</div></div>`}
function lrow(m,cur){const p=price(m);return `<a class="lr${cur===true?' on':''}" href="#/market/${m.id}"><span>${m.q}</span><i class="lb"><i style="width:${(p*100).toFixed(1)}%"></i></i><b class="num">Yes ${cents(p)}</b><b class="num">No ${cents(1-p)}</b></a>`}
// the levels together give a spread of outcomes; a higher level can never be likelier than a lower one
function spread(m){const l=setOf(m);if(l.length<2)return '';let c=1;const ps=l.map(x=>c=Math.min(c,price(x))),f=n=>money(n),b=[['Below '+f(l[0].strike),1-ps[0]],...l.slice(0,-1).map((x,i)=>[f(x.strike)+' to '+f(l[i+1].strike),ps[i]-ps[i+1]]),['Above '+f(l[l.length-1].strike),ps[ps.length-1]]],mx=Math.max(...b.map(x=>x[1]));
 return `<div class="box fc"><h2>Where the price can end</h2>${b.map(x=>`<div><span>${x[0]}</span><i class="lb"><i class="${x[1]===mx?'':'dm'}" style="width:${(x[1]/mx*100).toFixed(1)}%"></i></i><b class="num">${Math.round(x[1]*100)}%</b></div>`).join('')}<p>${CH?'Calculated from the Yes prices of all levels. It changes with each trade.':'Calculated from the Yes prices of all levels. The starting prices are examples, and your trades change them.'}</p></div><div class="ld" style="margin-top:16px"><div class="lh"><h3>All levels</h3><span>Ends ${day(m.ends)}</span></div>${l.map(x=>lrow(x,x.id===m.id)).join('')}</div>`}
function vMarkets(){const g=['hour','card'].filter(t=>filter==='all'||filter===t);
 return `<h1>Markets</h1><p class="sub">Buy Yes or No on where a GPU price will be on the end date. Right shares pay $1.</p>
 <div class="chips">${[['all','All markets'],['hour',TYPES.hour],['card',TYPES.card]].map(c=>`<button data-f="${c[0]}" class="${filter===c[0]?'on':''}">${c[1]}</button>`).join('')}</div>
 ${filter==='hour'?'':ladders()}${g.map(t=>{const l=MARKETS.filter(m=>m.type===t&&!m.set);return l.length?`<div class="sec" style="margin-top:28px"><h2>${TYPES[t]}</h2><div class="mg">${l.map(mcard).join('')}</div></div>`:''}).join('')}
 <p class="nt">${CH?(MARKETS.length?'Testnet markets on Robinhood Chain. Dollars and shares are test money.':LOAD?'Loading markets from Robinhood Chain testnet.':'No markets are open yet.'):'Example markets. Questions, dates and starting prices are not final.'}</p>`}
function chart(h,strike){const W=640,H=220,pad=64,v=h.map(x=>x.price),lo=Math.min(strike,...v),hi=Math.max(strike,...v),r=(hi-lo)||1,a=lo-r*.12,b=hi+r*.12;
 const X=i=>(h.length<2?0:i/(h.length-1)*(W-pad)).toFixed(1),Y=p=>((1-(p-a)/(b-a))*(H-22)).toFixed(1),ln=h.map((x,i)=>(i?'L':'M')+X(i)+' '+Y(x.price)).join(''),last=h[h.length-1];
 const f=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
 return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Used price over the last 30 days"><line x1="0" x2="${W-pad}" y1="${Y(strike)}" y2="${Y(strike)}" stroke="#070A1C" stroke-dasharray="3 4"/><path d="${ln}" fill="none" stroke="#011EFE" stroke-width="2.5" stroke-linejoin="round"/><circle cx="${X(h.length-1)}" cy="${Y(last.price)}" r="4.5" fill="#011EFE"/><g font-family="SG" font-size="13" fill="#565D7A"><text x="${W-pad+10}" y="${+Y(last.price)+4}" fill="#011EFE" font-weight="500">$${last.price.toLocaleString('en-US')}</text><text x="${W-pad+10}" y="${+Y(strike)+4}">$${strike.toLocaleString('en-US')}</text><text x="0" y="${H-2}">${f(h[0].date)}</text><text x="${W-pad}" y="${H-2}" text-anchor="end">${f(last.date)}</text></g></svg>`}
function source(m){if(m.type==='hour')return `<div class="box"><p>The price source for hourly rental markets has not been named yet, so there is no chart. ${CH?'If no source is named by the end date, the market is cancelled and every share pays 50¢.':'This market is an example.'}</p></div>`;
 const h=hist[m.card];if(h===undefined){fetch('/api/tape?card='+m.card).then(r=>r.ok?r.json():Promise.reject()).then(d=>{hist[m.card]=d.history&&d.history.length>1?d.history:null}).catch(()=>{hist[m.card]=null}).finally(()=>{if(location.hash==='#/market/'+m.id)render()});return `<div class="box"><p>Loading the price history.</p></div>`}
 if(!h)return `<div class="box"><p>The price history could not be loaded right now. Prices come from <a href="https://gpusold.com" style="text-decoration:underline">GPU Sold</a>.</p></div>`;
 const last=h[h.length-1];return `<div class="box"><p style="margin-bottom:14px"><b class="big num" style="color:var(--ink)">$${last.price.toLocaleString('en-US')}</b>used price, ${day(last.date)}</p>${chart(h,m.strike)}<p style="margin-top:12px;font-size:14px">Real prices for the last 30 days from <a href="https://gpusold.com" style="text-decoration:underline">GPU Sold</a>. The dotted line is this market's price.</p></div>`}
// what the side panel says once trading is over
function closed(m){const st=stOf(m),ps=posOf(m.id),won=st==='void'?(ps.y+ps.n)/2:m.yesWon?ps.y:ps.n,res=m.priceCents?'The price was $'+(m.priceCents/100).toLocaleString('en-US',{minimumFractionDigits:m.type==='hour'?2:0})+', so '+(m.yesWon?'Yes':'No')+' is right.':'';
 const t={closed:['Trading is closed','This market is waiting for its price on '+day(m.ends)+'.'],review:['Result posted',res+' Payouts open after a one hour review.'],final:['Market ended',res],void:['Market cancelled','No price could be read, so every share pays 50¢.']}[st];
 return `<h2>${t[0]}</h2><p style="color:var(--mut);margin:10px 0 18px;font-size:15px">${t[1]}</p>${ps.y>0.005||ps.n>0.005?`<div class="sum"><div>Your Yes shares<b class="num">${ps.y.toFixed(2)}</b></div><div>Your No shares<b class="num">${ps.n.toFixed(2)}</b></div></div>${st==='final'||st==='void'?(won>0.005?`<button class="btn" id="collect">Collect ${usd(won)}</button>`:`<p style="color:var(--mut);font-size:15px">Your shares pay nothing.</p>`):''}`:''}`}
function vMarket(m){const p=price(m),ps=posOf(m.id);
 return `<a class="back" href="#/markets">Back to markets</a><div class="mk"><div><h1>${m.gpu} ${m.q.charAt(0).toLowerCase()+m.q.slice(1)} by ${day(m.ends)}</h1>
 <div class="meta"><span><b>${TYPES[m.type]}</b>Market type</span><span><b>${day(m.closes||closes(m.ends))}</b>Trading closes</span><span><b>${day(m.ends)}</b>End date</span></div>${source(m)}${spread(m)}
 <div class="rules"><div><span>If Yes is right</span>Each Yes share pays $1. No shares pay nothing.</div><div><span>If No is right</span>Each No share pays $1. Yes shares pay nothing.</div><div><span>Trading fee</span>1% when you buy or sell.</div><div><span>If no price is published</span>The market is cancelled and every share pays 50¢.</div></div></div>
 <div class="pan">${stOf(m)==='open'?`<div class="yn"><button data-s="y" class="${side==='y'?'on':''}">Yes<b class="num">${cents(p)}</b></button><button data-s="n" class="no ${side==='n'?'on':''}">No<b class="num">${cents(1-p)}</b></button></div>
 <label for="amt">Amount in dollars</label><div class="inp"><span>$</span><input id="amt" inputmode="decimal" autocomplete="off" placeholder="0.00"></div><div class="quick">${[10,50,100].map(n=>`<button data-a="${n}">$${n}</button>`).join('')}<button data-a="max">Max</button></div>
 <div class="sum"><div>Shares<b class="num" id="sh">0</b></div><div>Average price<b class="num" id="av">0¢</b></div><div>Fee<b class="num" id="fe">$0.00</b></div><div>Pays if right<b class="num" id="py">$0.00</b></div></div>
 <button class="btn" id="buy" disabled>Buy ${side==='y'?'Yes':'No'}</button><p class="err" id="err"></p>
 ${ps.y>0.005||ps.n>0.005?`<div class="pos">${[['y','Yes'],['n','No']].filter(x=>ps[x[0]]>0.005).map(x=>`<div><span>You hold <b class="num">${ps[x[0]].toFixed(2)}</b> ${x[1]}, worth <b class="num">${usd(sellValue(m,x[0],ps[x[0]])*(1-FEE))}</b></span><span class="bb"><button class="btn o sm" data-card="${x[0]}">Share</button><button class="btn o sm" data-sell="${x[0]}">Sell</button></span></div>`).join('')}</div>`:''}`:closed(m)}</div></div>`}
const runList=act=>act.length?`<div class="idle" style="border-bottom:0;padding-bottom:6px">${gi(1)}<span>${act.length===1?'1 GPU is':act.length+' GPUs are'} running. You pay only while ${act.length===1?'it runs':'they run'}.</span></div>`+`<div class="row h"><span>GPU</span><span>Running for</span><span>Credits used</span><span>Set aside</span><span></span></div>`+act.map(r=>`<div class="row"><b>${esc(r.name)}</b><span class="num" data-run="${r.start}"></span><span class="num" data-used="${r.id}"></span><span class="num">${cr(r.rate*r.hours)}</span><button class="btn o sm" data-stop="${r.id}">Stop</button></div>`).join(''):`<div class="idle">${gi()}<span>Nothing is running. <a href="#/rent" style="text-decoration:underline">Rent a GPU</a> and it shows up here.</span></div>`;
const myShares=()=>MARKETS.flatMap(m=>[['y','Yes'],['n','No']].filter(x=>posOf(m.id)[x[0]]>0.005).map(x=>({m,s:x[0],l:x[1],sh:posOf(m.id)[x[0]],c:posOf(m.id)['c'+x[0]]})));
function vOverview(){settleRentals();const act=S.rent.filter(r=>!r.end),val=myShares().filter(x=>stOf(x.m)==='open').reduce((a,x)=>a+sellValue(x.m,x.s,x.sh)*(1-FEE),0);
 return `<div class="hero2">${EA.banner}<div class="h2l"><span>Dollars</span><b class="num">${usd(S.usd)}</b><p><em class="num">${cr(S.cr)}</em> Etch Credits</p><div class="h2b"><a class="btn wt" href="#/billing">Get test dollars</a><a class="btn ow" href="#/billing">Swap for credits</a></div></div>
 <div class="h2r"><a href="#/portfolio"><span>Your shares, worth now</span><b class="num">${usd(val)}</b></a><a href="#/instances"><span>GPUs running</span><b class="num">${act.length}</b></a></div></div>
 <div class="sec"><div class="sh"><h2>Markets</h2><a href="#/markets">See all markets</a></div>${MARKETS.length?`<div class="mg">${[MARKETS.find(m=>m.type==='hour'),...MARKETS.filter(m=>m.type==='card').slice(0,2)].filter(Boolean).map(mcard).join('')}</div>`:`<p class="empty">${LOAD?'Loading markets.':'No markets are open yet.'}</p>`}</div>
 <div class="sec"><div class="sh"><h2>Rent a GPU</h2><a href="#/rent">Open the marketplace</a></div>${GPUS.length?`<div class="gs">${GPUS.map(g=>`<a href="#/rent">${gi()}<b>${g.name}</b><span>${g.mem}, <em class="num">${g.rate}</em> credits an hour</span></a>`).join('')}</div>`:`<p class="empty">${LOAD?'Loading GPUs.':'No GPUs are listed yet.'}</p>`}</div>`}
function vRent(){settleRentals();const act=S.rent.filter(r=>!r.end),free=S.cr;
 return `<h1>Marketplace</h1><p class="sub">Rent a GPU with Etch Credits. Credits are set aside when you start, and what you don't use comes back when you stop.</p>
 <div class="gp">${GPUS.map(g=>`<div>${gi()}<h2>${g.name}</h2><span>${g.mem}</span><b class="num">${g.rate}</b><i>credits an hour, about ${usd(g.rate/100)}</i><div class="hrs" data-g="${g.id}">${[1,4,24].map((h,i)=>`<button data-h="${h}" class="${i?'':'on'}">${h} h</button>`).join('')}</div><button class="btn" data-rent="${g.id}">Rent</button></div>`).join('')}</div>
 <p class="nt">${CH?'Testnet.':'Demo.'} No real GPU starts yet. Prices are examples. You have ${cr(free)} credits. <a href="#/billing" style="text-decoration:underline">Get credits</a></p>
 <div class="sec"><h2>Running now</h2>${runList(act)}</div>`}
function vInstances(){settleRentals();const act=S.rent.filter(r=>!r.end),done=S.rent.filter(r=>r.end).slice(-6).reverse();
 return `<h1>My instances</h1><p class="sub">GPUs you are renting now. Stop one and the credits you did not use come back.</p>
 <div class="sec" style="margin-top:28px"><h2>Running now</h2>${runList(act)}</div>
 ${CH?'':`<div class="sec"><h2>Past rentals</h2>${done.length?`<div class="row h"><span>GPU</span><span>Ran for</span><span>Credits used</span><span>Returned</span><span></span></div>`+done.map(r=>`<div class="row"><b>${esc(r.name)}</b><span class="num">${dur(r.end-r.start)}</span><span class="num">${cr(r.used)}</span><span class="num">${cr(r.rate*r.hours-r.used)}</span><span></span></div>`).join(''):`<p class="empty">No rentals yet.</p>`}</div>`}
 <p class="nt"><a href="#/rent" style="text-decoration:underline">Rent a GPU</a></p>`}
function vBilling(){settleRentals();
 return `<h1>Billing</h1><p class="sub">Markets use dollars. Rentals use Etch Credits. 100 credits is $1.</p>
 <div class="two"><div class="card">${EA.card}<span>Dollars</span><b class="big num">${usd(S.usd)}</b><button class="btn" id="faucet">Get 1,000 test dollars</button>${CH?`<small>Once a day for each wallet. You also need a little testnet ETH for fees, from the <a href="https://faucet.testnet.chain.robinhood.com" target="_blank" rel="noopener" style="text-decoration:underline">Robinhood Chain faucet</a>.</small>`:''}</div>
 <div class="card k">${EA.card}<span>Etch Credits</span><b class="big num">${cr(S.cr)}</b><form id="conv"><div class="inp"><span>$</span><input id="camt" inputmode="decimal" autocomplete="off" placeholder="Dollars to swap" aria-label="Dollars to swap for credits"></div><button class="btn">Swap for credits</button></form><small>Swapping credits back to dollars comes later.${heldCr()?` ${cr(heldCr())} more credits are set aside for running rentals.`:''}</small></div></div>
 ${CH?'':`<p class="nt" style="margin-top:36px"><button id="reset" style="text-decoration:underline;color:var(--mut)">Reset the demo</button></p>`}`}
function vPortfolio(){const ps=myShares();
 return `<h1>Portfolio</h1><p class="sub">The shares you hold, and what they would sell for now.</p>
 <div class="sec" style="margin-top:28px"><h2>Your shares</h2>${ps.length?`<div class="row h"><span>Market</span><span>Side</span><span>Shares</span><span>Worth now</span><span></span></div>`+ps.map(x=>`<div class="row"><a href="#/market/${x.m.id}"><b>${x.m.gpu}</b> <span>${x.m.q}</span></a><span>${x.l}</span><span class="num">${x.sh.toFixed(2)}</span><span class="num">${stOf(x.m)==='open'?usd(sellValue(x.m,x.s,x.sh)*(1-FEE)):'Trading closed'}${CH?'':` <span>paid ${usd(x.c)}</span>`}</span>${stOf(x.m)==='open'?`<span class="bb"><button class="btn o sm" data-card="${x.s}" data-m="${x.m.id}">Share</button><button class="btn o sm" data-sell="${x.s}" data-m="${x.m.id}">Sell</button></span>`:`<a class="btn o sm" href="#/market/${x.m.id}">Open</a>`}</div>`).join(''):`<p class="empty">You hold no shares. <a href="#/markets" style="text-decoration:underline">See the markets</a></p>`}</div>`}
// real used prices, from GPU Sold by way of /api/board
let BOARD,sortBy='price';
const money=n=>'$'+Math.round(n).toLocaleString('en-US'),chg=c=>c.history.length>1?(c.price/c.history[0].price-1)*100:null;
function loadBoard(){if(BOARD!==undefined)return;BOARD=0;fetch('/api/board').then(r=>r.ok?r.json():Promise.reject()).then(d=>{BOARD=d.cards&&d.cards.length?d:null}).catch(()=>{BOARD=null}).finally(()=>{if(['#/prices','#/payback','#/markets'].includes(location.hash))render()})}
const spark=h=>{if(h.length<2)return '';const v=h.map(x=>x.price),lo=Math.min(...v),r=(Math.max(...v)-lo)||1;return `<svg viewBox="0 0 160 44" preserveAspectRatio="none" class="spk" aria-hidden="true"><path d="${v.map((p,i)=>(i?'L':'M')+(i/(v.length-1)*156+2).toFixed(1)+' '+(40-(p-lo)/r*36).toFixed(1)).join('')}" fill="none" stroke="#011EFE" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`};
const pc=x=>x===null?'':`<span class="num ch ${x<0?'dn':''}">${x>0?'+':''}${x.toFixed(1)}%</span>`;
const noBoard=()=>`<p class="empty" style="margin-top:28px">${BOARD===null?'Prices could not be loaded right now. Try again in a few minutes.':'Loading prices.'}</p>`;
const credit=()=>`<p class="nt">Typical sold price on US eBay, ${BOARD.asOf?'as of '+day(BOARD.asOf)+', ':''}from <a href="https://gpusold.com" target="_blank" rel="noopener" style="text-decoration:underline">GPU Sold</a>.</p>`;
function vPrices(){loadBoard();const top=`<h1>GPU prices</h1><p class="sub">What used graphics cards really sell for, and how far each one moved in 30 days.</p>`;if(!BOARD)return top+noBoard();
 const l=BOARD.cards.slice().sort((a,b)=>sortBy==='price'?b.price-a.price:sortBy==='up'?(chg(b)??-1e9)-(chg(a)??-1e9):(chg(a)??1e9)-(chg(b)??1e9));
 return top+`<div class="chips">${[['price','Highest price'],['up','Biggest rise'],['down','Biggest fall']].map(c=>`<button data-sort="${c[0]}" class="${sortBy===c[0]?'on':''}">${c[1]}</button>`).join('')}</div>
 <div class="pg">${l.map(c=>{const m=MARKETS.filter(x=>x.card===c.id).sort((a,b)=>(a.ends<b.ends?-1:a.ends>b.ends?1:Math.abs(a.p-.5)-Math.abs(b.p-.5)))[0];return `<div class="pc"><div><b>${esc(c.name)}</b><span>${esc(c.mem)}</span></div><strong class="num">${money(c.price)}</strong>${pc(chg(c))}${spark(c.history)}${m?`<a class="btn sm" href="#/market/${m.id}">Bet on it</a>`:`<a class="btn o sm" href="#/payback" data-pick="${c.id}">Payback</a>`}</div>`}).join('')}</div>`+credit()}
let PB={id:'rtx-5090',rate:'0.60',hrs:'20',cost:'1.50'};
function vPayback(){loadBoard();const top=`<h1>Payback</h1><p class="sub">How long a GPU has to be rented out before it has paid for itself.</p>`;if(!BOARD)return top+noBoard();
 if(!BOARD.cards.some(c=>c.id===PB.id))PB.id=BOARD.cards[0].id;
 return top+`<div class="pbk"><form id="pb" class="pan"><label for="pbc">GPU</label><div class="inp"><select id="pbc">${BOARD.cards.map(c=>`<option value="${c.id}" ${c.id===PB.id?'selected':''}>${esc(c.name)}, ${money(c.price)}</option>`).join('')}</select></div>
 <label for="pbr">Rents for, per hour</label><div class="inp"><span>$</span><input id="pbr" inputmode="decimal" autocomplete="off" value="${esc(PB.rate)}"></div>
 <label for="pbh">Hours rented a day</label><div class="inp"><input id="pbh" inputmode="decimal" autocomplete="off" value="${esc(PB.hrs)}"></div>
 <label for="pbx">Power and other costs a day</label><div class="inp"><span>$</span><input id="pbx" inputmode="decimal" autocomplete="off" value="${esc(PB.cost)}"></div></form>
 <div class="pbo">${EA.card}<div><span id="pbl"></span><b class="num" id="pbd"></b><p id="pbt"></p></div></div></div><p class="nt">The card price is real. The rent, hours and costs are yours to set, and the starting numbers are examples. It ignores what the card still sells for afterwards.</p>`+credit()}
function payback(){const c=BOARD.cards.find(x=>x.id===$('#pbc').value),f=i=>parseFloat($(i).value);PB={id:c.id,rate:$('#pbr').value,hrs:$('#pbh').value,cost:$('#pbx').value};
 const rt=f('#pbr'),h=f('#pbh'),x=$('#pbx').value.trim()===''?0:f('#pbx'),L=$('#pbl'),D=$('#pbd'),T=$('#pbt');L.textContent=c.name+' at '+money(c.price);
 if(!(rt>0)||!(h>0)||h>24||!(x>=0)){D.textContent='0 days';T.textContent=h>24?'A day only has 24 hours.':'Fill in the rent and the hours.';return}
 const net=rt*h-x;if(net<=0){D.textContent='Never';T.textContent='It costs more to run than it earns.';return}
 const d=Math.ceil(c.price/net);D.textContent=d.toLocaleString('en-US')+(d===1?' day':' days');T.textContent='It keeps '+usd(net)+' a day after costs, about '+(d/30.44).toFixed(1)+' months to earn '+money(c.price)+' back.'}
// a picture of one position, drawn in the browser. Nothing is uploaded or posted.
async function betCard(m,s){await document.fonts.load('500 100px SG');const c=document.createElement('canvas'),W=c.width=1600,H=c.height=900,g=c.getContext('2d'),yes=s==='y',p=yes?price(m):1-price(m),sh=posOf(m.id)[s];
 const im=src=>new Promise((ok,no)=>{const i=new Image;i.onload=()=>ok(i);i.onerror=no;i.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(src)});
 const bg=g.createRadialGradient(1400,-120,60,1100,200,1500);if(yes){bg.addColorStop(0,'#2A48FF');bg.addColorStop(.5,'#011EFE');bg.addColorStop(1,'#0114BF')}else{bg.addColorStop(0,'#0A2099');bg.addColorStop(1,'#03126B')}g.fillStyle=bg;g.fillRect(0,0,W,H);
 const a=await im(EA.banner.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="3600" height="900" '));g.drawImage(a,-1700,0,3600,900);
 const mk=await im($('.side .b svg').outerHTML.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" ').replace(/width="\d+" height="\d+"/,'width="200" height="200"').replaceAll('currentColor','#fff'));
 const t=(x,y,z,v,col='#fff',w=500,al='left')=>{g.font=w+' '+z+'px SG';g.letterSpacing=(-z*.035).toFixed(1)+'px';g.fillStyle=col;g.textAlign=al;g.fillText(v,x,y)};
 t(96,330,290,yes?'Yes.':'No.');t(100,452,68,m.gpu.replace(/&amp;/g,'&')+' '+m.q.charAt(0).toLowerCase()+m.q.slice(1));t(100,530,44,'by '+day(m.ends),'#D5DEFF',400);
 g.fillStyle='#fff';g.fillRect(96,620,1408,4);const col=(x,l,v)=>{t(x,690,34,l,'#D5DEFF',400);t(x,762,64,v)};col(100,'Price now',cents(p));col(480,'Shares',sh.toFixed(0));col(860,'Pays if right',usd(sh));
 g.drawImage(mk,1306,684,62,62);t(1384,734,58,'Etch');t(100,846,30,'Test money on a demo. etch.markets','#D5DEFF',400);return c}
async function openCard(m,s){const d=document.createElement('div');d.className='shr';d.innerHTML='<div class="shb" role="dialog" aria-modal="true" aria-label="Your bet card"><p>Making your card.</p></div>';document.body.appendChild(d);const shut=()=>{d.remove();removeEventListener('keydown',k)},k=e=>{if(e.key==='Escape')shut()};addEventListener('keydown',k);d.onclick=e=>{if(e.target===d)shut()};
 try{const c=await betCard(m,s),b=await new Promise(r=>c.toBlob(r,'image/png')),u=URL.createObjectURL(b),n='etch-'+(s==='y'?'yes':'no')+'-'+m.id.replace(/[^a-z0-9-]/gi,'')+'.png',tx=(s==='y'?'Yes':'No')+' on '+m.gpu+' '+m.q.charAt(0).toLowerCase()+m.q.slice(1)+' by '+day(m.ends)+'.\n\nCompute has a price. Bet on it, @etchmarkets';
  d.firstChild.innerHTML=`<img src="${u}" alt="Your bet card"><div class="sha"><a class="btn" href="${u}" download="${n}">Save the picture</a><a class="btn o" target="_blank" rel="noopener" href="https://x.com/intent/post?text=${encodeURIComponent(tx)}">Write a post on X</a><button class="btn o" id="shx">Close</button></div><p class="nt">Save the picture first, then add it to your post.</p>`;d.querySelector('#shx').onclick=shut;d.querySelector('a').focus()}catch(e){console.error(e);shut();toast('The card could not be made. Try again.')}}
// parts of Etch that are planned but not built. Nothing on these pages runs.
const SOON={playground:['Playground','Make images, video, voice and 3D from one prompt box, paid per output in Etch Credits.'],catalog:['Catalog','Every model you can run, with its price per output.'],outputs:['Outputs','Everything you have made, kept in one place.'],computers:['Computers','Cloud computers that stay on for your agents.'],serverless:['Serverless','Language models paid by the token, and your own model on GPUs that start with its requests.'],api:['API keys','Keys with a daily spend cap, so an agent can trade and rent for you.'],ssh:['SSH keys','Add your key once and connect to any GPU you rent.']};
function vSoon(k){const t=SOON[k];return `<h1>${t[0]}</h1><p class="sub">${t[1]}</p><div class="soon"><span class="bi">${EA.ic[k]}</span><div><b>Not built yet.</b><p>Nothing on this page runs. Markets, the GPU marketplace and billing are the parts of Etch you can try today.</p></div></div><p class="nt"><a href="#/markets" style="text-decoration:underline">Go to markets</a></p>`}
const dur=ms=>{const s=Math.max(0,Math.floor(ms/1000)),h=Math.floor(s/3600),m=Math.floor(s%3600/60);return (h?h+' h ':'')+m+' min '+(s%60)+' s'};
function sell(m,s){const ps=posOf(m.id),sh=ps[s];if(!(sh>0))return;if(CH)return cSell(m,s);const got=sellValue(m,s,sh)*(1-FEE),q=qOf(m).slice();q[s==='y'?0:1]-=sh;S.q[m.id]=q;ps[s]=0;ps['c'+s]=0;S.pos[m.id]=ps;S.usd+=got;save();toast('Sold '+sh.toFixed(2)+' '+(s==='y'?'Yes':'No')+' for '+usd(got));render()}
function quote(m){const a=parseFloat($('#amt').value),ok=a>0&&isFinite(a),e=$('#err'),b=$('#buy');let sh=0;if(ok)sh=sharesFor(m,side,a*(1-FEE));
 $('#sh').textContent=ok?sh.toFixed(2):'0';$('#av').textContent=ok?cents(a/sh):'0¢';$('#fe').textContent=usd(ok?a*FEE:0);$('#py').textContent=usd(ok?sh:0);
 const over=ok&&a>S.usd+1e-9;e.textContent=over?'You only have '+usd(S.usd)+'.':'';b.disabled=!ok||over;return {a,sh,ok:ok&&!over}}
function render(){settleRentals();head();const h=location.hash||'#/overview',v=$('#view');document.querySelectorAll('.side a.i').forEach(a=>{const f=a.getAttribute('href');a.classList.toggle('on',h===f||(f==='#/markets'&&h.startsWith('#/market/')))});document.body.classList.remove('nav');
 const stops=()=>{v.querySelectorAll('[data-stop]').forEach(b=>b.onclick=()=>{const r=S.rent.find(x=>x.id===b.dataset.stop);if(!r||r.end)return;if(CH)return cStop(r);r.end=Date.now();r.used=usedOf(r);const back=r.rate*r.hours-r.used;S.cr+=back;save();toast('Stopped. '+cr(back)+' credits came back.');render()});tick()};
 const m=h.startsWith('#/market/')&&MARKETS.find(x=>x.id===h.slice(9));
 if(m){v.innerHTML=vMarket(m);const am=$('#amt');if(!am){const c=$('#collect');if(c)c.onclick=()=>cCollect(m);return}am.oninput=()=>quote(m);
  v.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{const keep=am.value;side=b.dataset.s;render();$('#amt').value=keep;quote(m)});
  v.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>{am.value=b.dataset.a==='max'?(Math.floor(S.usd*100)/100).toFixed(2):b.dataset.a;quote(m)});
  $('#buy').onclick=()=>{const q=quote(m);if(!q.ok)return;if(CH)return cBuy(m,side,q.a);const st=qOf(m).slice();st[side==='y'?0:1]+=q.sh;S.q[m.id]=st;const ps=posOf(m.id);ps[side]+=q.sh;ps['c'+side]+=q.a;S.pos[m.id]=ps;S.usd-=q.a;save();toast('Bought '+q.sh.toFixed(2)+' '+(side==='y'?'Yes':'No')+' for '+usd(q.a));render()};
  v.querySelectorAll('[data-sell]').forEach(b=>b.onclick=()=>sell(m,b.dataset.sell));v.querySelectorAll('[data-card]').forEach(b=>b.onclick=()=>openCard(m,b.dataset.card))}
 else if(h==='#/rent'){v.innerHTML=vRent();
  v.querySelectorAll('.hrs button').forEach(b=>b.onclick=()=>{b.parentNode.querySelectorAll('button').forEach(o=>o.classList.toggle('on',o===b))});
  v.querySelectorAll('[data-rent]').forEach(b=>b.onclick=()=>{const g=GPUS.find(x=>x.id===b.dataset.rent),hrs=+$('.hrs[data-g="'+g.id+'"] .on').dataset.h,need=g.rate*hrs;if(S.cr<need){toast('You need '+cr(need)+' credits. You have '+cr(S.cr)+'.');return}if(CH)return cRent(g,hrs);S.cr-=need;S.rent.push({id:Date.now().toString(36),name:g.name,rate:g.rate,hours:hrs,start:Date.now()});save();toast(g.name+' started. '+cr(need)+' credits set aside.');render()});stops()}
 else if(h==='#/instances'){v.innerHTML=vInstances();stops()}
 else if(h==='#/billing'){v.innerHTML=vBilling();
  $('#faucet').onclick=()=>{if(CH)return cFaucet();S.usd+=1000;save();toast('Added 1,000 test dollars');render()};
  $('#conv').onsubmit=e=>{e.preventDefault();const a=Math.round(parseFloat($('#camt').value)*100)/100;if(!(a>0)){toast('Enter an amount in dollars');return}if(a>S.usd+1e-9){toast('You only have '+usd(S.usd));return}if(CH)return cSwap(a);S.usd-=a;S.cr+=Math.round(a*100);save();toast('Swapped '+usd(a)+' for '+cr(a*100)+' credits');render()};
  if(!CH)$('#reset').onclick=()=>{S=fresh();save();toast('Demo reset');render()}}
 else if(h==='#/portfolio'){v.innerHTML=vPortfolio();v.querySelectorAll('[data-sell]').forEach(b=>b.onclick=()=>sell(MARKETS.find(x=>x.id===b.dataset.m),b.dataset.sell));v.querySelectorAll('[data-card]').forEach(b=>b.onclick=()=>openCard(MARKETS.find(x=>x.id===b.dataset.m),b.dataset.card))}
 else if(h==='#/prices'){v.innerHTML=vPrices();v.querySelectorAll('[data-sort]').forEach(b=>b.onclick=()=>{sortBy=b.dataset.sort;render()});v.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>{PB.id=b.dataset.pick})}
 else if(h==='#/payback'){v.innerHTML=vPayback();if(BOARD){$('#pb').oninput=payback;$('#pb').onsubmit=e=>e.preventDefault();payback()}}
 else if(h==='#/markets'||h.startsWith('#/market/')){v.innerHTML=vMarkets();v.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>{filter=b.dataset.f;render()})}
 else if(SOON[h.slice(2)])v.innerHTML=vSoon(h.slice(2));
 else v.innerHTML=vOverview()}
function tick(){document.querySelectorAll('[data-run]').forEach(e=>e.textContent=dur(Date.now()-+e.dataset.run));document.querySelectorAll('[data-used]').forEach(e=>{const r=S.rent.find(x=>x.id===e.dataset.used);if(r)e.textContent=cr(usedOf(r))})}
setInterval(()=>{if(['#/rent','#/instances'].includes(location.hash)){const n=S.rent.filter(r=>!r.end).length;settleRentals();if(S.rent.filter(r=>!r.end).length!==n){S.rent.filter(r=>r.end&&!r.paid).forEach(r=>r.paid=1);save();render()}else tick()}},1000);
addEventListener('hashchange',()=>{side='y';render();scrollTo(0,0)});$('#menu').onclick=()=>document.body.classList.toggle('nav');$('#shade').onclick=()=>document.body.classList.remove('nav');

// ---- testnet mode: everything below talks to the contracts ----
const ABI={usd:['function balanceOf(address) view returns (uint256)','function allowance(address,address) view returns (uint256)','function approve(address,uint256) returns (bool)','function claim()','function nextClaim(address) view returns (uint256)'],
 credits:['function balanceOf(address) view returns (uint256)','function convert(uint256)'],
 cards:['function marketCount() view returns (uint256)','function market(uint256) view returns (tuple(string card,string source,uint8 kind,uint64 strikeCents,uint64 closeTime,uint64 settleTime,uint64 finalAt,uint8 status,bool yesWon,bool housePaid,uint64 priceCents,uint256 yesPool,uint256 noPool,string evidence))','function shares(uint256,address,bool) view returns (uint256)','function quoteBuy(uint256,bool,uint256) view returns (uint256 out,uint256 fee)','function quoteSell(uint256,bool,uint256) view returns (uint256 money,uint256 fee,uint256 gross)','function buy(uint256,bool,uint256,uint256) returns (uint256)','function sell(uint256,bool,uint256,uint256) returns (uint256)','function redeem(uint256)'],
 gpu:['function listingCount() view returns (uint256)','function listings(uint256) view returns (string name,uint128 ratePerHour,uint32 available,bool open,bool instant)','function rentalCount() view returns (uint256)','function rentals(uint256) view returns (address renter,uint32 listingId,uint8 status,uint128 rate,uint64 maxSeconds,uint64 requestedAt,uint64 startedAt)','function rent(uint256,uint64,uint128) returns (uint256)','function end(uint256)']};
const NAMES={'h100-hourly':'H100','a100-hourly':'A100','rtx-4090-hourly':'RTX 4090','rtx-5090':'RTX 5090','rtx-5080':'RTX 5080','rtx-3090-24':'RTX 3090','rtx-4090-24':'RTX 4090','rx-9070-xt':'RX 9070 XT'};
let E,RP,RD={},SG=null,RAW={},busy=false;
const N=(v,d=6)=>Number(E.formatUnits(v,d)),iso=t=>new Date(Number(t)*1000).toISOString().slice(0,10);
const loadScript=u=>new Promise((ok,no)=>{const e=document.createElement('script');e.src=u;e.onload=ok;e.onerror=no;document.head.appendChild(e)});
async function refresh(){try{const c=RD.cards,g=RD.gpu,[mc,lc,rc]=(await Promise.all([c.marketCount(),g.listingCount(),g.rentalCount()])).map(Number);
 const ms=await Promise.all([...Array(mc).keys()].map(i=>c.market(i))),ls=await Promise.all([...Array(lc).keys()].map(i=>g.listings(i)));
 MARKETS=ms.map((m,i)=>{const hour=Number(m.kind)===1,k=Number(m.strikeCents)/100;return {id:String(i),type:hour?'hour':'card',gpu:esc(NAMES[m.card]||m.card),q:'Above $'+k.toLocaleString('en-US',{minimumFractionDigits:hour?2:0})+(hour?' an hour':''),ends:iso(m.settleTime),closes:iso(m.closeTime),closeT:Number(m.closeTime),card:m.card,strike:k,status:Number(m.status),finalAt:Number(m.finalAt),yesWon:m.yesWon,priceCents:Number(m.priceCents),yp:N(m.yesPool),np:N(m.noPool)}});
 GPUS=ls.map((l,i)=>({id:String(i),name:esc(l.name.split(',')[0]),mem:esc((l.name.split(',')[1]||'').trim()),rate:N(l.ratePerHour,4),rateRaw:l.ratePerHour,open:l.open&&Number(l.available)>0})).filter(l=>l.open);
 S=fresh();S.usd=0;RAW={};
 if(ME){const [u,k,sh,rs]=await Promise.all([RD.usd.balanceOf(ME),RD.credits.balanceOf(ME),Promise.all(ms.flatMap((m,i)=>[c.shares(i,ME,true),c.shares(i,ME,false)])),Promise.all([...Array(Math.min(rc,300)).keys()].map(i=>rc-1-i).map(i=>g.rentals(i).then(r=>[i,r])))]);
  S.usd=N(u);S.cr=N(k,4);ms.forEach((m,i)=>{RAW[i]={y:sh[2*i],n:sh[2*i+1]};S.pos[i]={y:N(sh[2*i]),n:N(sh[2*i+1]),cy:0,cn:0}});
  S.rent=rs.filter(x=>x[1].renter.toLowerCase()===ME.toLowerCase()&&Number(x[1].status)===2).map(([i,r])=>({id:String(i),name:(ls[Number(r.listingId)].name.split(',')[0]),rate:N(r.rate,4),hours:Number(r.maxSeconds)/3600,start:Number(r.startedAt)*1000}))}
 LOAD=false}catch(e){LOAD=false;console.error(e);toast('Could not reach Robinhood Chain testnet. Try again in a moment.')}render()}
async function connect(){const w=window.ethereum;if(!w){toast('No wallet found. Install a wallet such as MetaMask, then reload.');return false}
 try{await w.request({method:'eth_requestAccounts'});const id='0x'+Number(CFG.chainId).toString(16);
  try{await w.request({method:'wallet_switchEthereumChain',params:[{chainId:id}]})}catch(e){if(e&&(e.code===4902||e.code===-32603))await w.request({method:'wallet_addEthereumChain',params:[{chainId:id,chainName:'Robinhood Chain Testnet',nativeCurrency:{name:'Ether',symbol:'ETH',decimals:18},rpcUrls:[CFG.rpc]}]});else throw e}
  SG=await new E.BrowserProvider(w).getSigner();ME=await SG.getAddress();if(w.on){w.on('accountsChanged',()=>location.reload());w.on('chainChanged',()=>location.reload())}
  await refresh();return true}catch(e){toast(e&&e.code===4001?'Wallet connection cancelled':'Could not connect the wallet');return false}}
// one wallet action at a time: confirm, wait for the chain, reload the numbers
async function act(done,fn){if(busy)return;if(!ME&&!(await connect()))return;busy=true;try{toast('Confirm in your wallet');const tx=await fn();toast('Sent. Waiting for the chain.');await tx.wait();await refresh();toast(done)}catch(e){const c=e&&(e.code||(e.info&&e.info.error&&e.info.error.code));toast(c==='ACTION_REJECTED'||c===4001?'Cancelled':c==='INSUFFICIENT_FUNDS'?'You need testnet ETH to pay the fee':'That did not go through. '+((e&&e.shortMessage)||''));console.error(e)}busy=false}
// gas is estimated, then padded: the cost of stopping a rental changes with the second it lands in
const W=async(n,fn,...a)=>{const c=new E.Contract(CFG[n],ABI[n],SG),g=await c[fn].estimateGas(...a);return c[fn](...a,{gasLimit:g*3n/2n+30000n})},u6=a=>E.parseUnits(a.toFixed(2),6);
// the first trade or swap asks once for permission to move your test dollars
async function allow(to,amt){if(await RD.usd.allowance(ME,to)<amt){toast('First, allow Etch to use your test dollars');await (await W('usd','approve',to,E.MaxUint256)).wait();toast('Allowed. Now confirm the trade.')}}
const cBuy=(m,sd,a)=>act('Bought '+(sd==='y'?'Yes':'No')+' for '+usd(a),async()=>{const amt=u6(a);await allow(CFG.cards,amt);const q=await RD.cards.quoteBuy(m.id,sd==='y',amt);return W('cards','buy',m.id,sd==='y',amt,q.out*99n/100n)});
const cSell=(m,sd)=>act('Sold your '+(sd==='y'?'Yes':'No')+' shares',async()=>{const sh=RAW[m.id][sd],q=await RD.cards.quoteSell(m.id,sd==='y',sh);return W('cards','sell',m.id,sd==='y',sh,q.money*99n/100n)});
const cCollect=m=>act('Collected',()=>W('cards','redeem',m.id));
const cFaucet=()=>act('Added 1,000 test dollars',async()=>{if(Number(await RD.usd.nextClaim(ME))>now())throw {shortMessage:'This wallet already claimed today.'};return W('usd','claim')});
const cSwap=a=>act('Swapped '+usd(a)+' for '+cr(a*100)+' credits',async()=>{const amt=u6(a);await allow(CFG.credits,amt);return W('credits','convert',amt)});
const cRent=(g,hrs)=>act(g.name+' started',()=>W('gpu','rent',g.id,hrs*3600,g.rateRaw));
const cStop=r=>act('Stopped. Unused credits came back.',()=>W('gpu','end',r.id));
if(CH){$('.demo').textContent='Robinhood Chain testnet. Dollars, credits and shares are test money with no value.';MARKETS=[];GPUS=[];S=fresh();S.usd=0;$('#wal').onclick=()=>{if(!ME)connect()};render();
 loadScript('/app/ethers.umd.min.js').then(async()=>{E=window.ethers;RP=new E.JsonRpcProvider(CFG.rpc,Number(CFG.chainId),{staticNetwork:true});for(const k in ABI)RD[k]=new E.Contract(CFG[k],ABI[k],RP);
  const w=window.ethereum;if(w){try{const a=await w.request({method:'eth_accounts'}),id=await w.request({method:'eth_chainId'});if(a&&a.length&&Number(id)===Number(CFG.chainId)){SG=await new E.BrowserProvider(w).getSigner();ME=await SG.getAddress();if(w.on){w.on('accountsChanged',()=>location.reload());w.on('chainChanged',()=>location.reload())}}}catch(e){}}
  await refresh();setInterval(()=>{const i=document.querySelector('#amt,#camt');if(!busy&&!$('#pb')&&!$('.shr')&&!document.hidden&&!(i&&(i.value||document.activeElement===i)))refresh()},20000)}).catch(()=>{LOAD=false;toast('The app could not load. Reload the page.');render()})}
else render();
