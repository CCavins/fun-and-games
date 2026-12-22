import{Xn as e,Yn as t,ar as n,d as r,er as i,f as a,i as o,u as s}from"./index-CJ_0wrxu.js";import{i as c,n as l,r as u,t as d}from"./shell-Bdc66A8X.js";function f(f,p){let{id:m,name:h}=p,g=matchMedia(`(prefers-reduced-motion: reduce)`).matches,_=[],v=0,y=0,b=null,x=!1,S=!1,C=null,w=null;r(i()),f.innerHTML=`
    <main class="${m} game-shell" aria-label="${h}">
      <header>
        <a class="round" href="#/" aria-label="Save and return to games">${o(`back`)}</a>
        <strong>${h}${t()?`<small class="daily-mark">Daily challenge</small>`:``}</strong>
        <button class="round" data-pause aria-label="Pause">${o(`pause`)}</button>
      </header>
      ${p.body}
      <div class="sr-only" role="status"></div>
      <div class="countdown" aria-hidden="true" hidden></div>
      <dialog class="${m}-menu game-menu" aria-labelledby="${m}-title">
        <h2 id="${m}-title"></h2>
        <p data-summary></p>
        <ul class="rewards" data-rewards hidden></ul>
        <p class="goal" data-goal hidden></p>
        <button class="launch-btn" data-resume>Resume</button>
        <button class="launch-btn" data-again>Start over</button>
        <button data-audio></button>
        <a href="#/games/${m}" data-help>How to play</a>
        <a href="#/">Back to games</a>
      </dialog>
    </main>`;let T=f.querySelector(`main`),E=e=>T.querySelector(e),D=T.querySelector(`dialog`),O=E(`.countdown`);function k(){return!x&&!D.open&&!b&&!p.isOver()}function A(e){let t=Math.min(.032,Math.max(0,(e-y)/1e3));y=e,k()&&C?.(t,e),x||(w?.(),D.open||(v=requestAnimationFrame(A)))}function j(){cancelAnimationFrame(v),C&&(y=performance.now(),v=requestAnimationFrame(A))}function M(){b?.(),b=null}function N(){M(),(typeof p.countdown==`function`?p.countdown():p.countdown)?(b=d(O,g,()=>{b=null,p.onResume?.()}),j()):(p.onResume?.(),j())}function P(){E(`[data-audio]`).textContent=s()?`Sound off`:`Sound on`}function F(){if(D.open||x)return;M(),cancelAnimationFrame(v),p.onPause?.(),p.save(),w?.();let e=p.isOver(),t=e&&p.score()>p.previousBest();E(`#${m}-title`).textContent=e?t?`New high score!`:p.overTitle?.()??`Nice try!`:`Paused`,E(`[data-summary]`).textContent=p.summary();let n=e&&S?[]:c(m,p.score(),p.previousBest(),e);S=e,E(`[data-rewards]`).innerHTML=u(n),E(`[data-rewards]`).hidden=!n.length;let r=p.goal?.()||(e?l(m,p.score(),p.previousBest()):``);E(`[data-goal]`).textContent=r,E(`[data-goal]`).hidden=!r,E(`[data-resume]`).hidden=e,E(`[data-again]`).textContent=e?`Play again`:`Start over`,E(`[data-again]`).classList.toggle(`secondary`,!e),P(),(t||n.length)&&a(`fanfare`),D.showModal()}function I(){p.isOver()||(D.close(),N())}E(`[data-pause]`).onclick=F,E(`[data-resume]`).onclick=I,E(`[data-again]`).onclick=()=>{S=!1,e(),p.restart(),D.close(),N()},E(`[data-audio]`).onclick=()=>{r(!s()),n(s()),P(),a(`land`)},D.oncancel=e=>{e.preventDefault(),I()};function L(e,t){document.addEventListener(e,t),_.push(()=>document.removeEventListener(e,t))}L(`keydown`,e=>{D.open||(e.key===`Escape`?(e.preventDefault(),F()):(!e.target?.closest?.(`header`)||e.key!==` `&&e.key!==`Enter`)&&k()&&p.onKey?.(e))}),L(`visibilitychange`,()=>{document.hidden&&F()});let R=()=>p.save();return window.addEventListener(`pagehide`,R),_.push(()=>window.removeEventListener(`pagehide`,R)),{main:T,reduce:g,get:E,playing:k,showMenu:F,start:N,say(e){E(`[role=status]`).textContent=e},hearts(e,t=3){let n=E(`.hearts`);n.dataset.lives!==String(e)&&(n.dataset.lives=String(e),n.innerHTML=Array.from({length:t},(t,n)=>`<span class="${n>=e?`lost`:``}">${o(`heart`)}</span>`).join(``),n.ariaLabel=`${e} lives left`)},loop(e,t){C=e,w=t,w()},listen:L,onDestroy(e){_.push(e)},destroy(){x||(p.save(),S||c(m,p.score(),p.previousBest(),p.isOver()),x=!0,M(),cancelAnimationFrame(v),_.forEach(e=>e()),D.open&&D.close())}}}function p(e,t,n){let r=Math.min(2,window.devicePixelRatio||1);e.width=t*r,e.height=n*r;let i=e.getContext(`2d`);return i.setTransform(r,0,0,r,0,0),i}export{p as n,f as t};