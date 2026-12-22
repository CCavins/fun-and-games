import{bn as e,d as t,f as n,fn as r,gn as i,i as a,pn as o,u as s}from"./index-B5dep1VT.js";import{n as c,r as l,t as u}from"./results-DEjRLKaG.js";function d(d,f){let{id:p,name:m}=f,h=matchMedia(`(prefers-reduced-motion: reduce)`).matches,g=[],_=0,v=0,y=0,b=!1,x=!1,S=null,C=null;t(i()),d.innerHTML=`
    <main class="${p} game-shell" aria-label="${m}">
      <header>
        <a class="round" href="#/" aria-label="Save and return to games">${a(`back`)}</a>
        <strong>${m}${r()?`<small class="daily-mark">Daily challenge</small>`:``}</strong>
        <button class="round" data-pause aria-label="Pause">${a(`pause`)}</button>
      </header>
      ${f.body}
      <div class="sr-only" role="status"></div>
      <div class="countdown" aria-hidden="true" hidden></div>
      <dialog class="${p}-menu game-menu" aria-labelledby="${p}-title">
        <h2 id="${p}-title"></h2>
        <p data-summary></p>
        <ul class="rewards" data-rewards hidden></ul>
        <p class="goal" data-goal hidden></p>
        <button class="launch-btn" data-resume>Resume</button>
        <button class="launch-btn" data-again>Start over</button>
        <button data-audio></button>
        <a href="#/games/${p}" data-help>How to play</a>
        <a href="#/">Back to games</a>
      </dialog>
    </main>`;let w=d.querySelector(`main`),T=e=>w.querySelector(e),E=w.querySelector(`dialog`),D=T(`.countdown`);function O(){return!b&&!E.open&&!y&&!f.isOver()}function k(e){let t=Math.min(.032,Math.max(0,(e-v)/1e3));v=e,O()&&S?.(t,e),b||(C?.(),E.open||(_=requestAnimationFrame(k)))}function A(){cancelAnimationFrame(_),S&&(v=performance.now(),_=requestAnimationFrame(k))}function j(){window.clearTimeout(y),y=0,D.hidden=!0}function M(){if(j(),!(typeof f.countdown==`function`?f.countdown():f.countdown)){f.onResume?.(),A();return}let e=3,t=()=>{e?(D.hidden=!1,D.textContent=String(e),h||D.animate([{scale:1.5,opacity:0},{scale:1,opacity:1,offset:.3},{scale:.9,opacity:.7}],520),n(`count`),e--,y=window.setTimeout(t,520)):(j(),f.onResume?.())};t(),A()}function N(){T(`[data-audio]`).textContent=s()?`Sound off`:`Sound on`}function P(){if(E.open||b)return;j(),cancelAnimationFrame(_),f.onPause?.(),f.save(),C?.();let e=f.isOver(),t=e&&f.score()>f.previousBest();T(`#${p}-title`).textContent=e?t?`New high score!`:f.overTitle?.()??`Nice try!`:`Paused`,T(`[data-summary]`).textContent=f.summary();let r=e&&x?[]:l(p,f.score(),f.previousBest(),e);x=e,T(`[data-rewards]`).innerHTML=c(r),T(`[data-rewards]`).hidden=!r.length;let i=f.goal?.()||(e?u(p,f.score(),f.previousBest()):``);T(`[data-goal]`).textContent=i,T(`[data-goal]`).hidden=!i,T(`[data-resume]`).hidden=e,T(`[data-again]`).textContent=e?`Play again`:`Start over`,T(`[data-again]`).classList.toggle(`secondary`,!e),N(),(t||r.length)&&n(`fanfare`),E.showModal()}function F(){f.isOver()||(E.close(),M())}T(`[data-pause]`).onclick=P,T(`[data-resume]`).onclick=F,T(`[data-again]`).onclick=()=>{x=!1,o(),f.restart(),E.close(),M()},T(`[data-audio]`).onclick=()=>{t(!s()),e(s()),N(),n(`land`)},E.oncancel=e=>{e.preventDefault(),F()};function I(e,t){document.addEventListener(e,t),g.push(()=>document.removeEventListener(e,t))}I(`keydown`,e=>{E.open||(e.key===`Escape`?(e.preventDefault(),P()):(!e.target?.closest?.(`header`)||e.key!==` `&&e.key!==`Enter`)&&O()&&f.onKey?.(e))}),I(`visibilitychange`,()=>{document.hidden&&P()});let L=()=>f.save();return window.addEventListener(`pagehide`,L),g.push(()=>window.removeEventListener(`pagehide`,L)),{main:w,reduce:h,get:T,playing:O,showMenu:P,start:M,say(e){T(`[role=status]`).textContent=e},hearts(e,t=3){let n=T(`.hearts`);n.dataset.lives!==String(e)&&(n.dataset.lives=String(e),n.innerHTML=Array.from({length:t},(t,n)=>`<span class="${n>=e?`lost`:``}">${a(`heart`)}</span>`).join(``),n.ariaLabel=`${e} lives left`)},loop(e,t){S=e,C=t,C()},listen:I,onDestroy(e){g.push(e)},destroy(){b||(f.save(),x||l(p,f.score(),f.previousBest(),f.isOver()),b=!0,j(),cancelAnimationFrame(_),g.forEach(e=>e()),E.open&&E.close())}}}function f(e,t,n){let r=Math.min(2,window.devicePixelRatio||1);e.width=t*r,e.height=n*r;let i=e.getContext(`2d`);return i.setTransform(r,0,0,r,0,0),i}export{f as n,d as t};