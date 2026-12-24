import {icon as commonIcon} from '../shared/icons.mjs';
const paths={regen:'M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6',delete:'M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11v6M14 11v6',illustration:'M3 3h18v18H3Z M21 15l-5-5L5 21 M10 8.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0',theater:'M3 4h18M4.5 4v14c2.5-.5 4-2 4-4v-2c2-1.9 3-4.5 3-8m8 0v14c-2.5-.5-4-2-4-4v-2c-2-1.9-3-4.5-3-8M4.5 12h4m7 0h4M3 21h18'};
export function icon(name){const svg=commonIcon(name);if(paths[name])svg.querySelector('path').setAttribute('d',paths[name]);return svg;}
