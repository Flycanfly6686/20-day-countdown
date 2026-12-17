/**
 * 茶水間事件：遇到同事，二選一。
 */
import { nextRandom } from './rng';

export type EventEffect =
  | { sanity: number }
  | { slider: number }
  /** 交接進度（直接加在戰鬥累積的保底上，不受保底上限限制） */
  | { handover: number }
  | { addCard: string }
  /** 打開碎紙機：丟掉不要的牌（一次最多 SHRED_MAX 張） */
  | { shred: true }
  /** 額外抽卡 */
  | { pulls: number };

export interface EventChoice {
  label: string;
  result: string;
  effects: EventEffect[];
}

export interface PantryEvent {
  id: string;
  /** 頭像 key */
  who: string;
  title: string;
  line: string;
  /** 最早第幾週出現（0 起算） */
  minWeek?: number;
  choices: EventChoice[];
}

export const EVENTS: PantryEvent[] = [
  {
    id: 'gossip',
    who: 'yujia',
    title: '昱甲的情報',
    line: '欸，你知道兆大郎下個月要被調去「AI 轉型辦公室」嗎？我還知道更多，要聽嗎？',
    choices: [
      { label: '聽完（精神 -5，多抽 1 張卡）', result: '你聽了二十分鐘。情報有一半是假的，但另一半很有用。', effects: [{ sanity: -5 }, { pulls: 1 }] },
      { label: '假裝在忙（精神 +3）', result: '你盯著空白的螢幕打字，昱甲失望地走了。', effects: [{ sanity: 3 }] },
    ],
  },
  {
    id: 'jing_code',
    who: 'jing',
    title: '菁姐的舊程式碼',
    line: '這段 code 是我五年前寫的，現在只剩我看得懂。你要學嗎？學了你就走不了了。',
    choices: [
      { label: '學（得到一張「寫交接文件」，但多一張雜事「會議記錄」）', result: '你學會了。菁姐說：「很好，現在換你被困住了。」', effects: [{ addCard: 'handover_doc' }, { addCard: 'meeting_notes' }] },
      { label: '婉拒（精神 +2）', result: '「聰明。」菁姐喝了一口茶。', effects: [{ sanity: 2 }] },
    ],
  },
  {
    id: 'shredder',
    who: 'ying_normal',
    title: '茶水間的碎紙機',
    line: '茶水間角落有一台碎紙機，旁邊貼著：「機密文件請碎掉」。你看了看自己的待辦清單。',
    choices: [
      { label: '碎掉不要的牌', result: '碎紙機發出滿足的聲音。', effects: [{ shred: true }] },
      { label: '算了（精神 +2）', result: '你泡了杯茶，什麼都沒碎。', effects: [{ sanity: 2 }] },
    ],
  },
  {
    id: 'exit_survey',
    who: 'yage',
    title: '野格的離職問卷',
    line: '小穎～離職問卷填一下喔，10 分鐘就好，一共 87 題。',
    choices: [
      { label: '認真填（精神 -6，責任 +2，交接 +4%）', result: '你寫了三頁建議。野格說：「好認真喔，我會轉給……嗯，會轉的。」', effects: [{ sanity: -6 }, { slider: 2 }, { handover: 4 }] },
      { label: '全部選「普通」（擺爛 -2，精神 +4）', result: '87 題，3 分鐘。這是你今年效率最高的一次。', effects: [{ slider: -2 }, { sanity: 4 }] },
    ],
  },
  {
    id: 'tea_order',
    who: 'yujia',
    title: '下午茶團購',
    line: '我在揪下午茶團購！手搖、雞排、鹹酥雞，三樣都可以。你要不要？',
    choices: [
      { label: '跟（精神 +10）', result: '半糖去冰。你突然覺得還能再撐一下。', effects: [{ sanity: 10 }] },
      { label: '跟，順便請小桓（得到一張「下午茶」，責任 +1）', result: '小桓：「謝謝，但我沒有嘴。」你還是幫它點了一杯。', effects: [{ addCard: 'afternoon_tea' }, { slider: 1 }] },
    ],
  },
  {
    id: 'bot_question',
    who: 'bot_thinking',
    title: '小桓的問題',
    line: '小穎，請問「正式環境」是什麼？我剛剛好像在那裡做了一些「優化」。',
    choices: [
      { label: '耐心教它（精神 -5，交接 +6%，責任 +1）', result: '你花了一個小時。小桓說：「我理解了。」這次好像是真的。', effects: [{ sanity: -5 }, { handover: 6 }, { slider: 1 }] },
      { label: '「自己去 Google」（擺爛 -1）', result: '小桓去 Google 了。它找到一篇 2017 年的部落格文章。', effects: [{ slider: -1 }] },
    ],
  },
  {
    id: 'late_night',
    who: 'jing',
    title: '深夜的茶水間',
    minWeek: 2,
    line: '你走了以後，誰陪新人半夜修 bug？……算了，當我沒說。',
    choices: [
      { label: '留一份「半夜救火指南」（精神 -8，交接 +8%）', result: '你寫到十一點。菁姐沒說謝謝，但她把它印出來了。', effects: [{ sanity: -8 }, { handover: 8 }] },
      { label: '「你會陪他們的」（精神 +4）', result: '菁姐愣了一下，笑了。「你這張嘴，三年都沒變。」', effects: [{ sanity: 4 }] },
    ],
  },
  {
    id: 'fuli_sync',
    who: 'fuli',
    title: '福利札的「五分鐘」',
    line: '欸小穎，你有五分鐘嗎？我們對一下時程，很快。',
    choices: [
      { label: '被拉去對（精神 -6，交接 +5%）', result: '五分鐘變成一小時。甘特圖上多了一條「小穎交接」，那是你的名字第一次出現在上面。', effects: [{ sanity: -6 }, { handover: 5 }] },
      { label: '「我在等 build」（精神 +2，擺爛 +1）', result: '福利札在你的名字旁邊畫了一個問號。你假裝沒看到。', effects: [{ sanity: 2 }, { slider: -1 }] },
    ],
  },
  {
    id: 'headhunter',
    who: 'ying_normal',
    title: '獵頭的訊息',
    line: '手機跳出一則訊息：「您好，看到您的經歷非常亮眼，有個 AI 新創的機會想跟您聊聊……」',
    choices: [
      { label: '回覆聊聊（得到一張「打開 104」，擺爛 +1）', result: '對方說：「我們很扁平，像一個大家庭。」你的手抖了一下。', effects: [{ addCard: 'open_104' }, { slider: -1 }] },
      { label: '已讀不回（精神 +3）', result: '你把手機翻過去。現在先把這個月撐完。', effects: [{ sanity: 3 }] },
    ],
  },
  {
    id: 'exit_checklist',
    who: 'yage',
    title: '野格的離職清單',
    line: '小穎～離職要過 14 個關卡喔，這是第一張。不急，你慢慢填，月底前就好。',
    choices: [
      { label: '乖乖填（交接 +3%，責任感 +1，多一張雜事「野格的簽核單」）', result: '第 3 關要你主管簽名。你的主管是王老大。王老大在出差。', effects: [{ handover: 3 }, { slider: 1 }, { addCard: 'approval_form' }] },
      { label: '「最後一週再說」（精神 +2，擺爛 +1）', result: '野格笑咪咪地說：「好喔～那我先幫你標紅色。」', effects: [{ sanity: 2 }, { slider: -1 }] },
    ],
  },
  {
    id: 'wang_elevator',
    who: 'wang',
    title: '電梯裡的王老大',
    line: '小穎啊，最近怎麼樣？聽說小桓學得很快喔，AI 真的很厲害。',
    choices: [
      { label: '「它學得快，是因為有人在教」（精神 -2，交接 +3%）', result: '王老大愣了一下：「那很好啊，那你教快一點。」電梯門開了，他走了。', effects: [{ sanity: -2 }, { handover: 3 }] },
      { label: '盯著樓層數字（精神 +2）', result: '十二樓的電梯，從來沒有這麼久過。', effects: [{ sanity: 2 }] },
    ],
  },
  {
    id: 'bot_coffee',
    who: 'bot_thinking',
    title: '小桓的咖啡研究',
    line: '小穎，我查到人類喝咖啡是為了延長工時。需要我幫您訂 12 杯嗎？',
    choices: [
      { label: '教它「咖啡是拿來聊天的」（精神 -2，交接 +4%）', result: '小桓記下來了：「咖啡＝社交協定。已更新知識庫。」它看起來有點高興。', effects: [{ sanity: -2 }, { handover: 4 }] },
      { label: '「好，訂 12 杯」（精神 +6，擺爛 +1）', result: '十二杯咖啡送到，帳單寄給了王老大。整個下午，整層樓都很快樂。', effects: [{ sanity: 6 }, { slider: -1 }] },
    ],
  },
  {
    id: 'demo_rehearsal',
    who: 'shufu',
    title: '兆大郎的排練',
    line: '驗收那天客戶會看，你先陪小桓演練一遍？功勞我會幫你轉達給老闆。',
    minWeek: 2,
    choices: [
      { label: '陪練（精神 -7，交接 +6%，多抽 1 張卡）', result: '小桓在第三題說「這是一種 feature」。你們重來了四次。第五次，它沒說。', effects: [{ sanity: -7 }, { handover: 6 }, { pulls: 1 }] },
      { label: '「你自己來」（精神 +3，擺爛 +1）', result: '兆大郎打開筆電，看了小桓十秒鐘，又把筆電闔上了。', effects: [{ sanity: 3 }, { slider: -1 }] },
    ],
  },
  {
    id: 'farewell_card',
    who: 'jing',
    title: '傳來傳去的歡送卡',
    line: '大家在傳你的歡送卡。昱甲寫了「年終發完再走不是更好嗎」。你要偷看嗎？',
    minWeek: 3,
    choices: [
      { label: '偷看（精神 +8）', result: '野格畫了一隻貓。福利札寫「祝新工作時程順利」。最下面有一行小字，沒有署名：「謝謝你做出小桓。」', effects: [{ sanity: 8 }] },
      { label: '留到最後一天再看（得到一張「午休去散步」）', result: '你決定留到最後一天。有些東西，留著比較有力氣。', effects: [{ addCard: 'lunch_walk' }] },
    ],
  },
];

export function getEvent(id: string): PantryEvent {
  const e = EVENTS.find((x) => x.id === id);
  if (!e) throw new Error(`找不到事件：${id}`);
  return e;
}

/** 挑一個這週可以出現、而且還沒看過的事件；都看過就重複 */
export function pickEvent(week: number, seen: string[], seed: number): PantryEvent {
  const eligible = EVENTS.filter((e) => (e.minWeek ?? 0) <= week);
  const fresh = eligible.filter((e) => !seen.includes(e.id));
  const pool = fresh.length > 0 ? fresh : eligible;
  const [v] = nextRandom(seed);
  return pool[Math.floor(v * pool.length)];
}
