import { Renderer } from "./Renderer.js";
import { AnaglyphRenderer } from "./AnaglyphRenderer.js";
import { RDASRenderer } from "./RDASRenderer.js";
import { Screen } from "../screen/Screen.js";

export class RendererManager {
    activePhiAnimator = null;

    render({
        camera,
        controls,
        canvasGL,
        ctxGL,
        ctx,
        scenes,
        getSelectedStereo
    }) {
        this.activePhiAnimator?.stopAnimation();
        this.activePhiAnimator = null;

        const hw =
            0.5 * camera.width;

        const hh =
            hw *
            ctx.canvas.height /
            ctx.canvas.width;

        const screen =
            new Screen(
                camera.centre,
                camera.u.mul(hw),
                camera.v.mul(hh),
                ctx.canvas.width,
                ctx.canvas.height,
                ctx
            );

        if (
            controls.renderer ===
            "standard"
        ) {

            const renderer =
                new Renderer(
                    camera.n.mul(
                        // -camera.centre.z // 
                        controls.screenDistance
                    ),
                    screen
                );

            renderer.render(
                ctx,
                ctx.canvas.width,
                ctx.canvas.height,
                scenes[0]
            );

            return;
        }

        if (
            controls.renderer ===
            "anaglyph"
        ) {

            const stereo =
                getSelectedStereo();

            const sep = controls.ipd;
                // stereo?.eyeSeparation
                // ?? meanIPD;

            const angle =
                stereo?.angle
                ?? 0;

            const h =
                sep / 2 *
                Math.cos(angle);

            const v =
                sep / 2 *
                Math.sin(angle);

            const renderer =
                new AnaglyphRenderer(
                    [
                        camera.u.mul(-h)
                            .add(
                                camera.v.mul(-v)
                            )
                            .add(
                                camera.n.mul(
                                    controls
                                    .screenDistance
                                )
                            ),

                        camera.u.mul(+h)
                            .add(
                                camera.v.mul(+v)
                            )
                            .add(
                                camera.n.mul(
                                    controls
                                    .screenDistance
                                )
                            )
                    ],
                    screen
                );

            renderer.render(
                ctx,
                ctx.canvas.width,
                ctx.canvas.height,
                scenes[0]
            );

            return;
        }

        if ( controls.renderer === "rds" ) {

            // rds renderer

            const pairs =
                controls.useAllStereoPairs
                    ? controls.stereoPairs
                    : [getSelectedStereo()]
                        .filter(Boolean);   // removes null if getSelectedStereo() returns null

            const cameraPositionCache = new Map();
            const cameraPositionsAtTime = time => {
                if (!cameraPositionCache.has(time)) {
                    cameraPositionCache.set(
                        time,
                        pairs.map(stereo => {
                            const eyeSeparation =
                                controls.ipd +
                                (controls.derivatives?.ipd ?? 0) * time;
                            const angle =
                                stereo.angle +
                                (stereo.derivatives?.angle ?? 0) * time;
                            const screenDistance =
                                controls.screenDistance +
                                (controls.derivatives?.screenDistance ?? 0) * time;
                            const h = eyeSeparation / 2 * Math.cos(angle);
                            const v = eyeSeparation / 2 * Math.sin(angle);

                            return [
                                camera.u.mul(-h)
                                    .add(camera.v.mul(-v))
                                    .add(camera.n.mul(screenDistance)),
                                camera.u.mul(+h)
                                    .add(camera.v.mul(+v))
                                    .add(camera.n.mul(screenDistance))
                            ];
                        })
                    );
                }
                return cameraPositionCache.get(time);
            };
            const eyeSets = cameraPositionsAtTime(0);

            const renderer =
                new RDASRenderer(
                    eyeSets,
                    screen,
                    {
                        dotSigma: controls.rdasDotSigma,
                        maxDots: controls.rdasMaxDots,
                        maxClans: controls.rdasMaxClans,
                        maxRecursionDepth: controls.rdasMaxRecursionDepth,
                        nextGenerationBrightnessFactor: controls.rdasNextGenerationBrightnessFactor,
                        minBrightness: controls.rdasMinBrightness,
                        dotSuppressionThreshold: controls.rdasDotSuppressionThreshold,
                        debug: controls.debug,
                        phiAnimation: controls.phiAnimation,
                        phiDebugView: controls.phiDebugView ?? "animation",
                        time: controls.phiTime ?? 0,
                        cameraPositionsAtTime,
                        screenWidthRate: controls.derivatives?.screenWidth ?? 0,
                        canvasGL,
                        ctxGL
                    }
                );

            if (controls.phiAnimation) {
                const viewLayers = {
                    animation: 0,
                    canvas1: 1,
                    canvas2: 2,
                    canvas3: 3
                };
                const debugLayer = viewLayers[controls.phiDebugView ?? "animation"];
                if (debugLayer === undefined) {
                    throw new Error(`Unknown phi animation view: ${controls.phiDebugView}`);
                }

                const animator = renderer.phiAnimator;
                animator.omega = 2 * Math.PI * (controls.phiFrequencyHz ?? 0.5);
                animator.setDebugLayer(debugLayer);
                animator.clearCanvases();

                // if (debugLayer === 0) {
                //     for (const canvasIndex of [1, 2, 3]) {
                //         renderer.render(scenes, canvasIndex);
                //     }
                // } else {
                renderer.render(scenes);
                animator.render(0);
                // }

                this.activePhiAnimator = animator;
            } else {
                renderer.render(scenes);
            }

            return;
        }

        console.error(
            `Unknown renderer: ${controls.renderer}`
        );
    }
}