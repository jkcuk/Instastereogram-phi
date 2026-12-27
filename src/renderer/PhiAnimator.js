export class PhiAnimator {
    // stuff for phi animation
    // WebGL canvas and context for rendering the three layers of dots
    canvas;
    gl;
    // screen plane for the camera to render into
    screen;
    // camera position for the camera to render from
    cameraPosition;
    // settings for the phi animation, including dot count, radius, and shift
    settings;

    // three offscreen canvases for drawing the three layers of dots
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
    brightnessOscillationAmplitudeLocation;

    constructor({
        canvas,
        gl,
        screen,
        cameraPosition,
        dotSigma,
        maxDots,
        maxClans,
        maxRecursionDepth,
        nextGenerationBrightnessFactor,
        minBrightness,
        dotSuppressionThreshold,
        debug
    }) {
        this.canvas = canvas;
        this.gl = gl;
        this.screen = screen;
        this.cameraPosition = cameraPosition;
        this.settings = {
            dotSigma,
            maxDots,
            maxClans,
            maxRecursionDepth,
            nextGenerationBrightnessFactor,
            minBrightness,
            dotSuppressionThreshold,
            debug
        };

        // create offscreen canvases for drawing the three layers of dots
        this.canvas1 = PhiAnimator.makeCanvas(canvas.width, canvas.height);
        this.canvas2 = PhiAnimator.makeCanvas(canvas.width, canvas.height);
        this.canvas3 = PhiAnimator.makeCanvas(canvas.width, canvas.height);

        // get 2D contexts for the offscreen canvases for drawing the dot patterns
        this.ctx1 = this.canvas1.getContext("2d");
        this.ctx2 = this.canvas2.getContext("2d");
        this.ctx3 = this.canvas3.getContext("2d");
        if (!this.ctx1 || !this.ctx2 || !this.ctx3) {
            throw new Error("2D canvas contexts are required for phi animation.");
        }

        // create WebGL textures for the three layers of dots for use in the shader program
        this.tex1 = PhiAnimator.createTexture(gl);
        this.tex2 = PhiAnimator.createTexture(gl);
        this.tex3 = PhiAnimator.createTexture(gl);
    }

    // Dots are easier to draw with the 2D canvas API; these images become the
    // three input layers sampled by the WebGL fragment shader.
    static makeCanvas(width, height) {
        const c =
            document.createElement(
                "canvas"
            );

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


    updateCanvas(
        ctx,
        colour,
        xOffset
    )
    {
        // Rebuild this layer each frame so changes to dot count, radius, or shift
        // are reflected immediately rather than accumulating old drawings.
        ctx.clearRect(
            0,
            0,
            canvas.width,
            canvas.height
        );

        // Keep a fixed number of rows while the user-controlled count changes columns.
        const yDotCount = 10;
        for(let j=0; j<yDotCount; j++) 
        for(let i = 0; i < dotCount; i++) {
            const x = (i+1)/(dotCount+1) * canvas.width + xOffset * Math.sin(0.1*i-0.5*dotCount+Math.sin(0.4*j));
            const y = (j+1)/(yDotCount+1) * canvas.height;

            drawCircle(
                ctx,
                x,
                y,
                dotRadius,
                colour
            );
        }

        // const x = canvas.width * 0.5 + xOffset;

        // const y = canvas.height * 0.5 + yOffset;

        // drawCircle(
        //     ctx,
        //     x,
        //     y,
        //     dotRadius,
        //     colour
        // );
    }


    uploadTexture(
        tex,
        sourceCanvas
    )
    {
        // Copy the current 2D canvas pixels into the GPU texture used by the shader.
        gl.bindTexture(
            gl.TEXTURE_2D,
            tex
        );

        gl.texImage2D(
            gl.TEXTURE_2D,
            0,
            gl.RGBA,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            sourceCanvas
        );
    }


    // ====================================================
    // RENDER LOOP
    // ====================================================

    render(timeMs)
    {
        // requestAnimationFrame supplies milliseconds; omega is radians per second.
        const timeS = timeMs * 0.001;
        let deltaTimeS = timeS - previousTimeS;
        previousTimeS = timeS;
        omegaT += omega * deltaTimeS;

        // Render matching dot patterns into three layers, offsetting the outer two.
        updateCanvas(
            ctx1,
            "rgba(255,0,0,1)",
            -shift // , -shift*s
        );

        updateCanvas(
            ctx2,
            "rgba(255,0,0,1)",
            0.0 // , 0.0
        );

        updateCanvas(
            ctx3,
            "rgba(255,0,0,1)",
            +shift // *c, +shift*s
        );

        uploadTexture(
            tex1,
            c1
        );

        uploadTexture(
            tex2,
            c2
        );

        uploadTexture(
            tex3,
            c3
        );

        // Match WebGL's rendering region to the canvas drawing buffer.
        gl.viewport(
            0,
            0,
            canvas.width,
            canvas.height
        );

        gl.clearColor(
            0,
            0,
            0,
            1
        );

        gl.clear(
            gl.COLOR_BUFFER_BIT
        );

        gl.useProgram(
            program
        );

        gl.bindVertexArray(
            vao
        );

        // Bind each layer to its sampler slot for this draw.
        gl.activeTexture(
            gl.TEXTURE0
        );

        gl.bindTexture(
            gl.TEXTURE_2D,
            tex1
        );

        gl.uniform1i(
            gl.getUniformLocation(
                program,
                "tex1"
            ),
            0
        );

        gl.activeTexture(
            gl.TEXTURE1
        );

        gl.bindTexture(
            gl.TEXTURE_2D,
            tex2
        );

        gl.uniform1i(
            gl.getUniformLocation(
                program,
                "tex2"
            ),
            1
        );

        gl.activeTexture(
            gl.TEXTURE2
        );

        gl.bindTexture(
            gl.TEXTURE_2D,
            tex3
        );

        gl.uniform1i(
            gl.getUniformLocation(
                program,
                "tex3"
            ),
            2
        );

        gl.uniform1f(
            omegaTLocation,
            omegaT
        );

        // These uniforms are updated every frame so control edits take effect
        // without rebuilding the shader program.
        gl.uniform1f(
            brightnessOscillationAmplitudeLocation,
            brightnessOscillationAmplitude
        );

        gl.drawArrays(
            gl.TRIANGLES,
            0,
            6
        );

        requestAnimationFrame(
            render
        );
    }

}
