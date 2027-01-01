import { Coordinate } from '../../model/coordinate';
import { Time } from '../../model/horz-scale-behavior-time/types';
import { IPrimitivePaneView } from '../../model/ipane-primitive';
import { ISeriesPrimitiveAxisView } from '../../model/iseries-primitive';

import type { BaseDrawing } from './base-drawing';

// NOTE: the production build renames every property that isn't reachable from the
// library's exports. Anything that crosses the library boundary (options, points,
// serialized drawings, views supplied by custom drawings) must therefore use a
// named type that is exported from src/index.ts, never an inline `{ x, y }` type.

export enum DrawingType {
	TREND_LINE = 'TREND_LINE',
	VERTICAL_LINE = 'VERTICAL_LINE',
	HORIZONTAL_LINE = 'HORIZONTAL_LINE',
	RAY = 'RAY',
	RECTANGLE = 'RECTANGLE',
	TRIANGLE = 'TRIANGLE',
	FIBONACCI = 'FIBONACCI',
	TEXT = 'TEXT',
}

/**
 * An anchor of a drawing, in chart space.
 */
export interface DrawingPoint {
	time: Time;
	price: number;
}

/**
 * An anchor of a drawing, in pane pixels.
 */
export interface DrawingScreenPoint {
	x: Coordinate;
	y: Coordinate;
}

/**
 * An anchor projected to pane pixels. A coordinate is null when it can't be resolved.
 */
export interface DrawingViewPoint {
	x: Coordinate | null;
	y: Coordinate | null;
}

/**
 * Pane view of a drawing. `update` runs before each render.
 */
export interface IDrawingPaneView extends IPrimitivePaneView {
	update?(): void;
}

/**
 * Axis view of a drawing. `update` runs before each render.
 */
export interface IDrawingAxisView extends ISeriesPrimitiveAxisView {
	update?(): void;
}

/**
 * A concrete drawing class, as accepted by `registerDrawing`.
 */
export interface DrawingConstructor {
	new(points: DrawingPoint[], options?: Partial<DrawingOptions>, id?: string): BaseDrawing;
	/** Number of clicks needed to place the drawing. */
	readonly requiredPoints: number;
	/** Unique name, stored in `SerializedDrawing.type`. */
	readonly drawingType: string;
}

export enum DrawingOptionKey {
	COLOR = 'color',
	WIDTH = 'width',
	FILL_COLOR = 'fillColor',
	FILL_OPACITY = 'fillOpacity',
	SHOW_BORDER = 'borderVisible',
	EXTEND_LEFT = 'extendLeft',
	EXTEND_RIGHT = 'extendRight',
	LABEL_TEXT = 'labelText',
	LEVELS = 'levels',
	LINE_STYLE = 'lineStyle',
	FONT_SIZE = 'fontSize',
}
export type EditableOptionType = 'text' | 'color' | 'number' | 'boolean' | 'levels' | 'lineStyle';

// How a line is stroked. Stored in options so it serializes, syncs to peers, and
// is remembered as the last-used style per drawing type.
export type DrawingLineStyle = 'solid' | 'dashed' | 'dotted';

export enum DrawingOperation {
	CREATE = 'CREATE',
	DELETE = 'DELETE',
	MODIFY = 'MODIFY',
	SELECT = 'SELECT',
	// Fired per-frame while dragging (preview stage), before the committing MODIFY.
	DRAG = 'DRAG',
}

export type DrawingListener = (drawing: BaseDrawing) => void;

export interface EditableOption {
	key: DrawingOptionKey;
	label: string;
	type: EditableOptionType;
	currentValue?: string | number | boolean;
	/** Bounds/step for `number` controls (e.g. width 1–4, opacity 0–1). */
	min?: number;
	max?: number;
	step?: number;
	group?: string;
}

export interface SerializedDrawing {
	id: string;
	type: string;
	points: DrawingPoint[];
	options: DrawingOptions;
	isDeleted: boolean;
}

export interface DrawingOptions {
	color: string;
	width: number;
	lineStyle?: DrawingLineStyle;
	fontSize?: number;
	fillColor?: string;
	fillOpacity?: number;
	borderVisible?: boolean;
	extendLeft?: boolean;
	extendRight?: boolean;
	visible?: boolean;
	locked?: boolean;
	labelText?: string;
	levels?: number[];
	levelColors?: string[];
}
