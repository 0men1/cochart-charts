import { CanvasRenderingTarget2D } from 'fancy-canvas';

import { Coordinate } from '../../../model/coordinate';
import { IPrimitivePaneRenderer } from '../../../model/ipane-primitive';

import { BaseDrawing } from '../base-drawing';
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
	IDrawingAxisView,
	IDrawingPaneView,
} from '../types';

const defaultOptions: DrawingOptions = {
	color: '#2962FF',
	width: 2,
};

class HorizontalLinePaneRenderer implements IPrimitivePaneRenderer {
	public _p1: DrawingViewPoint;
	public _options: DrawingOptions;

	public constructor(p1: DrawingViewPoint, options: DrawingOptions) {
		this._p1 = p1;
		this._options = options;
	}

	public draw(target: CanvasRenderingTarget2D) {
		target.useBitmapCoordinateSpace(scope => {
			if (this._p1.y === null) {return;}

			const ctx = scope.context;
			const y = Math.round(this._p1.y * scope.verticalPixelRatio);
			ctx.lineWidth = this._options.width * scope.verticalPixelRatio;
			ctx.strokeStyle = this._options.color;
			applyLineDash(ctx, this._options.lineStyle, this._options.width, scope.horizontalPixelRatio);
			ctx.beginPath();
			ctx.moveTo(0, y);
			ctx.lineTo(scope.bitmapSize.width, y);
			ctx.stroke();
			ctx.setLineDash([]);
		});
	}
}

class HorizontalLinePaneView implements IDrawingPaneView {
	public _source: HorizontalLine;
	public _p1: DrawingViewPoint = { x: null, y: null };
	private _renderer: HorizontalLinePaneRenderer;

	public constructor(source: HorizontalLine) {
		this._source = source;
		this._renderer = new HorizontalLinePaneRenderer(this._p1, this._source.options);
	}

	public update() {
		if (this._source.previewPoints) {
			const points = this._source.previewPoints;
			this._p1.x = points[0].x;
			this._p1.y = points[0].y;
		} else {
			const series = this._source.series;
			this._p1.x = this._source.timeToX(this._source._p1.time);
			this._p1.y = series.priceToCoordinate(this._source._p1.price);
		}
		this._renderer._options = this._source.options;
	}

	public renderer() {
		return this._renderer;
	}
}

class HorizontalLinePriceAxisView implements IDrawingAxisView {
	public _source: HorizontalLine;
	public _y: Coordinate | null = null;
	public _options: DrawingOptions;

	public constructor(source: HorizontalLine) {
		this._source = source;
		this._options = source.options;
	}

	public update() {
		this._y = this._source.series.priceToCoordinate(this._source._p1.price);
	}

	public visible() {
		return true;
	}
	public tickVisible() {
		return true;
	}
	public coordinate() {
		return this._y ?? 0;
	}
	public text() {
		return '';
	}
	public textColor() {
		return '';
	}
	public backColor() {
		return '';
	}
}

export class HorizontalLine extends BaseDrawing {
	public static readonly requiredPoints: number = 1;
	public static readonly drawingType: string = DrawingType.HORIZONTAL_LINE;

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

	protected override get hasControlPoints(): boolean {
		return false;
	}

	protected initialize(): void {
		try {
			this._paneViews = [new HorizontalLinePaneView(this)];
			this._priceAxisViews = [new HorizontalLinePriceAxisView(this)];
		} catch (error) {
			logError('Failed to initialize HorizontalLine: ', error);
		}
	}

	public getEditableOptions(): EditableOption[] {
		return [
			{
				key: DrawingOptionKey.COLOR,
				label: 'Line Color',
				type: 'color',
				group: 'Line',
				currentValue: this._options.color,
			},
			{
				key: DrawingOptionKey.WIDTH,
				label: 'Line Width',
				type: 'number',
				min: 1,
				max: 4,
				step: 1,
				group: 'Line',
				currentValue: this._options.width,
			},
			lineStyleOption(this._options.lineStyle),
		];
	}

	public isPointOnDrawing(x: Coordinate, y: Coordinate): boolean {
		const coord1 = this.getScreenCoordinates(this._p1);
		const chartWidth = this._chart.chartElement().clientWidth;

		if (coord1.x === null || coord1.y === null) { return false; }

		const distance = GeometryUtils.distanceToHorizontalLine(x, y, coord1.y, 0, chartWidth);

		return distance <= this.hitThreshold;
	}
}
