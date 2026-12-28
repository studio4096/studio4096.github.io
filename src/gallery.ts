import config from './configs/cloudinary.json';

type Artwork = { key: string };
type Gallery = { main_visual: Artwork; list: Artwork[] };
const base = `https://res.cloudinary.com/${config.options.cloud.cloudName}`;

async function loadGallery(): Promise<Gallery> {
  try {
    const cached = sessionStorage.getItem('artworks');
    if (cached) return JSON.parse(cached);
  } catch {
    // 保存不可・破損時も公開データを取得する。
  }
  const response = await fetch(`${base}/raw/upload/artworks.json`);
  if (!response.ok) throw new Error(`artworks.json: HTTP ${response.status}`);
  const gallery: Gallery = await response.json();
  try {
    sessionStorage.setItem('artworks', JSON.stringify(gallery));
  } catch {
    // ストレージを使えない場合も表示は継続する。
  }
  return gallery;
}

function imageUrl(key: string, transform = '') {
  const path = key.split('/').map(encodeURIComponent).join('/');
  const version = path.includes('/') && !/^v\d+\//.test(path) ? 'v1/' : '';
  return `${base}/image/upload/${transform}${version}${path}`;
}

function picture({ key }: Artwork, mode: 'thumb' | 'preview') {
  const element = document.createElement('picture');
  const image = new Image();
  image.alt = '';
  const resize = mode === 'thumb' ? 'fill' : 'limit';
  let fallback = '';
  for (const size of config[mode].sizes) {
    const url = imageUrl(key, `a_ignore/c_${resize},h_${size.px},w_${size.px}/`);
    if (size.media) {
      const source = document.createElement('source');
      source.media = size.media;
      source.srcset = url;
      element.append(source);
    } else {
      fallback = url;
    }
  }
  element.append(image);
  image.src = fallback;
  return element;
}

export async function initGallery() {
  const { main_visual, list } = await loadGallery();
  document.querySelector<HTMLImageElement>('.brand img')!.src = imageUrl(main_visual.key);
  const grid = document.querySelector('.artwork-list')!;
  const preview = document.querySelector<HTMLElement>('.preview')!;
  let current = 0;

  function show(index: number) {
    if (!list[index]) return;
    current = index;
    preview.replaceChildren(picture(list[index], 'preview'));
    preview.hidden = false;
  }

  list.forEach((artwork, index) => {
    const panel = document.createElement('li');
    panel.className = 'artwork-panel';
    panel.append(picture(artwork, 'thumb'));
    panel.addEventListener('click', () => show(index));
    grid.append(panel);
  });

  preview.addEventListener('click', () => {
    preview.hidden = true;
    preview.replaceChildren();
  });
  let start: Touch | undefined;
  preview.addEventListener('touchstart', ({ touches }) => {
    start = touches.length === 1 ? touches[0] : undefined;
  });
  preview.addEventListener('touchend', (event) => {
    if (!start) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - start.clientX;
    const dy = end.clientY - start.clientY;
    start = undefined;
    if (Math.abs(dx) < 30 || Math.abs(dx) <= Math.abs(dy)) return;
    event.preventDefault();
    show(current + (dx < 0 ? 1 : -1));
  });
}
