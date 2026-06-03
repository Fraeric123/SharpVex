import * as THREE from "./libs/three.module.js";
import { GLTFLoader } from "./libs/GLTFLoader.js";
import { RGBELoader } from "./libs/RGBELoader.js";
import { clone } from "./libs/SkeletonUtils.js";

export const Enum = {
    AssetLoadingMode: { OnStartup: 0, DynamicLoading: 1 }
}

export class Vec3 {
    constructor(x, y, z) {
        this.x = x;
        this.y = y;
        this.z = z;
    }

    interpolateTo(vec, p) {
        const xt = this.x + (vec.x - this.x) * p;
        const yt = this.y + (vec.y - this.y) * p;
        const zt = this.z + (vec.z - this.z) * p;
        return new Vec3(xt, yt, zt);
    }

    multiplyScalar(scalar) {
        return new Vec3(this.x * scalar, this.y * scalar, this.z * scalar);
    }

    set(x, y, z) {
        this.x = x;
        this.y = y;
        this.z = z;
    }
}

export class AABB {
    constructor(x0, y0, z0, x1, y1, z1) {
        this.epsilon = 0.001;
        this.x0 = x0;
        this.y0 = y0;
        this.z0 = z0;
        this.x1 = x1;
        this.y1 = y1;
        this.z1 = z1;
    }

    toThreeBox3(targetBox3 = new THREE.Box3()) {
        targetBox3.min.set(this.x0, this.y0, this.z0);
        targetBox3.max.set(this.x1, this.y1, this.z1);
        return targetBox3;
    }

    set(x0, y0, z0, x1, y1, z1) {
        this.x0 = x0;
        this.y0 = y0;
        this.z0 = z0;
        this.x1 = x1;
        this.y1 = y1;
        this.z1 = z1;
    }

    expand(xa, ya, za) {
        let _x0 = this.x0;
        let _y0 = this.y0;
        let _z0 = this.z0;
        let _x1 = this.x1;
        let _y1 = this.y1;
        let _z1 = this.z1;

        if (xa < 0.0) _x0 += xa;
        if (xa > 0.0) _x1 += xa;
        if (ya < 0.0) _y0 += ya;
        if (ya > 0.0) _y1 += ya;
        if (za < 0.0) _z0 += za;
        if (za > 0.0) _z1 += za;

        return new AABB(_x0, _y0, _z0, _x1, _y1, _z1);
    }

    grow(xa, ya, za) {
        return new AABB(
            this.x0 - xa, this.y0 - ya, this.z0 - za,
            this.x1 + xa, this.y1 + ya, this.z1 + za
        );
    }

    cloneMove(xa, ya, za) {
        return new AABB(this.x0 + xa, this.y0 + ya, this.z0 + za, this.x1 + xa, this.y1 + ya, this.z1 + za);
    }

    clipXCollide(c, xa) {
        if (c.y1 <= this.y0 || c.y0 >= this.y1) return xa;
        if (c.z1 <= this.z0 || c.z0 >= this.z1) return xa;

        if (xa > 0.0 && c.x1 <= this.x0) {
            let max = this.x0 - c.x1 - this.epsilon;
            if (max < xa) xa = max;
        }
        if (xa < 0.0 && c.x0 >= this.x1) {
            let max = this.x1 - c.x0 + this.epsilon;
            if (max > xa) xa = max;
        }
        return xa;
    }

    clipYCollide(c, ya) {
        if (c.x1 <= this.x0 || c.x0 >= this.x1) return ya;
        if (c.z1 <= this.z0 || c.z0 >= this.z1) return ya;

        if (ya > 0.0 && c.y1 <= this.y0) {
            let max = this.y0 - c.y1 - this.epsilon;
            if (max < ya) ya = max;
        }
        if (ya < 0.0 && c.y0 >= this.y1) {
            let max = this.y1 - c.y0 + this.epsilon;
            if (max > ya) ya = max;
        }
        return ya;
    }

    clipZCollide(c, za) {
        if (c.x1 <= this.x0 || c.x0 >= this.x1) return za;
        if (c.y1 <= this.y0 || c.y0 >= this.y1) return za;

        if (za > 0.0 && c.z1 <= this.z0) {
            let max = this.z0 - c.z1 - this.epsilon;
            if (max < za) za = max;
        }
        if (za < 0.0 && c.z0 >= this.z1) {
            let max = this.z1 - c.z0 + this.epsilon;
            if (max > za) za = max;
        }
        return za;
    }

    intersects(c) {
        if (c.x1 <= this.x0 || c.x0 >= this.x1) return false;
        if (c.y1 <= this.y0 || c.y0 >= this.y1) return false;
        return !(c.z1 <= this.z0) && !(c.z0 >= this.z1);
    }

    move(xa, ya, za) {
        this.x0 += xa;
        this.y0 += ya;
        this.z0 += za;
        this.x1 += xa;
        this.y1 += ya;
        this.z1 += za;
    }
}

export class Entity {
    constructor() {
        this.map = null;
        this.scene = null;
        this.position = new Vec3(0, 0, 0);
        this.rotation = new Vec3(0, 0, 0);
        this.scale = new Vec3(1, 1, 1);
        this.collisionScale = new Vec3(1, 1, 1);

        this.onGround = false;

        this.aabb = new AABB(-0.5, -0.5, -0.5, 0.5, 0.5, 0.5);
        this.group = new THREE.Group();
        this.isStatic = false;

        this._threeBox3 = new THREE.Box3();
        this.debugHelper = new THREE.Box3Helper(this._threeBox3, 0x00ff00);
    }

    setPosition(x, y, z) {
        this.position.set(x, y, z);
        this.aabb = new AABB(x - this.scale.x * 0.5, y - this.scale.y * 0.5, z - this.scale.z * 0.5, x + this.scale.x * 0.5, y + this.scale.y * 0.5, z + this.scale.z * 0.5);
    }

    setCollisionBox(x, y, z) {
        this.collisionScale.set(x, y, z);
        this.aabb = new AABB(
            this.position.x - x * 0.5, this.position.y - y * 0.5, this.position.z - z * 0.5,
            this.position.x + x * 0.5, this.position.y + y * 0.5, this.position.z + z * 0.5
        );
    }

    setRotation(x, y, z) {
        this.rotation.set(x, y, z);
    }

    add(map, scene, camera) {
        this.map = map;
        this.scene = scene;
        scene.add(this.group);
        scene.add(this.debugHelper);
    }

    remove() {
        if (this.scene) {
            this.scene.remove(this.group);
            this.scene.remove(this.debugHelper);
        }
        this.map = null;
        this.scene = null;
    }

    addToGroup(object) {
        this.group.add(object);
    }

    isCollidingWith(other) {
        const detectionZone = this.aabb.grow(0.2, 0.2, 0.2);
        return detectionZone.intersects(other.aabb);
    }

    move(xa, ya, za) {
        let xaOrg = xa;
        let yaOrg = ya;
        let zaOrg = za;

        if (this.map) {
            for (let entity of this.map.entities) {
                if (entity === this) continue;

                let oldXa = xa;
                let oldZa = za;

                xa = entity.aabb.clipXCollide(this.aabb, xa);
                ya = entity.aabb.clipYCollide(this.aabb, ya);
                za = entity.aabb.clipZCollide(this.aabb, za);

                if (!entity.isStatic) {
                    let pushX = oldXa - xa;
                    let pushZ = oldZa - za;

                    if (Math.abs(pushX) > 0.001 || Math.abs(pushZ) > 0.001) {
                        entity.move(pushX, 0, pushZ);
                    }
                }
            }
        }

        this.aabb.move(xa, ya, za);

        this.position.x += xa;
        this.position.y += ya;
        this.position.z += za;

        this.onGround = (yaOrg !== ya && yaOrg < 0.0);

        return {
            xCollided: xaOrg !== xa,
            yCollided: yaOrg !== ya,
            zCollided: zaOrg !== za
        };
    }

    tick(dt) { }

    render(renderer, dt, scene, camera) {
        this.group.position.set(this.position.x, this.position.y, this.position.z);
        this.group.rotation.set(this.rotation.x, this.rotation.y, this.rotation.z);
        this.group.scale.set(this.scale.x, this.scale.y, this.scale.z);
        this.aabb.toThreeBox3(this._threeBox3);
    }
}

export class Box extends Entity {
    constructor(color = 0x00ff00) {
        super();
        this.isStatic = true;
        this.gravity = 0.0;
        this.geo = new THREE.BoxGeometry(1, 1, 1);
        this.mat = new THREE.MeshStandardMaterial({ color: color });
        super.addToGroup(new THREE.Mesh(this.geo, this.mat));
    }

    setTexture(texture, u = 10, v = 10) {
        const clonedTexture = texture.clone();
        this.mat.map = clonedTexture;
        this.mat.map.wrapS = THREE.RepeatWrapping;
        this.mat.map.wrapT = THREE.RepeatWrapping;
        this.mat.map.repeat.set(u, v);
        this.mat.needsUpdate = true;
    }

    setPosition(x, y, z) {
        super.setPosition(x, y, z);
    }

    setScale(x, y, z) {
        this.scale.set(x, y, z);
        this.setCollisionBox(x, y, z);
    }

    setModelScale(x, y, z) {
        this.group.scale.set(x, y, z);
    }

    setCollisionBox(x, y, z) {
        super.setCollisionBox(x, y, z);
    }

    setRoughness(value) { this.mat.roughness = value; }
    setMetalness(value) { this.mat.metalness = value; }
    setColor(color) { this.mat.color.set(color); }

    tick(dt) {
        if (this.gravity > 0.0 && !this.onGround && !this.isStatic) {
            this.move(0, -this.gravity * dt, 0);
        }
    }
}

export class Model extends Entity {
    constructor(model = null, color = 0x00ff00) {
        super();
        this.isStatic = true;
        this.gravity = 0.0;
        this.model = model;
        this.onTick = (dt) => { };
    }

    add(map, scene, camera) {
        super.add(map, scene, camera);
        if (this.model) {
            const cloned = clone(this.model.scene);
            this.group.add(cloned);
        } else {
            const geo = new THREE.BoxGeometry(1, 1, 1);
            const mat = new THREE.MeshStandardMaterial({ color: color });
            super.addToGroup(new THREE.Mesh(geo, mat));
        }
    }

    setPosition(x, y, z) {
        super.setPosition(x, y, z);
    }

    setScale(x, y, z) {
        this.scale.set(x, y, z);
        this.collisionScale.set(x, y, z);
    }

    setModelScale(x, y, z) {
        this.scale.set(x, y, z);
    }

    setCollisionBox(x, y, z) {
        super.setCollisionBox(x, y, z);
    }

    setModel(model) {
        this.model = model;
        this.group.clear();
        if (this.model) {
            const cloned = clone(this.model.scene);
            this.group.add(cloned);
        } else {
            const geo = new THREE.BoxGeometry(1, 1, 1);
            const mat = new THREE.MeshStandardMaterial({ color: 0x00ff00 });
            super.addToGroup(new THREE.Mesh(geo, mat));
        }
    }

    setRoughness(value) { if (this.mat) this.mat.roughness = value; }
    setMetalness(value) { if (this.mat) this.mat.metalness = value; }
    setColor(color) { if (this.mat) this.mat.color.set(color); }

    tick(dt) {
        this.onTick(dt);
        if (this.gravity > 0.0 && !this.onGround && !this.isStatic) {
            this.move(0, -this.gravity * dt, 0);
        }
    }
}

export class Player extends Entity {
    constructor() {
        super();

        this.geo = new THREE.BoxGeometry(0.6, 1.8, 0.6);
        this.mat = new THREE.MeshStandardMaterial({ color: 0xff0000, visible: false });
        super.addToGroup(new THREE.Mesh(this.geo, this.mat));

        this.aabb = new AABB(-0.3, 0.0, -0.3, 0.3, 1.8, 0.3);

        this.debugHelper.material.color.setHex(0xff0000);

        this.speed = 7;

        this.gravity = 20.0;
        this.jumpSpeed = 7.0;

        this.eyeHeight = 1.6;

        this.xd = 0.0;
        this.yd = 0.0;
        this.zd = 0.0;

        this.pitch = 0.0;
        this.yRot = 0.0;

        this.keys = { forward: false, backward: false, left: false, right: false, space: false };

        this._initEventListeners();
    }

    setPosition(x, y, z) {
        this.position.set(x, y, z);
        this.aabb = new AABB(x - 0.3, y, z - 0.3, x + 0.3, y + 1.8, z + 0.3);
    }

    tick(dt) {
        let ix = 0;
        let iz = 0;

        if (this.keys.left) ix += 1;
        if (this.keys.right) ix -= 1;
        if (this.keys.forward) iz += 1;
        if (this.keys.backward) iz -= 1;

        const len = Math.hypot(ix, iz);
        if (len > 0) {
            ix /= len;
            iz /= len;
        }

        const yaw = this.yRot * Math.PI / 180;
        const sin = Math.sin(yaw);
        const cos = Math.cos(yaw);

        const wishX = ix * cos - iz * sin;
        const wishZ = iz * cos + ix * sin;

        const accel = this.speed * 20;

        this.xd += wishX * accel * dt;
        this.zd += wishZ * accel * dt;

        this.yd -= this.gravity * dt;
        if (this.yd < -50) this.yd = -50;

        if (this.keys.space && this.onGround) {
            this.yd = this.jumpSpeed;
        }

        const maxSpeed = this.speed;

        const flat = Math.hypot(this.xd, this.zd);
        if (flat > maxSpeed) {
            const k = maxSpeed / flat;
            this.xd *= k;
            this.zd *= k;
        }

        const res = this.move(
            this.xd * dt,
            this.yd * dt,
            this.zd * dt
        );

        const friction = this.onGround ? 0.80 : 0.95;

        this.xd *= friction;
        this.zd *= friction;

        if (this.onGround) {
            if (Math.abs(this.xd) < 0.02) this.xd = 0;
            if (Math.abs(this.zd) < 0.02) this.zd = 0;
        }

        if (res.yCollided && this.yd < 0) {
            this.yd = 0;
        }

        this.aabb.set(
            this.position.x - 0.3, this.position.y, this.position.z - 0.3,
            this.position.x + 0.3, this.position.y + 1.8, this.position.z + 0.3
        );
    }

    render(renderer, dt, scene, camera) {
        this.group.position.set(this.position.x, this.position.y, this.position.z);

        camera.position.set(this.position.x, this.position.y + this.eyeHeight, this.position.z);

        const yawRad = -this.yRot * (Math.PI / 180);

        const target = new THREE.Vector3(
            camera.position.x + Math.sin(yawRad) * Math.cos(this.pitch),
            camera.position.y + Math.sin(this.pitch),
            camera.position.z + Math.cos(yawRad) * Math.cos(this.pitch)
        );
        camera.lookAt(target);
        this.aabb.toThreeBox3(this._threeBox3);
    }

    _initEventListeners() {
        window.addEventListener("keydown", (e) => this._handleKey(e.code, true));
        window.addEventListener("keyup", (e) => this._handleKey(e.code, false));
        window.addEventListener("mousemove", (e) => this._handleMouseMove(e));

        window.addEventListener("click", () => {
            if (this.map?.engine?.renderer) {
                this.map.engine.renderer.domElement.requestPointerLock();
            }
        });
    }

    _handleKey(code, isPressed) {
        switch (code) {
            case "KeyW": case "ArrowUp": this.keys.forward = isPressed; break;
            case "KeyS": case "ArrowDown": this.keys.backward = isPressed; break;
            case "KeyA": case "ArrowLeft": this.keys.left = isPressed; break;
            case "KeyD": case "ArrowRight": this.keys.right = isPressed; break;
            case "Space": this.keys.space = isPressed; break;
        }
    }

    _handleMouseMove(e) {
        if (document.pointerLockElement === null) return;

        const sensitivity = 0.15;

        this.yRot += e.movementX * sensitivity;

        this.pitch -= e.movementY * (sensitivity * Math.PI / 180);

        const maxPitch = Math.PI / 2 - 0.05;
        if (this.pitch > maxPitch) this.pitch = maxPitch;
        if (this.pitch < -maxPitch) this.pitch = -maxPitch;
    }
}

export class gameMap {
    constructor() {
        this.engine = null;
        this.scene = new THREE.Scene();

        this.camera = new THREE.PerspectiveCamera(90, window.innerWidth / window.innerHeight, 0.1, 1000);
        this.camera.position.set(4, 5, 8);
        this.camera.lookAt(4, 0, 0);

        this.entities = [];
    }

    add(engine) {
        this.engine = engine;
    }

    addEntity(entity) {
        this.entities.push(entity);
        entity.add(this, this.scene, this.camera);
    }

    removeEntity(entity) {
        const index = this.entities.indexOf(entity);
        if (index !== -1) {
            this.entities.splice(index, 1);
            entity.remove();
        }
    }

    setSkybox(hdr) {
        hdr.mapping = THREE.EquirectangularReflectionMapping;
        const rt = new THREE.WebGLCubeRenderTarget(hdr.image.height);
        rt.fromEquirectangularTexture(this.engine.renderer, hdr);
        this.scene.background = rt.texture;
    }

    spawnOranges(count) {
        const orangeModel = this.engine.getAssetData("model");

        // Rozsah, kde se mohou pomeranče objevit (naše podlaha má 100x100)
        // Generujeme je v okruhu od -20 do +20 od středu, aby nebyly moc daleko
        const minX = -20, maxX = 20;
        const minZ = -20, maxZ = 20;
        const spawnHeight = 5; // Výška, ze které spadnou na zem

        for (let i = 0; i < count; i++) {
            // Náhodná pozice X a Z
            const randX = minX + Math.random() * (maxX - minX);
            const randZ = minZ + Math.random() * (maxZ - minZ);

            // Vytvoření nové instance modelu pomeranče
            let orange = new Model(orangeModel, 0xff8800);
            orange.setPosition(randX, spawnHeight, randZ);
            orange.setCollisionBox(0.3, 0.3, 0.3);
            orange.setModelScale(0.002, 0.002, 0.002);
            orange.isStatic = false;
            orange.gravity = 9.8;

            // Stavové proměnné pro cool efekt sběru
            orange.isCollected = false;
            orange.collectTimer = 0;
            orange.maxCollectTime = 0.4;
            orange.particles = null;

            // Logika pro každý konkrétní pomeranč
            orange.onTick = (dt) => {
                if (!orange.isCollected) {
                    orange.rotation.y += 1.7 * dt;

                    if (orange.isCollidingWith(this.player)) {
                        orange.isCollected = true;
                        orange.isStatic = true;
                        orange.gravity = 0;

                        console.log(`Mňam! Sebrán pomeranč číslo ${i + 1}`);

                        // --- ČÁSTICOVÝ EFEKT ---
                        const particleCount = 15;
                        const geometry = new THREE.BufferGeometry();
                        const positions = [];
                        const velocities = [];

                        for (let p = 0; p < particleCount; p++) {
                            positions.push(orange.position.x, orange.position.y, orange.position.z);
                            velocities.push(
                                (Math.random() - 0.5) * 4,
                                (Math.random() * 4) + 2,
                                (Math.random() - 0.5) * 4
                            );
                        }

                        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
                        const material = new THREE.PointsMaterial({
                            color: 0xff6600,
                            size: 0.15,
                            transparent: true,
                            blending: THREE.AdditiveBlending
                        });

                        orange.particles = new THREE.Points(geometry, material);
                        orange.particles.userData = { velocities: velocities };
                        this.scene.add(orange.particles);
                    }
                } else {
                    // Animace mizení a exploze částic
                    orange.collectTimer += dt;
                    const progress = orange.collectTimer / orange.maxCollectTime;

                    if (progress >= 1.0) {
                        if (orange.particles) {
                            this.scene.remove(orange.particles);
                            orange.particles.geometry.dispose();
                            orange.particles.material.dispose();
                        }
                        this.removeEntity(orange);
                        return;
                    }

                    orange.position.y += 6 * dt * (1 - progress);
                    orange.rotation.y += 15 * dt;

                    const currentScale = 0.002 * (1 - progress);
                    orange.group.scale.set(currentScale, currentScale, currentScale);

                    if (orange.particles) {
                        const posAttr = orange.particles.geometry.attributes.position;
                        const vels = orange.particles.userData.velocities;

                        for (let p = 0; p < posAttr.count; p++) {
                            let x = posAttr.getX(p) + vels[p * 3] * dt;
                            let y = posAttr.getY(p) + vels[p * 3 + 1] * dt;
                            let z = posAttr.getZ(p) + vels[p * 3 + 2] * dt;
                            vels[p * 3 + 1] -= 9.8 * dt;
                            posAttr.setXYZ(p, x, y, z);
                        }
                        posAttr.needsUpdate = true;
                        orange.particles.material.opacity = 1 - progress;
                    }
                }
            };

            // Přidání do mapy
            this.addEntity(orange);
        }
    }

    init() {
        const ambientLight = new THREE.AmbientLight(0xffffff, 5);
        const dirLight = new THREE.DirectionalLight(0xffffff, 7);

        dirLight.position.set(20, 40, 20);

        this.scene.add(ambientLight);
        this.scene.add(dirLight);

        this.player = new Player();
        this.player.setPosition(5, 0, 0);
        this.addEntity(this.player);

        let floorTile = new Box(0x444444);
        floorTile.setPosition(0, -0.5, 0);
        floorTile.setScale(100, 1, 100);
        floorTile.setTexture(this.engine.getAssetData("texture"));
        floorTile.setRoughness(0.4);
        floorTile.setMetalness(0.1);
        this.addEntity(floorTile);

        let wallBlock = new Box(0x00aa66);
        wallBlock.setPosition(0, 1.5, 0);
        wallBlock.setScale(1, 3, 1);
        wallBlock.setTexture(this.engine.getAssetData("texture"), 1, 3);
        wallBlock.setRoughness(0.4);
        wallBlock.setMetalness(0.1);
        wallBlock.isStatic = false;
        wallBlock.gravity = 9.8;
        this.addEntity(wallBlock);

        this.spawnOranges(100);

        this.setSkybox(this.engine.getAssetData("hdr"));
    }

    tick(dt) {
        for (let entity of this.entities) {
            entity.tick(dt);
        }
    }

    render(renderer, dt) {
        for (let entity of this.entities) {
            entity.render(renderer, dt, this.scene, this.camera);
        }
        renderer.render(this.scene, this.camera);
    }
}

export class Asset {
    constructor(id, path, type) {
        this.id = id;
        this.path = path;
        this.type = type;
        this.data = null;
    }
}

export class AssetLoader {
    constructor(engine) {
        this.engine = engine;
        this.textureLoader = new THREE.TextureLoader();
        this.audioLoader = new THREE.AudioLoader();
        this.modelLoader = new GLTFLoader();
        this.RGBELoader = new RGBELoader();
    }

    load(asset) {
        console.log(`Loading asset: ${asset.id} (${asset.path}) (type: ${asset.type})`);
        return new Promise((resolve, reject) => {
            switch (asset.type) {
                case "texture":
                    const texture = this.textureLoader.load(asset.path, resolve);
                    asset.data = texture;
                    console.log(`Texture loaded: ${asset.id} (${asset.path})`);
                    break;
                case "audio":
                    const sound = this.audioLoader.load(asset.path, resolve);
                    asset.data = sound;
                    console.log(`Sound loaded: ${asset.id} (${asset.path})`)
                case "model":
                    const loader = this.modelLoader;
                    loader.load(asset.path, (gltf) => {
                        asset.data = gltf;
                        console.log(`Model loaded: ${asset.id} (${asset.path})`);
                        resolve();
                    }, undefined, reject);
                    break;
                case "hdr":
                    const hdrLoader = this.RGBELoader;
                    hdrLoader.load(asset.path, (texture) => {
                        asset.data = texture;
                        console.log(`HDR loaded: ${asset.id} (${asset.path})`);
                        resolve();
                    }, undefined, reject);
                    break;
            }
        });
    }

    loadAll() {
        return Promise.all(this.engine.assets.map(asset => this.load(asset)));
    }
}

export class Engine {
    constructor() {
        this.maps = new Map();
        this.currentMap = null;
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.assets = [];
        this.assetLoader = new AssetLoader(this);

        this.lastTime = 0;
    }

    addMap(key, map) {
        map.add(this);
        this.maps.set(key, map);
        if (!this.currentMap) this.currentMap = map;
    }

    addAsset(id, path, type) {
        const asset = new Asset(id, path, type);
        this.assets.push(asset);
        return asset;
    }

    getAsset(id) {
        return this.assets.find(asset => asset.id === id);
    }

    getAssetData(id) {
        const asset = this.getAsset(id);
        return asset ? asset.data : null;
    }

    tick(dt) {
        if (this.currentMap) this.currentMap.tick(dt);
    }

    render(dt) {
        if (this.currentMap) this.currentMap.render(this.renderer, dt);
    }

    loop(time) {
        let dt = (time - this.lastTime) / 1000;
        if (dt > 0.1) dt = 0.1;
        this.lastTime = time;

        this.tick(dt);
        this.render(dt);

        requestAnimationFrame((time) => this.loop(time));
    }

    init() {
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setClearColor(0x1a1a1a);
        document.body.appendChild(this.renderer.domElement);

        this.assetLoader.loadAll().then(() => {
            if (this.currentMap) this.currentMap.init();
            this.loop(0);
        });
    }
}

const engine = new Engine();
const mainMap = new gameMap();
engine.addMap("test_level", mainMap);
engine.addAsset("texture", "../assets/texture.png", "texture");
engine.addAsset("hdr", "../assets/hdr/environment.hdr", "hdr");
engine.addAsset("model", "../assets/glb/orange.glb", "model");
engine.init();
