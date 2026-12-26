// The same page written by hand, for measuring: what somebody who minds every byte would write.
const euros = (cents) => `€${(cents / 100).toFixed(2)}`;
const root = document.querySelector('#root');
const { bikes } = JSON.parse(root.nextElementSibling.textContent);
const [find, only] = root.querySelectorAll('.find input');
const list = root.querySelector('.bikes');
const rows = [...list.children];
const aside = root.querySelector('aside');
const basket = new Map();

function search() {
  const like = find.value.toLowerCase();
  let many = 0;
  bikes.forEach((b, i) => {
    const show = b.name.toLowerCase().includes(like) && (!only.checked || b.left > 0);
    if (show) many += 1;
    if (rows[i].hidden === show) rows[i].hidden = !show;
  });
  root.querySelector('.many').textContent = `${many} of ${bikes.length}`;
  list.querySelector('.none')?.remove();
  if (many === 0) {
    const none = document.createElement('li');
    none.className = 'none';
    none.textContent = `No bike is called “${find.value}”.`;
    list.append(none);
  }
}

function change(id, by) {
  const count = (basket.get(id) ?? 0) + by;
  if (count > 0) basket.set(id, count);
  else basket.delete(id);
  const lines = [...basket].map(([bike, many]) => {
    const b = bikes[bike - 1];
    const p = document.createElement('p');
    p.innerHTML = `<span></span><button type="button" aria-label="One less">−</button><b>${many}</b><button type="button" aria-label="One more">+</button><span>${euros(b.cents * many)}</span>`;
    p.firstChild.textContent = b.name;
    const [less, more] = p.querySelectorAll('button');
    less.onclick = () => change(bike, -1);
    more.onclick = () => change(bike, 1);
    more.disabled = many >= b.left;
    return p;
  });
  const end = document.createElement(basket.size ? 'form' : 'p');
  if (basket.size) {
    end.method = 'post';
    end.action = '/order';
    end.innerHTML = `${[...basket].map(([bike, many]) => `<input type="hidden" name="bike" value="${bike}x${many}">`).join('')}<button>Order</button>`;
  } else {
    end.className = 'none';
    end.textContent = 'Nothing yet.';
  }
  aside.replaceChildren(aside.firstElementChild, ...lines, end);
}

find.oninput = search;
only.onchange = search;
rows.forEach((row, i) => (row.querySelector('button').onclick = () => change(bikes[i].id, 1)));
root.dataset.ready = '';
