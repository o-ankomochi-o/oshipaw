# Kaggle Writeup 提出の手順

対象: PetFinder.my - AI Fur Good（締切 2027-02-28 23:59 UTC = 日本時間 3月1日 8:59）

提出要件は 2026-12-30 にコンペの Overview ページで確認した。Writeup の編集画面そのものは、ログインした状態で開けなかったため見ていない。下の「画面の欄」の名前は、Overview の記述（Media Gallery、Project Files、Public Project Link）と Kaggle のハッカソンで一般的な編集画面にもとづく推定である。実際の名前が違うときは、同じ役割の欄に入れる。

## 提出済みの Writeup を差し替える（2027-01-02 に素材を作り直した）

Writeup は提出済みである。そのあとデモに機能を足したので、動画、画像、本文、Notebook を今のデモに合わせて作り直した。Kaggle 上の Writeup は古いままなので、次の順で差し替える。

1. **動画を上げ直す。** `video/oshipaw_demo_v2.mp4`（2 分 48 秒）を YouTube に新しい動画として上げる。公開範囲は「限定公開」か「公開」。YouTube は上げた動画の中身を入れ替えられないので、URL は新しくなる。
2. **Writeup を編集できる状態にする。** Writeups タブで自分の Writeup を開き、編集に入る（提出済みのままでは編集できないときは、いったん取り下げる）。
3. **Media Gallery を入れ替える。** 古い動画と画像 8 枚を外し、新しい動画の URL と、下の「Media Gallery」の 10 枚を入れる。
4. **本文を貼り替える。** `docs/WRITEUP.md` の `## The problem` から最後までを貼る。語数は手元の数え方で 1,483 語（前回提出した版は同じ数え方で 1,484 語で、Kaggle の表示は 1,500 以内だった）。
5. **Notebook を新しい版にする。** 新しい版を Kaggle に送って実行が終わったら、添付が新しい版を指しているかを見る。非公開のままでよい。
6. **保存して、提出し直す。** 出し直しを忘れると下書きのままになり、審査されない。
7. 古い動画（https://youtu.be/1aY6txzxr18）は、新しい動画が Writeup に入ったことを確かめてから消すか、そのまま残す。

提出は 1 チーム 1 件。締切までは、取り下げて編集し、出し直すことができる。下書きのままでは審査されない。

## 0. 提出前にそろえるもの

| もの | 状態 | 場所 |
|---|---|---|
| Writeup 本文 | 作り直した（1,483 語）。Kaggle 上は古い版 | `docs/WRITEUP.md` |
| カバー画像 | できている | `docs/media/cover.png`（2560x1280） |
| スクリーンショット 10 枚 | 作り直した。Kaggle 上は古い 8 枚 | `docs/media/01_feed.png` 〜 `10_joint_live_session.png`（各 2560x1600） |
| 動画（3 分以内、YouTube） | 作り直した（2:48）。YouTube にはまだ上げていない。Kaggle 上は古い動画（https://youtu.be/1aY6txzxr18） | `video/oshipaw_demo_v2.mp4`（リポジトリには入れていない） |
| Notebook | 3 つの節を足した版を手元で組み立てた。Kaggle にあるのは古いバージョン 5（実行済み、非公開） | `kinakomochi/fur-good-fan-pages-models-and-simulations` |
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
2. `01_feed.png`（フィード。待ち時間の帯、ケア目標の棒、ライブの告知）
3. `02_new_page_models.png`（登録直後。写真の点数、表紙の選定、動物のいない絵の除外、待ち時間）
4. `03_fan_page.png`（ファンページ）
5. `04_story_in_rescuers_words.png`（保護者が自分の言葉で書く欄）
6. `05_questions.png`（質問とコメント）
7. `06_top_up_fee.png`（チャージと手数料の比較）
8. `07_sponsor_match_fan_number.png`（スポンサーの上乗せとファン番号）
9. `08_clip_best_moments.png`（クリップから良い場面を選ぶ）
10. `09_graduation_similar_pet.png`（卒業と、似ている子への引き継ぎ）
11. `10_joint_live_session.png`（合同ライブの告知と質問）

枚数に上限があるときは、後ろから削る。

### Project Description（本文）

`docs/WRITEUP.md` から貼る。**貼らない行**が 3 つある。

- 1 行目の `# OshiPaw: ...`（Title の欄に入れたため）
- 3 行目の斜体の 1 文（Subtitle の欄に入れたため）
- 5 行目の `<!-- Draft for ... -->`（作業用のメモ）

`## The problem` から最後の行までを貼る。貼ったあとに確かめること:

- **表が 4 つとも表として表示されるか。** Markdown の表が崩れるときは、編集画面の表の機能で作り直す。
- **語数が 1,500 以内か。** 手元の数え方（空白で区切った数。表の縦線も数える）では 1,483 語。画面に語数が出るときはその数字に従う。超えたときは連絡をもらえれば削る箇所を決める。
- 太字と箇条書きが残っているか。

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

## 動画と画像について知っておくこと

- 動画と画像は `video/` のスクリプトで自動で撮っている。声は Windows 内蔵の音声である。
- 動画の中でクリップから場面を選ぶところは、**写真を動かして作った試験用のクリップ**を使っている。本物の動画ではない。Writeup の Limitations にその旨を書いてある。
- 登録の場面の猫の写真 3 枚と、デモの猫の写真は、作者が自分で撮った写真である。動物のいない 1 枚はスクリプトで描いた絵である。

## 確認できていない点

- 編集画面の欄の正確な名前と並び
- カバー画像の推奨サイズ、Media Gallery の枚数の上限、Subtitle の文字数の上限
- Kaggle 側の語数の数え方（表や見出しを数えるか）
- Track の欄で複数のカテゴリー賞を選べるか
