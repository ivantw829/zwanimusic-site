/* 網站設定：改這裡就好，不用動程式。 */
window.SITE = {
  /* 加載字卡。每次開啟會從 cards 隨機抽一則，不會連續兩次抽到同一則。
     holdMs 是字卡停留的毫秒數，之後淡出進入主頁。出處的完整說明在 說明.md。 */
  loader: {
    cards: [
      {
        text: "在台灣，思覺失調症患者平均少活約15年。",
        source: "健保資料庫 2005 與 2010 年世代研究，Pan 等人，2020 年"
      },
      {
        text: "台灣每10個孩子，約有3個得過精神疾病。",
        source: "8 至 15 歲終生盛行率 31.6%，2015 至 2017 年全國調查，Chen 等人，2019 年"
      },
      {
        text: "2025年，台灣有170.2萬人因精神相關疾病就醫。",
        source: "中央健康保險署統計，《聯合報》2026 年 7 月 27 日報導"
      },
      {
        text: "重度精神疾病患者遭暴力犯罪的比率，是一般人的11倍。",
        source: "美國芝加哥 936 名患者與全國犯罪被害調查比較，Teplin 等人，2005 年"
      },
      {
        text: "每3個精神疾病患者，就有1個在14歲前發病。",
        source: "全球 192 項研究、約 70.9 萬名患者，14 歲前首次發病占 34.6%，Solmi 等人，2022 年"
      }
    ],
    holdMs: 1500
  },

  /* 影片完成後：填好這三欄，再把 ready 改成 true，首頁的進度圈就會換成封面、標題和連結。 */
  video: {
    ready: false,
    title: "我採訪了100位精神疾病患者",
    url: "https://www.youtube.com/watch?v=",
    cover: "assets/cover.jpg"
  },

  /* 左上角和頁尾「返回官網」要連去的網址 */
  home: "https://zw.asdtw.org/",

  email: "zw@asdtw.org",

  /* 音效。on：訪客第一次來時預設開或關；volume：總音量 0 到 1；ambience：放映機底噪。 */
  sound: { on: true, volume: 0.7, ambience: true },

  /* 彩蛋：螢幕碎裂。chance 是每次開啟網站的中獎機率（0.02 ＝ 2%，0 ＝ 關掉），
     holdMs 是碎裂畫面停留的毫秒數，note 是恢復後顯示的那句話。 */
  crack: { chance: 0.02, holdMs: 10000, note: "騙你的，螢幕沒壞。" },

  /* 首頁投稿輪播的間隔 */
  rotateMs: 5000
};
