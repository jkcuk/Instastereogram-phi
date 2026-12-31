import { Vector3 } from "../core/Vector3.js"
import { Ray } from "../core/Ray.js"
// Render the scene twice, once from a left-eye camera and once from a
// right-eye camera, then combine the two results into a red/cyan anaglyph.
export class AnaglyphRenderer {
    cameraPosition;
    screen;
    // Keep one camera for each eye so the viewer gets a stereo baseline.
    // Create the stereo pair and let both cameras share the same screen plane.
    constructor(cameraPosition = [new Vector3(-0.03, 0, 0), new Vector3(0.03, 0, 0)], screen) {
        this.cameraPosition = cameraPosition;
        this.screen = screen;
    }
    // Render both eye views, then keep the red channel from the left eye and the
    // green/blue channels from the right eye to create the anaglyph effect.
    render(ctx, width, height, scene, time = 0, transparentBackground = false) {
        const image = ctx.createImageData(width, height);
        for (let j = 0; j < height; j++) {
            const v = (j / height) * 2 - 1;
            for (let i = 0; i < width; i++) {
                const u = (i / width) * 2 - 1;
                const screenPoint = this.screen.hv2World(u, -v);
                const leftRay = new Ray(this.cameraPosition[0], screenPoint.sub(this.cameraPosition[0]));
                const rightRay = new Ray(this.cameraPosition[1], screenPoint.sub(this.cameraPosition[1]));
                const index = (j * width + i) * 4;
                const leftHit = transparentBackground ? scene.hit(leftRay, time) : undefined;
                const rightHit = transparentBackground ? scene.hit(rightRay, time) : undefined;
                if (transparentBackground && !leftHit && !rightHit) {
                    image.data[index + 3] = 0;
                    continue;
                }
                const leftColor = leftHit === undefined
                    ? scene.trace(leftRay, 0, time)
                    : scene.trace(leftRay, 0, time, leftHit);
                const rightColor = rightHit === undefined
                    ? scene.trace(rightRay, 0, time)
                    : scene.trace(rightRay, 0, time, rightHit);
                image.data[index] = Math.round(Math.max(0, Math.min(1, leftColor[0])) * 255);
                image.data[index + 1] = Math.round(Math.max(0, Math.min(1, rightColor[1])) * 255);
                image.data[index + 2] = Math.round(Math.max(0, Math.min(1, rightColor[2])) * 255);
                image.data[index + 3] = 255;
            }
        }
        ctx.putImageData(image, 0, 0);
    }
}
