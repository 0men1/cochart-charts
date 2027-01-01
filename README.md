# cochart-charts

[![npm version](https://img.shields.io/npm/v/cochart-charts.svg)](https://www.npmjs.com/package/cochart-charts)

Fast financial charts with built-in drawing tools: trend lines, rays, rectangles, Fibonacci retracements and more.

**Built on [TradingView Lightweight Charts™](https://github.com/tradingview/lightweight-charts).** This is a modified fork, and it would not exist without their work. The core charting API comes from them, so the [Lightweight Charts documentation](https://tradingview.github.io/lightweight-charts/) is the best reference for everything except drawings. This project is not affiliated with or endorsed by TradingView.

## Install

```bash
npm install cochart-charts
```

## Quick start

```js
import { createChart, CandlestickSeries, setActiveIntervalSeconds } from 'cochart-charts';

const chart = createChart(document.body, { width: 800, height: 400 });
const series = chart.addSeries(CandlestickSeries);

// Times are UTC timestamps in seconds. These are daily candles.
series.setData([
    { time: 1735689600, open: 100, high: 108, low: 98, close: 105 },
    { time: 1735776000, open: 105, high: 112, low: 103, close: 110 },
    { time: 1735862400, open: 110, high: 111, low: 101, close: 103 },
    { time: 1735948800, open: 103, high: 115, low: 102, close: 114 },
]);
chart.timeScale().fitContent();

// Tell drawings how long one candle is (the default is 60).
setActiveIntervalSeconds(86400);
```

## Drawings

### Add a drawing

Create it with its points, then attach it to the series:

```js
import { TrendLine } from 'cochart-charts';

const line = new TrendLine(
    [
        { time: 1735689600, price: 98 },
        { time: 1735948800, price: 115 },
    ],
    { color: '#2962ff', width: 2 }
);

series.attachPrimitive(line);
```

Every drawing works the same way; only the number of points changes:

|Class|`DrawingType`|Points|
|-|-|-|
|`TrendLine`|`TREND_LINE`|2|
|`Ray`|`RAY`|2|
|`HorizontalLine`|`HORIZONTAL_LINE`|1|
|`VertLine`|`VERTICAL_LINE`|1|
|`Rectangle`|`RECTANGLE`|2|
|`Triangle`|`TRIANGLE`|3|
|`FibonacciRetracement`|`FIBONACCI`|2|
|`TextLabel`|`TEXT`|1|

For example, a text label:

```js
import { TextLabel } from 'cochart-charts';

series.attachPrimitive(
    new TextLabel([{ time: 1735776000, price: 112 }], { labelText: 'Breakout', color: '#e91e63' })
);
```

### Change or remove a drawing

```js
line.updateOptions({ color: '#ff9800', lineStyle: 'dashed' });
line.delete();
```

### Let users draw with the mouse

A drawing handler collects clicks, shows a preview, and returns the drawing once it has enough points:

```js
import { createDrawingHandler, DrawingType } from 'cochart-charts';

let handler = createDrawingHandler(chart, series, DrawingType.RECTANGLE, { color: '#2962ff' });

chart.subscribeCrosshairMove(({ point }) => {
    if (handler && point) {
        handler.onMove(point.x, point.y);
    }
});

chart.subscribeClick(({ point }) => {
    if (!handler || !point) {
        return;
    }
    const drawing = handler.onClick(point.x, point.y);
    if (drawing) {
        series.attachPrimitive(drawing);
        handler = null; // done drawing
    }
});
```

Call `handler.onCancel()` to stop partway through.

### Save and restore

```js
import { restoreDrawing } from 'cochart-charts';

const saved = JSON.stringify(line.serialize());

const restored = restoreDrawing(JSON.parse(saved));
if (restored) {
    series.attachPrimitive(restored);
}
```

To make your own drawing type, extend `BaseDrawing` and pass the class to `registerDrawing`.

## Development

See [BUILDING.md](./BUILDING.md) to build from source.

## License and attribution

Licensed under the [Apache License 2.0](./LICENSE), the same as Lightweight Charts™.

> TradingView Lightweight Charts™
> Copyright (с) 2025 TradingView, Inc. <https://www.tradingview.com/>

If you use this library, the license requires you to show the attribution from the [NOTICE](./NOTICE) file and a link to <https://www.tradingview.com/> on your site or app. The [`attributionLogo`](https://tradingview.github.io/lightweight-charts/docs/api/interfaces/LayoutOptions#attributionLogo) chart option, on by default, satisfies the link requirement.

This software incorporates several parts of tslib (<https://github.com/Microsoft/tslib>, (c) Microsoft Corporation) that are covered by BSD Zero Clause License.
