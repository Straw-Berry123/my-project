/* 极简 WebGL2 工具层：程序、纹理、帧缓冲、异步回读、矩阵。 */
(function () {
  const SEM = (window.SEM = window.SEM || {});

  class GL {
    constructor(canvas) {
      const gl = canvas.getContext('webgl2', {
        alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false,
        powerPreference: 'high-performance', preserveDrawingBuffer: false,
      });
      if (!gl) throw new Error('此浏览器不支持 WebGL2');
      this.gl = gl;
      if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('显卡不支持浮点渲染目标 (EXT_color_buffer_float)');
      this.floatBlend = !!gl.getExtension('EXT_float_blend');
      gl.getExtension('OES_texture_float_linear');
      this.parallel = gl.getExtension('KHR_parallel_shader_compile');
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      this.renderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      this.vao = gl.createVertexArray();
      gl.bindVertexArray(this.vao);
      this.pending = [];
    }

    /* 并行编译：先提交全部着色器，再统一等待链接完成 */
    program(name, vs, fs) {
      const gl = this.gl, p = gl.createProgram();
      const mk = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, '#version 300 es\nprecision highp float;precision highp int;precision highp sampler3D;precision highp sampler2D;\n' + src);
        gl.compileShader(s); gl.attachShader(p, s); return s;
      };
      const prog = { name, p, v: mk(gl.VERTEX_SHADER, vs), f: mk(gl.FRAGMENT_SHADER, fs), u: null };
      gl.linkProgram(p);
      this.pending.push(prog);
      return prog;
    }

    async ready(onProgress) {
      const gl = this.gl, total = this.pending.length;
      let done = 0;
      for (const pr of this.pending) {
        if (this.parallel) {
          while (!gl.getProgramParameter(pr.p, this.parallel.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 12));
        }
        if (!gl.getProgramParameter(pr.p, gl.LINK_STATUS)) {
          const log = [gl.getShaderInfoLog(pr.v), gl.getShaderInfoLog(pr.f), gl.getProgramInfoLog(pr.p)].filter(Boolean).join('\n');
          throw new Error(`着色器 ${pr.name} 编译失败\n${log}`);
        }
        pr.u = {};
        const n = gl.getProgramParameter(pr.p, gl.ACTIVE_UNIFORMS);
        let unit = 0;
        for (let i = 0; i < n; i++) {
          const a = gl.getActiveUniform(pr.p, i), key = a.name.replace('[0]', '');
          const samp = a.type === gl.SAMPLER_2D || a.type === gl.SAMPLER_3D;
          pr.u[key] = { loc: gl.getUniformLocation(pr.p, a.name), type: a.type, size: a.size, unit: samp ? unit++ : -1 };
        }
        done++;
        onProgress && onProgress(done / total, pr.name);
        await new Promise((r) => setTimeout(r, 0));
      }
      this.pending = [];
    }

    use(pr, uniforms) {
      const gl = this.gl;
      gl.useProgram(pr.p);
      if (uniforms) for (const k in uniforms) this.set(pr, k, uniforms[k]);
    }

    set(pr, k, v) {
      const gl = this.gl, u = pr.u[k];
      if (!u || v === undefined) return;
      switch (u.type) {
        case gl.FLOAT: u.size > 1 ? gl.uniform1fv(u.loc, v) : gl.uniform1f(u.loc, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(u.loc, v); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(u.loc, v); break;
        case gl.FLOAT_VEC4: gl.uniform4fv(u.loc, v); break;
        case gl.INT: case gl.BOOL: gl.uniform1i(u.loc, v); break;
        case gl.UNSIGNED_INT: gl.uniform1ui(u.loc, v >>> 0); break;
        case gl.INT_VEC2: gl.uniform2iv(u.loc, v); break;
        case gl.FLOAT_MAT3: gl.uniformMatrix3fv(u.loc, false, v); break;
        case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.loc, false, v); break;
        case gl.SAMPLER_2D: gl.activeTexture(gl.TEXTURE0 + u.unit); gl.bindTexture(gl.TEXTURE_2D, v.tex || v); gl.uniform1i(u.loc, u.unit); break;
        case gl.SAMPLER_3D: gl.activeTexture(gl.TEXTURE0 + u.unit); gl.bindTexture(gl.TEXTURE_3D, v.tex || v); gl.uniform1i(u.loc, u.unit); break;
      }
    }

    texture(w, h, internal, { filter = 'nearest', wrap = 'clamp', data = null } = {}) {
      const gl = this.gl, tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE15);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl[internal], w, h);
      const f = filter === 'linear' ? gl.LINEAR : gl.NEAREST, wr = wrap === 'repeat' ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wr);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wr);
      return { tex, w, h, internal };
    }

    texture3D(w, h, d, internal) {
      const gl = this.gl, tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE15);
      gl.bindTexture(gl.TEXTURE_3D, tex);
      gl.texStorage3D(gl.TEXTURE_3D, 1, gl[internal], w, h, d);
      for (const p of ['TEXTURE_MIN_FILTER', 'TEXTURE_MAG_FILTER']) gl.texParameteri(gl.TEXTURE_3D, gl[p], gl.LINEAR);
      for (const p of ['TEXTURE_WRAP_S', 'TEXTURE_WRAP_T', 'TEXTURE_WRAP_R']) gl.texParameteri(gl.TEXTURE_3D, gl[p], gl.CLAMP_TO_EDGE);
      return { tex, w, h, d };
    }

    fbo(textures, { depth = false } = {}) {
      const gl = this.gl, fb = gl.createFramebuffer(), list = Array.isArray(textures) ? textures : [textures];
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      list.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t.tex, 0));
      gl.drawBuffers(list.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
      let rb = null;
      if (depth) {
        rb = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, list[0].w, list[0].h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
      }
      const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      if (st !== gl.FRAMEBUFFER_COMPLETE) throw new Error('帧缓冲不完整 0x' + st.toString(16));
      return { fb, rb, tex: list, w: list[0].w, h: list[0].h };
    }

    disposeFbo(f) {
      if (!f) return;
      const gl = this.gl;
      f.tex.forEach((t) => gl.deleteTexture(t.tex));
      if (f.rb) gl.deleteRenderbuffer(f.rb);
      gl.deleteFramebuffer(f.fb);
    }

    target(f) {
      const gl = this.gl;
      gl.bindFramebuffer(gl.FRAMEBUFFER, f ? f.fb : null);
      if (f) gl.viewport(0, 0, f.w, f.h);
    }

    tri() { this.gl.drawArrays(this.gl.TRIANGLES, 0, 3); }

    blend(mode) {
      const gl = this.gl;
      if (!mode) return gl.disable(gl.BLEND);
      gl.enable(gl.BLEND);
      gl.blendEquation(gl.FUNC_ADD);
      if (mode === 'add') gl.blendFunc(gl.ONE, gl.ONE);
      else if (mode === 'over') gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }

    mesh(data, layout) {
      const gl = this.gl, vao = gl.createVertexArray(), buf = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const stride = layout.reduce((a, b) => a + b, 0);
      let off = 0;
      layout.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, off * 4); off += n; });
      gl.bindVertexArray(this.vao);
      return { vao, count: data.length / stride };
    }

    drawMesh(m) {
      const gl = this.gl;
      gl.bindVertexArray(m.vao);
      gl.drawArrays(gl.TRIANGLES, 0, m.count);
      gl.bindVertexArray(this.vao);
    }
  }

  /* GPU 计时：每个实例同一时刻只有一个在途查询；不支持时 ms 保持 null */
  class GpuTimer {
    constructor(G) { this.gl = G.gl; this.ext = G.gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.q = null; this.open = false; this.ms = null; this.tag = 0; }
    begin(tag) { if (!this.ext || this.q) return; this.q = this.gl.createQuery(); this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, this.q); this.open = true; this.tag = tag; }
    end(tag) { if (!this.open) return; this.gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.open = false; if (tag !== undefined) this.tag = tag; }
    poll(cb) {
      if (!this.q || this.open) return; const gl = this.gl;
      if (!gl.getQueryParameter(this.q, gl.QUERY_RESULT_AVAILABLE)) return;
      const bad = gl.getParameter(this.ext.GPU_DISJOINT_EXT), t = gl.getQueryParameter(this.q, gl.QUERY_RESULT) / 1e6;
      gl.deleteQuery(this.q); this.q = null; if (!bad) { this.ms = t; cb(t, this.tag); }
    }
  }

  /* 非阻塞回读：PBO + fence。同一时刻只保留一个在途请求。 */
  class Readback {
    constructor(G, w, h, attachments = 1) {
      this.G = G; this.w = w; this.h = h; this.n = attachments; this.busy = false;
      this.data = Array.from({ length: attachments }, () => new Float32Array(w * h * 4));
    }
    /* 所有附件读入同一个 PBO。缓冲用完即删：反复写入同一个 STREAM_READ 缓冲时，
     * Chrome 会误报“未读先写”并刷满控制台。 */
    request(fbo, cb, tag) {
      if (this.busy) return false;
      const gl = this.G.gl, size = this.w * this.h * 16;
      this.pbo = gl.createBuffer();
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, size * this.n, gl.STREAM_READ);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fbo.fb);
      for (let i = 0; i < this.n; i++) {
        gl.readBuffer(gl.COLOR_ATTACHMENT0 + i);
        gl.readPixels(0, 0, this.w, this.h, gl.RGBA, gl.FLOAT, i * size);
      }
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      gl.readBuffer(gl.COLOR_ATTACHMENT0);
      this.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      this.busy = true; this.cb = cb; this.tag = tag;
      return true;
    }
    poll() {
      if (!this.busy) return;
      const gl = this.G.gl, s = gl.clientWaitSync(this.sync, 0, 0);
      if (s === gl.TIMEOUT_EXPIRED) return;
      gl.deleteSync(this.sync);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo);
      for (let i = 0; i < this.n; i++) gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, i * this.w * this.h * 16, this.data[i]);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      gl.deleteBuffer(this.pbo); this.pbo = null;
      this.busy = false;
      this.cb(this.data, this.tag);
    }
  }

  /* 列主序矩阵与向量 */
  const V = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: (a) => Math.hypot(a[0], a[1], a[2]),
    norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
    lerp: (a, b, t) => a.map((x, i) => x + (b[i] - x) * t),
  };
  const M = {
    perspective(fovy, aspect, n, f) {
      const t = 1 / Math.tan(fovy / 2);
      return new Float32Array([t / aspect, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]);
    },
    lookAt(eye, at, up) {
      const z = V.norm(V.sub(eye, at)), x = V.norm(V.cross(up, z)), y = V.cross(z, x);
      return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, eye), -V.dot(y, eye), -V.dot(z, eye), 1]);
    },
    mul(a, b) {
      const o = new Float32Array(16);
      for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      return o;
    },
    apply(m, p) {
      const [x, y, z] = p, w = m[3] * x + m[7] * y + m[11] * z + m[15];
      return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, (m[2] * x + m[6] * y + m[10] * z + m[14]) / w, w];
    },
  };

  Object.assign(SEM, { GL, GpuTimer, Readback, V, M });
  SEM.FULL_VS = 'void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}';
})();
