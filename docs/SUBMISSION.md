# Kaggle Writeup 提出の手順

対象: PetFinder.my - AI Fur Good（締切 2027-02-28 23:59 UTC = 日本時間 3月1日 8:59）

提出要件は 2026-12-30 にコンペの Overview ページで確認した。Writeup の編集画面そのものは、ログインした状態で開けなかったため見ていない。下の「画面の欄」の名前は、Overview の記述（Media Gallery、Project Files、Public Project Link）と Kaggle のハッカソンで一般的な編集画面にもとづく推定である。実際の名前が違うときは、同じ役割の欄に入れる。

提出は 1 チーム 1 件。締切までは、取り下げて編集し、出し直すことができる。下書きのままでは審査されない。

## 0. 提出前にそろえるもの

| もの | 状態 | 場所 |
|---|---|---|
| Writeup 本文 | できている（Video の行だけ未記入） | `docs/WRITEUP.md` |
| カバー画像 | できている | `docs/media/cover.png`（2560x1280） |
| スクリーンショット 8 枚 | できている | `docs/media/01_feed.png` 〜 `08_graduation.png`（各 2560x1600） |
| 動画（3 分以内、YouTube） | できている（2:44、限定公開） | https://youtu.be/1aY6txzxr18 |
| Notebook | バージョン 5 が実行済み、非公開 | `kinakomochi/fur-good-fan-pages-models-and-simulations` |
| 公開デモ | 公開中 | https://o-ankomochi-o.github.io/oshipaw/ |
| 公開リポジトリ | 公開中 | https://github.com/o-ankomochi-o/oshipaw |

先に済ませること:

1. 動画を録画し、YouTube に上げる。公開範囲は「公開」か「限定公開」にする。「非公開」では審査員が見られない。長さが 3:00 以下であることを YouTube の表示で確かめる。
2. 動画の URL を `docs/WRITEUP.md` の `Video (under 3 minutes): TODO` に入れる。
3. デモを開き、フィードに 12 頭が出ることを確かめる。

## 1. Writeup を新しく作る

1. コンペに参加した Kaggle アカウントでログインする。
2. コンペのページで **Writeups** タブを開き、**New Writeup** を押す。
3. 下書きが作られる。この時点では提出されていない。

## 2. 画面の欄に入れるもの

### Title

```
OshiPaw: fan pages for the pets who wait longest
```

### Subtitle

```
Back one shelter pet like a fan, from RM3. The pets least likely to be adopted are shown first, and both models run in the visitor's browser.
```

文字数の上限で入らないときは、次の短い版を使う。

```
Fan pages that put the longest-waiting shelter pets first, with models that run in the browser.
```

### カバー画像（Card / Thumbnail Image）

`docs/media/cover.png` を選ぶ。推奨サイズは確認していない。画面に別の比率が指定されていて端が切れるときは、連絡をもらえれば作り直す。

### Track

Main Track を選ぶ。カテゴリー賞を選ぶ欄があるときは、**Budget Deployment Award** と **Community Engagement Award** を選ぶ。1 つしか選べないときは Budget Deployment Award にする（推論費用ゼロが作品のいちばん確かな強みであるため）。Overview には「Main Track とカテゴリー賞の両方の対象になる」とあるので、欄がなければ何もしなくてよい。

### Media Gallery

次の順で入れる。動画で 100 件に絞られるため、動画を先頭に置く。

1. YouTube の動画 URL
2. `01_feed.png`
3. `02_fan_page.png`
4. `03_checkout_treat.png`
5. `04_sponsor_match.png`
6. `05_updates.png`
7. `06_how_page_was_made.png`
8. `07_my_support_news.png`
9. `08_graduation.png`

枚数に上限があるときは、後ろから削る。

### Project Description（本文）

`docs/WRITEUP.md` から貼る。**貼らない行**が 3 つある。

- 1 行目の `# OshiPaw: ...`（Title の欄に入れたため）
- 3 行目の斜体の 1 文（Subtitle の欄に入れたため）
- 5 行目の `<!-- Draft for ... -->`（作業用のメモ）

`## The problem` から最後の行までを貼る。貼ったあとに確かめること:

- **表が 3 つとも表として表示されるか。** Markdown の表が崩れるときは、編集画面の表の機能で作り直す。
- **語数が 1,500 以内か。** 手元の数え方では 1,400〜1,520 語で、数え方によって上限をまたぐ。画面に語数が出るときはその数字に従う。超えたときは、Links の節を消す（同じリンクを下の欄に入れるため）。それでも超えるときは連絡をもらえれば削る箇所を決める。
- 太字と箇条書きが残っているか。
- `Video (under 3 minutes): TODO` が残っていないか。

### Project Files（Notebook の添付）

`fur-good-fan-pages-models-and-simulations` を添付する。**公開に切り替える必要はない。** Overview に「Writeup に添付した非公開の Notebook は締切後に自動で公開される」とある。

添付の前に、Notebook のページで最新のバージョンが実行済み（エラーなし）であることを見る。

### Project Links（公開リンク）

| 名前 | URL |
|---|---|
| Live demo | https://o-ankomochi-o.github.io/oshipaw/ |
| GitHub repository | https://github.com/o-ankomochi-o/oshipaw |

デモにログインは要らないので、審査員向けの認証情報の手続き（非公開 Notebook の共有）は不要である。

## 3. 保存して、提出する

1. **Save** で下書きを保存する。
2. プレビューで、画像、動画、表、リンクを 1 つずつ開いて確かめる。ログアウトしたブラウザ（シークレットウィンドウ）でデモ、リポジトリ、動画の 3 つが開くことも見る。
3. **Submit** を押す。押すまでは審査の対象にならない。
4. Writeups タブで、自分の Writeup が「提出済み」と表示されることを確かめる。

## 4. 提出のあと

- 締切までは、取り下げて直し、出し直せる。出し直しを忘れると下書きに戻ったままになる。
- **デモ、リポジトリ、動画は審査が終わるまで消さない。** 結果発表の予定は 2027-04-30。GitHub Pages を止めない、リポジトリを非公開にしない、動画を非公開にしない。
- 締切後に Notebook が公開される。出力に競技データの行や写真が含まれていないことは確認済みである。

## 5. 書いてはいけないもの

- API キー、パスワード（この作品にはない）
- 競技データの行、元の写真、行単位の予測（スクリーンショットと動画は合成の 12 頭と自分の写真だけを使う）

## 確認できていない点

- 編集画面の欄の正確な名前と並び
- カバー画像の推奨サイズ、Media Gallery の枚数の上限、Subtitle の文字数の上限
- Kaggle 側の語数の数え方（表や見出しを数えるか）
- Track の欄で複数のカテゴリー賞を選べるか
