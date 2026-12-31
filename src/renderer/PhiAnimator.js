export class PhiAnimator {
    // stuff for phi animation
    // WebGL canvas and context for rendering the three layers of dots
    canvasGL;
    ctxGL;

    // // screen plane for the camera to render into
    // screen;
    // // camera position for the camera to render from
    // cameraPosition;
    // // settings for the phi animation, including dot count, radius, and shift
    // settings;

    // three offscreen 2D canvases for drawing the three layers of dots
    canvas1;
    canvas2;
    canvas3;

    // 2D contexts for the offscreen canvases for drawing the dot patterns
    ctx1;
    ctx2;
    ctx3;

    // WebGL textures for the three layers of dots for use in the shader program
    tex1;
    tex2;
    tex3;

    // WebGL shader program and vertex array object for rendering the three layers of dots
    program;
    vao;
    omegaTLocation;
    debugLayerLocation;
    debugLayer = 0;
    texturesDirty = true;

    // timing variables for the oscillation phase of the phi animation
    previousTimeS = null;
    omegaT = 0;
    omega = 2 * Math.PI * 0.5; // radians per second
    animationFrameId = null;

    constructor({
        canvasGL,
        ctxGL
    } = {}) {
        if (!canvasGL || !ctxGL) {
            throw new Error("A canvas and WebGL2 context are required for phi animation.");
        }

        this.canvasGL = canvasGL;
        this.ctxGL = ctxGL;

        // create offscreen canvases for drawing the three layers of dots
        this.canvas1 = PhiAnimator.makeCanvas(canvasGL.width, canvasGL.height);
        this.canvas2 = PhiAnimator.makeCanvas(canvasGL.width, canvasGL.height);
        this.canvas3 = PhiAnimator.makeCanvas(canvasGL.width, canvasGL.height);

        // get 2D contexts for the offscreen canvases for drawing the dot patterns
        this.ctx1 = this.canvas1.getContext("2d");
        this.ctx2 = this.canvas2.getContext("2d");
        this.ctx3 = this.canvas3.getContext("2d");
        if (!this.ctx1 || !this.ctx2 || !this.ctx3) {
            throw new Error("2D canvas contexts are required for phi animation.");
        }

        // create WebGL textures for the three layers of dots for use in the shader program
        this.tex1 = PhiAnimator.createTexture(ctxGL);
        this.tex2 = PhiAnimator.createTexture(ctxGL);
        this.tex3 = PhiAnimator.createTexture(ctxGL);

        // create WebGL shader program and vertex array object for rendering the three layers of dots
        const vertexShader = PhiAnimator.createShader(
            ctxGL,
            this.ctxGL.VERTEX_SHADER,
            PhiAnimator.vertexShaderSource
        );
        const fragmentShader = PhiAnimator.createShader(
            ctxGL,
            this.ctxGL.FRAGMENT_SHADER,
            PhiAnimator.fragmentShaderSource
        );

        this.program = this.ctxGL.createProgram();
        if (!this.program) {
            throw new Error("Unable to create the phi animation WebGL program.");
        }

        this.ctxGL.attachShader(this.program, vertexShader);
        this.ctxGL.attachShader(this.program, fragmentShader);
        this.ctxGL.linkProgram(this.program);

        if (!this.ctxGL.getProgramParameter(this.program, this.ctxGL.LINK_STATUS)) {
            throw new Error(this.ctxGL.getProgramInfoLog(this.program));
        }

        // Get the location of the uniform variable for the oscillation phase in the shader program
        this.omegaTLocation = this.ctxGL.getUniformLocation(this.program, "omegaT");
        this.debugLayerLocation = this.ctxGL.getUniformLocation(this.program, "debugLayer");
        const samplerLocations = [
            this.ctxGL.getUniformLocation(this.program, "tex1"),
            this.ctxGL.getUniformLocation(this.program, "tex2"),
            this.ctxGL.getUniformLocation(this.program, "tex3")
        ];
        this.ctxGL.useProgram(this.program);
        samplerLocations.forEach((location, unit) => {
            this.ctxGL.uniform1i(location, unit);
        });

        // Create a vertex array object (VAO) for the phi animation
        this.vao = this.ctxGL.createVertexArray();
        if (!this.vao) {
            throw new Error("Unable to create the phi animation vertex array.");
        }

        this.ctxGL.bindVertexArray(this.vao);

        // Create a vertex buffer object (VBO) for the phi animation
        const vbo = this.ctxGL.createBuffer();
        if (!vbo) {
            throw new Error("Unable to create the phi animation vertex buffer.");
        }

        // Bind the VBO and upload the vertex data for the full-screen quad to the GPU
        this.ctxGL.bindBuffer(this.ctxGL.ARRAY_BUFFER, vbo);
        this.ctxGL.bufferData(this.ctxGL.ARRAY_BUFFER, PhiAnimator.vertices, this.ctxGL.STATIC_DRAW);

        const positionLocation = this.ctxGL.getAttribLocation(this.program, "position");
        this.ctxGL.enableVertexAttribArray(positionLocation);
        this.ctxGL.vertexAttribPointer(positionLocation, 2, this.ctxGL.FLOAT, false, 0, 0);
    }



    // ====================================================
    // SHADERS
    // ====================================================

    static vertexShaderSource = `#version 300 es

    // The two triangles form a full-screen quad; UV coordinates address its textures.
    in vec2 position;

    out vec2 vUv;

    void main()
    {
        vUv = vec2(
            position.x * 0.5 + 0.5,
            0.5 - position.y * 0.5
        );

        gl_Position =
            vec4(position, 0.0, 1.0);
    }
    `;

    static fragmentShaderSource = `#version 300 es

    precision highp float;

    in vec2 vUv;

    uniform sampler2D tex1;
    uniform sampler2D tex2;
    uniform sampler2D tex3;

    uniform float omegaT;
    uniform int debugLayer;

    out vec4 fragColor;

    float twoPi = 2.0 * 3.14159265359;

    void main()
    {
        // Sample the three separately rendered dot layers at this screen position.
        vec4 c1 = texture(tex1, vUv);
        vec4 c2 = texture(tex2, vUv);
        vec4 c3 = texture(tex3, vUv);

        // Each layer gets a phase-shifted brightness multiplier, creating a cycle
        // in which the three layers brighten and dim in sequence.
        float m1 = 0.5 * ( 1.0 + sin(omegaT - 0.2*twoPi) );
        float m2 = 0.5 * ( 1.0 + sin(omegaT + 0.0) );
        float m3 = 0.5 * ( 1.0 + sin(omegaT + 0.2*twoPi) );

        if (debugLayer == 1) {
            fragColor.rgb = c1.rgb;
            fragColor.a = 1.0;
            return;
        }
        if (debugLayer == 2) {
            fragColor.rgb = c2.rgb;
            fragColor.a = 1.0;
            return;
        }
        if (debugLayer == 3) {
            fragColor.rgb = c3.rgb;
            fragColor.a = 1.0;
            return;
        }

        // Composite layer 2 over the combined contribution of layers 1 and 3.
        vec4 result = vec4(1.0);

        result.rgb = c2.a * c2.rgb * m2 + (1.0 - c2.a) * (c1.rgb * c1.a * m1 + c3.rgb * c3.a * m3);

        // result.a = 1.0;

        fragColor =
            clamp(result, 0.0, 1.0);
    }
    `;


    // ====================================================
    // SHADER COMPILATION
    // ====================================================

    static createShader(gl, type, source)
    {
        const shader =
            gl.createShader(type);
        if (!shader) {
            throw new Error("Unable to create a phi animation WebGL shader.");
        }

        gl.shaderSource(
            shader,
            source
        );

        gl.compileShader(
            shader
        );

        if(
            !gl.getShaderParameter(
                shader,
                gl.COMPILE_STATUS
            )
        ) {
            // Fail immediately with the driver's diagnostic instead of rendering
            // with an unusable shader.
            throw new Error(
                gl.getShaderInfoLog(
                    shader
                )
            );
        }

        return shader;
    }


    // ====================================================
    // FULLSCREEN QUAD
    // ====================================================

    // Two triangles cover clip space (-1..1); the fragment shader runs once for
    // every output pixel covered by this quad.
    static vertices =
        new Float32Array([
            -1, -1,
            1, -1,
            -1,  1,

            -1,  1,
            1, -1,
            1,  1
        ]);


    // Dots are easier to draw with the 2D canvas API; these images become the
    // three input layers sampled by the WebGL fragment shader.
    static makeCanvas(width, height) {
        const c = document.createElement( "canvas" );

        c.width = width;
        c.height = height;

        return c;
    }

    static createTexture(gl) {
        const tex = gl.createTexture();
        if (!tex) {
            throw new Error("Unable to create a WebGL texture for phi animation.");
        }

        gl.bindTexture(
            gl.TEXTURE_2D,
            tex
        );

        gl.texParameteri(
            gl.TEXTURE_2D,
            gl.TEXTURE_MIN_FILTER,
            gl.LINEAR
        );

        // Clamp edge samples and interpolate between texels when scaling layers.
        gl.texParameteri(
            gl.TEXTURE_2D,
            gl.TEXTURE_MAG_FILTER,
            gl.LINEAR
        );

        gl.texParameteri(
            gl.TEXTURE_2D,
            gl.TEXTURE_WRAP_S,
            gl.CLAMP_TO_EDGE
        );

        gl.texParameteri(
            gl.TEXTURE_2D,
            gl.TEXTURE_WRAP_T,
            gl.CLAMP_TO_EDGE
        );

        return tex;
    }

    clearCanvases() {
        this.ctx1.clearRect(0, 0, this.canvas1.width, this.canvas1.height);
        this.ctx2.clearRect(0, 0, this.canvas2.width, this.canvas2.height);
        this.ctx3.clearRect(0, 0, this.canvas3.width, this.canvas3.height);
        this.texturesDirty = true;
    }

    resize(width, height) {
        if (this.canvas1.width === width && this.canvas1.height === height) {
            return;
        }
        for (const canvas of [this.canvas1, this.canvas2, this.canvas3]) {
            canvas.width = width;
            canvas.height = height;
        }
        this.texturesDirty = true;
    }

    setFrequencyHz(frequencyHz) {
        if (!Number.isFinite(frequencyHz) || frequencyHz < 0) {
            throw new RangeError("Phi animation frequency must be a non-negative finite number.");
        }
        this.omega = 2 * Math.PI * frequencyHz;
    }

    drawDot(canvasIndex, x, y, radius, color) {
        let context;
        switch (canvasIndex) {
            case 1:
                context = this.ctx1;
                break;
            case 2:
                context = this.ctx2;
                break;
            case 3:
                context = this.ctx3;
                break;
            default:
                throw new RangeError("Canvas index must be 1, 2, or 3.");
        }
        if (!Number.isFinite(x) || !Number.isFinite(y)) {
            throw new TypeError("Dot coordinates must be finite numbers.");
        }
        if (!Number.isFinite(radius) || radius <= 0) {
            throw new RangeError("Dot radius must be a positive finite number.");
        }
        if (typeof color !== "string" || !CSS.supports("color", color)) {
            throw new TypeError("Dot color must be a valid CSS color string.");
        }

        context.beginPath();
        context.arc(x, y, radius, 0, 2 * Math.PI);
        context.fillStyle = color;
        context.fill();
        this.texturesDirty = true;
    }

    setDebugLayer(layer, redraw = true) {
        if (!Number.isInteger(layer) || layer < 0 || layer > 3) {
            throw new RangeError("Debug layer must be 0 (animation) or 1, 2, or 3.");
        }
        this.debugLayer = layer;
        if (redraw) {
            this.uploadTextures();
        }
        this.ctxGL.useProgram(this.program);
        this.ctxGL.uniform1i(this.debugLayerLocation, layer);
        if (redraw) {
            this.ctxGL.bindVertexArray(this.vao);
            this.ctxGL.drawArrays(this.ctxGL.TRIANGLES, 0, 6);
        }
    }


    // updateCanvas(
    //     ctx,
    //     colour,
    //     xOffset
    // )
    // {
    //     // Rebuild this layer each frame so changes to dot count, radius, or shift
    //     // are reflected immediately rather than accumulating old drawings.
    //     ctx.clearRect(
    //         0,
    //         0,
    //         canvas.width,
    //         canvas.height
    //     );

    //     // Keep a fixed number of rows while the user-controlled count changes columns.
    //     const yDotCount = 10;
    //     for(let j=0; j<yDotCount; j++) 
    //     for(let i = 0; i < dotCount; i++) {
    //         const x = (i+1)/(dotCount+1) * canvas.width + xOffset * Math.sin(0.1*i-0.5*dotCount+Math.sin(0.4*j));
    //         const y = (j+1)/(yDotCount+1) * canvas.height;

    //         drawCircle(
    //             ctx,
    //             x,
    //             y,
    //             dotRadius,
    //             colour
    //         );
    //     }

    //     // const x = canvas.width * 0.5 + xOffset;

    //     // const y = canvas.height * 0.5 + yOffset;

    //     // drawCircle(
    //     //     ctx,
    //     //     x,
    //     //     y,
    //     //     dotRadius,
    //     //     colour
    //     // );
    // }


    uploadTexture(
        tex,
        sourceCanvas
    )
    {
        // Copy the current 2D canvas pixels into the GPU texture used by the shader.
        // const gl = this.ctxGL;
        this.ctxGL.bindTexture(
            this.ctxGL.TEXTURE_2D,
            tex
        );

        this.ctxGL.texImage2D(
            this.ctxGL.TEXTURE_2D,
            0,
            this.ctxGL.RGBA,
            this.ctxGL.RGBA,
            this.ctxGL.UNSIGNED_BYTE,
            sourceCanvas
        );
    }

    uploadTextures() {
        if (!this.texturesDirty) {
            return;
        }
        this.uploadTexture(this.tex1, this.canvas1);
        this.uploadTexture(this.tex2, this.canvas2);
        this.uploadTexture(this.tex3, this.canvas3);
        this.texturesDirty = false;
    }


    // ====================================================
    // RENDER LOOP
    // ====================================================

    startAnimation() {
        if (this.animationFrameId !== null) {
            return;
        }

        const renderFrame = timeMs => {
            this.animationFrameId = null;
            this.render(timeMs);
            this.animationFrameId = requestAnimationFrame(renderFrame);
        };

        this.animationFrameId = requestAnimationFrame(renderFrame);
    }

    stopAnimation() {
        if (this.animationFrameId === null) {
            return;
        }

        cancelAnimationFrame(this.animationFrameId);
        this.animationFrameId = null;
    }

    render(timeMs, advanceClock = true) {
        // const gl = this.ctxGL;
        // const canvas = this.canvasGL;

        // requestAnimationFrame supplies milliseconds; omega is radians per second.
        if (advanceClock) {
            const timeS = timeMs * 0.001;
            const deltaTimeS = this.previousTimeS === null ? 0 : timeS - this.previousTimeS;
            this.previousTimeS = timeS;
            this.omegaT += this.omega * deltaTimeS;
        }

        this.uploadTextures();

        // Match WebGL's rendering region to the canvas drawing buffer.
        this.ctxGL.viewport(
            0,
            0,
            this.canvasGL.width,
            this.canvasGL.height
        );

        this.ctxGL.clearColor(
            0,
            0,
            0,
            1
        );

        this.ctxGL.clear(
            this.ctxGL.COLOR_BUFFER_BIT
        );

        this.ctxGL.useProgram(
            this.program
        );

        this.ctxGL.bindVertexArray(
            this.vao
        );

        // Bind each layer to its sampler slot for this draw.
        this.ctxGL.activeTexture(
            this.ctxGL.TEXTURE0
        );

        this.ctxGL.bindTexture(
            this.ctxGL.TEXTURE_2D,
            this.tex1
        );

        this.ctxGL.activeTexture(
            this.ctxGL.TEXTURE1
        );

        this.ctxGL.bindTexture(
            this.ctxGL.TEXTURE_2D,
            this.tex2
        );

        this.ctxGL.activeTexture(
            this.ctxGL.TEXTURE2
        );

        this.ctxGL.bindTexture(
            this.ctxGL.TEXTURE_2D,
            this.tex3
        );

        this.ctxGL.uniform1f(
            this.omegaTLocation,
            this.omegaT
        );

        this.ctxGL.uniform1i(
            this.debugLayerLocation,
            this.debugLayer
        );

        // These uniforms are updated every frame so control edits take effect
        // without rebuilding the shader program.
        this.ctxGL.drawArrays(
            this.ctxGL.TRIANGLES,
            0,
            6
        );
    }

}
