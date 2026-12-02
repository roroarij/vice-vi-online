import * as THREE from 'three';
import { GLTFLoader, GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';

export interface LoadedGameAssets {
  soldierGltf: GLTF;
  michelleGltf: GLTF;
  ferrariGltf: GLTF;
  ferrariAoTex: THREE.Texture;
  flamingoGltf: GLTF;
}

class AssetRegistry {
  public loaded: LoadedGameAssets | null = null;
  private promise: Promise<LoadedGameAssets> | null = null;
  private listeners: Array<(assets: LoadedGameAssets) => void> = [];

  public loadAll(onProgress?: (pct: number) => void): Promise<LoadedGameAssets> {
    if (this.loaded) {
      onProgress?.(100);
      return Promise.resolve(this.loaded);
    }
    if (this.promise) return this.promise;

    const manager = new THREE.LoadingManager();
    manager.onProgress = (_url, itemsLoaded, itemsTotal) => {
      if (itemsTotal > 0) {
        onProgress?.(Math.min(99, Math.round((itemsLoaded / itemsTotal) * 100)));
      }
    };

    const dracoLoader = new DRACOLoader(manager);
    dracoLoader.setDecoderPath('/draco/');

    const gltfLoader = new GLTFLoader(manager);
    gltfLoader.setDRACOLoader(dracoLoader);

    const texLoader = new THREE.TextureLoader(manager);

    this.promise = Promise.all([
      gltfLoader.loadAsync('/models/Soldier.glb'),
      gltfLoader.loadAsync('/models/Michelle.glb'),
      gltfLoader.loadAsync('/models/ferrari.glb'),
      texLoader.loadAsync('/models/ferrari_ao.png'),
      gltfLoader.loadAsync('/models/Flamingo.glb'),
    ]).then(([soldierGltf, michelleGltf, ferrariGltf, ferrariAoTex, flamingoGltf]) => {
      const assets: LoadedGameAssets = {
        soldierGltf,
        michelleGltf,
        ferrariGltf,
        ferrariAoTex,
        flamingoGltf,
      };
      this.loaded = assets;
      onProgress?.(100);
      for (const fn of this.listeners) fn(assets);
      this.listeners = [];
      dracoLoader.dispose();
      return assets;
    });

    return this.promise;
  }

  public onReady(cb: (assets: LoadedGameAssets) => void) {
    if (this.loaded) {
      cb(this.loaded);
    } else {
      this.listeners.push(cb);
    }
  }
}

export const assetRegistry = new AssetRegistry();
