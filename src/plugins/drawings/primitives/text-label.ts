import { CanvasRenderingTarget2D } from 'fancy-canvas';

import { Coordinate } from '../../../model/coordinate';
import { IPrimitivePaneRenderer } from '../../../model/ipane-primitive';

import { BaseDrawing } from '../base-drawing';
import { drawControlPoints } from '../control-points';
import { GeometryUtils } from '../geometry-utils';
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

const FONT_SIZE = 14;
const CHAR_ADVANCE = 0.6;

function textBounds(x: number, y: number, text: string, fontSize: number) {
	return {
		left: x,
		top: y,
		width: Math.max(text.length * fontSize * CHAR_ADVANCE, fontSize),
		height: fontSize,
	};
}

class TextLabelPaneRenderer implements IPrimitivePaneRenderer {
	public _p1: DrawingViewPoint;
	public _options: DrawingOptions;
	public _isSelected: boolean;

	public constructor(p1: DrawingViewPoint, options: DrawingOptions, isSelected: boolean) {
		this._p1 = p1;
		this._options = options;
		this._isSelected = isSelected;
	}

	public draw(target: CanvasRenderingTarget2D) {
		target.useBitmapCoordinateSpace(scope => {
			if (this._p1.x === null || this._p1.y === null) {return;}

			const ctx = scope.context;
			const hp = scope.horizontalPixelRatio;
			const vp = scope.verticalPixelRatio;
			const x = this._p1.x * hp;
			const y = this._p1.y * vp;

			ctx.fillStyle = this._options.color;
			ctx.font = `${(this._options.fontSize ?? FONT_SIZE) * vp}px sans-serif`;
			ctx.textBaseline = 'top';
			ctx.fillText(this._options.labelText ?? '', x, y);

			if (this._isSelected) {
				drawControlPoints(ctx, scope, [{ x, y }]);
			}
		});
	}
}

class TextLabelPaneView implements IDrawingPaneView {
	public _source: TextLabel;
	public _p1: DrawingViewPoint = { x: null, y: null };
	private _renderer: TextLabelPaneRenderer;

	public constructor(source: TextLabel) {
		this._source = source;
		this._renderer = new TextLabelPaneRenderer(this._p1, this._source.options, this._source.isSelected());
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
	fontSize: FONT_SIZE,
	labelText: 'Text',
};

export class TextLabel extends BaseDrawing {
	public static readonly requiredPoints: number = 1;
	public static readonly drawingType: string = DrawingType.TEXT;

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

	protected initialize(): void {
		try {
			this._paneViews = [new TextLabelPaneView(this)];
		} catch (error) {
			logError(`Failed to initialize text label ${this._id}: `, error);
		}
	}

	public getEditableOptions(): EditableOption[] {
		return [
			{
				key: DrawingOptionKey.LABEL_TEXT,
				label: 'Text',
				type: 'text',
				group: 'Text',
				currentValue: this._options.labelText,
			},
			{
				key: DrawingOptionKey.COLOR,
				label: 'Text Color',
				type: 'color',
				group: 'Text',
				currentValue: this._options.color,
			},
			{
				key: DrawingOptionKey.FONT_SIZE,
				label: 'Font Size',
				type: 'number',
				min: 8,
				max: 72,
				step: 1,
				group: 'Text',
				currentValue: this._options.fontSize ?? FONT_SIZE,
			},
		];
	}

	public isPointOnDrawing(x: Coordinate, y: Coordinate): boolean {
		const coord = this.getScreenCoordinates(this._p1);
		if (coord.x === null || coord.y === null) {return false;}

		const b = textBounds(coord.x, coord.y, this._options.labelText ?? '', this._options.fontSize ?? FONT_SIZE);
		return GeometryUtils.isPointInRectangle(x, y, b.left, b.top, b.width, b.height);
	}
}
