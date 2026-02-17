const app = document.getElementById("app");

if (!app) {
  throw new Error("#app element not found");
}

const canvas = document.createElement("canvas");
app.appendChild(canvas);

const gl = canvas.getContext("webgl");

if (!gl) {
  throw new Error("WebGL is not supported in this browser");
}

const vertexShaderSource = `
attribute vec3 aPosition;
attribute vec3 aColor;

uniform mat4 uProjection;
uniform mat4 uView;
uniform mat4 uModel;

varying vec3 vColor;

void main() {
  gl_Position = uProjection * uView * uModel * vec4(aPosition, 1.0);
  vColor = aColor;
}
`;

const fragmentShaderSource = `
precision mediump float;

varying vec3 vColor;

void main() {
  gl_FragColor = vec4(vColor, 1.0);
}
`;

function createShader(context: WebGLRenderingContext, type: number, source: string): WebGLShader {
  const shader = context.createShader(type);

  if (!shader) {
    throw new Error("Failed to create shader");
  }

  context.shaderSource(shader, source);
  context.compileShader(shader);

  if (!context.getShaderParameter(shader, context.COMPILE_STATUS)) {
    const info = context.getShaderInfoLog(shader) ?? "Unknown shader compile error";
    context.deleteShader(shader);
    throw new Error(info);
  }

  return shader;
}

function createProgram(context: WebGLRenderingContext, vertexSource: string, fragmentSource: string): WebGLProgram {
  const vertexShader = createShader(context, context.VERTEX_SHADER, vertexSource);
  const fragmentShader = createShader(context, context.FRAGMENT_SHADER, fragmentSource);

  const program = context.createProgram();

  if (!program) {
    throw new Error("Failed to create WebGL program");
  }

  context.attachShader(program, vertexShader);
  context.attachShader(program, fragmentShader);
  context.linkProgram(program);

  if (!context.getProgramParameter(program, context.LINK_STATUS)) {
    const info = context.getProgramInfoLog(program) ?? "Unknown program link error";
    context.deleteProgram(program);
    throw new Error(info);
  }

  context.deleteShader(vertexShader);
  context.deleteShader(fragmentShader);

  return program;
}

const program = createProgram(gl, vertexShaderSource, fragmentShaderSource);
gl.useProgram(program);

const positionLocation = gl.getAttribLocation(program, "aPosition");
const colorLocation = gl.getAttribLocation(program, "aColor");
const projectionLocation = gl.getUniformLocation(program, "uProjection");
const viewLocation = gl.getUniformLocation(program, "uView");
const modelLocation = gl.getUniformLocation(program, "uModel");

if (projectionLocation === null || viewLocation === null || modelLocation === null) {
  throw new Error("Failed to get uniform locations");
}

const vertices = new Float32Array([
  -1, -1,  1,  1, 0, 0,
   1, -1,  1,  0, 1, 0,
   1,  1,  1,  0, 0, 1,
  -1,  1,  1,  1, 1, 0,

  -1, -1, -1,  1, 0, 1,
   1, -1, -1,  0, 1, 1,
   1,  1, -1,  1, 1, 1,
  -1,  1, -1,  0.2, 0.2, 0.2,
]);

const indices = new Uint16Array([
  0, 1, 2, 0, 2, 3,
  1, 5, 6, 1, 6, 2,
  5, 4, 7, 5, 7, 6,
  4, 0, 3, 4, 3, 7,
  3, 2, 6, 3, 6, 7,
  4, 5, 1, 4, 1, 0,
]);

const vertexBuffer = gl.createBuffer();
const indexBuffer = gl.createBuffer();

if (!vertexBuffer || !indexBuffer) {
  throw new Error("Failed to create buffers");
}

gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);

gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

const stride = 6 * Float32Array.BYTES_PER_ELEMENT;
gl.enableVertexAttribArray(positionLocation);
gl.vertexAttribPointer(positionLocation, 3, gl.FLOAT, false, stride, 0);
gl.enableVertexAttribArray(colorLocation);
gl.vertexAttribPointer(colorLocation, 3, gl.FLOAT, false, stride, 3 * Float32Array.BYTES_PER_ELEMENT);

gl.enable(gl.DEPTH_TEST);

type Mat4 = Float32Array;

function createIdentity(): Mat4 {
  const out = new Float32Array(16);
  out[0] = 1;
  out[5] = 1;
  out[10] = 1;
  out[15] = 1;
  return out;
}

function createPerspective(fovRadians: number, aspect: number, near: number, far: number): Mat4 {
  const f = 1 / Math.tan(fovRadians / 2);
  const rangeInverse = 1 / (near - far);

  const out = new Float32Array(16);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (near + far) * rangeInverse;
  out[11] = -1;
  out[14] = 2 * near * far * rangeInverse;
  return out;
}

function createTranslation(x: number, y: number, z: number): Mat4 {
  const out = createIdentity();
  out[12] = x;
  out[13] = y;
  out[14] = z;
  return out;
}

function multiply(a: Mat4, b: Mat4): Mat4 {
  const out = new Float32Array(16);

  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      out[col + row * 4] =
        a[row * 4] * b[col] +
        a[row * 4 + 1] * b[col + 4] +
        a[row * 4 + 2] * b[col + 8] +
        a[row * 4 + 3] * b[col + 12];
    }
  }

  return out;
}

function createRotationX(angle: number): Mat4 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);

  const out = createIdentity();
  out[5] = c;
  out[6] = s;
  out[9] = -s;
  out[10] = c;
  return out;
}

function createRotationY(angle: number): Mat4 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);

  const out = createIdentity();
  out[0] = c;
  out[2] = -s;
  out[8] = s;
  out[10] = c;
  return out;
}

function resize(): void {
  const width = window.innerWidth;
  const height = window.innerHeight;

  canvas.width = Math.max(1, Math.floor(width * window.devicePixelRatio));
  canvas.height = Math.max(1, Math.floor(height * window.devicePixelRatio));
  gl.viewport(0, 0, canvas.width, canvas.height);
}

window.addEventListener("resize", resize);
resize();

const view = createTranslation(0, 0, -6);

function render(timeMs: number): void {
  const time = timeMs * 0.001;

  gl.clearColor(0.04, 0.06, 0.1, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  const aspect = canvas.width / canvas.height;
  const projection = createPerspective((60 * Math.PI) / 180, aspect, 0.1, 100);
  const rotX = createRotationX(time * 0.9);
  const rotY = createRotationY(time * 1.1);
  const model = multiply(rotY, rotX);

  gl.uniformMatrix4fv(projectionLocation, false, projection);
  gl.uniformMatrix4fv(viewLocation, false, view);
  gl.uniformMatrix4fv(modelLocation, false, model);

  gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
  requestAnimationFrame(render);
}

requestAnimationFrame(render);
