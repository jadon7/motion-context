type NodeSize = { width: number; height: number };
type ColorInfo = { a: string; b: string };
type FontInfo = { a: string; b: string };
type EffectsInfo = { a: string; b: string };
type StrokeInfo = { a: string; b: string };
type CornerInfo = { a: string; b: string };
type Mixed = PluginAPI['mixed'];

type NodeSnapshot = {
  id: string;
  name: string;
  bounds: Rect;
  size: NodeSize;
  opacity: number | null;
  rotation: number | null;
};

type MetricsPayload =
  | {
      type: 'metrics';
      ok: true;
      a: NodeSnapshot;
      b: NodeSnapshot;
      distance: { x: number; y: number };
      sizeDiff: { width: number; height: number };
      opacityDiff: number | null;
      rotationDiff: number | null;
      color: ColorInfo | null;
      stroke: StrokeInfo | null;
      corner: CornerInfo | null;
      font: FontInfo | null;
      effects: EffectsInfo | null;
    }
  | { type: 'metrics'; ok: false; reason: string };

figma.showUI(__html__, { width: 320, height: 500 });

function hasSize(node: SceneNode): node is SceneNode & NodeSize {
  return typeof (node as unknown as { width?: unknown }).width === 'number'
    && typeof (node as unknown as { height?: unknown }).height === 'number';
}

function hasOpacity(node: SceneNode): node is SceneNode & { opacity: number } {
  return typeof (node as unknown as { opacity?: unknown }).opacity === 'number';
}

function hasRotation(node: SceneNode): node is SceneNode & { rotation: number } {
  return typeof (node as unknown as { rotation?: unknown }).rotation === 'number';
}

const VECTOR_TYPES = new Set<SceneNode['type']>([
  'BOOLEAN_OPERATION',
  'ELLIPSE',
  'LINE',
  'POLYGON',
  'RECTANGLE',
  'STAR',
  'VECTOR',
]);

function isVectorNode(node: SceneNode): node is SceneNode & GeometryMixin {
  return VECTOR_TYPES.has(node.type);
}

function hasStrokes(node: SceneNode): node is SceneNode & GeometryMixin {
  return typeof (node as unknown as { strokes?: unknown }).strokes !== 'undefined';
}

function hasCornerRadius(node: SceneNode): node is SceneNode & CornerMixin {
  return typeof (node as unknown as { cornerRadius?: unknown }).cornerRadius !== 'undefined';
}

function hasRectangleCorners(node: SceneNode): node is SceneNode & RectangleCornerMixin {
  const corners = node as unknown as {
    topLeftRadius?: unknown;
    topRightRadius?: unknown;
    bottomLeftRadius?: unknown;
    bottomRightRadius?: unknown;
  };
  return typeof corners.topLeftRadius === 'number'
    && typeof corners.topRightRadius === 'number'
    && typeof corners.bottomLeftRadius === 'number'
    && typeof corners.bottomRightRadius === 'number';
}

function toHexComponent(value: number): string {
  const hex = Math.round(value).toString(16);
  return hex.length === 1 ? `0${hex}` : hex;
}

function toColorString(color: RGB, alphaOverride?: number): string {
  const r = Math.round(color.r * 255);
  const g = Math.round(color.g * 255);
  const b = Math.round(color.b * 255);
  const alphaFromColor = typeof (color as RGBA).a === 'number' ? (color as RGBA).a : 1;
  const alpha = typeof alphaOverride === 'number' ? alphaOverride : alphaFromColor;
  const roundedAlpha = Math.round(alpha * 100) / 100;
  if (roundedAlpha < 1) return `rgba(${r}, ${g}, ${b}, ${roundedAlpha})`;
  return `#${toHexComponent(r)}${toHexComponent(g)}${toHexComponent(b)}`;
}

function toHexColorString(color: RGB): string {
  const r = Math.round(color.r * 255);
  const g = Math.round(color.g * 255);
  const b = Math.round(color.b * 255);
  return `#${toHexComponent(r)}${toHexComponent(g)}${toHexComponent(b)}`;
}

function getSolidFillColor(node: SceneNode): string | null {
  if (!isVectorNode(node)) return null;
  const fills = node.fills;
  if (!Array.isArray(fills)) return null;
  const solid = fills.find(
    (paint): paint is SolidPaint => paint.type === 'SOLID' && paint.visible !== false,
  );
  if (!solid) return null;
  const alpha = typeof solid.opacity === 'number' ? solid.opacity : 1;
  return toColorString(solid.color, alpha);
}

function getStrokeSummary(node: SceneNode): string | null {
  if (!hasStrokes(node)) return null;
  const strokes = (node as SceneNode & GeometryMixin).strokes;
  if (!Array.isArray(strokes)) return null;
  const visible = strokes.filter((paint) => paint.visible !== false);
  if (visible.length === 0) return '';

  const solid = visible.find(
    (paint): paint is SolidPaint => paint.type === 'SOLID' && paint.visible !== false,
  );
  const colorText = solid
    ? toColorString(solid.color, typeof solid.opacity === 'number' ? solid.opacity : 1)
    : visible[0].type;

  const parts: string[] = [];
  if (colorText) parts.push(colorText);

  const strokeWeight = (node as unknown as { strokeWeight?: unknown }).strokeWeight;
  if (typeof strokeWeight === 'number') parts.push(`${formatNumber(strokeWeight)}px`);

  return parts.join(' · ');
}

function isMixed(value: unknown): value is Mixed {
  return value === figma.mixed;
}

function formatFontName(value: FontName | Mixed): string {
  if (isMixed(value)) return 'Mixed';
  return `${value.family}/${value.style}`;
}

function formatFontSize(value: number | Mixed): string {
  if (isMixed(value)) return 'Mixed';
  return `${value}px`;
}

function formatLineHeight(value: LineHeight | Mixed): string {
  if (isMixed(value)) return 'Mixed';
  if (value.unit === 'AUTO') return 'Auto';
  if (value.unit === 'PIXELS') return `${value.value}px`;
  return `${value.value}%`;
}

function formatLetterSpacing(value: LetterSpacing | Mixed): string {
  if (isMixed(value)) return 'Mixed';
  if (value.unit === 'PIXELS') return `${value.value}px`;
  return `${value.value}%`;
}

function formatFontInfo(node: TextNode): string {
  const name = formatFontName(node.fontName);
  const size = formatFontSize(node.fontSize);
  const lineHeight = formatLineHeight(node.lineHeight);
  const letterSpacing = formatLetterSpacing(node.letterSpacing);
  return `${name} · ${size} · LH ${lineHeight} · LS ${letterSpacing}`;
}

function formatNumber(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return `${rounded}`;
}

function formatCornerValue(value: number): string {
  return `${formatNumber(value)}px`;
}

function getCornerSummary(node: SceneNode): string | null {
  if (!hasCornerRadius(node)) return null;
  const cornerRadius = (node as SceneNode & CornerMixin).cornerRadius;

  let radiusText = '';
  if (isMixed(cornerRadius)) {
    if (hasRectangleCorners(node)) {
      radiusText = `TL ${formatCornerValue(node.topLeftRadius)} TR ${formatCornerValue(node.topRightRadius)} BR ${formatCornerValue(node.bottomRightRadius)} BL ${formatCornerValue(node.bottomLeftRadius)}`;
    } else {
      radiusText = 'Mixed';
    }
  } else {
    radiusText = formatCornerValue(cornerRadius);
  }

  const smoothing = (node as SceneNode & CornerMixin).cornerSmoothing;
  const smoothingText = typeof smoothing === 'number' ? `平滑 ${formatNumber(smoothing)}` : '';
  return smoothingText ? `${radiusText} · ${smoothingText}` : radiusText;
}

function formatEffect(effect: Effect): string {
  switch (effect.type) {
    case 'DROP_SHADOW':
    case 'INNER_SHADOW': {
      const label = effect.type === 'DROP_SHADOW' ? 'Shadow' : 'Inner Shadow';
      const offsetX = formatNumber(effect.offset.x);
      const offsetY = formatNumber(effect.offset.y);
      const radius = formatNumber(effect.radius);
      const spread = formatNumber(effect.spread ?? 0);
      const color = toHexColorString(effect.color);
      return `${label} ${offsetX},${offsetY} blur ${radius} spread ${spread} ${color}`;
    }
    case 'LAYER_BLUR':
      return `Blur ${formatNumber(effect.radius)}`;
    case 'BACKGROUND_BLUR':
      return `Bg Blur ${formatNumber(effect.radius)}`;
    default:
      return effect.type;
  }
}

function getEffectsSummary(node: SceneNode): string | null {
  if (!('effects' in node)) return null;
  const effects = (node as SceneNode & { effects: ReadonlyArray<Effect> }).effects;
  if (!Array.isArray(effects)) return null;
  const visible = effects.filter((effect) => effect.visible !== false);
  if (visible.length === 0) return '';
  const formatted = visible.map(formatEffect);
  const maxItems = 3;
  if (formatted.length > maxItems) {
    return `${formatted.slice(0, maxItems).join(' ; ')} +${formatted.length - maxItems}`;
  }
  return formatted.join(' ; ');
}

function getAbsoluteBounds(node: SceneNode): Rect | null {
  const bbox = (node as unknown as { absoluteBoundingBox?: Rect | null }).absoluteBoundingBox;
  if (bbox) return { x: bbox.x, y: bbox.y, width: bbox.width, height: bbox.height };

  if (!hasSize(node)) return null;

  const transform = node.absoluteTransform;
  const x = transform[0][2];
  const y = transform[1][2];
  return { x, y, width: node.width, height: node.height };
}

function snapshotNode(node: SceneNode): NodeSnapshot | null {
  const bounds = getAbsoluteBounds(node);
  if (!bounds) return null;

  const size = hasSize(node) ? { width: node.width, height: node.height } : { width: bounds.width, height: bounds.height };

  return {
    id: node.id,
    name: node.name,
    bounds,
    size,
    opacity: hasOpacity(node) ? node.opacity : null,
    rotation: hasRotation(node) ? node.rotation : null,
  };
}

function normalizeAngleDelta(deg: number): number {
  // Map into (-180, 180]
  let d = deg % 360;
  if (d <= -180) d += 360;
  if (d > 180) d -= 360;
  return d;
}

function computeAndPostMetrics(): void {
  const selection = figma.currentPage.selection;
  if (selection.length !== 2) {
    const payload: MetricsPayload = { type: 'metrics', ok: false, reason: '请选择两个元素以显示差异' };
    figma.ui.postMessage(payload);
    return;
  }

  const [aNode, bNode] = selection;
  const a = snapshotNode(aNode);
  const b = snapshotNode(bNode);
  if (!a || !b) {
    const payload: MetricsPayload = { type: 'metrics', ok: false, reason: '所选元素不支持计算边界/尺寸' };
    figma.ui.postMessage(payload);
    return;
  }

  const aCenterX = a.bounds.x + a.bounds.width / 2;
  const aCenterY = a.bounds.y + a.bounds.height / 2;
  const bCenterX = b.bounds.x + b.bounds.width / 2;
  const bCenterY = b.bounds.y + b.bounds.height / 2;
  const distanceX = Math.abs(bCenterX - aCenterX);
  const distanceY = Math.abs(bCenterY - aCenterY);

  const sizeDiffW = b.size.width - a.size.width;
  const sizeDiffH = b.size.height - a.size.height;

  const opacityDiff = a.opacity != null && b.opacity != null ? b.opacity - a.opacity : null;
  const rotationDiff = a.rotation != null && b.rotation != null ? normalizeAngleDelta(b.rotation - a.rotation) : null;

  const colorA = getSolidFillColor(aNode);
  const colorB = getSolidFillColor(bNode);
  const color = colorA && colorB ? { a: colorA, b: colorB } : null;

  const strokeA = getStrokeSummary(aNode);
  const strokeB = getStrokeSummary(bNode);
  const stroke = strokeA != null && strokeB != null
    ? (strokeA === '' && strokeB === '' ? null : { a: strokeA || '无', b: strokeB || '无' })
    : null;

  const cornerA = getCornerSummary(aNode);
  const cornerB = getCornerSummary(bNode);
  const corner = cornerA != null && cornerB != null
    ? { a: cornerA, b: cornerB }
    : null;

  const font = aNode.type === 'TEXT' && bNode.type === 'TEXT'
    ? { a: formatFontInfo(aNode), b: formatFontInfo(bNode) }
    : null;

  const effectsA = getEffectsSummary(aNode);
  const effectsB = getEffectsSummary(bNode);
  const effects = effectsA != null && effectsB != null
    ? (effectsA === '' && effectsB === '' ? null : { a: effectsA || '无', b: effectsB || '无' })
    : null;

  const payload: MetricsPayload = {
    type: 'metrics',
    ok: true,
    a,
    b,
    distance: { x: distanceX, y: distanceY },
    sizeDiff: { width: sizeDiffW, height: sizeDiffH },
    opacityDiff,
    rotationDiff,
    color,
    stroke,
    corner,
    font,
    effects,
  };
  figma.ui.postMessage(payload);
}

let updateScheduled = false;
function scheduleUpdate(): void {
  if (updateScheduled) return;
  updateScheduled = true;
  setTimeout(() => {
    updateScheduled = false;
    computeAndPostMetrics();
  }, 50);
}

figma.on('selectionchange', () => {
  scheduleUpdate();
});

void figma
  .loadAllPagesAsync()
  .then(() => {
    figma.on('documentchange', (event) => {
      const selection = figma.currentPage.selection;
      if (selection.length !== 2) return;
      if (event.documentChanges.length === 0) return;
      scheduleUpdate();
    });
  })
  .catch(() => {
    // Ignore: selectionchange updates still work.
  });

scheduleUpdate();
