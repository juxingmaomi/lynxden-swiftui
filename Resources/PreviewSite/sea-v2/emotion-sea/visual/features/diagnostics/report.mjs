// Presentation metadata only. Do not collect arbitrary browser text, URLs,
// settings or storage. The existing host adapter supplies sanitized host rows.
export function displayDiagnostic(device){
 const probe=document.createElement('div');probe.style.cssText='position:fixed;visibility:hidden;pointer-events:none;width:0;height:100vh;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);box-sizing:border-box';document.body.append(probe);
 let vh,dvh,safe;
 try{vh=probe.getBoundingClientRect().height;const c=getComputedStyle(probe);safe={top:c.paddingTop,right:c.paddingRight,bottom:c.paddingBottom,left:c.paddingLeft};probe.style.height='100dvh';dvh=probe.getBoundingClientRect().height;}finally{probe.remove();}
 const geometry=selector=>{const e=document.querySelector(selector);if(!e)return null;const r=e.getBoundingClientRect();return {top:Math.round(r.top),height:Math.round(r.height),bottom:Math.round(r.bottom)};};
 const v=window.visualViewport;
 return {diagnostic:'sea-v2-display',layout:device,standalone:navigator.standalone??null,displayMode:matchMedia('(display-mode:standalone)').matches?'standalone':matchMedia('(display-mode:fullscreen)').matches?'fullscreen':'browser',
  viewport:{innerWidth,innerHeight,screenWidth:screen.width,screenHeight:screen.height,pixelRatio:devicePixelRatio,vh,dvh,safe,visual:v?{width:Math.round(v.width),height:Math.round(v.height),top:Math.round(v.offsetTop),scale:v.scale}:null},
  statusBar:document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')?.content,themeColor:document.querySelector('meta[name="theme-color"]')?.content,theme:document.documentElement.dataset.theme,
  glass:document.documentElement.dataset.glass,keyboard:document.documentElement.classList.contains('kb'),root:geometry('html'),body:geometry('body'),app:geometry('.sea-v2-app')};
}
export function diagnosticReport(value,rows){return {diagnostic:'sea-v2-errors',clientBuild:value?.clientBuild,hostStatus:value?.hostStatus,hostRows:value?.hostRows??[],service:value?.service??null,rows};}
export function downloadDiagnostic(report){const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download='sea-v2-diagnostics.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
