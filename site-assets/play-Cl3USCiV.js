import{Ai as e,M as t,N as n,_ as r,g as i,j as a,p as o}from"./index-B7jwbOxh.js";import{t as s}from"./shell-CQgzVw0P.js";import{n as c,t as l}from"./table-BXQmYam4.js";var u=78;function d(e){let t=0,n=0;for(let r of e)r.rank===1?(n++,t+=11):t+=Math.min(10,r.rank);for(;t>21&&n;)t-=10,n--;return{total:t,soft:n>0&&t<=21}}var f=e=>e.length===2&&d(e).total===21,p=e=>Math.min(10,e.rank),m=e=>!e.split&&f(e.cards);function h(r=e){let i=Array.from({length:6},(e,n)=>t().map(e=>({...e,id:n*52+e.id}))).flat();return n(i,r)}function g(e,t,n=!0){e.shoe.length||(e.shoe=h(t));let r=e.shoe.pop();return r.up=n,r}var _=(e,t,n=!1)=>({cards:e,bet:t,doubled:!1,split:n,done:!1,result:``});function v(t=e,n=100){return{shoe:h(t),hands:[],active:0,dealer:[],chips:n,bet:10,insurance:0,phase:`bet`,net:0,start:n,score:n,over:!1}}function y(e,t){e.phase===`bet`&&(e.bet=t<=0?0:Math.min(e.chips,e.bet+t))}function b(t,n=e){if(t.phase!==`bet`||t.over||t.bet<5||t.bet>t.chips)return!1;t.shoe.length<u&&(t.shoe=h(n)),t.start=t.chips,t.chips-=t.bet,t.insurance=0,t.net=0;let r=g(t,n),i=g(t,n),a=g(t,n),o=g(t,n,!1);return t.hands=[_([r,a],t.bet)],t.dealer=[i,o],t.active=0,i.rank===1?t.phase=`insurance`:C(t,n),!0}var x=e=>Math.floor(e.hands[0].bet/2);function S(t,n,r=e){if(t.phase!==`insurance`)return!1;if(n){let e=x(t);if(e<1||e>t.chips)return!1;t.insurance=e,t.chips-=e}return C(t,r),!0}function C(e,t){f(e.dealer)||m(e.hands[0])?(e.hands[0].done=!0,F(e,t)):e.phase=`play`}var w=e=>e.phase===`play`?e.hands[e.active]:void 0;function T(e){let t=w(e);return!t||t.cards.length!==2||t.split&&t.cards[0].rank===1?0:Math.min(t.bet,e.chips)}var E=e=>T(e)>0;function D(e){let t=w(e);return!t||t.cards.length!==2||e.hands.length>=4||e.chips<t.bet||t.split&&t.cards[0].rank===1?!1:p(t.cards[0])===p(t.cards[1])}function O(e){let t=w(e);return!!t&&e.hands.length===1&&t.cards.length===2&&!t.split}function k(e,t){for(;e.active<e.hands.length;){let n=e.hands[e.active];if(n.cards.length===1&&(n.cards.push(g(e,t)),n.cards[0].rank===1||d(n.cards).total===21)&&(n.done=!0),!n.done)return;e.active++}F(e,t)}function A(t,n=e){let r=w(t);return r?(r.cards.push(g(t,n)),d(r.cards).total>=21&&(r.done=!0),k(t,n),!0):!1}function j(t,n=e){let r=w(t);return r?(r.done=!0,k(t,n),!0):!1}function M(t,n=e){if(!E(t))return!1;let r=w(t),i=T(t);return t.chips-=i,r.bet+=i,r.doubled=!0,r.cards.push(g(t,n)),r.done=!0,k(t,n),!0}function N(t,n=e){if(!D(t))return!1;let r=w(t);t.chips-=r.bet;let i=r.cards.pop();return r.split=!0,t.hands.splice(t.active+1,0,_([i],r.bet,!0)),k(t,n),!0}function P(t,n=e){if(!O(t))return!1;let r=w(t);return r.result=`surrender`,r.done=!0,k(t,n),!0}function F(e,t){e.dealer.forEach(e=>{e.up=!0});let n=f(e.dealer);if(e.hands.some(e=>!e.result&&d(e.cards).total<=21&&!m(e))&&!n)for(;d(e.dealer).total<17;)e.dealer.push(g(e,t));let r=d(e.dealer).total;e.insurance&&n&&(e.chips+=e.insurance*3);for(let t of e.hands){let i=d(t.cards).total;t.result===`surrender`?e.chips+=Math.floor(t.bet/2):m(t)?(t.result=n?`push`:`blackjack`,e.chips+=n?t.bet:t.bet+Math.floor(t.bet*1.5)):i>21?t.result=`bust`:n?t.result=`lose`:r>21||i>r?(t.result=`win`,e.chips+=t.bet*2):i===r?(t.result=`push`,e.chips+=t.bet):t.result=`lose`,t.done=!0}e.phase=`bet`,e.net=e.chips-e.start,e.score=e.chips,e.bet=Math.min(e.bet,e.chips),e.chips<5&&(e.over=!0)}var I=[5,10,25,100],L={"":``,blackjack:`Blackjack`,win:`Win`,push:`Push`,lose:`Lose`,bust:`Bust`,surrender:`Surrender`};function R(e){let t=i(),n=t.saved??v(),u=t.best,f=t.best,p=new Set,m=s(e,{id:`blackjack`,name:`Blackjack`,body:`
      <div class="felt bj-felt" data-board>
        <section class="bj-side bj-dealer">
          <p class="bj-label" data-dealer-label></p>
          <div class="bj-hand" data-dealer></div>
        </section>
        <p class="bj-banner" data-banner></p>
        <section class="bj-side bj-you">
          <div class="bj-hands" data-hands></div>
        </section>
      </div>
      <div class="bj-bar">
        <div class="bj-bank" aria-live="polite">
          <small>Chips</small>
          <strong data-score></strong>
          <span data-bet></span>
        </div>
        <div class="table-tools bj-tools" data-tools></div>
      </div>`,isOver:()=>n.over,score:()=>n.score,previousBest:()=>f,overTitle:()=>`Out of chips`,summary:()=>`${n.chips} chips · Best ${u.toLocaleString()}`,save:F,restart(){f=u,n=v(),p.clear(),F(),_()},onKey(e){let t=e.key.toLowerCase(),n=t=>{let n=m.main.querySelector(t);n&&!n.disabled&&(e.preventDefault(),n.click())};t===`h`?n(`[data-act="hit"]`):t===`s`?n(`[data-act="stand"]`):t===`d`?n(`[data-act="double"]`):t===`p`?n(`[data-act="split"]`):t===`r`?n(`[data-act="surrender"]`):t===`y`?n(`[data-act="insure"]`):t===`n`?n(`[data-act="decline"]`):(t===`enter`||t===` `)&&n(`[data-act="deal"]`)}});m.main.classList.add(`table-game`),m.main.style.setProperty(`--felt`,`url(${l})`),m.main.style.setProperty(`--card-back`,`url(${c})`);function h(e,t){return e.map((e,n)=>{let r=`${t}-${n}-${e.id}-${e.up}`,i=!p.has(r);return p.add(r),a(e,i&&!m.reduce?`deal-in`:``)}).join(``)}function g(e){let{total:t,soft:n}=d(e);return n&&t<21&&e.length>1?`${t-10}/${t}`:String(t)}function _(){let e=n.phase===`play`,t=n.dealer.filter(e=>e.up);m.get(`[data-dealer-label]`).innerHTML=n.dealer.length?`Dealer <b>${g(t)}</b>`:`Dealer`,m.get(`[data-dealer]`).innerHTML=h(n.dealer,`d`);let r=m.get(`[data-hands]`);r.dataset.count=String(n.hands.length),r.innerHTML=n.hands.map((t,r)=>`
      <div class="bj-seat ${e&&r===n.active?`active`:``} ${t.result}">
        <div class="bj-hand">${h(t.cards,`p${r}`)}</div>
        <p class="bj-label">
          <b>${g(t.cards)}</b>
          <span class="bj-stake ${t.doubled?`doubled`:``}" ${t.doubled?`title="Doubled"`:``}>${t.bet}</span>
          ${t.result?`<span class="bj-tag">${L[t.result]}</span>`:``}
        </p>
      </div>`).join(``)||`<div class="bj-wager"><span class="bj-stake">${n.bet}</span>Tap chips to bet, then Deal</div>`,m.get(`[data-banner]`).innerHTML=C(),m.get(`[data-score]`).textContent=String(n.chips),m.get(`[data-bet]`).textContent=`Bet ${n.phase===`bet`?n.bet:n.hands.reduce((e,t)=>e+t.bet,0)}`,w()}function C(){return n.phase===`insurance`?`Dealer shows an ace. Insurance costs <b>${x(n)}</b> and pays 2 to 1.`:n.phase===`play`?n.hands.length>1?`Playing hand ${n.active+1} of ${n.hands.length}`:``:n.hands.length?n.net>0?`<span class="up">You win ${n.net}</span>`:n.net<0?`<span class="down">You lose ${-n.net}</span>`:`Push`:`Blackjack pays 3 to 2 · Dealer stands on 17 · Insurance pays 2 to 1`}function w(){let e=m.get(`[data-tools]`);e.dataset.phase=n.phase,e.innerHTML=n.phase===`bet`?`
        <div class="bj-chips">${I.map(e=>`<button class="bj-chip c${e}" data-chip="${e}" ${n.bet>=n.chips?`disabled`:``} aria-label="Add ${e}">${e}</button>`).join(``)}</div>
        <div class="bj-row">
          <button data-act="clear" ${n.bet?``:`disabled`}>Clear</button>
          <button class="on" data-act="deal" ${n.bet>=5&&n.bet<=n.chips&&!n.over?``:`disabled`}>Deal ${n.bet}</button>
        </div>`:n.phase===`insurance`?`
        <div class="bj-row">
          <button data-act="insure" ${x(n)>=1&&x(n)<=n.chips?``:`disabled`}>Insurance</button>
          <button class="on" data-act="decline">No thanks</button>
        </div>`:`
        <div class="bj-acts">
          <button data-act="hit">Hit</button>
          <button data-act="stand">Stand</button>
          <button data-act="double" ${E(n)?``:`disabled`}>Double${E(n)?`<small>+${T(n)}</small>`:``}</button>
          <button data-act="split" ${D(n)?``:`disabled`}>Split</button>
          <button data-act="surrender" ${O(n)?``:`disabled`}>Surrender</button>
        </div>`}function k(){n.phase===`bet`?n.net>0?o(`fanfare`):n.net<0?o(`deny`):o(`place`):o(`flip`),F(),_(),n.over&&window.setTimeout(m.showMenu,900)}m.get(`[data-tools]`).onclick=e=>{if(!m.playing())return;let t=e.target.closest(`button`);if(!t||t.disabled)return;if(t.dataset.chip){y(n,Number(t.dataset.chip)),o(`place`),_();return}let r=t.dataset.act;if(r===`clear`){y(n,0),_();return}let i=!1;r===`deal`?(p.clear(),i=b(n)):r===`insure`?i=S(n,!0):r===`decline`?i=S(n,!1):r===`hit`?i=A(n):r===`stand`?i=j(n):r===`double`?i=M(n):r===`split`?i=N(n):r===`surrender`&&(i=P(n)),i?k():o(`deny`)};function F(){u=r(n)}return _(),m.start(),m}export{R as mountBlackjack};