// WebGL2 video renderer with transform support

const vertexShaderSource = `#version 300 es
in vec2 a_position;
in vec2 a_texCoord;
out vec2 v_texCoord;

uniform mat3 u_matrix;

void main() {
  vec3 position = u_matrix * vec3(a_position, 1.0);
  gl_Position = vec4(position.xy, 0.0, 1.0);
  v_texCoord = a_texCoord;
}
`;

const fragmentShaderSource = `#version 300 es
precision highp float;

in vec2 v_texCoord;
out vec4 outColor;

uniform sampler2D u_texture;
uniform float u_opacity;
uniform float u_brightness;  // -1 to 1
uniform float u_contrast;    // -1 to 1
uniform float u_saturation;  // -1 to 1
uniform float u_blur;        // 0 to 20

// Simple box blur
vec4 applyBlur(sampler2D tex, vec2 uv, float amount) {
  if (amount < 0.01) return texture(tex, uv);

  vec4 color = vec4(0.0);
  float total = 0.0;
  float pixelSize = amount * 0.001;

  for (float x = -4.0; x <= 4.0; x += 1.0) {
    for (float y = -4.0; y <= 4.0; y += 1.0) {
      color += texture(tex, uv + vec2(x, y) * pixelSize);
      total += 1.0;
    }
  }

  return color / total;
}

void main() {
  // Apply blur
  vec4 color = applyBlur(u_texture, v_texCoord, u_blur);

  // Apply brightness
  color.rgb += u_brightness;

  // Apply contrast
  color.rgb = (color.rgb - 0.5) * (1.0 + u_contrast) + 0.5;

  // Apply saturation
  float gray = dot(color.rgb, vec3(0.299, 0.587, 0.114));
  color.rgb = mix(vec3(gray), color.rgb, 1.0 + u_saturation);

  outColor = vec4(color.rgb, color.a * u_opacity);
}
`;

function createShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;

  gl.shaderSource(shader, source);
  gl.compileShader(shader);

  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error('Shader compile error:', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }

  return shader;
}

function createProgram(
  gl: WebGL2RenderingContext,
  vertexShader: WebGLShader,
  fragmentShader: WebGLShader
): WebGLProgram | null {
  const program = gl.createProgram();
  if (!program) return null;

  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error('Program link error:', gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }

  return program;
}

export interface Transform {
  x: number;
  y: number;
  scale: number;
  rotation: number;
}

export class WebGLVideoRenderer {
  private gl: WebGL2RenderingContext;
  private canvas: HTMLCanvasElement;
  private offscreenCanvas: OffscreenCanvas;
  private ctx2d: CanvasRenderingContext2D | null = null;
  private program: WebGLProgram;
  private texture: WebGLTexture;
  private vao: WebGLVertexArrayObject;
  private width: number;
  private height: number;

  // Uniform locations
  private u_matrix: WebGLUniformLocation | null;
  private u_opacity: WebGLUniformLocation | null;
  private u_brightness: WebGLUniformLocation | null;
  private u_contrast: WebGLUniformLocation | null;
  private u_saturation: WebGLUniformLocation | null;
  private u_blur: WebGLUniformLocation | null;

  constructor(canvas: HTMLCanvasElement, width: number, height: number) {
    this.canvas = canvas;

    // Create offscreen canvas for WebGL rendering
    this.offscreenCanvas = new OffscreenCanvas(width, height);
    this.width = width;
    this.height = height;

    // Get WebGL context from offscreen canvas
    const gl = this.offscreenCanvas.getContext('webgl2');
    if (!gl) {
      throw new Error('WebGL2 not supported');
    }
    this.gl = gl;

    // Get 2D context from main canvas for compositing
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) {
      throw new Error('2D context not supported');
    }
    this.ctx2d = ctx2d;

    // Create shaders and program
    const vertexShader = createShader(gl, gl.VERTEX_SHADER, vertexShaderSource);
    const fragmentShader = createShader(gl, gl.FRAGMENT_SHADER, fragmentShaderSource);

    if (!vertexShader || !fragmentShader) {
      throw new Error('Failed to create shaders');
    }

    const program = createProgram(gl, vertexShader, fragmentShader);
    if (!program) {
      throw new Error('Failed to create program');
    }
    this.program = program;

    // Get uniform locations
    this.u_matrix = gl.getUniformLocation(program, 'u_matrix');
    this.u_opacity = gl.getUniformLocation(program, 'u_opacity');
    this.u_brightness = gl.getUniformLocation(program, 'u_brightness');
    this.u_contrast = gl.getUniformLocation(program, 'u_contrast');
    this.u_saturation = gl.getUniformLocation(program, 'u_saturation');
    this.u_blur = gl.getUniformLocation(program, 'u_blur');

    // Create texture
    const texture = gl.createTexture();
    if (!texture) {
      throw new Error('Failed to create texture');
    }
    this.texture = texture;

    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    // Create vertex array object and buffers
    const vao = gl.createVertexArray();
    if (!vao) {
      throw new Error('Failed to create VAO');
    }
    this.vao = vao;

    gl.bindVertexArray(vao);

    // Position buffer (quad that fills the canvas)
    const positions = new Float32Array([
      -1, -1,  // bottom left
       1, -1,  // bottom right
      -1,  1,  // top left
       1,  1,  // top right
    ]);

    const positionBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);

    const a_position = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(a_position);
    gl.vertexAttribPointer(a_position, 2, gl.FLOAT, false, 0, 0);

    // Texture coordinate buffer
    const texCoords = new Float32Array([
      0, 1,  // bottom left
      1, 1,  // bottom right
      0, 0,  // top left
      1, 0,  // top right
    ]);

    const texCoordBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, texCoordBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, texCoords, gl.STATIC_DRAW);

    const a_texCoord = gl.getAttribLocation(program, 'a_texCoord');
    gl.enableVertexAttribArray(a_texCoord);
    gl.vertexAttribPointer(a_texCoord, 2, gl.FLOAT, false, 0, 0);

    gl.bindVertexArray(null);

    // Set viewport
    gl.viewport(0, 0, width, height);

    // Enable blending for opacity
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  private createTransformMatrix(transform: Transform): Float32Array {
    const { x, y, scale, rotation } = transform;

    // Convert rotation to radians
    const rad = (rotation * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    // Normalize coordinates to [-1, 1] space
    const tx = x / (this.width / 2);
    const ty = -y / (this.height / 2);

    // Create transformation matrix (column-major order for WebGL)
    // Scale -> Rotate -> Translate
    const matrix = new Float32Array([
      scale * cos, scale * sin, 0,
      -scale * sin, scale * cos, 0,
      tx, ty, 1,
    ]);

    return matrix;
  }

  clear(): void {
    const gl = this.gl;
    gl.clearColor(0.04, 0.04, 0.04, 1.0); // #0a0a0a
    gl.clear(gl.COLOR_BUFFER_BIT);

    // Clear main canvas
    if (this.ctx2d) {
      this.ctx2d.fillStyle = '#0a0a0a';
      this.ctx2d.fillRect(0, 0, this.width, this.height);
    }
  }

  render(
    video: HTMLVideoElement,
    transform: Transform,
    opacity: number,
    effects?: {
      brightness?: number;
      contrast?: number;
      saturation?: number;
      blur?: number;
    }
  ): void {
    const gl = this.gl;

    // Clear the canvas
    this.clear();

    // Check if video has data
    if (!video || video.readyState < video.HAVE_CURRENT_DATA) {
      return;
    }

    // Update texture with video frame
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);

    // Use program
    gl.useProgram(this.program);

    // Set transform uniforms
    const matrix = this.createTransformMatrix(transform);
    gl.uniformMatrix3fv(this.u_matrix, false, matrix);
    gl.uniform1f(this.u_opacity, opacity);

    // Set effect uniforms (normalized to -1 to 1 or 0 to 20 range)
    gl.uniform1f(this.u_brightness, (effects?.brightness ?? 0) / 100);
    gl.uniform1f(this.u_contrast, (effects?.contrast ?? 0) / 100);
    gl.uniform1f(this.u_saturation, (effects?.saturation ?? 0) / 100);
    gl.uniform1f(this.u_blur, effects?.blur ?? 0);

    // Bind VAO and draw
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);

    // Composite offscreen WebGL canvas onto main canvas
    if (this.ctx2d) {
      this.ctx2d.drawImage(this.offscreenCanvas as unknown as CanvasImageSource, 0, 0);
    }
  }

  // Render captions on top of the WebGL-rendered video
  renderCaptions(captions: CaptionData[]): void {
    if (captions.length === 0) return;

    const ctx = this.ctx2d;
    if (!ctx) return;

    captions.forEach(caption => {
      const {
        text,
        words,
        currentWordIndex,
        fontSize,
        fontFamily,
        fontWeight,
        color,
        highlightColor,
        backgroundColor,
        padding,
        borderRadius,
        position,
        alignment,
        shadow,
      } = caption;

      // Calculate font size relative to canvas height
      const relativeFontSize = (fontSize / 960) * this.height;

      // Set font
      ctx.font = `${fontWeight} ${relativeFontSize}px ${fontFamily}`;
      ctx.textBaseline = 'middle';

      // Calculate position
      const x = (position.x / 100) * this.width;
      const y = (position.y / 100) * this.height;

      // Measure text
      let totalWidth = 0;
      const wordWidths: number[] = [];
      const wordTexts = words || [{ text, start: 0, end: 0 }];

      wordTexts.forEach((word, i) => {
        const wordText = word.text + (i < wordTexts.length - 1 ? ' ' : '');
        const metrics = ctx.measureText(wordText);
        wordWidths.push(metrics.width);
        totalWidth += metrics.width;
      });

      const textHeight = relativeFontSize * 1.2;
      const relativePadding = (padding / 960) * this.height;
      const relativeRadius = (borderRadius / 960) * this.height;

      // Calculate starting X position based on alignment
      let textStartX = x;
      if (alignment === 'center') textStartX = x - totalWidth / 2;
      else if (alignment === 'right') textStartX = x - totalWidth;

      const bgY = y - textHeight / 2;
      const bgWidth = totalWidth + relativePadding * 2;
      const bgHeight = textHeight + relativePadding * 2;

      // Draw shadow
      if (shadow?.enabled) {
        const relativeBlur = (shadow.blur / 960) * this.height;
        const relativeOffsetX = (shadow.offsetX / 960) * this.width;
        const relativeOffsetY = (shadow.offsetY / 960) * this.height;
        ctx.shadowColor = shadow.color;
        ctx.shadowBlur = relativeBlur;
        ctx.shadowOffsetX = relativeOffsetX;
        ctx.shadowOffsetY = relativeOffsetY;
      }

      // Draw background
      if (backgroundColor) {
        ctx.fillStyle = backgroundColor;
        ctx.beginPath();
        ctx.roundRect(
          textStartX - relativePadding,
          bgY - relativePadding,
          bgWidth,
          bgHeight,
          relativeRadius
        );
        ctx.fill();
      }

      // Reset shadow for text
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;

      // Draw text with word highlighting (always use left alignment for manual positioning)
      ctx.textAlign = 'left';
      let currentX = textStartX;
      wordTexts.forEach((word, i) => {
        const isHighlighted = i === currentWordIndex;
        const wordColor = isHighlighted ? (highlightColor || '#FFD700') : color;
        const wordText = word.text + (i < wordTexts.length - 1 ? ' ' : '');

        ctx.fillStyle = wordColor;
        ctx.fillText(wordText, currentX, y);
        currentX += wordWidths[i];
      });
    });
  }

  dispose(): void {
    const gl = this.gl;
    gl.deleteTexture(this.texture);
    gl.deleteVertexArray(this.vao);
    gl.deleteProgram(this.program);
  }
}

// Caption data for rendering
export interface CaptionData {
  text: string;
  words?: Array<{ text: string; start: number; end: number }>;
  currentWordIndex: number;
  fontSize: number;
  fontFamily: string;
  fontWeight: number;
  color: string;
  highlightColor?: string;
  backgroundColor?: string;
  padding: number;
  borderRadius: number;
  position: { x: number; y: number };
  alignment: 'left' | 'center' | 'right';
  shadow?: {
    enabled: boolean;
    blur: number;
    offsetX: number;
    offsetY: number;
    color: string;
  };
}
