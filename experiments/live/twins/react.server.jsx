import { renderToString } from 'react-dom/server';
import { Shop } from './react.jsx';

export const draw = (bikes) => renderToString(<Shop bikes={bikes} />);
