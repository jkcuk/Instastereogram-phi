import {
    createSlider,
    createSelect,
    createSwitch,
    createSection
} from "./elements.js";

export function createPhiAnimationPanel({
    root,
    controls,
    rendererManager,
    renderScene,
    rebuildGui
}) {
    const phiGroup = createSection(root, "Phi Animation", true);

    createSwitch(
        phiGroup,
        "Enable phi animation",
        controls.phiAnimation,
        value => {
            controls.phiAnimation = value;
        },
        renderScene,
        rebuildGui
    );

    if (!controls.phiAnimation) {
        return;
    }

    controls.phiFrequencyHz ??= controls.phiOmega === undefined
        ? 0.5
        : controls.phiOmega / (2 * Math.PI);
    controls.phiTime ??= 0;
    controls.phiDt ??= 0.1;

    createSlider(
        phiGroup,
        "Natural frequency (Hz)",
        0,
        5,
        0.01,
        controls.phiFrequencyHz,
        value => {
            controls.phiFrequencyHz = value;
        },
        () => rendererManager.setPhiFrequencyHz(controls.phiFrequencyHz)
    );
    createSlider(
        phiGroup,
        "Temporal sample spacing dt (s)",
        -1,
        1,
        0.01,
        controls.phiDt,
        value => {
            controls.phiDt = value;
        },
        renderScene
    );
    createSlider(
        phiGroup,
        "Phi sample time t0 (s)",
        -10,
        10,
        0.01,
        controls.phiTime,
        value => {
            controls.phiTime = value;
        },
        renderScene
    );

    createSelect(
        phiGroup,
        "Phi animation view (debug)",
        [
            { label: "Animation", value: "animation" },
            { label: "Canvas 1", value: "canvas1" },
            { label: "Canvas 2", value: "canvas2" },
            { label: "Canvas 3", value: "canvas3" }
        ],
        controls.phiDebugView,
        value => {
            controls.phiDebugView = value;
            rendererManager.setPhiDebugView(value);
        }
    );
}
