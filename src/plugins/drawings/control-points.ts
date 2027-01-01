import { BitmapCoordinatesRenderingScope } from 'fancy-canvas';

const controlPointSize = 9;
const controlPointBorderSize = 1.5;

/**
 * A position in bitmap pixels.
 */
export interface BitmapPoint {
	x: number;
	y: number;
}

export interface ControlPointsStyle {
	fillColor: string;
	borderColor: string;
}

// White fill + accent-blue border reads clearly on both light and dark chart
// backgrounds without needing canvas access to CSS theme variables.
const defaultControlPointStyle: ControlPointsStyle = {
	fillColor: '#ffffff',
	borderColor: '#2962ff',
};

/**
 * Draws the round grab handles shown while a drawing is hovered or selected.
 */
export function drawControlPoints(
	ctx: CanvasRenderingContext2D,
	scope: BitmapCoordinatesRenderingScope,
	points: readonly BitmapPoint[],
	style: ControlPointsStyle = defaultControlPointStyle
): void {
	if (points.length === 0) {return;}

	const size = controlPointSize * scope.horizontalPixelRatio;
	const borderWidth = controlPointBorderSize * scope.horizontalPixelRatio;

	points.forEach(point => {
		ctx.beginPath();
		ctx.arc(point.x, point.y, size / 2, 0, 2 * Math.PI);

		ctx.fillStyle = style.fillColor;
		ctx.fill();

		if (borderWidth > 0) {
			ctx.strokeStyle = style.borderColor;
			ctx.lineWidth = borderWidth;
			ctx.stroke();
		}
	});
}
