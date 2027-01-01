import { IChartApi } from '../../api/create-chart';
import { ISeriesApi } from '../../api/iseries-api';

import { Coordinate } from '../../model/coordinate';
import { SeriesType } from '../../model/series-options';

import type { BaseDrawing } from './base-drawing';
import { coordinateToTimeExtrapolated } from './interval';
import { logError } from './log';
import { getDrawingClass } from './registry';
import { isSnapEnabled, snapPriceToCandle, snapYToCandle } from './snap';
import { DrawingConstructor, DrawingOptions, DrawingPoint, DrawingScreenPoint } from './types';

/**
 * Drives click-to-place for one drawing: collects anchors, previews the drawing
 * under the cursor, and returns it once enough points are placed. The host feeds
 * it pane coordinates and attaches the finished drawing.
 */
export class DrawingHandler {
	private _chart: IChartApi;
	private _series: ISeriesApi<SeriesType>;
	private _collectedPoints: DrawingPoint[] = [];
	private _DrawingClass: DrawingConstructor;
	private _preview: BaseDrawing | null = null;
	private _options: Partial<DrawingOptions> | undefined;

	public constructor(chart: IChartApi, series: ISeriesApi<SeriesType>, drawingClass: DrawingConstructor, options?: Partial<DrawingOptions>) {
		this._chart = chart;
		this._series = series;
		this._DrawingClass = drawingClass;
		this._options = options;
	}

	public get requiredPoints(): number {
		return this._DrawingClass.requiredPoints;
	}

	public onStart(): void {
		this._collectedPoints = [];
	}

	public onMove(x: Coordinate, y: Coordinate): void {
		try {
			const required = this._DrawingClass.requiredPoints;
			if (this._collectedPoints.length < 1 || this._collectedPoints.length >= required) {
				return;
			}

			// Lazily create + attach the preview. Seed with placeholder real points
			// (repeat the last anchor) just so the instance is valid; the
			// screen-space preview below is what actually renders. attachPrimitive
			// runs attached() synchronously, wiring _series + requestUpdate.
			if (!this._preview) {
				const seed = [...this._collectedPoints];
				while (seed.length < required) {
					seed.push(this._collectedPoints[this._collectedPoints.length - 1]);
				}
				this._preview = new this._DrawingClass(seed, this._options);
				this._series.attachPrimitive(this._preview);
			}

			// Committed anchors mapped to pixels, plus the cursor standing in for
			// the not-yet-placed point(s).
			const screen: DrawingScreenPoint[] = [];
			for (const p of this._collectedPoints) {
				const c = this._preview.getScreenCoordinates(p);
				if (c.x === null || c.y === null) {return;}
				screen.push({ x: c.x, y: c.y });
			}
			// Snap the live cursor point to the candle while magnet is on; committed
			// anchors were already snapped when they were placed.
			const cursorY = isSnapEnabled() ? snapYToCandle(this._chart, this._series, x, y) : y;
			while (screen.length < required) {
				screen.push({ x, y: cursorY });
			}

			this._preview.setPreviewPoints(screen);
			this._preview.requestUpdate();
		} catch (error) {
			logError('failed to update drawing preview: ', error);
		}
	}

	private _clearPreview(): void {
		if (this._preview) {
			try { this._preview.delete(); } catch (e) { logError(e); }
			this._preview = null;
		}
	}

	public onClick(x: Coordinate, y: Coordinate): BaseDrawing | null {
		try {
			const timePoint = coordinateToTimeExtrapolated(this._chart, this._series, x);
			// With magnet on, snap the price to the candle's nearest OHLC value.
			const price = isSnapEnabled()
				? (snapPriceToCandle(this._chart, this._series, x, y) ?? this._series.coordinateToPrice(y))
				: this._series.coordinateToPrice(y);

			if (!timePoint || price === null) {return null;}

			const point: DrawingPoint = { time: timePoint, price };
			this._collectedPoints.push(point);

			if (this._collectedPoints.length === this._DrawingClass.requiredPoints) {
				this._clearPreview();
				const drawing = new this._DrawingClass(this._collectedPoints, this._options);
				this._collectedPoints = [];
				return drawing;
			}
			return null;
		} catch (error) {
			logError('failed to create drawing: ', error);
			return null;
		}
	}

	public onCancel(): void {
		this._collectedPoints = [];
		this._clearPreview();
	}
}

/**
 * Creates a placement handler for a registered drawing type. Returns null (and
 * logs) when the type is unknown.
 *
 * @param options - style of the new drawing, merged over the type's defaults
 */
export function createDrawingHandler(
	chart: IChartApi,
	series: ISeriesApi<SeriesType>,
	type: string,
	options?: Partial<DrawingOptions>
): DrawingHandler | null {
	const drawingClass = getDrawingClass(type);
	if (drawingClass === undefined) {
		logError('Invalid drawing tool: ', type);
		return null;
	}
	return new DrawingHandler(chart, series, drawingClass, options);
}
