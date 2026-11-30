// 共用的燈光與渲染設定：房間、商店縮圖、除錯檢視頁都用同一套，畫面質感才會一致。
// 只在瀏覽器執行（要用 WebGL）。
import {
  DirectionalLight,
  HemisphereLight,
  NeutralToneMapping,
  PCFShadowMap,
  PMREMGenerator,
  type Scene,
  type WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

export interface LightRig {
  key: DirectionalLight; // 主光：會投射陰影
  hemi: HemisphereLight; // 天空與地面的底光
  fill: DirectionalLight;
  rim: DirectionalLight;
}

export interface LightingOptions {
  shadows: boolean;
  shadowSize?: number; // 陰影貼圖解析度
  shadowExtent?: number; // 陰影涵蓋的範圍（半邊長）
  envIntensity?: number;
}

// 讓畫面像收藏手辦的攝影棚：中性色調映射（不洗掉粉嫩色）＋環境反射（亮面才會有高光）。
export function setupRenderer(renderer: WebGLRenderer, shadows: boolean): void {
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = PCFShadowMap;
}

export function setupLighting(scene: Scene, renderer: WebGLRenderer, opts: LightingOptions): LightRig {
  // 環境光照＋反射：用內建的柔光攝影棚做成環境貼圖
  const pmrem = new PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  scene.environmentIntensity = opts.envIntensity ?? 0.55;
  pmrem.dispose();

  // 天空與地面的柔和底光（粉色的地面反光，讓陰影帶一點暖色而不是死黑）
  const hemi = new HemisphereLight(0xfff6fa, 0xffd9e6, 0.9);
  scene.add(hemi);

  // 主光：右前上方，暖白色
  const key = new DirectionalLight(0xfff3e8, 1.9);
  key.position.set(4.5, 9, 7);
  key.castShadow = opts.shadows;
  if (opts.shadows) {
    const size = opts.shadowSize ?? 2048;
    const e = opts.shadowExtent ?? 9;
    key.shadow.mapSize.set(size, size);
    Object.assign(key.shadow.camera, { left: -e, right: e, top: e, bottom: -e, near: 1, far: 30 });
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 3.5; // 邊緣柔化
  }
  scene.add(key);

  // 補光：左前方偏冷粉色，淡化陰影
  const fill = new DirectionalLight(0xffd6e8, 0.55);
  fill.position.set(-6, 4, 5);
  scene.add(fill);

  // 邊緣光：從後上方打來，頭髮與肩膀邊緣會亮一圈
  const rim = new DirectionalLight(0xffffff, 0.8);
  rim.position.set(-2, 6, -8);
  scene.add(rim);

  return { key, hemi, fill, rim };
}
