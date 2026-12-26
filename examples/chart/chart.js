import uPlot from './lib/uplot.js';

// What a library has beside its script goes into the app when it is named like this.
const href = new URL('./lib/uplot.css', import.meta.url);
document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href }));

const HEIGHT = 240;
const lines = { stroke: '#d9a3ac', grid: { stroke: '#5a1523' }, ticks: { show: false } };

/** How many are left of each bike, as bars. A click on one hands its name back. */
export function Chart(element, { bikes }, does) {
  const places = () => bikes.map((_, i) => i);
  const rows = () => [places(), bikes.map((x) => x.left)];
  const plot = new uPlot(
    {
      width: element.clientWidth,
      height: HEIGHT,
      legend: { show: false },
      scales: {
        x: { time: false, range: () => [-0.6, bikes.length - 0.4] },
        y: { range: (_, __, most) => [0, Math.max(most, 1)] },
      },
      axes: [
        { ...lines, splits: places, values: () => bikes.map((x) => x.name) },
        { ...lines, incrs: [1, 2, 5, 10] },
      ],
      series: [{}, { fill: '#8e1027', stroke: '#ff5c72', paths: uPlot.paths.bars({ size: [0.7, 60] }), points: { show: false } }],
    },
    rows(),
    element,
  );
  plot.over.addEventListener('click', () => {
    if (plot.cursor.idx !== null) does.pick(bikes[plot.cursor.idx].name);
  });
  const size = new ResizeObserver(() => plot.setSize({ width: element.clientWidth, height: HEIGHT }));
  size.observe(element);

  return {
    update(props) {
      bikes = props.bikes;
      plot.setData(rows());
    },
    remove() {
      size.disconnect();
      plot.destroy();
    },
  };
}
