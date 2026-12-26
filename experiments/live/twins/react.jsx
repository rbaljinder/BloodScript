// The same page in React, for measuring: drawn on a server by `renderToString`, and taken over by `hydrateRoot`.
import { useState } from 'react';

const euros = (cents) => `€${(cents / 100).toFixed(2)}`;

export function Shop({ bikes }) {
  const [search, setSearch] = useState('');
  const [only, setOnly] = useState(false);
  const [basket, setBasket] = useState([]);
  const found = bikes.filter((b) => b.name.toLowerCase().includes(search.toLowerCase()) && (!only || b.left > 0));
  const change = (id, by) =>
    setBasket((had) =>
      had.some((l) => l.bike === id)
        ? had.map((l) => (l.bike === id ? { ...l, count: l.count + by } : l)).filter((l) => l.count > 0)
        : [...had, { bike: id, count: by }],
    );
  return (
    <div className="cols">
      <section>
        <div className="find">
          <input type="search" name="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={`Search ${bikes.length} bikes`} aria-label="Search" />
          <label>
            <input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} />
            {' In stock'}
          </label>
          <span className="many">{`${found.length} of ${bikes.length}`}</span>
        </div>
        <ul className="bikes">
          {found.map((b) => (
            <li key={b.id}>
              <div>
                <strong>{b.name}</strong>
                <small>{`${b.kind}, ${b.left > 0 ? `${b.left} left` : 'none left'}`}</small>
              </div>
              <span>{euros(b.cents)}</span>
              <button type="button" disabled={b.left === 0} onClick={() => change(b.id, 1)}>Add</button>
            </li>
          ))}
          {found.length === 0 && <li className="none">{`No bike is called “${search}”.`}</li>}
        </ul>
      </section>
      <aside>
        <h2>Basket</h2>
        {basket.map((l) => {
          const b = bikes.find((x) => x.id === l.bike);
          return (
            <p key={l.bike}>
              <span>{b.name}</span>
              <button type="button" aria-label="One less" onClick={() => change(l.bike, -1)}>−</button>
              <b>{l.count}</b>
              <button type="button" aria-label="One more" disabled={l.count >= b.left} onClick={() => change(l.bike, 1)}>+</button>
              <span>{euros(b.cents * l.count)}</span>
            </p>
          );
        })}
        {basket.length === 0 && <p className="none">Nothing yet.</p>}
        {basket.length > 0 && (
          <form method="post" action="/order">
            {basket.map((l) => <input key={l.bike} type="hidden" name="bike" value={`${l.bike}x${l.count}`} />)}
            <button>Order</button>
          </form>
        )}
      </aside>
    </div>
  );
}
