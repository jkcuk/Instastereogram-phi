import { Renderer } from "./Renderer.js";
import { AnaglyphRenderer } from "./AnaglyphRenderer.js";
import { RDASRenderer } from "./RDASRenderer.js";
import { Screen } from "../screen/Screen.js";
import { Camera } from "../camera/Camera.js";
import { PhiAnimator } from "./PhiAnimator.js";

const phiDebugLayers = {
    animation: 0,
    canvas1: 1,
    canvas2: 2,
    canvas3: 3
};

function viewportAtTime(camera, controls, time) {
    const rates = controls.viewportDerivatives ?? {};
    const centreRates = rates.centre ?? {};
    const width = camera.width + (controls.derivatives?.screenWidth ?? 0) * time;
    if (width <= 0) {
        throw new RangeError("Viewport width must remain positive at the sample time.");
    }

    const viewport = new Camera(width);
    viewport.setCentre(
        camera.centre.x + (centreRates.x ?? 0) * time,
        camera.centre.y + (centreRates.y ?? 0) * time,
        camera.centre.z + (centreRates.z ?? 0) * time
    );
    const angles = camera.getEulerAngles(false);
    viewport.setEulerAngles(
        angles.yaw + (rates.yaw ?? 0) * time,
        angles.pitch + (rates.pitch ?? 0) * time,
        angles.roll + (rates.roll ?? 0) * time
    );
    return viewport;
}

function screenAtTime(camera, controls, ctx, time) {
    const viewport = viewportAtTime(camera, controls, time);
    const halfWidth = viewport.width / 2;
    const halfHeight = halfWidth * ctx.canvas.height / ctx.canvas.width;
    const hHalfAxis = viewport.u.mul(halfWidth);
    const vHalfAxis = viewport.v.mul(halfHeight);
    return {
        hv2World(h, v) {
            return viewport.centre
                .add(hHalfAxis.mul(h))
                .add(vHalfAxis.mul(v));
        }
    };
}

function cameraPositionForStereo(camera, controls, stereo, time) {
    const viewport = viewportAtTime(camera, controls, time);
    const eyeSeparation = controls.ipd + (controls.derivatives?.ipd ?? 0) * time;
    const angle = stereo.angle + (stereo.derivatives?.angle ?? 0) * time;
    const screenDistance =
        controls.screenDistance + (controls.derivatives?.screenDistance ?? 0) * time;
    const horizontalOffset = eyeSeparation / 2 * Math.cos(angle);
    const verticalOffset = eyeSeparation / 2 * Math.sin(angle);
    return [
        viewport.u.mul(-horizontalOffset)
            .add(viewport.v.mul(-verticalOffset))
            .add(viewport.n.mul(screenDistance)),
        viewport.u.mul(horizontalOffset)
            .add(viewport.v.mul(verticalOffset))
            .add(viewport.n.mul(screenDistance))
    ];
}

export class RendererManager {
    activePhiAnimator = null;

    setPhiFrequencyHz(frequencyHz) {
        if (!Number.isFinite(frequencyHz) || frequencyHz < 0) {
            throw new RangeError("Phi animation frequency must be a non-negative finite number.");
        }
        this.activePhiAnimator?.setFrequencyHz(frequencyHz);
    }

    setPhiDebugView(view) {
        const layer = phiDebugLayers[view];
        if (layer === undefined) {
            throw new Error(`Unknown phi animation view: ${view}`);
        }
        const animator = this.activePhiAnimator;
        if (!animator) {
            return;
        }

        if (layer === 0) {
            animator.setDebugLayer(layer);
            animator.startAnimation();
        } else {
            animator.stopAnimation();
            animator.setDebugLayer(layer);
        }
    }

    renderPhiFrames({ controls, canvasGL, ctxGL, renderAtTime, existingAnimator }) {
        const animator = existingAnimator?.canvasGL === canvasGL && existingAnimator?.ctxGL === ctxGL
            ? existingAnimator
            : new PhiAnimator({ canvasGL, ctxGL });
        animator.resize(canvasGL.width, canvasGL.height);
        const debugLayer = phiDebugLayers[controls.phiDebugView ?? "animation"];
        if (debugLayer === undefined) {
            throw new Error(`Unknown phi animation view: ${controls.phiDebugView}`);
        }

        animator.setFrequencyHz(controls.phiFrequencyHz ?? 0.5);
        animator.setDebugLayer(debugLayer, false);
        animator.clearCanvases();

        const centerTime = controls.phiTime ?? 0;
        const sampleSpacing = controls.phiDt ?? 0.1;
        for (const [index, time] of [
            centerTime - sampleSpacing,
            centerTime,
            centerTime + sampleSpacing
        ].entries()) {
            renderAtTime(time, animator[`ctx${index + 1}`]);
        }

        animator.render(0, false);
        this.activePhiAnimator = animator;
        if (debugLayer === 0) {
            animator.startAnimation();
        }
    }

    render({
        camera,
        controls,
        canvasGL,
        ctxGL,
        ctx,
        scenes,
        getSelectedStereo
    }) {
        const previousPhiAnimator = this.activePhiAnimator;
        previousPhiAnimator?.stopAnimation();
        this.activePhiAnimator = null;

        if (
            controls.renderer ===
            "standard"
        ) {
            const renderAtTime = (time, targetContext) => {
                const viewport = viewportAtTime(camera, controls, time);
                const sampleScreen = screenAtTime(camera, controls, targetContext, time);
                const screenDistance =
                    controls.screenDistance +
                    (controls.derivatives?.screenDistance ?? 0) * time;
                const renderer = new Renderer(
                    viewport.n.mul(screenDistance),
                    sampleScreen
                );
                renderer.render(
                    targetContext,
                    targetContext.canvas.width,
                    targetContext.canvas.height,
                    scenes[0],
                    time,
                    controls.phiAnimation
                );
            };

            if (controls.phiAnimation) {
                this.renderPhiFrames({
                    camera, controls, canvasGL, ctxGL, ctx, renderAtTime,
                    existingAnimator: previousPhiAnimator
                });
            } else {
                renderAtTime(0, ctx);
            }

            return;
        }

        if (
            controls.renderer ===
            "anaglyph"
        ) {

            const stereo =
                getSelectedStereo();

            const renderAtTime = (time, targetContext) => {
                const sampleScreen = screenAtTime(camera, controls, targetContext, time);
                const renderer = new AnaglyphRenderer(
                        cameraPositionForStereo(
                            camera,
                            controls,
                            stereo ?? { angle: 0 },
                            time
                        ),
                    sampleScreen
                );
                renderer.render(
                    targetContext,
                    targetContext.canvas.width,
                    targetContext.canvas.height,
                    scenes[0],
                    time,
                    controls.phiAnimation
                );
            };

            if (controls.phiAnimation) {
                this.renderPhiFrames({
                    camera, controls, canvasGL, ctxGL, ctx, renderAtTime,
                    existingAnimator: previousPhiAnimator
                });
            } else {
                renderAtTime(0, ctx);
            }

            return;
        }

        if ( controls.renderer === "rds" ) {

            // rds renderer
            const halfWidth = camera.width / 2;
            const halfHeight = halfWidth * ctx.canvas.height / ctx.canvas.width;
            const screen = new Screen(
                camera.centre,
                camera.u.mul(halfWidth),
                camera.v.mul(halfHeight),
                ctx.canvas.width,
                ctx.canvas.height,
                ctx
            );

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
                        pairs.map(stereo =>
                            cameraPositionForStereo(camera, controls, stereo, time)
                        )
                    );
                }
                return cameraPositionCache.get(time);
            };
            const screenGeometryAtTime = time => {
                const viewport = viewportAtTime(camera, controls, time);
                const hh = 0.5 * viewport.width * ctx.canvas.height / ctx.canvas.width;
                return {
                    center: viewport.centre,
                    hHalfAxis: viewport.u.mul(viewport.width / 2),
                    vHalfAxis: viewport.v.mul(hh)
                };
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
                        dt: controls.phiDt ?? 0.1,
                        cameraPositionsAtTime,
                        screenGeometryAtTime,
                        canvasGL,
                        ctxGL,
                        phiAnimator: previousPhiAnimator
                    }
                );

            if (controls.phiAnimation) {
                const debugLayer = phiDebugLayers[controls.phiDebugView ?? "animation"];
                if (debugLayer === undefined) {
                    throw new Error(`Unknown phi animation view: ${controls.phiDebugView}`);
                }

                const animator = renderer.phiAnimator;
                animator.setFrequencyHz(controls.phiFrequencyHz ?? 0.5);
                animator.setDebugLayer(debugLayer, false);
                animator.clearCanvases();

                // if (debugLayer === 0) {
                //     for (const canvasIndex of [1, 2, 3]) {
                //         renderer.render(scenes, canvasIndex);
                //     }
                // } else {
                renderer.render(scenes);
                animator.render(0, false);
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