# Dot Moon

T3 Code の画面を入れ替えて使います。AI の担当に顔が付き、全員の仕事が1枚の板に並び、コンテキストを使うほど月が欠けていきます。

![仕事を担当の顔に重ねて渡し、そのまま任せると動き出す様子](media/hero.webp)

[English](README.md)

> **非公式です。** Dot Moon は、[T3 Code](https://github.com/pingdotgg/t3code) のデスクトップアプリに読み込ませる画面です。T3 Tools, Inc. が作った物でも、認めた物でもありません。いま使っているアプリはそのままで、メニューからいつでも元の画面に戻せます。

## 入れ方

Mac / Linux

```sh
curl -fsSL https://raw.githubusercontent.com/404-nan/t3-dot-moon/main/install.sh | bash
```

Windows（PowerShell）

```powershell
irm https://raw.githubusercontent.com/404-nan/t3-dot-moon/main/install.ps1 | iex
```

続けて T3 Code で:

1. メニューの **表示 → カスタムフロントエンドを使用…** を開く（Linux は Alt キーでメニューが出ます）
2. 出てきた場所を貼る（たいていコピー済みです）
3. **信頼して使用** を押す

メニューが見当たらない時は、Ctrl+K（Mac は ⌘K）で「カスタムフロントエンド」と探してください。

1行目を AI に任せるなら、T3 Code のスレッドにこれを貼ります。

```text
https://raw.githubusercontent.com/404-nan/t3-dot-moon/main/install.sh
（Windows なら install.ps1）を読んで、このパソコンの何が変わるかを
数行で教えて。危ない所が無ければ実行して、最後に出た場所と手順を見せて。
```

組み立て済みの物をダウンロードするので、手元でのビルドはありません。書き込む先は `~/dot-moon` と、T3 Code のテーマのフォルダです。

**元に戻す時**は **表示 → 同梱のフロントエンドに戻す**。**新しくする時**は、同じ1行をもう一度実行します。

[t3extensions](https://t3extensions.com) を使っているなら、同じ画面をこちらでもデスクトップアプリに入れられます。新しくするのも、前の版に戻すのもこの道具でできます。

```sh
npx t3extensions install https://github.com/404-nan/t3-dot-moon/releases/latest/download/t3-dot-moon-ja.json
```

## できる事

### 仕事を顔に重ねて渡す

ずっと置いておく AI を「担当」と呼びます。担当には名前と顔と役目があり、自分のスレッドを持ちます。スレッドを担当の顔に重ねると、その下に移ります。続けて出る **任せる** を押すと、担当がスレッドを読んで続きを始めます。押すまで AI は動きません。

担当は、まとめ役・バグ直し・PR を見る・更新のお知らせのひな形から作れます。担当どうしで仕事を渡したり、毎時・毎日・平日・毎週の決まった時間に動かしたりもできます。

### 誰が何をしているか見る

![仕事の板。まとめ役の下に5人の担当が並び、その下にそれぞれの仕事がつながる](media/board.webp)

「担当」の横のボタンを押すと、全員の仕事が一覧で出ます。広げるとこの板になります。あなたの返事を待っている仕事はオレンジになり、そこまでの線にも色が付きます。

### 残りを見る

| 月がコンテキストのメーター | 大きい点ほど、よく考える |
| --- | --- |
| ![コンテキストが12%から91%に増え、満月が細い月になる様子](media/meter.webp) | ![大きさの違う5つの点から、考える深さを選ぶ様子](media/effort.webp) |

0% で満月、92% でほとんど見えなくなります。スレッドの後ろの大きい月も一緒に暗くなります。プランの使用量と、CPU・メモリ・ディスクも同じ箱に出ます。

**メーターが出ない時**は、右上のボタンでスレッドの詳細を開き、箱の中を右クリックして、出したい物を選びます。

### 同じスレッドで比べる

| T3 Code | Dot Moon |
| --- | --- |
| ![元の T3 Code のスレッド](media/before.webp) | ![Dot Moon で開いた同じスレッド](media/after.webp) |

明るい画面もあります。

![Dot Moon の明るい画面](media/light.webp)

## 入れる前に

- **T3 Code と同じ事ができてしまいます。** 差し替えた画面は、スレッドを読む事も、命令を動かす事もできます。Dot Moon も同じです。中身は [`app`](app) にあり、配っている物は GitHub が[そこから組み立てています](.github/workflows/release.yml)。
- **T3 Code 0.1.17 用です。** アプリは自動で新しくなりますが、この画面は入れ直すまで変わりません。更新の後におかしくなったら、まず同梱の画面に戻してください。それで直る時は、T3 Code ではなく[こちらの Issue](https://github.com/404-nan/t3-dot-moon/issues) へお願いします。
- **担当と仕事の板は、デスクトップアプリだけです。** ブラウザで開いた時は、スマホでもテーマだけが付きます。スマホのアプリには出ません。スマホの大きさは Chrome で確かめました。本物の iPhone ではまだです。
- **選んであるテーマは変えません。** テーマを一度も選んでいない時だけ、自動で Dot Moon になります。変える時は、設定の外観で選んでください。
- 写真は見本のプロジェクトで、出ている数字も見本です。

言葉は日本語と英語で、パソコンの設定に合わせて選ばれます。自分で決める時は、`bash` の後に `-s -- ja` か `-s -- en` を足します。Windows では先に `$env:DOT_MOON_LANG="ja"` を実行します。

## テーマだけ使う

月と星、メーター、モデル選びの見た目だけが付きます。担当と仕事の板は付きません。T3 Code のスレッドにこれを貼ってください。

```text
https://github.com/404-nan/t3-dot-moon/tree/main/dist の dot-moon.json と
dot-moon.webp を ~/.t3/userdata/themes に入れて、テーマを dot-moon にして。
```

自分で入れる命令、作り変え方、素材の一覧は [README.md](README.md#before-you-install) にあります。

## 使わせてもらった物

- **[Captains](https://github.com/SoulSniper-V2/captains)**（SoulSniper-V2、MIT）。担当という考え方、重ねて動かす操作、定期実行、カレンダーはここから来ています。仕事の板、「任せる」、新しい顔、月、日本語は Dot Moon で足しました。
- **[T3 Code](https://github.com/pingdotgg/t3code)**（T3 Tools Inc.、MIT）。この画面の元です。
- 月・天の川・星・数字の素材は [README.md](README.md#credits) に書いてあります。

[MIT ライセンス](LICENSE)。T3 Tools や NASA の公式の物ではありません。
