# studio4096

Astro で Top と Contact の静的 HTML を生成する。動的処理はブラウザの TypeScript で行う。

## 開発

`.node-version` の Node.js で実行する。

```sh
npm ci
npm run dev
```

## 公開前の確認

```sh
npx playwright install chromium
npm run build
npm test
```

ビルド時に型チェックを行う。テストは dist を 127.0.0.1:4321 で配信し、外部通信をモックする。
手動確認は `npm run preview`。

## 更新箇所

- 共通ナビ・メタ情報は `src/layouts/Layout.astro`、スタイルは `src/assets/main.css`。
- Top は `src/pages/index.astro`。作品順とメイン画像は Cloudinary の raw/upload/artworks.json に従う。更新後は新しいブラウザセッションで確認する。画像サイズは `src/configs/cloudinary.json`、読み込みと拡大操作は `src/gallery.ts`。
- Contact は `src/pages/contact.astro`。問い合わせ受付は一時停止中。紹介文と停止案内のみを掲載する。

## 公開

GitHub Actions が PR と source への push でビルドとテストを実行する。
source への push でテストが成功すると、dist を GitHub Pages に直接公開する。
公開元は GitHub Actions。独自ドメイン www.studio4096.com と HTTPS 強制は Pages 設定で管理する。
