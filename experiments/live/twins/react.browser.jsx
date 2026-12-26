import { hydrateRoot } from 'react-dom/client';
import { Shop } from './react.jsx';

const root = document.querySelector('#root');
hydrateRoot(root, <Shop bikes={JSON.parse(root.nextElementSibling.textContent).bikes} />);
requestAnimationFrame(() => requestAnimationFrame(() => (root.dataset.ready = '')));
