import * as THREE from 'three';

interface Tracer {
  line: THREE.Line;
  life: number;
}

interface PuffParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  grow: number;
}

interface SkidMark {
  mesh: THREE.Mesh;
  life: number;
}

export interface RocketProjectile {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  ownerId: string;
  life: number;
}

export interface CashPickup {
  mesh: THREE.Group;
  x: number;
  z: number;
  amount: number;
  life: number;
}

export class VFXManager {
  private scene: THREE.Scene;
  private tracers: Tracer[] = [];
  private puffs: PuffParticle[] = [];
  private skids: SkidMark[] = [];
  public rockets: RocketProjectile[] = [];
  public cashPickups: CashPickup[] = [];
  private flashLight: THREE.PointLight;
  private flashLife = 0;

  private puffGeo = new THREE.SphereGeometry(0.35, 7, 7);
  private skidGeo = new THREE.PlaneGeometry(0.38, 1.35);

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.flashLight = new THREE.PointLight('#fb923c', 0, 48);
    this.scene.add(this.flashLight);
  }

  public spawnTracer(start: THREE.Vector3, end: THREE.Vector3, color = '#fef08a') {
    const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
    const mat = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
    });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.085 });
  }

  public spawnImpactSparks(pos: THREE.Vector3, color = '#facc15', count = 5) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.9,
      });
      const mesh = new THREE.Mesh(this.puffGeo, mat);
      mesh.scale.setScalar(0.22);
      mesh.position.copy(pos);
      this.scene.add(mesh);
      this.puffs.push({
        mesh,
        vx: (Math.random() - 0.5) * 9,
        vy: Math.random() * 6 + 1,
        vz: (Math.random() - 0.5) * 9,
        life: 0.28,
        maxLife: 0.28,
        grow: 0.4,
      });
    }
  }

  public spawnTireSmoke(x: number, y: number, z: number) {
    const mat = new THREE.MeshBasicMaterial({
      color: '#e2e8f0',
      transparent: true,
      opacity: 0.42,
    });
    const mesh = new THREE.Mesh(this.puffGeo, mat);
    mesh.position.set(x, y + 0.2, z);
    mesh.scale.setScalar(0.5);
    this.scene.add(mesh);
    this.puffs.push({
      mesh,
      vx: (Math.random() - 0.5) * 1.8,
      vy: 1.1 + Math.random() * 0.9,
      vz: (Math.random() - 0.5) * 1.8,
      life: 0.55,
      maxLife: 0.55,
      grow: 2.2,
    });
  }

  public spawnSkidMark(x: number, z: number, rotY: number) {
    if (this.skids.length > 180) {
      const oldest = this.skids.shift()!;
      this.scene.remove(oldest.mesh);
      (oldest.mesh.material as THREE.Material).dispose();
    }
    const mat = new THREE.MeshBasicMaterial({
      color: '#090d16',
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.skidGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = rotY;
    mesh.position.set(x, 0.145, z);
    this.scene.add(mesh);
    this.skids.push({ mesh, life: 14 });
  }

  public spawnRocket(origin: THREE.Vector3, dir: THREE.Vector3, ownerId: string) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.1, 0.85, 8),
      new THREE.MeshStandardMaterial({ color: '#3f6212', metalness: 0.5 })
    );
    body.rotation.x = Math.PI / 2;
    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#fb923c' })
    );
    glow.position.set(0, 0, -0.48);
    g.add(body, glow);
    g.position.copy(origin);
    g.lookAt(origin.clone().add(dir));
    this.scene.add(g);

    this.rockets.push({
      mesh: g,
      pos: origin.clone(),
      vel: dir.clone().normalize().multiplyScalar(58),
      ownerId,
      life: 3.4,
    });
  }

  public spawnExplosion(pos: THREE.Vector3) {
    this.flashLight.position.copy(pos).add(new THREE.Vector3(0, 2.2, 0));
    this.flashLight.intensity = 18;
    this.flashLife = 0.35;

    const colors = ['#fef08a', '#fb923c', '#ef4444', '#334155'];
    for (let i = 0; i < 22; i++) {
      const col = colors[i % colors.length];
      const mat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.92,
      });
      const mesh = new THREE.Mesh(this.puffGeo, mat);
      mesh.position.copy(pos).add(
        new THREE.Vector3(
          (Math.random() - 0.5) * 2.2,
          Math.random() * 1.5,
          (Math.random() - 0.5) * 2.2
        )
      );
      mesh.scale.setScalar(1.2 + Math.random() * 1.4);
      this.scene.add(mesh);

      const isSmoke = col === '#334155';
      this.puffs.push({
        mesh,
        vx: (Math.random() - 0.5) * (isSmoke ? 9 : 18),
        vy: (isSmoke ? 5 : 9) + Math.random() * 8,
        vz: (Math.random() - 0.5) * (isSmoke ? 9 : 18),
        life: isSmoke ? 1.45 : 0.65,
        maxLife: isSmoke ? 1.45 : 0.65,
        grow: isSmoke ? 4.8 : 3.2,
      });
    }
  }

  public spawnCashDrop(x: number, z: number, y: number, amount: number) {
    const g = new THREE.Group();
    const stack = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.2, 0.28),
      new THREE.MeshStandardMaterial({
        color: '#22c55e',
        emissive: '#16a34a',
        emissiveIntensity: 0.9,
      })
    );
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.22, 0.3),
      new THREE.MeshBasicMaterial({ color: '#fef08a' })
    );
    g.add(stack, band);
    g.position.set(x, y + 0.35, z);
    this.scene.add(g);
    this.cashPickups.push({ mesh: g, x, z, amount, life: 35 });
  }

  public update(dt: number, elapsed: number) {
    if (this.flashLife > 0) {
      this.flashLife -= dt;
      this.flashLight.intensity = Math.max(0, (this.flashLife / 0.35) * 18);
    }

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.line);
        t.line.geometry.dispose();
        (t.line.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      }
    }

    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.puffs.splice(i, 1);
        continue;
      }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.vy -= 4.5 * dt;
      p.mesh.scale.addScalar(p.grow * dt);
      const mat = p.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, (p.life / p.maxLife) * 0.85);
    }

    for (let i = this.skids.length - 1; i >= 0; i--) {
      const s = this.skids[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        (s.mesh.material as THREE.Material).dispose();
        this.skids.splice(i, 1);
      } else if (s.life < 2) {
        (s.mesh.material as THREE.MeshBasicMaterial).opacity = (s.life / 2) * 0.55;
      }
    }

    for (let i = this.cashPickups.length - 1; i >= 0; i--) {
      const c = this.cashPickups[i];
      c.life -= dt;
      c.mesh.rotation.y = elapsed * 2.8;
      c.mesh.position.y += Math.sin(elapsed * 4 + i) * 0.003;
      if (c.life <= 0) {
        this.scene.remove(c.mesh);
        this.cashPickups.splice(i, 1);
      }
    }
  }
}
