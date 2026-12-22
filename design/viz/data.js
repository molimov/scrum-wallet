// 6案で共通に使う架空データ（2026年12月17日時点）
window.W = (() => {
  const ACC = [
    { id:'smbc',    name:'三井住友', short:'三', color:'#0B6E4F', bal:212000 },
    { id:'rakuten', name:'楽天銀行', short:'楽', color:'#BF0000', bal: 86000 },
    { id:'cash',    name:'現金',     short:'現', color:'#8A93A0', bal: 14000 },
    { id:'paypay',  name:'PayPay',   short:'P',  color:'#F25C54', bal:  9000 },
    { id:'suica',   name:'Suica',    short:'S',  color:'#6BA539', bal:  6000 },
  ];
  const DED = [
    { id:'d1', type:'card',   name:'楽天カード 12/27',     acc:'rakuten', amt:48300, date:'12/27' },
    { id:'d2', type:'card',   name:'楽天カード 1/27',      acc:'rakuten', amt:12400, date:'1/27', open:true },
    { id:'d3', type:'card',   name:'三井住友カード 1/26',  acc:'smbc',    amt:21900, date:'1/26', open:true },
    { id:'d4', type:'fixed',  name:'サブスク・通信費',     acc:'smbc',    amt: 9800, date:'12/26' },
    { id:'d5', type:'joint',  name:'共同財布',             acc:null,      amt:25000 },
    { id:'d6', type:'saving', name:'今月の貯金予定額',     acc:null,      amt:30000 },
  ];
  const DED_TYPE = { card:'クレカ引き落とし', fixed:'固定費', joint:'共同財布', saving:'貯金予定額' };
  const CATS = {
    food:{name:'食費',color:'#5B8DB8'}, eat:{name:'外食',color:'#E0A458'}, date:{name:'デート',color:'#C76B8A'},
    daily:{name:'日用品',color:'#8DA36B'}, trans:{name:'交通',color:'#6C7A89'}, hobby:{name:'趣味',color:'#9C7BC0'}, sub:{name:'サブスク',color:'#4FA3A5'},
  };
  const METHODS = {
    smbc_card:{name:'三井住友カード',short:'三',bank:'smbc'}, rakuten_card:{name:'楽天カード',short:'楽',bank:'rakuten'},
    rakuten_debit:{name:'楽天デビット',short:'楽',bank:'rakuten'}, paypay:{name:'PayPay',short:'P',bank:'paypay'},
    cash:{name:'現金',short:'現',bank:'cash'}, suica:{name:'Suica',short:'S',bank:'suica'},
  };
  // [日, カテゴリ, 支払い手段, 金額, 摘要, 予定か, 共同財布ラベル]
  const SPEND = [
    [1,'food','paypay',2380,'スーパー'],[1,'trans','suica',420,'電車'],[2,'eat','rakuten_card',1150,'昼食'],
    [3,'daily','rakuten_debit',1680,'ドラッグストア'],[5,'sub','rakuten_card',1490,'動画配信'],[5,'food','paypay',3120,'スーパー'],
    [6,'date','smbc_card',8400,'映画と夕食',0,1],[6,'trans','suica',640,'電車（デート）',0,1],[7,'trans','suica',840,'電車'],[8,'eat','cash',980,'ラーメン'],
    [9,'food','paypay',1860,'コンビニ'],[10,'hobby','smbc_card',6200,'書籍'],[11,'eat','rakuten_card',1320,'昼食'],
    [12,'food','paypay',4210,'スーパー'],[13,'date','smbc_card',12600,'水族館',0,1],[13,'eat','paypay',1800,'カフェ（デート）',0,1],[13,'trans','suica',1260,'電車'],
    [14,'daily','rakuten_debit',2340,'日用品'],[15,'eat','cash',1500,'定食'],[15,'sub','rakuten_card',980,'音楽配信'],
    [16,'food','paypay',2760,'スーパー'],[17,'eat','rakuten_card',1240,'昼食'],[17,'trans','suica',420,'電車'],
    [20,'date','smbc_card',15000,'クリスマスの夕食',1,1],[24,'hobby','rakuten_card',4800,'プレゼント',1],[28,'sub','rakuten_card',1200,'クラウド保存',1],
  ].map((r,i)=>({ id:i, d:r[0], cat:r[1], via:r[2], amt:r[3], memo:r[4], plan:!!r[5], joint:!!r[6] }));

  const acc = id => ACC.find(a=>a.id===id);
  const viaColor = v => acc(METHODS[v].bank).color;
  const fmt = n => Math.round(n).toLocaleString('ja-JP');
  const yen = n => '¥' + fmt(n);
  const sum = (a,f=x=>x) => a.reduce((s,x)=>s+f(x),0);
  const total = sum(ACC,a=>a.bal);
  const trueTotal = total - sum(DED,d=>d.amt);
  return { ACC, DED, DED_TYPE, CATS, METHODS, SPEND, acc, viaColor, fmt, yen, sum, total, trueTotal, UNASSIGNED:'#4A5670', TODAY:17 };
})();
