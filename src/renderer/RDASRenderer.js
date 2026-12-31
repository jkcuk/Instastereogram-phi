import { Vector3 } from "../core/Vector3.js"
import { Rectangle } from "../geometry/Rectangle.js"
import { Colour } from "../materials/Colour.js"
import { Screen } from "../screen/Screen.js"
import { Ray } from "../core/Ray.js"
import { PhiAnimator } from "./PhiAnimator.js";


// Render the scene twice, once from a left-eye camera and once from a
// right-eye camera, then combine the two results into a red/cyan anaglyph.
export class RDASRenderer {
    cameraPosition; // Array of pairs of left/right camera positions for each interocular-axis direction.  Each pair is an array of two Vector3s, one for the left camera and one for the right camera.
    screen;
    // Keep one camera for each eye so the viewer gets a stereo baseline.
    screenRectangle;
    maxRecursionDepth = 20; // Maximum recursion depth for bairns
    maxDots = 200000; // Maximum number of dots
    dots = 0;
    maxClans = 20000; // Maximum number of clans (i.e. parent dots) to be drawn
    dotSigma = 1; // Gaussian width of Gaussian-shaped dots
    nextGenerationBrightnessFactor = 0.9;
    minBrightness = 0.2;
    dotSuppressionThreshold = 1; // threshold for determining if a dot is already there (in the range [0, 1])
    debug = false;

    phiAnimation = false;
    phiDebugView = "animation";
    phiAnimator;
    canvasGL;
    ctxGL;
    dotOccupancyScreens;
    cameraPositionsAtTime;
    screenGeometryAtTime;
    screenGeometriesAtTime = new Map();
    screenRectanglesAtTime = new Map();
    dt = 0.1
    time = 0;

    n = 0;
    m = 0;

    // Create the stereo pair and let both cameras share the same screen plane.
    constructor(
        cameraPosition = [[new Vector3(-0.03, 0, 0), new Vector3(0.03, 0, 0)]], 
        screen,
        options = {}
    ) {
        this.cameraPosition = cameraPosition;
        this.screen = screen;
        Object.assign(this, options);
        this.dotOccupancyScreens = this.phiAnimation
            ? [1, 2, 3].map(() => new Screen(
                screen.center,
                screen.hHalfAxis,
                screen.vHalfAxis,
                screen.hPixels,
                screen.vPixels,
                screen.ctx
            ))
            : [screen];
        this.screenRectangle = new Rectangle(screen.center, screen.hHalfAxis, screen.vHalfAxis, screen.hHalfAxis.length() * 2, screen.vHalfAxis.length() * 2, new Colour([1, 0, 0]) // material is not needed for the screen rectangle
        );

        if (this.phiAnimation) {
            if (!this.canvasGL || !this.ctxGL) {
                throw new Error("WebGL2 is required for phi animation.");
            }

            if (
                this.phiAnimator?.canvasGL !== this.canvasGL ||
                this.phiAnimator?.ctxGL !== this.ctxGL
            ) {
                this.phiAnimator = new PhiAnimator({
                    canvasGL: this.canvasGL,
                    ctxGL: this.ctxGL
                });
            } else {
                this.phiAnimator.resize(this.canvasGL.width, this.canvasGL.height);
            }
        }
    }

    getDotOccupancyScreen(canvasIndex) {
        if (!this.phiAnimation) {
            return this.screen;
        }

        const occupancyScreen = this.dotOccupancyScreens[canvasIndex - 1];
        if (!occupancyScreen) {
            throw new RangeError("Canvas index must be 1, 2, or 3.");
        }
        return occupancyScreen;
    }

    getScreenGeometryAtTime(time) {
        if (this.screenGeometriesAtTime.has(time)) {
            return this.screenGeometriesAtTime.get(time);
        }

        const screenWidth = 2 * this.screen.hHalfAxis.length();
        if (screenWidth === 0) {
            throw new RangeError("Screen width must be positive.");
        }
        const geometry = this.screenGeometryAtTime
            ? this.screenGeometryAtTime(time)
            : {
                center: this.screen.center,
                hHalfAxis: this.screen.hHalfAxis,
                vHalfAxis: this.screen.vHalfAxis
            };
        this.screenGeometriesAtTime.set(time, geometry);
        return geometry;
    }

    getScreenPointAtTime(h, v, time) {
        const { center, hHalfAxis, vHalfAxis } = this.getScreenGeometryAtTime(time);
        return center
            .add(hHalfAxis.mul(h))
            .add(vHalfAxis.mul(v));
    }

    getScreenRectangleAtTime(time) {
        const { center, hHalfAxis, vHalfAxis } = this.getScreenGeometryAtTime(time);
        if (center === this.screen.center &&
            hHalfAxis === this.screen.hHalfAxis &&
            vHalfAxis === this.screen.vHalfAxis) {
            return this.screenRectangle;
        }
        if (!this.screenRectanglesAtTime.has(time)) {
            this.screenRectanglesAtTime.set(
                time,
                new Rectangle(
                    center,
                    hHalfAxis,
                    vHalfAxis,
                    hHalfAxis.length() * 2,
                    vHalfAxis.length() * 2,
                    this.screenRectangle.material
                )
            );
        }
        return this.screenRectanglesAtTime.get(time);
    }
    
    addFamilyDots(
        pParentDot, // position of parent dot
        rgbComponentIndex, // red = 0, green = 1, blue = 2
        brightness, 
        iIOD, // index of interocular-axis direction
        iCamera, // index of camera that corresponds to interocular-axis direction #iIOD; 0 or 1
        scene, // array of scenes; need at least one per interocular-axis direction
        recursionDepth, // current recursion depth
        canvasIndex = 2,
        time = 0
    ) {
        if (recursionDepth > this.maxRecursionDepth || this.dots >= this.maxDots || brightness < this.minBrightness) {
            if(this.debug) console.log("Stopping recursion at depth " + recursionDepth + " with brightness " + brightness + " and dots " + this.dots);
            return; // Stop recursion if maximum level reached or if maximum number of dots reached
        }
        // Recursively add a family of bairn dots
        for (let iIOD2 = 0; iIOD2 < this.cameraPosition.length; iIOD2++)
            for (let iCamera2 = 0; iCamera2 < 2; iCamera2++)
                if ((iIOD2 !== iIOD) || (iCamera2 === iCamera)) {
                    if(this.debug) console.log("Adding bairn dot at depth " + recursionDepth + " with brightness " + brightness + " and dots " + this.dots);
                    this.addBairnDot(
                        pParentDot,
                        rgbComponentIndex,
                        brightness,
                        iIOD2,
                        iCamera2,
                        scene,
                        recursionDepth,
                        canvasIndex,
                        time
                    );
                }
    }

    // calculate the position of a particular bairn dot, given the position of its parent dot, draw it, and
    // calculate repeat recursively
    addBairnDot(
        pParentDot, // position of parent dot
        rgbComponentIndex, // red = 0, green = 1, blue = 2
        brightness, 
        iIOD, // index of interocular-axis direction
        iCamera, // index of camera that corresponds to interocular-axis direction #iIOD; 0 or 1
        scene, // array of scenes; need at least one per interocular-axis direction
        recursionDepth, // current recursion depth
        canvasIndex = 2,
        time = 0
    ) {
        if(this.debug) console.log("Adding bairn dot at depth " + recursionDepth + " with brightness " + brightness + " and dots " + this.dots);
        if (this.dots >= this.maxDots) {
            if(this.debug) console.log("Stopping recursion at depth " + recursionDepth + " with brightness " + brightness + " and dots " + this.dots);
            return; // Stop recursion if maximum number of dots reached
        }
        // construct the position that corresponds to the bairn
        // first, cast a ray from camera #parentCameraIndex of 
        // interocular-axis-direction #iod to the parent dot position, ...
        const cameraPositions = this.cameraPositionsAtTime?.(time) ?? this.cameraPosition;
        const ray1 = new Ray(cameraPositions[iIOD][iCamera], pParentDot.sub(cameraPositions[iIOD][iCamera]));
        // ... find where it intersects scene #iod, ...
        const sceneHit1 = scene[iIOD].hit(ray1, time);
        if (!sceneHit1) {
            if(this.debug) console.log("Skipping bairn dot at (" + pParentDot.x + ", " + pParentDot.y + ", " + pParentDot.z + ") because there is no intersection with scene " + iIOD);
            return; // No intersection with scene
        }
        // ... cast a ray from the scene-intersection position to the other camera
        // (#(1-iCamera)) of the interocular-axis direction
        const sceneHit12camera2 = cameraPositions[iIOD][1 - iCamera].sub(sceneHit1.p);
        const ray2 = new Ray(sceneHit1.p, sceneHit12camera2);
        // // ... cast a ray from the other camera (#1-parentCameraIndex) of 
        // // interocular-axis-direction #iod to the intersection position, ...
        // const ray2 = new Ray(
        //   this.cameraPosition[iIOD][1-iCamera], 
        //   hitRecord.p.sub(this.cameraPosition[iIOD][1-iCamera])
        // );
        // ... and find its intersection with the autostereogram screen plane.  Its position is the position of the bairn dot.
        const screenHit = this.getScreenRectangleAtTime(time).tphvHit(ray2, time);
        // Check that the bairn-dot position is on the screen plane and within the screen bounds
        if (!screenHit) {
            if(this.debug) console.log("Skipping bairn dot at (" + pParentDot.x + ", " + pParentDot.y + ", " + pParentDot.z + ") because there is no intersection with the screen plane");
            return; // No intersection with screen plane
        }
        // also check that there isn't some other intersection with the scene between the scene-intersection position
        // and the second eye
        const sceneHit2 = scene[iIOD].hit(ray2, time);
        if (sceneHit2 && sceneHit2.t < sceneHit12camera2.length()) {
            if(this.debug) console.log("Skipping bairn dot at ("+this.screen.h2i(screenHit.h)+", "+this.screen.v2j(screenHit.v)+") because of obstruction");
            return; // There is an intersection with the scene before reaching the eye
        }
        // check if there is already a dot there
        const occupancyScreen = this.getDotOccupancyScreen(canvasIndex);
        if (
            occupancyScreen.getRGBComponent(screenHit.h, screenHit.v, rgbComponentIndex)
            >=
            255*brightness*this.dotSuppressionThreshold
        ) {
            if(this.debug) console.log("Skipping bairn dot at ("+this.screen.h2i(screenHit.h)+", "+this.screen.v2j(screenHit.v)+") because there is already a dot there (brightness "+occupancyScreen.getRGBComponent(screenHit.h, screenHit.v, rgbComponentIndex)+" >= "+255*brightness*this.dotSuppressionThreshold+")");
            return; // There is already a dot there (brightness > this.alreadyThereThreshold), so skip this bairn dot
        }
        // Draw the bairn dot at the calculated position
        this.placeDot(screenHit.h, screenHit.v, rgbComponentIndex, brightness, canvasIndex);
        // this.screen.placeDisc(screenHit.h, screenHit.v, rgbComponentIndex, brightness, this.dotSigma);
        this.dots++;
        this.addFamilyDots(
            screenHit.p, // position of parent dot
            rgbComponentIndex, // red = 0, green = 1, blue = 2 
            brightness * this.nextGenerationBrightnessFactor, 
            iIOD, // index of interocular-axis direction
            iCamera, // index of camera that corresponds to interocular-axis direction #iIOD; 0 or 1
            scene, // array of scenes; need at least one per interocular-axis direction
            recursionDepth + 1, // current recursion depth
            canvasIndex,
            time
        );
    }

    placeDot(h, v, rgbComponentIndex, brightness, canvasIndex) {
        if (!this.phiAnimation) {
            const occupancyScreen = this.getDotOccupancyScreen(canvasIndex);
            occupancyScreen.placeGaussianDot(
                h,
                v,
                rgbComponentIndex,
                brightness,
                this.dotSigma
            );
        } else {
            const rgb = [0, 0, 0];
            rgb[rgbComponentIndex] = Math.round(brightness * 255);
            this.phiAnimator.drawDot(
                canvasIndex,
                this.screen.h2i(h),
                this.screen.v2j(v),
                this.dotSigma,
                `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`
            );
        }
    }

    // place a dot and its family of bairn dots
    // 
    placeDotAndFamily(h, v, rgbComponentIndex, brightness, scene, canvasIndex = 2, time = 0) {
        this.placeDot(h, v, rgbComponentIndex, brightness, canvasIndex);

        if (this.debug) {
            this.n = 0;
            this.m = 0;
        }

        this.addFamilyDots(
            this.getScreenPointAtTime(h, v, time),
            rgbComponentIndex,
            brightness * this.nextGenerationBrightnessFactor,
            -1,
            -1,
            scene,
            1,
            canvasIndex,
            time
        );
    }

    // render multi-angle single-image random-dot stereogram
    render(
        scene // array of scenes; need at least one per interocular-axis direction
    ) {
        if (scene.length < this.cameraPosition.length) {
            alert("Each interocular-axis direction requires its own scene.  Currently there are " + this.cameraPosition.length + " interocular-axis directions, but only " + scene.length + " scenes.");
            return;
        }
        this.dots = 0;
        // uncomment this to place first dot in centre of canvas
        // let h=0;
        // let v=0;
        for (let f = 0; f < this.maxClans && this.dots < this.maxDots; f++) {
            // comment this out to place first dot in centre of canvas
            // Randomly choose a position on the screen for the parent dot
            const h = Math.random() * 2 - 1; // horizontal position in normalized device coordinates [-1, 1]
            const v = Math.random() * 2 - 1; // vertical position in normalized device coordinates [-1, 1]

            // Randomly choose a color for the dot
            const rgbComponentIndex = Math.floor(Math.random() * 3); // 0 for red, 1 for green, 2 for blue
            // initial brightness of the dot
            const brightness = 1; // in the range [0, 1]

            if (this.phiAnimation) {
                let time = this.time - this.dt;
                for (const canvasIndex of [1, 2, 3]) {
                    this.placeDotAndFamily(
                        h,
                        v,
                        rgbComponentIndex,
                        brightness,
                        scene,
                        canvasIndex,
                        time
                    );
                    time += this.dt;
                }
            } else {
                this.placeDotAndFamily(
                    h,
                    v,
                    rgbComponentIndex,
                    brightness,
                    scene
                );
            }
            // uncomment this to place first dot in centre of canvas
            // // Randomly choose a position on the screen for the parent dot
            // h = Math.random() * 2 - 1; // horizontal position in normalized device coordinates [-1, 1]
            // v = Math.random() * 2 - 1; // vertical position in normalized device coordinates [-1, 1]
        }
        if (!this.phiAnimation) {
            this.screen.showImage();
        } else if (this.phiDebugView === "animation") {
            this.phiAnimator.startAnimation();
        }
        // ctx.putImageData(image, 0, 0);
    }
}
