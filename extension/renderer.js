class AnimeRenderer {
  constructor(canvas, passes) {
    this.canvas = canvas;
    const gl = this.gl = canvas.getContext("webgl2", {alpha:false, antialias:false, depth:false});
    if (!gl) throw Error("WebGL2");
    if (!gl.getExtension("EXT_color_buffer_float")) {
      this.dispose();
      throw Error("WebGL2");
    }
    this.passes = passes;
    this.programs = new Map();
    this.targets = [];
    this.vertex = this.shader(gl.VERTEX_SHADER, `#version 300 es
      out vec2 uv;
      void main(){
        uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
        gl_Position = vec4(uv * 2.0 - 1.0, 0, 1);
      }`);
    this.present = {inputs:["MAIN"], body:"vec4 hook(){return MAIN_tex(vec2(uv.x,1.0-uv.y));}"};
  }

  shader(type, source) {
    const gl = this.gl;
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  }

  program(pass) {
    if (this.programs.has(pass)) return this.programs.get(pass);
    const gl = this.gl;
    const macros = pass.inputs.map(name => `
      uniform highp sampler2D ${name};
      #define ${name}_pos uv
      #define ${name}_size vec2(textureSize(${name},0))
      #define ${name}_pt (1.0 / ${name}_size)
      #define ${name}_tex(p) texture(${name},p)
      #define ${name}_texOff(d) texture(${name},uv+(d)*${name}_pt)
    `).join("\n");
    const fragment = this.shader(gl.FRAGMENT_SHADER, `#version 300 es
      precision highp float;
      in vec2 uv;
      out vec4 pixel;
      ${macros}
      ${pass.body}
      void main(){pixel=hook();}`);
    const program = gl.createProgram();
    gl.attachShader(program, this.vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(fragment);
    this.programs.set(pass, program);
    return program;
  }

  allocate(w, h, input = false) {
    const gl = this.gl;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, input ? gl.RGBA8 : gl.RGBA16F, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const framebuffer = input ? null : gl.createFramebuffer();
    if (framebuffer) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error("Framebuffer");
    }
    const target = {w,h,texture,framebuffer};
    this.targets.push(target);
    return target;
  }

  prepare(width, height, output) {
    const gl = this.gl;
    for (const target of this.targets) {
      gl.deleteTexture(target.texture);
      gl.deleteFramebuffer(target.framebuffer);
    }
    this.targets = [];
    const source = {w:width, h:height};
    const images = {MAIN:source, NATIVE:source, OUTPUT:output};
    const steps = [];
    for (const pass of [...this.passes, this.present]) {
      if (pass.condition && !dimension(pass.condition, images)) continue;
      const inputs = pass.inputs.map(name => images[name]);
      const result = pass === this.present ? output : {
        w: pass.width ? Math.round(dimension(pass.width, images)) : images.MAIN.w,
        h: pass.height ? Math.round(dimension(pass.height, images)) : images.MAIN.h
      };
      images[pass.output] = result;
      for (const input of inputs) input.last = steps.length;
      steps.push({pass, inputs, result, program:this.program(pass)});
    }

    // Reuse a texture only after the last reader of its previous contents.
    source.target = this.source = this.allocate(width, height, true);
    this.steps = steps.map(({pass, inputs, result, program}, index) => {
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw Error(gl.getAttachedShaders(program).map(s => gl.getShaderInfoLog(s)).join() + gl.getProgramInfoLog(program));
      }
      gl.useProgram(program);
      pass.inputs.forEach((name, unit) => gl.uniform1i(gl.getUniformLocation(program, name), unit));
      const {w,h} = result;
      if (result !== output) {
        result.target = this.targets.find(t => t.framebuffer && t.last < index && t.w === w && t.h === h)
          || this.allocate(w,h);
        result.target.last = result.last ?? index;
      }
      return {program, textures:inputs.map(i => i.target.texture), w,h, framebuffer:result.target?.framebuffer ?? null};
    });
  }

  draw(video, w, h) {
    const gl = this.gl;
    const key = [video.videoWidth, video.videoHeight, w, h].join("/");
    if (key !== this.key) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.prepare(video.videoWidth, video.videoHeight, {w,h});
      this.key = key;
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.source.texture);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, video);
    for (const step of this.steps) {
      gl.useProgram(step.program);
      gl.bindFramebuffer(gl.FRAMEBUFFER, step.framebuffer);
      gl.viewport(0,0,step.w,step.h);
      step.textures.forEach((texture, unit) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, texture);
      });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    if (gl.isContextLost() || (this.validated !== key && gl.getError() !== gl.NO_ERROR)) throw Error("GPU");
    this.validated = key;
  }

  dispose() {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
