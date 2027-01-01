import type { BaseDrawing } from './base-drawing';
import { logError } from './log';
import { FibonacciRetracement } from './primitives/fibonacci-retracement';
import { HorizontalLine } from './primitives/horizontal-line';
import { Ray } from './primitives/ray';
import { Rectangle } from './primitives/rectangle';
import { TextLabel } from './primitives/text-label';
import { TrendLine } from './primitives/trend-line';
import { Triangle } from './primitives/triangle';
import { VertLine } from './primitives/vert-line';
import { DrawingConstructor, DrawingOptions, DrawingPoint, SerializedDrawing } from './types';

const builtIns: DrawingConstructor[] = [
	TrendLine,
	VertLine,
	HorizontalLine,
	Ray,
	Rectangle,
	Triangle,
	FibonacciRetracement,
	TextLabel,
];

const registry = new Map<string, DrawingConstructor>(
	builtIns.map((drawingClass: DrawingConstructor) => [drawingClass.drawingType, drawingClass])
);

/**
 * Makes a custom drawing available to `createDrawing`, `restoreDrawing` and
 * `createDrawingHandler` under its `drawingType`. Throws if the type is taken.
 *
 * @param drawingClass - a class extending `BaseDrawing`
 */
export function registerDrawing(drawingClass: DrawingConstructor): void {
	const existing = registry.get(drawingClass.drawingType);
	if (existing !== undefined && existing !== drawingClass) {
		throw new Error(`Drawing type "${drawingClass.drawingType}" is already registered`);
	}
	registry.set(drawingClass.drawingType, drawingClass);
}

/**
 * Returns the class registered for a drawing type, if any.
 */
export function getDrawingClass(type: string): DrawingConstructor | undefined {
	return registry.get(type);
}

/**
 * Builds a drawing of the given type. Returns null (and logs) on an unknown type
 * or a constructor failure.
 */
export function createDrawing(
	type: string,
	points: DrawingPoint[],
	options?: Partial<DrawingOptions>,
	id?: string
): BaseDrawing | null {
	const drawingClass = registry.get(type);
	if (drawingClass === undefined) {
		logError('Invalid drawing type: ', type);
		return null;
	}
	try {
		return new drawingClass(points, options, id);
	} catch (error) {
		logError(`failed to create drawing of type ${type}: `, error);
		return null;
	}
}

/**
 * Rebuilds a drawing from its serialized form, preserving its id.
 */
export function restoreDrawing(drawing: SerializedDrawing): BaseDrawing | null {
	return createDrawing(drawing.type, drawing.points, drawing.options, drawing.id);
}
