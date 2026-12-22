// Exposes the vendored r128 typings as the global `THREE` namespace, matching
// the classic <script> build in lib/three-r128 (no bundler, no npm on the PC).
export * from './three/src/Three';
export { EffectComposer } from './three/examples/jsm/postprocessing/EffectComposer';
export { Pass } from './three/examples/jsm/postprocessing/Pass';
export { RenderPass } from './three/examples/jsm/postprocessing/RenderPass';
export { ShaderPass } from './three/examples/jsm/postprocessing/ShaderPass';
export { UnrealBloomPass } from './three/examples/jsm/postprocessing/UnrealBloomPass';
export as namespace THREE;
