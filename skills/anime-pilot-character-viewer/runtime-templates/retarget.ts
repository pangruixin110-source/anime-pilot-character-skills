import * as THREE from "three";

export interface BakedClip {
    duration: number;
    fps: number;
    frames: number;
    pelvisDelta: number[];
    rotDeltas: Record<string, number[]>;
}

export interface GaitBank {
    restPelvisY: number;
    clips: Record<string, BakedClip>;
}

export type ExpressionMode = "Default" | "Smile" | "Doya" | "Neko" | "Jito" | "Happy";

/** Exact parent-to-child humanoid mapping from anime-pilot skeleton -> Sandrone rig_D deform skeleton. */
const BONE_MAP: [string, string][] = [
    ["pelvis", "rootx"],
    ["spine_01", "spine_01x"],
    ["spine_02", "spine_02x"],
    ["spine_03", "spine_03x"],
    ["neck_01", "neckx"],
    ["Head", "headx"],
    ["clavicle_l", "shoulderl"],
    ["upperarm_l", "c_arm_twist_offsetl"],
    ["lowerarm_l", "forearm_stretchl"],
    ["hand_l", "handl"],
    ["clavicle_r", "shoulderr"],
    ["upperarm_r", "c_arm_twist_offsetr"],
    ["lowerarm_r", "forearm_stretchr"],
    ["hand_r", "handr"],
    ["thigh_l", "thigh_twistl"],
    ["calf_l", "leg_stretchl"],
    ["foot_l", "footl"],
    ["ball_l", "toes_01l"],
    ["thigh_r", "thigh_twistr"],
    ["calf_r", "leg_stretchr"],
    ["foot_r", "footr"],
    ["ball_r", "toes_01r"],
];

/** Pace table matching anime-pilot's 7 paces (Idle + 6 locomotion speeds). */
export const PACES: { clip: string; label: string; speed: number }[] = [
    { clip: "A-Pose", label: "A-Pose", speed: 0 },
    { clip: "Idle_Loop", label: "Idle", speed: 0 },
    { clip: "Stroll_Loop", label: "Stroll", speed: 1.45 },
    { clip: "Walk_Loop", label: "Walk", speed: 2.35 },
    { clip: "Trot_Loop", label: "Trot", speed: 3.30 },
    { clip: "Jog_Loop", label: "Jog", speed: 4.40 },
    { clip: "Run_Loop", label: "Run", speed: 5.80 },
    { clip: "Sprint_Loop", label: "Sprint", speed: 7.40 },
    { clip: "Jump_Loop", label: "Jump", speed: 2.50 },
    { clip: "Idle_Look", label: "Look", speed: 0 },
];

/**
 * World-space IK animation retargeter driving Sandrone's original rig_D deform skeleton
 * directly from anime-pilot's baked IK gait clips with smooth 0.30s cross-fades.
 */
export class AnimePilotRetargeter {
    private readonly root: THREE.Object3D;
    private readonly bank: GaitBank;
    private readonly bones = new Map<string, THREE.Bone>();
    private readonly restLocalPos = new Map<string, THREE.Vector3>();
    private readonly restLocalQuat = new Map<string, THREE.Quaternion>();
    private readonly restWorldQuat = new Map<string, THREE.Quaternion>();
    private readonly faceMeshes: THREE.Mesh[] = [];
    private readonly pelvisScale: number;

    private curClip = "Walk_Loop";
    private prevClip: string | null = null;
    private curTime = 0;
    private prevTime = 0;
    private blend = 1;
    private readonly blendDur = 0.45;

    expression: ExpressionMode = "Default";
    autoBlink = true;
    clockworkTick = true;
    private globalTime = 0;
    private blinkTimer = 1.9;
    private blinkPhase = -1;

    private readonly qA = new THREE.Quaternion();
    private readonly qB = new THREE.Quaternion();
    private readonly qCur = new THREE.Quaternion();
    private readonly qPrev = new THREE.Quaternion();
    private readonly qTarget = new THREE.Quaternion();
    private readonly qParent = new THREE.Quaternion();
    private readonly pCur = new THREE.Vector3();
    private readonly pPrev = new THREE.Vector3();
    private readonly vScale = new THREE.Vector3();

    constructor(root: THREE.Object3D, bank: GaitBank) {
        this.root = root;
        this.bank = bank;
        root.updateMatrixWorld(true);

        root.traverse((o) => {
            if (o instanceof THREE.Bone) {
                const k = o.name.replace(/\./g, "");
                this.bones.set(k, o);
                this.restLocalPos.set(k, o.position.clone());
                this.restLocalQuat.set(k, o.quaternion.clone());
                this.restWorldQuat.set(k, o.getWorldQuaternion(new THREE.Quaternion()));
            }
            if (o instanceof THREE.Mesh && o.morphTargetDictionary && o.morphTargetInfluences) {
                this.faceMeshes.push(o);
            }
        });

        const pel = this.bones.get("rootx");
        const pelY = pel ? pel.getWorldPosition(new THREE.Vector3()).y : 0.96;
        this.pelvisScale = pelY / Math.max(bank.restPelvisY, 0.5);
    }

    private static readonly LOCO_CLIPS = new Set([
        "Stroll_Loop", "Walk_Loop", "Trot_Loop", "Jog_Loop", "Run_Loop", "Sprint_Loop",
    ]);

    setClip(name: string, immediate = false): void {
        if (name === this.curClip && !immediate) return;
        if (immediate || name === "A-Pose") {
            this.prevClip = null;
            this.curClip = name;
            this.curTime = 0;
            this.blend = 1;
            if (name === "A-Pose") this.resetRestPose();
        } else {
            const oldClipName = this.curClip;
            const oldClip = this.bank.clips[oldClipName];
            const newClip = this.bank.clips[name];
            this.prevClip = oldClipName === "A-Pose" ? null : oldClipName;
            this.prevTime = this.curTime;
            this.curClip = name;
            // Phase-lock stride cycle when transitioning between locomotion speeds for seamless footfalls!
            if (
                oldClip && newClip &&
                AnimePilotRetargeter.LOCO_CLIPS.has(oldClipName) &&
                AnimePilotRetargeter.LOCO_CLIPS.has(name)
            ) {
                const phase = (((this.prevTime % oldClip.duration) + oldClip.duration) % oldClip.duration) / oldClip.duration;
                this.curTime = phase * newClip.duration;
            } else {
                this.curTime = 0;
            }
            this.blend = this.prevClip ? 0 : 1;
        }
    }

    get clipName(): string { return this.curClip; }

    get currentSpeed(): number {
        return PACES.find((p) => p.clip === this.curClip)?.speed ?? 0;
    }

    resetRestPose(): void {
        for (const [k, b] of this.bones.entries()) {
            const p = this.restLocalPos.get(k);
            const q = this.restLocalQuat.get(k);
            if (p) b.position.copy(p);
            if (q) b.quaternion.copy(q);
        }
        this.root.updateMatrixWorld(true);
    }

    private samplePelvis(clip: BakedClip, time: number, out: THREE.Vector3): THREE.Vector3 {
        const u = (((time % clip.duration) + clip.duration) % clip.duration) / clip.duration * clip.frames;
        const i0 = Math.floor(u) % clip.frames;
        const i1 = (i0 + 1) % (clip.frames + 1);
        const f = u - Math.floor(u);
        const a = clip.pelvisDelta;
        out.set(
            (a[i0 * 3] * (1 - f) + a[i1 * 3] * f) * this.pelvisScale,
            (a[i0 * 3 + 1] * (1 - f) + a[i1 * 3 + 1] * f) * this.pelvisScale,
            (a[i0 * 3 + 2] * (1 - f) + a[i1 * 3 + 2] * f) * this.pelvisScale,
        );
        return out;
    }

    private sampleRot(clip: BakedClip, srcBone: string, time: number, out: THREE.Quaternion): THREE.Quaternion {
        const arr = clip.rotDeltas[srcBone];
        if (!arr) return out.identity();
        const u = (((time % clip.duration) + clip.duration) % clip.duration) / clip.duration * clip.frames;
        const i0 = Math.floor(u) % clip.frames;
        const i1 = (i0 + 1) % (clip.frames + 1);
        const f = u - Math.floor(u);
        this.qA.set(arr[i0 * 4], arr[i0 * 4 + 1], arr[i0 * 4 + 2], arr[i0 * 4 + 3]);
        this.qB.set(arr[i1 * 4], arr[i1 * 4 + 1], arr[i1 * 4 + 2], arr[i1 * 4 + 3]);
        return out.copy(this.qA).slerp(this.qB, f).normalize();
    }

    private updateExpressions(dt: number): void {
        let blink = 0;
        if (this.autoBlink && this.curClip !== "A-Pose") {
            if (this.blinkPhase >= 0) {
                this.blinkPhase += dt;
                const shut = 0.075, hold = 0.06, open = 0.14;
                if (this.blinkPhase < shut) blink = this.blinkPhase / shut;
                else if (this.blinkPhase < shut + hold) blink = 1;
                else if (this.blinkPhase < shut + hold + open) blink = 1 - (this.blinkPhase - shut - hold) / open;
                else {
                    this.blinkPhase = -1;
                    this.blinkTimer = 2.0 + 1.9 * (0.5 + 0.5 * Math.sin(this.globalTime * 6.3));
                }
                blink = blink * blink * (3 - 2 * blink);
            } else {
                this.blinkTimer -= dt;
                if (this.blinkTimer <= 0) this.blinkPhase = 0;
            }
        }

        const smoothK = dt > 0 ? 1 - Math.exp(-11 * dt) : 1;
        for (const m of this.faceMeshes) {
            const dict = m.morphTargetDictionary!;
            const inf = m.morphTargetInfluences!;
            const targets = new Float32Array(inf.length);
            const setT = (k: string, v: number) => { const idx = dict[k]; if (idx !== undefined) targets[idx] = v; };

            if (this.expression === "Smile") setT("Mouth_Smile01", 0.88);
            else if (this.expression === "Doya") { setT("Mouth_Doya01", 0.95); setT("Eye_WinkB_R", 0.35); }
            else if (this.expression === "Neko") { setT("Mouth_Neko01", 1.0); setT("Eye_WUp", 0.45); }
            else if (this.expression === "Jito") { setT("Eye_Jito", 0.9); setT("Mouth_Line01", 0.7); }
            else if (this.expression === "Happy") { setT("Mouth_A01", 0.72); setT("Eye_WinkC_L", 0.85); setT("Eye_WinkC_R", 0.85); }

            for (let i = 0; i < inf.length; i++) {
                inf[i] += (targets[i] - inf[i]) * smoothK;
            }

            if (blink > 0.001 && this.expression !== "Happy") {
                const lIdx = dict["Eye_WinkA_L"];
                const rIdx = dict["Eye_WinkA_R"];
                if (lIdx !== undefined) inf[lIdx] = Math.max(inf[lIdx], blink);
                if (rIdx !== undefined) inf[rIdx] = Math.max(inf[rIdx], blink);
            }
        }
    }

    update(dt: number, forcedTime?: number): void {
        if (forcedTime !== undefined) {
            this.curTime = forcedTime;
            this.globalTime = forcedTime;
            this.blend = 1;
            this.prevClip = null;
        } else {
            this.curTime += dt;
            this.prevTime += dt;
            this.globalTime += dt;
            if (this.blend < 1) {
                this.blend = Math.min(1, this.blend + dt / this.blendDur);
                if (this.blend >= 1) this.prevClip = null;
            }
        }

        // Reset core driven bones to rest before applying world-space retargeted pose
        for (const [, dstName] of BONE_MAP) {
            const b = this.bones.get(dstName);
            const p = this.restLocalPos.get(dstName);
            const q = this.restLocalQuat.get(dstName);
            if (b && p) b.position.copy(p);
            if (b && q) b.quaternion.copy(q);
        }

        const cNow = this.bank.clips[this.curClip];
        const cPrev = this.prevClip ? this.bank.clips[this.prevClip] : null;

        if (cNow) {
            const alpha = this.blend * this.blend * (3 - 2 * this.blend);
            // 1. Pelvis world displacement (keeps soles grounded!)
            this.samplePelvis(cNow, this.curTime, this.pCur);
            if (cPrev && this.blend < 1) {
                this.samplePelvis(cPrev, this.prevTime, this.pPrev);
                this.pCur.lerpVectors(this.pPrev, this.pCur, alpha);
            }
            const pelBone = this.bones.get("rootx");
            if (pelBone && pelBone.parent) {
                pelBone.parent.updateMatrixWorld(true);
                const invP = pelBone.parent.getWorldQuaternion(this.qParent).invert();
                const sc = pelBone.parent.getWorldScale(this.vScale).x || 1;
                pelBone.position.copy(this.restLocalPos.get("rootx")!).add(
                    this.pCur.clone().applyQuaternion(invP).divideScalar(sc),
                );
            }

            // 2. Apply world-space delta quaternions strictly parent -> child
            for (const [srcName, dstName] of BONE_MAP) {
                const bone = this.bones.get(dstName);
                const restW = this.restWorldQuat.get(dstName);
                if (!bone || !bone.parent || !restW) continue;

                this.sampleRot(cNow, srcName, this.curTime, this.qCur);
                if (cPrev && this.blend < 1) {
                    this.sampleRot(cPrev, srcName, this.prevTime, this.qPrev);
                    this.qCur.copy(this.qPrev).slerp(this.qCur, alpha).normalize();
                }

                // Target world orientation = deltaWorld * restWorld
                this.qTarget.copy(this.qCur).multiply(restW);
                bone.parent.updateMatrixWorld(true);
                bone.parent.getWorldQuaternion(this.qParent).invert();
                bone.quaternion.copy(this.qParent.multiply(this.qTarget));
                bone.updateMatrixWorld(true);
            }
        }

        // Gentle clockwork tick on Sandrone's back winding key
        const keyBone = this.bones.get("Bone_AccessoriesKeyB02_M");
        if (keyBone) {
            const baseQ = this.restLocalQuat.get("Bone_AccessoriesKeyB02_M")!;
            if (this.clockworkTick && this.curClip !== "A-Pose") {
                const step = Math.floor(this.globalTime * 1.4) + Math.pow(Math.min(1, ((this.globalTime * 1.4) % 1) / 0.22), 2);
                keyBone.quaternion.copy(baseQ).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), step * (Math.PI / 6)));
            } else {
                keyBone.quaternion.copy(baseQ);
            }
        }

        this.root.updateMatrixWorld(true);
        this.updateExpressions(dt);
    }
}
