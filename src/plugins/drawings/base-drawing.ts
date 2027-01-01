import { IChartApi } from "../../api/create-chart";
import { ISeriesApi } from "../../api/iseries-api";
import {
	ISeriesPrimitive,
	SeriesAttachedParameter,
} from "../../api/iseries-primitive-api";

import { Coordinate } from "../../model/coordinate";
import { Time } from "../../model/horz-scale-behavior-time/types";
import {
	PrimitiveHoveredItem,
	PrimitivePaneViewZOrder,
} from "../../model/ipane-primitive";
import { SeriesType } from "../../model/series-options";

import {
	CONTROL_POINT_GRAB_PX,
	HIT_STROKE_PADDING_PX,
	HIT_TOLERANCE_PX,
} from "./hit";
import {
	coordinateToTimeExtrapolated,
	timeToCoordinateExtrapolated,
} from "./interval";
import { randomUUID } from "./random-uuid";
import { getSelectedDrawing } from "./selection-priority";
import { isSnapEnabled, snapYToCandle } from "./snap";
import {
	DrawingConstructor,
	DrawingListener,
	DrawingOperation,
	DrawingOptions,
	DrawingPoint,
	DrawingScreenPoint,
	DrawingViewPoint,
	EditableOption,
	IDrawingAxisView,
	IDrawingPaneView,
	SerializedDrawing,
} from "./types";

export abstract class BaseDrawing
	implements ISeriesPrimitive<Time>, PrimitiveHoveredItem
{
	protected readonly _id: string;
	public externalId: string;
	public zOrder: PrimitivePaneViewZOrder = "top";

	protected _isDestroyed: boolean = false;
	protected _isSelected: boolean = false;
	protected _isHovered: boolean = false;

	protected _chart!: IChartApi;
	protected _series!: ISeriesApi<SeriesType>;

	// Primitive-scoped repaint callback handed to us on attach. Lets us request a
	// redraw without series.applyOptions() — safe to call inside a crosshair-move
	// handler (applyOptions re-emits crosshair-move and would recurse).
	protected _requestUpdate: (() => void) | null = null;

	protected _visibleRangeUpdateHandler: (() => void) | null = null;

	public _paneViews: IDrawingPaneView[];
	public _timeAxisViews: IDrawingAxisView[];
	public _priceAxisViews: IDrawingAxisView[];

	protected _previewPoints: DrawingScreenPoint[] | null = null;

	private _dragStartPoint: DrawingScreenPoint | null = null;
	private _initialScreenPoints: DrawingScreenPoint[] | null = null;
	private _activeControlPoint: number | null = null;

	private _listeners: Map<DrawingOperation, Set<DrawingListener>> = new Map();

	private _attached: boolean = false;

	public constructor(
		protected _points: DrawingPoint[],
		protected _options: DrawingOptions,
		paneViews: IDrawingPaneView[],
		axisViews: IDrawingAxisView[],
		id?: string,
	) {
		this._id = id || randomUUID();
		this.externalId = this._id;
		this._paneViews = paneViews;
		this._timeAxisViews = axisViews;
		this._priceAxisViews = [];
		this.initialize();
	}

	public subscribe(
		operation: DrawingOperation,
		listener: DrawingListener,
	): () => void {
		if (!this._listeners.has(operation)) {
			this._listeners.set(operation, new Set());
		}
		this._listeners.get(operation)?.add(listener);
		return () => {
			const listeners = this._listeners.get(operation);
			if (listeners) {
				listeners.delete(listener);
			}
		};
	}

	protected notify(operation: DrawingOperation) {
		const listeners = this._listeners?.get(operation);
		if (listeners) {
			listeners.forEach((listener) => listener(this));
		}
	}

	public onDragStart(x: number, y: number): boolean {
		// Locked drawings stay put; hidden ones aren't interactive at all.
		if (this.isLocked || !this.isVisible) {
			return false;
		}
		const hitPointIndex = this.getControlPointsAt(
			x as Coordinate,
			y as Coordinate,
		);
		if (hitPointIndex !== null) {
			this._activeControlPoint = hitPointIndex;
		} else if (this.isPointOnDrawing(x, y)) {
			this._activeControlPoint = null;
		} else {
			return false;
		}

		this.setSelected(true);
		this._dragStartPoint = { x: x as Coordinate, y: y as Coordinate };
		this._initialScreenPoints = this._points.map(
			(p: DrawingPoint): DrawingScreenPoint => {
				const coords = this.getScreenCoordinates(p);
				return {
					x: coords.x ?? (0 as Coordinate),
					y: coords.y ?? (0 as Coordinate),
				};
			},
		);

		return true;
	}

	public onDrag(x: number, y: number): void {
		if (!this._dragStartPoint || !this._initialScreenPoints) {
			return;
		}

		const deltaX = x - this._dragStartPoint.x;
		const deltaY = y - this._dragStartPoint.y;

		if (this._activeControlPoint !== null) {
			const newScreenPoints = this._initialScreenPoints.map(
				(p: DrawingScreenPoint, i: number): DrawingScreenPoint => {
					if (i === this._activeControlPoint) {
						const targetX = (p.x + deltaX) as Coordinate;
						const targetY = (p.y + deltaY) as Coordinate;
						// Magnet: snap the dragged control point's price to the candle's
						// nearest OHLC value (time/x snaps to the bar on commit).
						const snappedY = isSnapEnabled()
							? snapYToCandle(this._chart, this._series, targetX, targetY)
							: targetY;
						return { x: targetX, y: snappedY };
					}
					return {
						x: p.x,
						y: p.y,
					};
				},
			);
			this.setPreviewPoints(newScreenPoints);
			// Per-frame: let listeners (e.g. collab drag broadcast) react to the
			// in-progress position before the committing MODIFY at drag end.
			this.notify(DrawingOperation.DRAG);
			return;
		}

		const newScreenPoints = this._initialScreenPoints.map(
			(p: DrawingScreenPoint): DrawingScreenPoint => ({
				x: (p.x + deltaX) as Coordinate,
				y: (p.y + deltaY) as Coordinate,
			}),
		);

		this.setPreviewPoints(newScreenPoints);
		this.notify(DrawingOperation.DRAG);
	}

	public onDragEnd(): void {
		const newPoints = this.getPreviewPoints();
		if (newPoints) {
			this.updatePoints(newPoints);
		}

		this._dragStartPoint = null;
		this._initialScreenPoints = null;
		this._previewPoints = null;
		this.notify(DrawingOperation.MODIFY);
	}

	// Convert the in-progress (screen-space) preview to time/price points, or null
	// if there's no live drag or any point fails to resolve to a real coordinate.
	// Shared by onDragEnd (commit) and the collab drag broadcast.
	public getPreviewPoints(): DrawingPoint[] | null {
		if (!this._previewPoints || !this._chart || !this._series) {
			return null;
		}
		const points = this._previewPoints.map(
			(p: DrawingScreenPoint): DrawingPoint => ({
				time: coordinateToTimeExtrapolated(
					this._chart,
					this._series,
					p.x,
				) as Time,
				price: this._series.coordinateToPrice(p.y) as number,
			}),
		);
		if (!points.every((p) => p.time !== null && p.price !== null)) {
			return null;
		}
		return points;
	}

	// The live, not-yet-committed position while dragging or placing. Views render
	// this instead of the stored points when it's set.
	public get previewPoints(): DrawingScreenPoint[] | null {
		return this._previewPoints;
	}

	public setPreviewPoints(points: DrawingScreenPoint[] | null) {
		this._previewPoints = points;
	}

	public async delete(): Promise<void> {
		if (this._isDestroyed) {
			return;
		}
		this._isDestroyed = true;
		this._series.detachPrimitive(this);
		this._series.applyOptions(this._series.options());
		this.updateAllViews();
	}

	public attached(param: SeriesAttachedParameter<Time>) {
		this._chart = param.chart;
		this._series = param.series;
		this._requestUpdate = param.requestUpdate ?? null;
		this._attached = true;
	}

	// Schedule a repaint of this primitive without touching series options.
	public requestUpdate(): void {
		this._requestUpdate?.();
	}

	public detached() {
		if (this._visibleRangeUpdateHandler) {
			this._chart
				.timeScale()
				.unsubscribeVisibleLogicalRangeChange(this._visibleRangeUpdateHandler);
			this._visibleRangeUpdateHandler = null;
		}
		this._attached = false;
	}

	public hitTest(x: number, y: number): PrimitiveHoveredItem | null {
		// A hidden drawing renders nothing, so it must not hover/select either.
		if (!this.isVisible) {
			return null;
		}

		if (
			this._isSelected &&
			this.getControlPointsAt(x as Coordinate, y as Coordinate) !== null
		) {
			return this;
		}
		if (!this._isSelected) {
			const selected = getSelectedDrawing();
			if (
				selected &&
				selected !== this &&
				selected.getControlPointsAt(x as Coordinate, y as Coordinate) !== null
			) {
				// Yield: the selected drawing's handle owns this spot.
				return null;
			}
		}

		if (this.isPointOnDrawing(x, y)) {
			return this;
		}
		return null;
	}

	// Per-drawing visibility/lock. Both live in options so they serialize, persist
	// to IndexedDB, and sync to peers (undefined = visible + unlocked).
	public get isVisible(): boolean {
		return this._options.visible !== false;
	}

	public get isLocked(): boolean {
		return this._options.locked === true;
	}

	public setVisible(visible: boolean): void {
		this.updateOptions({ visible });
	}

	public setLocked(locked: boolean): void {
		this.updateOptions({ locked });
	}

	public paneViews(): IDrawingPaneView[] {
		return this.isVisible ? this._paneViews : [];
	}

	public priceAxisViews(): IDrawingAxisView[] {
		return this.isVisible ? this._priceAxisViews : [];
	}

	public timeAxisViews(): IDrawingAxisView[] {
		return this.isVisible ? this._timeAxisViews : [];
	}

	protected get hitThreshold(): number {
		return Math.max(
			this._options.width / 2 + HIT_STROKE_PADDING_PX,
			HIT_TOLERANCE_PX,
		);
	}

	protected get hasControlPoints(): boolean {
		return true;
	}

	public getControlPointsAt(x: Coordinate, y: Coordinate): number | null {
		if (!this.hasControlPoints) {
			return null;
		}
		if (!this.showControlPoints()) {
			return null;
		}
		const threshold = CONTROL_POINT_GRAB_PX;
		for (let i = 0; i < this._points.length; ++i) {
			const screenCoords = this.getScreenCoordinates(this._points[i]);
			if (
				screenCoords.x === undefined ||
				screenCoords.y === undefined ||
				screenCoords.x === null ||
				screenCoords.y === null
			) {
				return null;
			}
			const distance = Math.sqrt(
				Math.pow(x - screenCoords.x, 2) + Math.pow(y - screenCoords.y, 2),
			);
			if (distance <= threshold) {
				return i;
			}
		}
		return null;
	}

	public isSelected(): boolean {
		return this._isSelected;
	}

	public setSelected(selected: boolean): void {
		if (this._isSelected !== selected) {
			this._isSelected = selected;
			this._series.applyOptions(this._series.options());
			this.notify(DrawingOperation.SELECT);
		}
	}

	public isHovered(): boolean {
		return this._isHovered;
	}

	// Transient hover highlight — flag only. The repaint is owned by the
	// host, which batches it (a lone requestUpdate/applyOptions
	// fired from inside the crosshair-move dispatch gets coalesced away, which
	// left control points stuck on screen).
	public setHovered(hovered: boolean): void {
		this._isHovered = hovered;
	}

	// Control points render (and are grabbable) when the drawing is selected or
	// merely hovered.
	public showControlPoints(): boolean {
		return this._isSelected || this._isHovered;
	}

	public updateOptions(options: Partial<DrawingOptions>): void {
		this._options = { ...this._options, ...options };
		this._series.applyOptions(this._series.options());
		this.notify(DrawingOperation.MODIFY);
	}

	public updatePoints(newPoints: DrawingPoint[]): void {
		this._points = newPoints;
		this._series.applyOptions(this._series.options());
	}

	public syncFrom(
		newPoints: DrawingPoint[],
		newOptions: Partial<DrawingOptions>,
	): void {
		this._points = newPoints;
		this._options = { ...this._options, ...newOptions };
		this._series.applyOptions(this._series.options());
	}

	// Single chokepoint for time -> x mapping. Snaps the point's time to the
	// current candle interval first, so drawings placed at sub-interval times (or
	// carried across timeframe changes) still resolve to a real candle coordinate
	// instead of null (which the renderers drop).
	public timeToX(time: Time): Coordinate | null {
		return timeToCoordinateExtrapolated(this._chart, this._series, time);
	}

	public getScreenCoordinates(point: DrawingPoint): DrawingViewPoint {
		const x = this.timeToX(point.time);
		const y = this._series.priceToCoordinate(point.price);
		return { x, y };
	}

	public serialize(): SerializedDrawing {
		return {
			id: this._id,
			type: (this.constructor as unknown as DrawingConstructor).drawingType,
			points: this._points,
			options: { ...this._options },
			isDeleted: false,
		};
	}

	public updateAllViews(): void {
		for (const view of [
			...this._paneViews,
			...this._priceAxisViews,
			...this._timeAxisViews,
		]) {
			view.update?.();
		}
	}

	public get id(): string {
		return this._id;
	}

	public get chart(): IChartApi {
		return this._chart;
	}

	public get series(): ISeriesApi<SeriesType> {
		return this._series;
	}

	public get options(): DrawingOptions {
		return this._options;
	}

	public get points(): DrawingPoint[] {
		return this._points;
	}

	public get isAttached(): boolean {
		return this._attached;
	}

	public abstract isPointOnDrawing(x: number, y: number): boolean;
	public abstract getEditableOptions(): EditableOption[];
	protected abstract initialize(): void;
}
