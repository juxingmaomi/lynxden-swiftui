const paths={more:'M5 12h.01M12 12h.01M19 12h.01',edit:'m16 3 5 5-13 13-6 1 1-6Z M14 5l5 5',copy:'M8 8h13v13H8Z M4 16H2V2h14v2',attach:'M12 5v14M5 12h14',send:'m22 2-7 20-4-9-9-4Z M22 2 11 13',stop:'M7.5 7.5h9v9h-9Z',voice:'M4 11v2M8 8v8M12 5v14M16 8v8M20 11v2',star:'m12 3 3 6 6 1-4 4 1 7-6-3-6 3 1-7-4-4 6-1Z',lynx:'M5 2l2 6 5-2 5 2 2-6M5 9c-5 8 0 12 7 12s12-4 7-12M8 12h1m6 0h1m-5 4h2'};
export function icon(name) {
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('fill',name==='stop'?'currentColor':'none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.6');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');
  const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',paths[name]??paths.more);svg.append(path);return svg;
}
