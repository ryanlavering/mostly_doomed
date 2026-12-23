// Small pure helpers shared by the geometry code (4.1 factoring step S1; was the 'utils' section of index.html). rng/SEED stay in index.html: rng is reassigned by reseed().
import * as THREE from 'three';
import { mulberry32 as _mulberry32, range as _range } from './rand.js';

export const mulberry32 = _mulberry32;
export const pick = (arr, r) => arr[Math.floor(r()*arr.length)];
export const range = _range;
export const PHI = (1+Math.sqrt(5))/2;
export const V = (x,y,z) => new THREE.Vector3(x,y,z);
export const signs = (x,y,z) => { const o=[]; for(const a of [1,-1]) for(const b of [1,-1]) for(const c of [1,-1]) o.push(V(a*x,b*y,c*z)); return o; };

