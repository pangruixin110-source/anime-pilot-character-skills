import {
  createInteraction,
  bindNodes,
  createIK,
  poseTrack,
  reachShoe,
} from "../../anime-pilot-action-ik/runtime-templates/actions.mjs";
import {
  surface,
  bindCloth,
  capsule,
} from "../../anime-pilot-cloth-contact/runtime-templates/cloth.mjs";
import { createAudit } from "../../anime-pilot-qa/runtime-templates/contact.mjs";

// Inputs are scene objects or names in the supplied actor, never global names.
export function attach({
  actor,
  arms,
  joints = [],
  poses,
  garment,
  pin,
  bed,
  pairs = [],
  auditMeshes = {},
  extraColliders = [],
  onPose,
}) {
  const timeline = createInteraction();

  const chains = arms.map((spec) => {
    const nodes = bindNodes(actor, spec.bones);
    return {
      spec,
      nodes,
      ik: createIK({ ...nodes, radius: spec.radius }),
      proxy: capsule(nodes.elbow, nodes.hand, spec.radius),
    };
  });
  const driven = [
    ...new Set([
      ...joints,
      ...chains.flatMap(({ nodes }) => [nodes.upper, nodes.elbow]),
    ]),
  ];
  const track = poseTrack(actor, driven, poses);
  const support = surface(bed.frame, bed);
  const cloth = bindCloth(garment, { pin });
  const audit = createAudit({ ...auditMeshes, garment }, pairs);
  const colliders = [...chains.map((c) => c.proxy), ...extraColliders, support];
  return {
    command: timeline.command,
    step(dt = 1 / 60) {
      if (!(dt > 0 && dt <= 0.1)) throw Error("Step at 60 Hz");
      const state = timeline.tick(dt);
      track(state);
      onPose?.(state);
      actor.updateWorldMatrix(true, true);
      const results = chains.map(({ spec, ik }) => {
        const phase = state.feet[spec.index];
        const targets = spec.targets(state, phase);
        return reachShoe(
          ik,
          phase,
          { ...targets, weight: state.seat * (1 - state.recline) },
          dt,
        );
      });
      actor.updateWorldMatrix(true, true);
      return { state, results, cloth: cloth.step(dt, { colliders }) };
    },
    measure: () => audit.measure(support),
    dispose() {
      cloth.dispose();
      audit.dispose();
      track({ seat: 0, recline: 0 });
    },
  };
}
