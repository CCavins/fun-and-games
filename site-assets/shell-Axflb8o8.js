import{_t as e,c as t,l as n,s as r,t as i,xt as a}from"./index-ClVKR_dy.js";function o(o,s){let{id:c,name:l}=s,u=matchMedia(`(prefers-reduced-motion: reduce)`).matches,d=[],f=0,p=0,m=0,h=!1,g=null,_=null;t(e()),o.innerHTML=`
    <main class="${c} game-shell" aria-label="${l}">
      <header>
        <a class="round" href="#/" aria-label="Save and return to games">${i(`back`)}</a>
        <strong>${l}</strong>
        <button class="round" data-pause aria-label="Pause">${i(`pause`)}</button>
      </header>
      ${s.body}
      <div class="sr-only" role="status"></div>
      <div class="countdown" aria-hidden="true" hidden></div>
      <dialog class="${c}-menu game-menu" aria-labelledby="${c}-title">
        <h2 id="${c}-title"></h2>
        <p data-summary></p>
        <p class="goal" data-goal hidden></p>
        <button class="launch-btn" data-resume>Resume</button>
        <button class="launch-btn" data-again>Start over</button>
        <button data-audio></button>
        <a href="#/games/${c}" data-help>How to play</a>
        <a href="#/">Back to games</a>
      </dialog>
    </main>`;let v=o.querySelector(`main`),y=e=>v.querySelector(e),b=v.querySelector(`dialog`),x=y(`.countdown`);function S(){return!h&&!b.open&&!m&&!s.isOver()}function C(e){let t=Math.min(.032,Math.max(0,(e-p)/1e3));p=e,S()&&g?.(t,e),h||(_?.(),b.open||(f=requestAnimationFrame(C)))}function w(){cancelAnimationFrame(f),g&&(p=performance.now(),f=requestAnimationFrame(C))}function T(){window.clearTimeout(m),m=0,x.hidden=!0}function E(){if(T(),!(typeof s.countdown==`function`?s.countdown():s.countdown)){s.onResume?.(),w();return}let e=3,t=()=>{e?(x.hidden=!1,x.textContent=String(e),u||x.animate([{scale:1.5,opacity:0},{scale:1,opacity:1,offset:.3},{scale:.9,opacity:.7}],520),n(`count`),e--,m=window.setTimeout(t,520)):(T(),s.onResume?.())};t(),w()}function D(){y(`[data-audio]`).textContent=r()?`Sound off`:`Sound on`}function O(){if(b.open||h)return;T(),cancelAnimationFrame(f),s.onPause?.(),s.save(),_?.();let e=s.isOver(),t=e&&s.score()>s.previousBest();y(`#${c}-title`).textContent=e?t?`New high score!`:s.overTitle?.()??`Nice try!`:`Paused`,y(`[data-summary]`).textContent=s.summary();let r=s.goal?.()??``;y(`[data-goal]`).textContent=r,y(`[data-goal]`).hidden=!r,y(`[data-resume]`).hidden=e,y(`[data-again]`).textContent=e?`Play again`:`Start over`,y(`[data-again]`).classList.toggle(`secondary`,!e),D(),t&&n(`fanfare`),b.showModal()}function k(){s.isOver()||(b.close(),E())}y(`[data-pause]`).onclick=O,y(`[data-resume]`).onclick=k,y(`[data-again]`).onclick=()=>{s.restart(),b.close(),E()},y(`[data-audio]`).onclick=()=>{t(!r()),a(r()),D(),n(`land`)},b.oncancel=e=>{e.preventDefault(),k()};function A(e,t){document.addEventListener(e,t),d.push(()=>document.removeEventListener(e,t))}A(`keydown`,e=>{b.open||(e.key===`Escape`?(e.preventDefault(),O()):(!e.target?.closest?.(`header`)||e.key!==` `&&e.key!==`Enter`)&&S()&&s.onKey?.(e))}),A(`visibilitychange`,()=>{document.hidden&&O()});let j=()=>s.save();return window.addEventListener(`pagehide`,j),d.push(()=>window.removeEventListener(`pagehide`,j)),{main:v,reduce:u,get:y,playing:S,showMenu:O,start:E,say(e){y(`[role=status]`).textContent=e},hearts(e,t=3){let n=y(`.hearts`);n.dataset.lives!==String(e)&&(n.dataset.lives=String(e),n.innerHTML=Array.from({length:t},(t,n)=>`<span class="${n>=e?`lost`:``}">${i(`heart`)}</span>`).join(``),n.ariaLabel=`${e} lives left`)},loop(e,t){g=e,_=t,_()},listen:A,onDestroy(e){d.push(e)},destroy(){h||(s.save(),h=!0,T(),cancelAnimationFrame(f),d.forEach(e=>e()),b.open&&b.close())}}}function s(e,t,n){let r=Math.min(2,window.devicePixelRatio||1);e.width=t*r,e.height=n*r;let i=e.getContext(`2d`);return i.setTransform(r,0,0,r,0,0),i}export{s as n,o as t};