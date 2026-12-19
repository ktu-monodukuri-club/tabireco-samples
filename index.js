const list = document.getElementById('trips');

async function loadTrips() {
  const response = await fetch('trips/index.json');
  if (!response.ok) throw new Error('一覧の取得に失敗しました');
  const trips = await response.json();
  list.replaceChildren();
  if (!trips.length) list.textContent = '公開中の旅はありません。';
  for (const trip of trips) {
    const card = document.createElement('a');
    card.className = 'trip-card';
    card.href = 'trip.html?id=' + encodeURIComponent(trip.id);
    const date = document.createElement('span');
    date.className = 'meta';
    date.textContent = trip.date.replaceAll('-', '.') + ' / ' + trip.author;
    const title = document.createElement('h3');
    title.textContent = trip.title;
    const description = document.createElement('p');
    description.textContent = trip.description;
    const action = document.createElement('span');
    action.className = 'card-action';
    action.textContent = 'この旅をたどる  →';
    card.append(date, title, description, action);
    list.append(card);
  }
}

loadTrips().catch(() => {
  list.textContent = '旅の一覧を読み込めませんでした。ページを再読み込みしてください。';
});
