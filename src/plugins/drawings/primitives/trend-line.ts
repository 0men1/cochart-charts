import { CanvasRenderingTarget2D } from 'fancy-canvas';

import { Coordinate } from '../../../model/coordinate';
import { IPrimitivePaneRenderer } from '../../../model/ipane-primitive';

import { BaseDrawing } from '../base-drawing';
import { drawControlPoints } from '../control-points';
import { GeometryUtils } from '../geometry-utils';
import { applyLineDash, lineStyleOption } from '../line-style';
import { logError } from '../log';
import {
	DrawingOptionKey,
	DrawingOptions,
	DrawingPoint,
	DrawingType,
	DrawingViewPoint,
	EditableOption,
	IDrawingPaneView,
} from '../types';

class TrendLinePaneRenderer implements IPrimitivePaneRenderer {
	public _p1: DrawingViewPoint;
	public _p2: DrawingViewPoint;
	public _options: DrawingOptions;
	public _isSelected: boolean;

	public constructor(p1: DrawingViewPoint, p2: DrawingViewPoint, options: DrawingOptions, isSelected: boolean) {
		this._p1 = p1;
		this._p2 = p2;
		this._options = options;
		this._isSelected = isSelected;
	}

	public draw(target: CanvasRenderingTarget2D) {
		target.useBitmapCoordinateSpace(scope => {
			if (
				this._p1.x === null ||
				this._p1.y === null ||
				this._p2.x === null ||
				this._p2.y === null
			) {return;}

			const ctx = scope.context;
			const x1Scaled = Math.round(this._p1.x * scope.horizontalPixelRatio);
			const y1Scaled = Math.round(this._p1.y * scope.verticalPixelRatio);
			const x2Scaled = Math.round(this._p2.x * scope.horizontalPixelRatio);
			const y2Scaled = Math.round(this._p2.y * scope.verticalPixelRatio);

			ctx.lineWidth = this._options.width;
			ctx.strokeStyle = this._options.color;
			applyLineDash(ctx, this._options.lineStyle, this._options.width, scope.horizontalPixelRatio);
			ctx.beginPath();
			ctx.moveTo(x1Scaled, y1Scaled);
			ctx.lineTo(x2Scaled, y2Scaled);
			ctx.stroke();
			ctx.setLineDash([]);

			if (this._isSelected) {
				drawControlPoints(ctx, scope, [
					{ x: x1Scaled, y: y1Scaled },
					{ x: x2Scaled, y: y2Scaled },
				]);
			}
		});
	}
}

class TrendLinePaneView implements IDrawingPaneView {
	public _source: TrendLine;
	public _p1: DrawingViewPoint = { x: null, y: null };
	public _p2: DrawingViewPoint = { x: null, y: null };
	private _renderer: TrendLinePaneRenderer;

	public constructor(source: TrendLine) {
		this._source = source;
		this._renderer = new TrendLinePaneRenderer(this._p1, this._p2, this._source.options, this._source.isSelected());
	}

	public update() {
		if (this._source.previewPoints) {
			const points = this._source.previewPoints;
			this._p1.x = points[0].x;
			this._p1.y = points[0].y;
			this._p2.x = points[1].x;
			this._p2.y = points[1].y;
		} else {
			const series = this._source.series;

			this._p1.x = this._source.timeToX(this._source._p1.time);
			this._p1.y = series.priceToCoordinate(this._source._p1.price);
			this._p2.x = this._source.timeToX(this._source._p2.time);
			this._p2.y = series.priceToCoordinate(this._source._p2.price);
		}

		this._renderer._isSelected = this._source.showControlPoints();
		this._renderer._options = this._source.options;
	}

	public renderer() {
		return this._renderer;
	}
}

const defaultOptions: DrawingOptions = {
	color: '#ffffff',
	width: 2,
};

export class TrendLine extends BaseDrawing {
	public static readonly requiredPoints: number = 2;
	public static readonly drawingType: string = DrawingType.TREND_LINE;

	public constructor(
		points: DrawingPoint[],
		options?: Partial<DrawingOptions>,
		id?: string
	) {
		super(
			points,
			{ ...defaultOptions, ...options },
			[],
			[],
			id
		);
	}

	public get _p1(): DrawingPoint { return this._points[0]; }
	public get _p2(): DrawingPoint { return this._points[1]; }

	protected initialize(): void {
		try {
			this._paneViews = [new TrendLinePaneView(this)];
		} catch (error) {
			logError(`Failed to initialize trendline ${this._id}: `, error);
		}
	}

	public getEditableOptions(): EditableOption[] {
		return [
			{
				key: DrawingOptionKey.COLOR,
				label: 'Line Color',
				type: 'color',
				currentValue: this._options.color,
			},
			{
				key: DrawingOptionKey.WIDTH,
				label: 'Line Width',
				type: 'number',
				min: 1,
				max: 4,
				step: 1,
				currentValue: this._options.width,
			},
			lineStyleOption(this._options.lineStyle),
		];
	}

	public isPointOnDrawing(x: Coordinate, y: Coordinate): boolean {
		const coord1 = this.getScreenCoordinates(this._p1);
		const coord2 = this.getScreenCoordinates(this._p2);

		if (coord1.x === undefined || coord1.y === undefined || coord2.x === undefined || coord2.y === undefined ||
			coord1.x === null || coord1.y === null || coord2.x === null || coord2.y === null) {
			return false;
		}

		const distance = GeometryUtils.distanceToLineSegment(x, y, coord1.x, coord1.y, coord2.x, coord2.y);

		return distance <= this.hitThreshold;
	}
}
