// Where a reload or Back lands, put back before anything is painted. In <head>, so it runs first: on a
// reload or Back with a position saved, it hides the page (html.restoring, style.css) until the page is
// parsed, scrolls there, and shows it. Left to the browser, Safari paints the top first and jumps ~50 ms
// later (the name flashes), and a scroll or a focus change before the jump cancels it; even a script at
// the end of <body> is too late in Safari, which paints a long page while it's still parsing. A fresh
// visit still starts at the top (or at its #fragment).
//
// The Content-Security-Policy only lets scripts from the site run: SCROLL_RESTORE_HASH lets this inline
// one in by its hash. scripts/worker.test.mjs checks the hash is still this script's, and says the new
// one when it isn't.
export const SCROLL_RESTORE_JS = "(()=>{try{const k=\"scroll:\"+location.pathname,n=performance.getEntriesByType(\"navigation\")[0],y=sessionStorage.getItem(k),r=document.documentElement;history.scrollRestoration=\"manual\";addEventListener(\"pagehide\",()=>sessionStorage.setItem(k,scrollY));if(y!==null&&n&&(n.type===\"reload\"||n.type===\"back_forward\")){r.classList.add(\"restoring\");addEventListener(\"DOMContentLoaded\",()=>{scrollTo(0,+y);r.classList.remove(\"restoring\")},{once:true})}}catch{}})()";

export const SCROLL_RESTORE_HASH = "sha256-cXb0AWSYtS2d+Zt5wWb/OQdGl7Cm8UDy2dht4ayYAcY=";
