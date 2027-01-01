import { IChartApi } from '../../api/create-chart';
import { ISeriesApi } from '../../api/iseries-api';

import { Coordinate } from '../../model/coordinate';
import { Time } from '../../model/horz-scale-behavior-time/types';
import { SeriesType } from '../../model/series-options';

import { coordinateToTimeExtrapolated, timeToCoordinateExtrapolated } from './interval';
import { DrawingPoint } from './types';

/**
 * A time/price offset that can be applied to every point of a drawing.
 */
export interface DrawingDelta {
	timeDelta: number;
	priceDelta: number;
}

// Rigidly translate every point by the same time/price delta, so a pasted clone
// keeps its exact shape while landing offset from the original.
export function shiftPoints(
	points: DrawingPoint[],
	timeDelta: number,
	priceDelta: number
): DrawingPoint[] {
	return points.map((p: DrawingPoint): DrawingPoint => ({
		time: ((p.time as number) + timeDelta) as Time,
		price: p.price + priceDelta,
	}));
}

// Convert a fixed pixel nudge into the equivalent time/price deltas at a
// reference point, so the clone shifts a consistent, visible amount on screen no
// matter the ticker's price magnitude or zoom. Returns null if the reference or
// the nudged position can't be projected (e.g. off-screen / no data yet).
export function pixelNudgeDeltas(
	chart: IChartApi,
	series: ISeriesApi<SeriesType>,
	ref: DrawingPoint,
	dxPixels: number,
	dyPixels: number
): DrawingDelta | null {
	const x = timeToCoordinateExtrapolated(chart, series, ref.time);
	const y = series.priceToCoordinate(ref.price);
	if (x === null || y === null) {return null;}

	const nudgedTime = coordinateToTimeExtrapolated(chart, series, (x + dxPixels) as Coordinate);
	const nudgedPrice = series.coordinateToPrice((y + dyPixels) as Coordinate);
	if (nudgedTime === null || nudgedPrice === null) {return null;}

	return {
		timeDelta: (nudgedTime as number) - (ref.time as number),
		priceDelta: (nudgedPrice as number) - ref.price,
	};
}
