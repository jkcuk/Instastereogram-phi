import { Ray } from "../core/Ray.js"
import { Vector3 } from "../core/Vector3.js"
// Renderer turns the scene into pixels by tracing one ray per pixel,
// following ray bounces through the scene, and writing the resulting color
// into the canvas one pixel at a time.
export class Renderer {
    cameraPosition;
    screen;
    maxDepth = 10;
    // Create the stereo pair and let both cameras share the same screen plane.
    constructor(cameraPosition = new Vector3(0, 0, 0), screen) {
        this.cameraPosition = cameraPosition;
        this.screen = screen;
    }
    // Render the full scene into a canvas by constructing a camera ray for each
    // pixel, tracing that ray through the scene, and painting the returned color.
    render(ctx, width, height, scene, time = 0, transparentBackground = false) {
        const image = ctx.createImageData(width, height);
        // Scan the image from top to bottom and left to right so every canvas pixel
        // gets its own ray and its own computed color.
        for (let j = 0; j < height; j++) {
            const v = (j / height) * 2 - 1;
            for (let i = 0; i < width; i++) {
                const u = (i / width) * 2 - 1;
                const screenPoint = this.screen.hv2World(u, -v);
                const ray = new Ray(this.cameraPosition, screenPoint.sub(this.cameraPosition));
                const hit = transparentBackground ? scene.hit(ray, time) : undefined;
                if (transparentBackground && !hit) {
                    continue;
                }
                const color = hit === undefined
                    ? scene.trace(ray, 0, time)
                    : scene.trace(ray, 0, time, hit);
                const index = (j * width + i) * 4;
                image.data[index] = color[0] * 255;
                image.data[index + 1] = color[1] * 255;
                image.data[index + 2] = color[2] * 255;
                image.data[index + 3] = 255;
            }
        }
        ctx.putImageData(image, 0, 0);
    }
}
